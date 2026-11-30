-- Production Fulfillment — tabel kartu + diskusi.
--
-- Dijalankan oleh pemilik di Supabase Dashboard -> SQL Editor -> New query -> Run
-- (DDL selalu oleh pemilik, sama seperti fix-grants.sql). Setelah ini jalan,
-- backend di-restart supaya route /api/fulfillment aktif, lalu seed dijalankan.
--
-- Kosakata mengikuti CONTEXT.md (glosarium): Kartu, Stage, Workcode PDFF,
-- Sumber Produksi, Temuan, Terkunci. Nama kolom snake_case seperti tabel lain.
--
-- Bentuk simpanan mengikuti bentuk layar (KartuPdff di
-- frontend/src/pages/production-fulfillment/data-kanban.ts) supaya pemetaan
-- di frontend/src/lib/fulfillmentApi.ts tetap satu-ke-satu:
--
--   * Field kepala kartu (workcode, stage, vendor, tanggal, draft, ...) jadi
--     kolom biasa — inilah yang disaring dan dihitung di layar.
--   * Isi yang bentuknya memang bersarang dan berubah-ubah per kartu (daftar
--     warna + ukuran, aksesori, kain, isi tahap akhir, pcs cutting,
--     kedatangan, riwayat kembalikan) disimpan sebagai JSONB, BUKAN tabel
--     anak: satu kartu disimpan dan dibaca sebagai satu kesatuan utuh, dan
--     stage yang masih dirancang ulang tidak memaksa DDL baru tiap kali
--     fieldnya bertambah. JSONB-nya tetap dibaca sebagai objek yang sama
--     persis dengan bentuk di layar, bukan kantong tak bernama.
--   * Diskusi jadi tabel baris sendiri (bukan JSONB): pesan ditambah satu
--     per satu, dan urutannya harus stabil antar pemuatan.
--
-- SENGAJA TIDAK ADA di v1:
--   * Berkas bukti (4 store bukti di layar). Berkasnya hari ini hanya hidup
--     di browser sebagai blob: URL — tidak ada yang dikirim ke server.
--     Menyimpan namanya saja tanpa isinya membuat pratinjau rusak saat
--     dibuka lagi. Bukti ikut koneksi database pada fase Storage (keputusan
--     tempat simpan berkas belum dibuat).
--   * Baris HPP. HPP di layar masih dihitung dari data contoh global, bukan
--     dari state per kartu — belum ada yang bisa disimpan per kartu.
--   * Daftar temuan. Temuan DIHITUNG dari data kartu (lihat temuan.ts);
--     yang disimpan hanya id temuan yang sudah ditutup (temuan_tertutup).
--
-- Grant mengikuti fix-grants.sql: service_role (peran yang dipakai koneksi
-- backend) mendapat akses ke tabel baru ini.

CREATE TABLE IF NOT EXISTS public.fulfillment_cards (
  id text PRIMARY KEY,
  sumber text NOT NULL CHECK (sumber IN ('production', 'whitelabel')),
  stage text NOT NULL,
  workcode text NOT NULL UNIQUE,
  product_name text NOT NULL,
  brand text NOT NULL DEFAULT '',
  batch text NOT NULL DEFAULT '',
  kategori_vendor text NOT NULL DEFAULT '',
  nama_vendor text NOT NULL DEFAULT '',
  date_request text NOT NULL DEFAULT '',
  pic text NOT NULL DEFAULT '',
  inisial text NOT NULL DEFAULT '',
  dibuat_oleh text NOT NULL DEFAULT '',
  tanggal_dibuat text NOT NULL DEFAULT '',
  design_code text NOT NULL DEFAULT '',
  kategori text NOT NULL DEFAULT '',
  draft boolean NOT NULL DEFAULT false,
  ongkos_jahit_per_pcs numeric NULL,
  warna jsonb NOT NULL DEFAULT '[]'::jsonb,
  aksesori jsonb NOT NULL DEFAULT '[]'::jsonb,
  kain jsonb NOT NULL DEFAULT '[]'::jsonb,
  label_tersedia jsonb NOT NULL DEFAULT '{}'::jsonb,
  tahap_akhir jsonb NOT NULL DEFAULT '{}'::jsonb,
  cutting_pcs jsonb NOT NULL DEFAULT '{}'::jsonb,
  kedatangan jsonb NOT NULL DEFAULT '[]'::jsonb,
  riwayat_kembalikan jsonb NOT NULL DEFAULT '[]'::jsonb,
  disetujui_cutting boolean NOT NULL DEFAULT false,
  sudah_lewat jsonb NOT NULL DEFAULT '[]'::jsonb,
  temuan_tertutup jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fulfillment_cards_sumber_stage_idx
  ON public.fulfillment_cards (sumber, stage);

CREATE TABLE IF NOT EXISTS public.fulfillment_diskusi (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  card_id text NOT NULL REFERENCES public.fulfillment_cards (id) ON DELETE CASCADE,
  pesan_id text NOT NULL,
  tipe text NOT NULL CHECK (tipe IN ('pesan', 'breaker')),
  pengirim text NULL,
  teks text NOT NULL,
  waktu text NOT NULL,
  tanggal text NOT NULL,
  urut integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (card_id, pesan_id)
);

CREATE INDEX IF NOT EXISTS fulfillment_diskusi_card_urut_idx
  ON public.fulfillment_diskusi (card_id, urut);

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
