-- Live-semua — tabel papan PO Material Fulfillment, berkas bukti, checklist
-- Kunci Prepare, dan snapshot HPP.
--
-- CARA JALAN: Supabase Dashboard -> SQL Editor -> New query -> tempel SELURUH
-- berkas ini -> Run. DDL selalu oleh pemilik (fany), sama seperti
-- features/fulfillment/sql/schema.sql. Berkas yang sama persis juga disimpan
-- sebagai ~/workspace/user/files/ddl-live-semua-2026-12-17.sql.
--
-- IDEMPOTENT: aman dijalankan ulang. Semua CREATE memakai IF NOT EXISTS dan
-- tidak ada DROP/DELETE/seed — menjalankan ulang tidak mengubah data yang
-- sudah ada. TIDAK ADA kartu contoh yang di-seed: papan PO mulai kosong dan
-- diisi dari layar, karena kartu contoh yang tersimpan di database akan
-- terbaca sebagai PO asli.
--
-- Selama berkas ini belum dijalankan, endpoint /api/live-semua menjawab
-- 503 DDL_BELUM_JALAN dan GET /api/master-data tetap 200 dengan blok
-- live-semua kosong + ddlBelumJalan: true. Tidak ada data contoh pengganti.
--
-- BERKAS BUKTI SEBAGAI bytea (keputusan sadar, bukan jalan pintas):
--   + Satu tempat simpan: backup database ikut membawa berkasnya, tidak ada
--     berkas yatim di disk/Storage yang barisnya sudah terhapus (atau
--     sebaliknya), dan tidak ada kredensial Storage baru yang harus diurus.
--   + Transaksi yang sama dengan data yang menunjuknya (foto nota/bukti
--     bayar di kartu PO), jadi tidak ada keadaan setengah tersimpan.
--   - Database membengkak seukuran berkasnya (maks 10MB per berkas,
--     ditegakkan API + CHECK di bawah): backup/restore makin berat, dan
--     membaca metadata harus selalu menyebut kolom eksplisit — SELECT *
--     akan ikut menarik isi berkas.
--   - Tidak ada CDN/URL publik; berkas hanya bisa diambil lewat
--     GET /api/live-semua/files/:id/content yang butuh login.
--   Bila suatu saat berkasnya ribuan/GB-an, pindahkan isi ke Supabase
--   Storage dan sisakan metadata + path di tabel ini; API-nya tidak berubah.
--
-- Kaitan stok: item yang "datang" membuat satu material_batches
-- (source_type='material_po', source_id NULL karena id kartu PO berupa teks
-- sedangkan source_id integer milik PO lama) + satu stock_movements, lalu
-- material_po_items.stock_batch_id menunjuk batch itu. stock_batch_id yang
-- terisi adalah penanda tepat-sekali sekaligus kunci anti-edit item.
--
-- fulfillment_kunci dan hpp_snapshots SENGAJA tanpa FK ke fulfillment_cards:
-- DDL ini harus bisa jalan walau tabel fulfillment belum ada, dan checklist/
-- snapshot tidak boleh ikut terhapus hanya karena kartunya dibuang. API
-- tetap memvalidasi kartu Kunci bila tabel fulfillment_cards ada.
--
-- Prasyarat (semuanya sudah ada di live; DDL ini TIDAK membuatkannya):
--   * vendors               — FK material_po_cards.vendor_id
--   * raw_materials         — FK material_po_items.material_id (NOT NULL:
--                             item selalu material, baris kosong ditolak
--                             API dan database)
--   * raw_material_variants — FK material_po_items.material_variant_id
--   * material_batches      — FK material_po_items.stock_batch_id; baris
--                             batch FIFO dibuat API saat item datang
--   * stock_movements       — movement 'masuk' dibuat API saat item datang
--   * users                 — stock_movements.created_by menunjuk users(id)
--   * fulfillment_cards     — OPSIONAL untuk DDL ini (tanpa FK, lihat di
--                             atas), tapi API menolak unggahan berkas
--                             owner_type='fulfillment' selama tabel/kartunya
--                             tidak ada, supaya tidak ada berkas yatim.
-- Kosakata mengikuti CONTEXT.md: Kartu, Stage, Material Fulfillment,
-- Kedatangan.

BEGIN;

-- ---------------------------------------------------------------- berkas
CREATE TABLE IF NOT EXISTS public.berkas_bukti (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_type text NOT NULL CHECK (owner_type IN ('fulfillment', 'po')),
  owner_id text NOT NULL CHECK (btrim(owner_id) <> ''),
  store text NOT NULL,
  jenis text NOT NULL,
  kedatangan_id text NULL,
  nama text NOT NULL DEFAULT 'berkas',
  mime text NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  ukuran integer NOT NULL CHECK (ukuran > 0 AND ukuran <= 10485760),
  isi bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ukuran = octet_length(isi)),
  -- Pasangan store+jenis persis whitelist UI (STORE_BERKAS di routes.js):
  -- empat store papan fulfillment + store 'po'. Di luar ini berkas tidak
  -- pernah ditampilkan UI, jadi tidak boleh tersimpan.
  CONSTRAINT berkas_bukti_store_jenis_check CHECK (
    (owner_type = 'fulfillment' AND (
      (store = 'buktiCutting' AND jenis IN ('laporan-potong', 'register-cutting'))
      OR (store = 'buktiHpp' AND jenis IN ('kalkulasi-hpp', 'kalkulasi-selling-price'))
      OR (store = 'buktiTahap' AND jenis IN (
        'invoiceLogistic', 'proofPaymentLogistic', 'invoiceProduct',
        'proofPaymentProduct', 'proofReimburse', 'proofUploadEcommerce',
        'uploadPos', 'bukti-mutasi-rekening'))
      OR (store = 'buktiReceive' AND jenis IN ('bukti-terima', 'surat-jalan'))
    ))
    OR (owner_type = 'po' AND store = 'po'
        AND jenis IN ('fotoNota', 'buktiBayar', 'itemFoto'))
  )
);

CREATE INDEX IF NOT EXISTS berkas_bukti_owner_idx
  ON public.berkas_bukti (owner_type, owner_id, created_at, id);
CREATE INDEX IF NOT EXISTS berkas_bukti_store_idx
  ON public.berkas_bukti (owner_type, owner_id, store);

-- ------------------------------------------------------- kartu PO (board)
CREATE TABLE IF NOT EXISTS public.material_po_cards (
  id text PRIMARY KEY CHECK (btrim(id) <> ''),
  stage text NOT NULL CHECK (stage IN ('diajukan', 'disetujui', 'dipesan', 'diterima', 'selesai')),
  no_po text NOT NULL DEFAULT '',
  vendor_id integer NULL REFERENCES public.vendors (id) ON DELETE SET NULL,
  vendor text NOT NULL DEFAULT '',
  kategori text NOT NULL DEFAULT '',
  jenis text NOT NULL DEFAULT '',
  workcodes jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(workcodes) = 'array'),
  tgl_po text NOT NULL DEFAULT '',
  pic text NOT NULL DEFAULT '',
  inisial text NOT NULL DEFAULT '',
  catatan text NOT NULL DEFAULT '',
  foto_nota_file_id bigint NULL REFERENCES public.berkas_bukti (id) ON DELETE SET NULL,
  bukti_bayar_file_id bigint NULL REFERENCES public.berkas_bukti (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS material_po_cards_stage_idx
  ON public.material_po_cards (stage, created_at, id);

CREATE TABLE IF NOT EXISTS public.material_po_items (
  id text NOT NULL CHECK (btrim(id) <> ''),
  card_id text NOT NULL REFERENCES public.material_po_cards (id) ON DELETE CASCADE,
  material_id integer NOT NULL REFERENCES public.raw_materials (id),
  material_variant_id integer NULL REFERENCES public.raw_material_variants (id),
  kode text NOT NULL DEFAULT '',
  nama text NOT NULL DEFAULT '',
  varian text NOT NULL DEFAULT '',
  satuan text NOT NULL DEFAULT '',
  qty numeric(18, 4) NOT NULL CHECK (qty > 0),
  harga numeric(18, 2) NOT NULL DEFAULT 0 CHECK (harga >= 0),
  foto_file_id bigint NULL REFERENCES public.berkas_bukti (id) ON DELETE SET NULL,
  datang boolean NOT NULL DEFAULT false,
  arrived_at timestamptz NULL,
  stock_batch_id integer NULL REFERENCES public.material_batches (id),
  urut integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (card_id, id),
  CHECK (stock_batch_id IS NULL OR datang),
  CHECK (arrived_at IS NULL OR datang)
);

CREATE INDEX IF NOT EXISTS material_po_items_card_idx
  ON public.material_po_items (card_id, urut, id);
CREATE INDEX IF NOT EXISTS material_po_items_material_idx
  ON public.material_po_items (material_id);
-- Satu batch FIFO hanya boleh dimiliki satu item: penanda tepat-sekali
-- arrive ditegakkan database juga, bukan hanya kunci baris di API.
CREATE UNIQUE INDEX IF NOT EXISTS material_po_items_stock_batch_uidx
  ON public.material_po_items (stock_batch_id)
  WHERE stock_batch_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.material_po_diskusi (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  card_id text NOT NULL REFERENCES public.material_po_cards (id) ON DELETE CASCADE,
  pesan_id text NOT NULL CHECK (btrim(pesan_id) <> ''),
  tipe text NOT NULL CHECK (tipe IN ('pesan', 'breaker')),
  pengirim text NULL,
  teks text NOT NULL,
  waktu text NOT NULL DEFAULT '',
  tanggal text NOT NULL DEFAULT '',
  urut integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (card_id, pesan_id)
);

CREATE INDEX IF NOT EXISTS material_po_diskusi_card_idx
  ON public.material_po_diskusi (card_id, urut, id);

-- Pengetatan untuk database yang sempat menjalankan versi DDL sebelumnya
-- (CREATE IF NOT EXISTS di atas tidak mengubah tabel yang sudah ada).
-- Idempotent; GAGAL KERAS bila data lama melanggar (item tanpa material /
-- qty 0 / berkas store-jenis tak dikenal) — bersihkan baris itu dulu,
-- jangan longgarkan aturannya diam-diam.
ALTER TABLE public.material_po_items
  ALTER COLUMN material_id SET NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'material_po_items_qty_positif_check'
       AND conrelid = 'public.material_po_items'::regclass
  ) THEN
    ALTER TABLE public.material_po_items
      ADD CONSTRAINT material_po_items_qty_positif_check CHECK (qty > 0);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'berkas_bukti_store_jenis_check'
       AND conrelid = 'public.berkas_bukti'::regclass
  ) THEN
    ALTER TABLE public.berkas_bukti
      ADD CONSTRAINT berkas_bukti_store_jenis_check CHECK (
        (owner_type = 'fulfillment' AND (
          (store = 'buktiCutting' AND jenis IN ('laporan-potong', 'register-cutting'))
          OR (store = 'buktiHpp' AND jenis IN ('kalkulasi-hpp', 'kalkulasi-selling-price'))
          OR (store = 'buktiTahap' AND jenis IN (
            'invoiceLogistic', 'proofPaymentLogistic', 'invoiceProduct',
            'proofPaymentProduct', 'proofReimburse', 'proofUploadEcommerce',
            'uploadPos', 'bukti-mutasi-rekening'))
          OR (store = 'buktiReceive' AND jenis IN ('bukti-terima', 'surat-jalan'))
        ))
        OR (owner_type = 'po' AND store = 'po'
            AND jenis IN ('fotoNota', 'buktiBayar', 'itemFoto'))
      );
  END IF;
END $$;

-- ------------------------------------------------- checklist Kunci Prepare
CREATE TABLE IF NOT EXISTS public.fulfillment_kunci (
  card_id text PRIMARY KEY CHECK (btrim(card_id) <> ''),
  kunci jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(kunci) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------ snapshot HPP
CREATE TABLE IF NOT EXISTS public.hpp_snapshots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  card_id text NOT NULL CHECK (btrim(card_id) <> ''),
  sumber text NOT NULL DEFAULT '',
  workcode text NOT NULL DEFAULT '',
  design_code text NOT NULL DEFAULT '',
  batch text NOT NULL DEFAULT '',
  pcs numeric(18, 4) NOT NULL CHECK (pcs > 0),
  hpp numeric(18, 2) NOT NULL CHECK (hpp >= 0),
  harga_jual numeric(18, 2) NOT NULL CHECK (harga_jual >= 0),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hpp_snapshots_card_idx
  ON public.hpp_snapshots (card_id, created_at, id);

-- ------------------------------------------------------------ akses & RLS
-- Backend menyambung sebagai postgres/service_role (keduanya melewati RLS).
-- RLS dinyalakan TANPA policy supaya anon/authenticated lewat PostgREST
-- tidak bisa membaca berkas bukti/papan PO; akses hanya lewat API backend
-- yang sudah login. Grant eksplisit per tabel + sequence identity-nya.
ALTER TABLE public.berkas_bukti ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_po_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_po_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_po_diskusi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fulfillment_kunci ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hpp_snapshots ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE
  public.berkas_bukti,
  public.material_po_cards,
  public.material_po_items,
  public.material_po_diskusi,
  public.fulfillment_kunci,
  public.hpp_snapshots
TO service_role;

GRANT ALL ON SEQUENCE
  public.berkas_bukti_id_seq,
  public.material_po_diskusi_id_seq,
  public.hpp_snapshots_id_seq
TO service_role;

-- Jaring pengaman sequence: nama sequence identity bisa berbeda bila tabel
-- dibuat ulang dengan cara lain; grant menyeluruh ini memastikan backend
-- (service_role) tidak gagal insert hanya karena sequence-nya kelewat.
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Cabut grant bawaan Supabase untuk anon/authenticated bila perannya ada
-- (di Postgres polos peran itu tidak ada, jadi dibungkus pengecekan).
DO $$
DECLARE
  peran text;
BEGIN
  FOREACH peran IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = peran) THEN
      EXECUTE format(
        'REVOKE ALL ON TABLE public.berkas_bukti, public.material_po_cards, '
        'public.material_po_items, public.material_po_diskusi, '
        'public.fulfillment_kunci, public.hpp_snapshots FROM %I', peran);
      EXECUTE format(
        'REVOKE ALL ON SEQUENCE public.berkas_bukti_id_seq, '
        'public.material_po_diskusi_id_seq, public.hpp_snapshots_id_seq FROM %I', peran);
    END IF;
  END LOOP;
END $$;

COMMIT;
