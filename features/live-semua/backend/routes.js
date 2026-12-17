// Live-semua — JSON API untuk sisa state yang dulu hanya hidup di browser:
// papan PO Material Fulfillment, berkas bukti (bytea), checklist Kunci
// Prepare, dan snapshot HPP. Mount: /api/live-semua (index.js).
//
// Pola mengikuti features/fulfillment/backend/routes.js: respons
// { ok: true, data } / { ok: false, error }, auth 401 JSON, mutasi CSRF.
//
// Keputusan yang mengikat di berkas ini:
//
//   * "Datang" adalah peristiwa stok, bukan centang tampilan. Mencentang
//     item (lewat PUT kartu utuh maupun POST arrive) membuat tepat satu
//     material_batches + satu stock_movements 'masuk' dan menaikkan
//     raw_materials.stok (+ varian bila ada), semua dalam satu transaksi
//     dengan baris kartu/item dikunci FOR UPDATE. Penanda tepat-sekali
//     adalah stock_batch_id di item: selama ia terisi, arrive berikutnya
//     idempotent dan item tidak boleh dihapus/uncheck/diedit (409) —
//     mengubahnya akan membuat stok/FIFO berbohong tentang batch yang
//     sudah terlanjur masuk dan mungkin sudah terpakai produksi.
//   * material_batches.source_id integer dan id kartu PO berupa teks,
//     jadi source_type='material_po' dengan source_id NULL; kaitan baliknya
//     adalah material_po_items.stock_batch_id (dan keterangan movement
//     menyebut card/item). Jangan mengisi source_id dengan id kartu yang
//     dipaksa angka — itu menabrak id PO lama.
//   * Tabel/kolom/index belum ada (DDL belum dijalankan pemilik, atau
//     dijalankan versi lama: 42P01/42703/42P10) dijawab 503
//     DDL_BELUM_JALAN di semua endpoint ini. TIDAK ada data contoh:
//     papan yang menampilkan kartu contoh seolah asli lebih berbahaya
//     daripada papan yang mengaku belum tersambung.
//   * Gate stage ditegakkan server, mengikuti gate UI existing
//     (data-po.ts STAGE_BOLEH_EDIT/DATANG + PopupPo bisaLanjut/
//     bisaSelesaikan): kartu baru lahir 'diajukan', transisi hanya tetap
//     atau maju satu tahap, field/item hanya boleh diedit di
//     diajukan/disetujui/dipesan (diterima hanya centang datang +
//     diskusi, selesai hanya diskusi), dokumen nota/bukti hanya berubah
//     di dipesan, arrive hanya di diterima, dan selesai hanya bila
//     semua item sudah arrived. Dokumen nota/bukti TIDAK wajib sebelum
//     selesai — UI tidak mensyaratkannya (bisaSelesaikan hanya membaca
//     kelengkapan datang), jadi server tidak mengarang syarat itu.
//     Syarat masuk disetujui/dipesan/diterima: vendor terisi + minimal
//     satu item, dan setiap item bermaterial dengan qty > 0.
//   * Berkas bukti disimpan sebagai bytea di Postgres (berkas_bukti.isi),
//     bukan disk/Storage — trade-off-nya ditulis di schema.sql.
//
// Skema: features/live-semua/sql/schema.sql (dijalankan pemilik di SQL Editor).
// createRouter({ db, requireAuth, validateToken }) adalah seam test:
// tests/smoke-live-semua-backend.mjs menyuntik mock db di sini.

const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const dbAsli = require('../../../db');
const { requireAuth: requireAuthAsli } = require('../../../middleware/apiAuth');
const { validateToken: validateTokenAsli } = require('../../../middleware/csrf');
const {
  fileUrl,
  mapFileMeta,
  fetchFiles,
  fetchHppSnapshots,
} = require('./queries');

const STAGE_PO = ['diajukan', 'disetujui', 'dipesan', 'diterima', 'selesai'];
// Cermin STAGE_BOLEH_EDIT / STAGE_BOLEH_DATANG di data-po.ts dan
// bolehUnggahFoto (hanya dipesan) di PopupPo.tsx.
const STAGE_BOLEH_EDIT = ['diajukan', 'disetujui', 'dipesan'];
const MAKS_BERKAS = 10 * 1024 * 1024;

// Whitelist store+jenis berkas PERSIS yang dipakai UI existing:
// fulfillment = empat store papan Production/White Label
// (liveSemuaApi StoreBukti) dengan jenis dari data-kanban.ts
// (JENIS_BUKTI_CUTTING/HPP/INVOICE_*/FLOW/UPLOAD/FINANCE_VALIDATE/RECEIVE);
// po = store 'po' dengan jenis fotoNota/buktiBayar/itemFoto
// (MaterialFulfillment unggahDokumen/unggahFotoItem). Di luar daftar ini
// berkas akan dibuang diam-diam oleh UI (kelompokkanBerkas) atau tidak
// pernah ditampilkan, jadi ditolak di pintu masuk.
const STORE_BERKAS = {
  fulfillment: {
    buktiCutting: ['laporan-potong', 'register-cutting'],
    buktiHpp: ['kalkulasi-hpp', 'kalkulasi-selling-price'],
    buktiTahap: [
      'invoiceLogistic', 'proofPaymentLogistic', 'invoiceProduct',
      'proofPaymentProduct', 'proofReimburse', 'proofUploadEcommerce',
      'uploadPos', 'bukti-mutasi-rekening',
    ],
    buktiReceive: ['bukti-terima', 'surat-jalan'],
  },
  po: {
    po: ['fotoNota', 'buktiBayar', 'itemFoto'],
  },
};
const KODE_DDL_BELUM_JALAN = new Set(['42P01', '42703', '42P10']);

class HttpError extends Error {
  constructor(status, pesan) {
    super(pesan);
    this.status = status;
  }
}

function gagal(res, e, konteks) {
  if (e instanceof HttpError) {
    return res.status(e.status).json({
      ok: false, error: e.message, ...(e.code ? { code: e.code } : {}),
    });
  }
  if (e && KODE_DDL_BELUM_JALAN.has(e.code)) {
    return res.status(503).json({
      ok: false,
      error: 'DDL live-semua belum dijalankan di database — jalankan ddl-live-semua-2026-12-17.sql di Supabase SQL Editor, lalu coba lagi.',
      code: 'DDL_BELUM_JALAN',
    });
  }
  if (e && e.code === '23503') {
    return res.status(400).json({ ok: false, error: 'Referensi tidak ditemukan (vendor/material/varian/berkas)' });
  }
  if (e && e.code === '23505') {
    return res.status(409).json({ ok: false, error: 'Data bentrok dengan baris yang sudah ada' });
  }
  console.error(`[live-semua] ${konteks} gagal:`, e);
  return res.status(500).json({ ok: false, error: 'Gagal memproses permintaan live-semua' });
}

// ------------------------------------------------------------- validasi umum
function teks(v, maks = 500) {
  return typeof v === 'string' ? v.slice(0, maks) : '';
}

function idPositif(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined; // undefined = tidak sah
}

function angka(v) {
  if (v === null || v === undefined || v === '') return NaN;
  return Number(v);
}

function samaJson(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Normalisasi satu pesan diskusi dari body; pesan_id wajib stabil. */
function normalisasiPesan(mentah, i) {
  const pesan = mentah || {};
  return {
    pesan_id: teks(pesan.pesan_id, 200).trim() || `m-${i}`,
    tipe: pesan.tipe === 'breaker' ? 'breaker' : 'pesan',
    pengirim: typeof pesan.pengirim === 'string' ? pesan.pengirim.slice(0, 200) : null,
    teks: teks(pesan.teks, 5000),
    waktu: teks(pesan.waktu, 50),
    tanggal: teks(pesan.tanggal, 50),
    urut: Number.isInteger(pesan.urut) ? pesan.urut : i,
  };
}

/**
 * Referensi berkas di PUT kartu PO harus milik kartu PO yang sama dan
 * jenisnya sesuai slotnya (foto item=itemFoto, nota=fotoNota,
 * bukti=buktiBayar, semuanya store 'po'). Tanpa ini kartu bisa menunjuk
 * berkas kartu lain / berkas fulfillment, dan cleanup orphan di bawah
 * bisa menghapus berkas yang bukan miliknya.
 */
async function validasiReferensiBerkas(tx, cardId, referensi) {
  const ids = [...new Set(referensi.map((r) => r.fileId).filter((v) => v != null))];
  if (ids.length === 0) return;
  const rows = (
    await tx.query(
      `SELECT id::int AS id, owner_type, owner_id, store, jenis
         FROM berkas_bukti WHERE id = ANY($1)`,
      [ids],
    )
  ).rows;
  const perId = new Map(rows.map((r) => [Number(r.id), r]));
  for (const r of referensi) {
    if (r.fileId == null) continue;
    const berkas = perId.get(r.fileId);
    if (!berkas) throw new HttpError(400, `Berkas ${r.label} (${r.fileId}) tidak ditemukan`);
    if (berkas.owner_type !== 'po' || berkas.owner_id !== cardId
      || berkas.store !== 'po' || berkas.jenis !== r.jenis) {
      throw new HttpError(
        400,
        `Berkas ${r.label} (${r.fileId}) bukan milik kartu PO ini atau jenisnya bukan ${r.jenis}`,
      );
    }
  }
}

/**
 * Hapus berkas yang SEBELUM PUT dirujuk kartu ini (item/foto nota/bukti
 * bayar) dan sesudah PUT tidak dirujuk lagi. Sengaja hanya id yang dulu
 * terujuk: berkas yang baru diunggah sesi lain dan belum sempat ditunjuk
 * pointer tidak boleh ikut terhapus oleh PUT yang tidak terkait.
 * Dipanggil di transaksi yang sama, SETELAH pointer baru tertulis,
 * supaya FK ON DELETE SET NULL tidak ikut mengosongkan pointer baru.
 */
async function bersihkanBerkasYatim(tx, cardId, idDuluTerujuk, idKiniTerujuk) {
  const yatim = [...idDuluTerujuk].filter((fileId) => !idKiniTerujuk.has(fileId));
  if (yatim.length === 0) return;
  await tx.query(
    `DELETE FROM berkas_bukti b
      WHERE b.owner_type = 'po' AND b.owner_id = $1 AND b.id = ANY($2)
        AND NOT EXISTS (
          SELECT 1 FROM material_po_cards c
           WHERE c.id = $1 AND (c.foto_nota_file_id = b.id OR c.bukti_bayar_file_id = b.id)
        )
        AND NOT EXISTS (
          SELECT 1 FROM material_po_items i
           WHERE i.card_id = $1 AND i.foto_file_id = b.id
        )`,
    [cardId, yatim],
  );
}

/** Pemilik berkas harus kartu yang benar-benar ada. */
async function pastikanOwnerBerkas(dbLike, ownerType, ownerId) {
  if (ownerType === 'po') {
    const kartu = (
      await dbLike.query('SELECT id FROM material_po_cards WHERE id = $1', [ownerId])
    ).rows[0];
    if (!kartu) throw new HttpError(404, 'Kartu PO pemilik berkas tidak ditemukan');
    return;
  }
  // fulfillment: tabelnya milik DDL fulfillment. Bila tabel itu belum ada,
  // owner tidak bisa dibuktikan ada -> tolak (jangan simpan berkas yatim).
  const ada = (
    await dbLike.query("SELECT to_regclass('public.fulfillment_cards') IS NOT NULL AS ada")
  ).rows[0];
  if (!ada?.ada) {
    const e = new HttpError(503, 'Tabel fulfillment_cards belum ada — berkas fulfillment belum bisa diunggah');
    e.code = 'DDL_BELUM_JALAN';
    throw e;
  }
  const kartu = (
    await dbLike.query('SELECT id FROM fulfillment_cards WHERE id = $1', [ownerId])
  ).rows[0];
  if (!kartu) throw new HttpError(404, 'Kartu fulfillment pemilik berkas tidak ditemukan');
}

// ------------------------------------------------------------- bentuk kartu
const KOLOM_KARTU =
  'id, stage, no_po, vendor_id, vendor, kategori, jenis, workcodes, tgl_po, ' +
  'pic, inisial, catatan, foto_nota_file_id::int AS foto_nota_file_id, ' +
  'bukti_bayar_file_id::int AS bukti_bayar_file_id, created_at, updated_at';
const KOLOM_ITEM =
  'id, card_id, material_id, material_variant_id, kode, nama, varian, satuan, ' +
  'qty::float8 AS qty, harga::float8 AS harga, foto_file_id::int AS foto_file_id, ' +
  'datang, arrived_at, stock_batch_id, urut';

function mapItem(row) {
  return {
    id: row.id,
    material_id: row.material_id ?? null,
    material_variant_id: row.material_variant_id ?? null,
    kode: row.kode ?? '',
    nama: row.nama ?? '',
    varian: row.varian ?? '',
    satuan: row.satuan ?? '',
    qty: Number(row.qty),
    harga: Number(row.harga),
    foto_file_id: row.foto_file_id ?? null,
    foto_url: fileUrl(row.foto_file_id),
    datang: row.datang === true,
    arrived_at: row.arrived_at ?? null,
    stock_batch_id: row.stock_batch_id ?? null,
  };
}

function mapKartu(row, items, diskusi) {
  return {
    id: row.id,
    stage: row.stage,
    no_po: row.no_po ?? '',
    vendor_id: row.vendor_id ?? null,
    vendor: row.vendor ?? '',
    kategori: row.kategori ?? '',
    jenis: row.jenis ?? '',
    workcodes: Array.isArray(row.workcodes) ? row.workcodes : [],
    tgl_po: row.tgl_po ?? '',
    pic: row.pic ?? '',
    inisial: row.inisial ?? '',
    catatan: row.catatan ?? '',
    items: items.map(mapItem),
    diskusi: diskusi.map((d) => ({
      pesan_id: d.pesan_id,
      tipe: d.tipe,
      pengirim: d.pengirim ?? null,
      teks: d.teks,
      waktu: d.waktu,
      tanggal: d.tanggal,
      urut: d.urut,
    })),
    foto_nota_file_id: row.foto_nota_file_id ?? null,
    foto_nota_url: fileUrl(row.foto_nota_file_id),
    bukti_bayar_file_id: row.bukti_bayar_file_id ?? null,
    bukti_bayar_url: fileUrl(row.bukti_bayar_file_id),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function bacaSemuaKartu(dbLike) {
  const kartu = await dbLike.query(
    `SELECT ${KOLOM_KARTU} FROM material_po_cards ORDER BY created_at ASC, id ASC`,
  );
  if (kartu.rows.length === 0) return [];
  const ids = kartu.rows.map((k) => k.id);
  const [items, diskusi] = await Promise.all([
    dbLike.query(
      `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = ANY($1) ORDER BY urut ASC, id ASC`,
      [ids],
    ),
    dbLike.query(
      `SELECT card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut
         FROM material_po_diskusi WHERE card_id = ANY($1) ORDER BY urut ASC, id ASC`,
      [ids],
    ),
  ]);
  const perKartu = (rows) => {
    const m = new Map();
    for (const r of rows) {
      if (!m.has(r.card_id)) m.set(r.card_id, []);
      m.get(r.card_id).push(r);
    }
    return m;
  };
  const itemPer = perKartu(items.rows);
  const diskusiPer = perKartu(diskusi.rows);
  return kartu.rows.map((k) => mapKartu(k, itemPer.get(k.id) ?? [], diskusiPer.get(k.id) ?? []));
}

async function bacaKartu(dbLike, id) {
  const kartu = await dbLike.query(
    `SELECT ${KOLOM_KARTU} FROM material_po_cards WHERE id = $1`,
    [id],
  );
  if (kartu.rows.length === 0) return null;
  const [items, diskusi] = await Promise.all([
    dbLike.query(
      `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = $1 ORDER BY urut ASC, id ASC`,
      [id],
    ),
    dbLike.query(
      `SELECT card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut
         FROM material_po_diskusi WHERE card_id = $1 ORDER BY urut ASC, id ASC`,
      [id],
    ),
  ]);
  return mapKartu(kartu.rows[0], items.rows, diskusi.rows);
}

// ------------------------------------------------------------- arrive / stok
/**
 * Jadikan satu item "datang": batch FIFO + movement + stok, tepat sekali.
 * Pemanggil wajib sudah mengunci baris item (FOR UPDATE) di transaksi yang
 * sama. Item yang stock_batch_id-nya sudah terisi dikembalikan apa adanya
 * (already_arrived) tanpa menyentuh stok lagi.
 */
async function arriveItem(tx, cardId, item, userId) {
  if (item.stock_batch_id != null) {
    return { item: mapItem(item), already_arrived: true };
  }
  const materialId = idPositif(item.material_id);
  if (!materialId) {
    throw new HttpError(400, 'Item yang datang wajib punya material_id yang valid');
  }
  const qty = angka(item.qty);
  const harga = angka(item.harga);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new HttpError(400, 'Qty item yang datang harus lebih dari 0');
  }
  if (!Number.isFinite(harga) || harga < 0) {
    throw new HttpError(400, 'Harga item yang datang tidak boleh negatif');
  }

  const material = (
    await tx.query('SELECT id, kode_bahan, nama, satuan, stok FROM raw_materials WHERE id = $1', [materialId])
  ).rows[0];
  if (!material) throw new HttpError(400, `Material ${materialId} tidak ditemukan`);

  let varian = null;
  const variantId = idPositif(item.material_variant_id);
  if (variantId === undefined) throw new HttpError(400, 'material_variant_id tidak sah');
  if (variantId) {
    varian = (
      await tx.query(
        'SELECT id, raw_material_id, nama_varian, satuan, stok FROM raw_material_variants WHERE id = $1',
        [variantId],
      )
    ).rows[0];
    if (!varian) throw new HttpError(400, `Varian material ${variantId} tidak ditemukan`);
    if (varian.raw_material_id !== materialId) {
      throw new HttpError(400, 'Varian bukan milik material item ini');
    }
  }

  // Satuan menentukan arti qty di stok: 3 yard dan 3 pcs adalah stok yang
  // berbeda. Satuan item harus sama dengan satuan varian (bila varian punya
  // satuan sendiri) atau material; kosong berarti ikut satuan master.
  const satuanMaster = (teks(varian?.satuan).trim() || teks(material.satuan).trim());
  const satuanItem = teks(item.satuan).trim();
  if (satuanItem && satuanMaster && satuanItem.toLowerCase() !== satuanMaster.toLowerCase()) {
    throw new HttpError(
      400,
      `Satuan item (${satuanItem}) beda dengan satuan material (${satuanMaster}) — stok tidak boleh masuk dengan satuan yang salah`,
    );
  }
  const satuanFinal = satuanMaster || satuanItem;

  const batch = await tx.query(
    `INSERT INTO material_batches
       (raw_material_id, source_type, source_id, qty_awal, qty_sisa, harga_satuan, tgl_masuk)
     VALUES ($1, 'material_po', NULL, $2, $2, $3, CURRENT_DATE::text)
     RETURNING id`,
    [materialId, qty, harga],
  );
  const batchId = batch.rows[0].id;

  await tx.query(
    `INSERT INTO stock_movements
       (raw_material_id, movement_type, qty, batch_id, ref_type, ref_id, tgl, keterangan, created_by)
     VALUES ($1, 'masuk', $2, $3, 'material_po', NULL, CURRENT_DATE::text, $4, $5)`,
    [materialId, qty, batchId, `PO board ${cardId} item ${item.id}`, idPositif(userId)],
  );
  await tx.query('UPDATE raw_materials SET stok = stok + $1 WHERE id = $2', [qty, materialId]);
  if (varian) {
    await tx.query('UPDATE raw_material_variants SET stok = stok + $1 WHERE id = $2', [qty, variantId]);
  }
  const diperbarui = await tx.query(
    `UPDATE material_po_items SET datang = true, arrived_at = NOW(), stock_batch_id = $1, satuan = $2
      WHERE card_id = $3 AND id = $4 AND stock_batch_id IS NULL
      RETURNING ${KOLOM_ITEM}`,
    [batchId, satuanFinal, cardId, item.id],
  );
  if (diperbarui.rows.length === 0) {
    // Baris berubah di bawah kunci — batalkan seluruh transaksi supaya
    // batch/movement/stok di atas ikut mundur, bukan dobel.
    throw new HttpError(409, 'Item sudah ditandai datang oleh permintaan lain');
  }
  return { item: mapItem(diperbarui.rows[0]), already_arrived: false };
}

// ------------------------------------------------------------- berkas
const JENIS_BERKAS = {
  'image/jpeg': { ekstensi: ['jpg', 'jpeg'], magic: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  'image/png': {
    ekstensi: ['png'],
    magic: (b) => b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v),
  },
  'image/webp': {
    ekstensi: ['webp'],
    magic: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  },
  'application/pdf': { ekstensi: ['pdf'], magic: (b) => b.length >= 5 && b.toString('ascii', 0, 5) === '%PDF-' },
};

/** Ekstensi, mime, dan magic bytes harus sepakat; satu saja beda = tolak. */
function validasiBerkas(file) {
  if (!file || !file.buffer || file.buffer.length === 0) return 'Berkas belum dipilih';
  const jenis = JENIS_BERKAS[file.mimetype];
  if (!jenis) return 'Tipe berkas harus jpeg, png, webp, atau pdf';
  const nama = String(file.originalname || '');
  const ekstensi = nama.includes('.') ? nama.split('.').pop().toLowerCase() : '';
  if (!jenis.ekstensi.includes(ekstensi)) {
    return `Ekstensi berkas (.${ekstensi || '?'}) tidak cocok dengan tipe ${file.mimetype}`;
  }
  if (!jenis.magic(file.buffer)) {
    return 'Isi berkas tidak cocok dengan tipe yang diklaim';
  }
  return null;
}

// ------------------------------------------------------------- snapshot HPP
function stringifyStabil(nilai) {
  if (nilai === null || typeof nilai !== 'object') return JSON.stringify(nilai);
  if (Array.isArray(nilai)) return `[${nilai.map(stringifyStabil).join(',')}]`;
  const kunci = Object.keys(nilai).sort();
  return `{${kunci.map((k) => `${JSON.stringify(k)}:${stringifyStabil(nilai[k])}`).join(',')}}`;
}

function fingerprintSnapshot({ card_id, sumber, workcode, design_code, batch, pcs, hpp, harga_jual, detail }) {
  // Semua field identitas ikut: snapshot batch/sumber/workcode berbeda
  // dengan angka sama adalah snapshot berbeda, bukan duplikat.
  const bahan = stringifyStabil({
    card_id, sumber: sumber ?? '', workcode: workcode ?? '',
    design_code: design_code ?? '', batch: batch ?? '',
    pcs, hpp, harga_jual, detail: detail ?? {},
  });
  return crypto.createHash('sha256').update(bahan).digest('hex');
}

// ------------------------------------------------------------- router
function createRouter({ db = dbAsli, requireAuth = requireAuthAsli, validateToken = validateTokenAsli } = {}) {
  const router = express.Router();
  const mutasi = [requireAuth, validateToken];

  // ---- papan PO ----
  router.get('/po-cards', requireAuth, async (req, res) => {
    try {
      return res.json({ ok: true, data: await bacaSemuaKartu(db) });
    } catch (e) {
      return gagal(res, e, 'GET /po-cards');
    }
  });

  router.put('/po-cards/:id', ...mutasi, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const body = req.body || {};
    try {
      if (!id) throw new HttpError(400, 'Id kartu wajib diisi');
      const stage = teks(body.stage).trim();
      if (!STAGE_PO.includes(stage)) {
        throw new HttpError(400, `Stage harus salah satu: ${STAGE_PO.join(', ')}`);
      }
      const itemsMasuk = body.items === undefined ? [] : body.items;
      if (!Array.isArray(itemsMasuk)) throw new HttpError(400, 'items harus array');
      const gantiDiskusi = body.diskusi !== undefined;
      if (gantiDiskusi && !Array.isArray(body.diskusi)) {
        throw new HttpError(400, 'diskusi harus array');
      }
      const vendorId = idPositif(body.vendor_id);
      if (vendorId === undefined) throw new HttpError(400, 'vendor_id tidak sah');
      const fotoNotaId = idPositif(body.foto_nota_file_id);
      const buktiBayarId = idPositif(body.bukti_bayar_file_id);
      if (fotoNotaId === undefined || buktiBayarId === undefined) {
        throw new HttpError(400, 'foto_nota_file_id/bukti_bayar_file_id tidak sah');
      }
      const workcodes = Array.isArray(body.workcodes)
        ? body.workcodes.map((w) => teks(w, 200)).filter(Boolean)
        : [];

      // Normalisasi + validasi item sebelum transaksi dibuka.
      const items = [];
      const idTerlihat = new Set();
      for (let i = 0; i < itemsMasuk.length; i++) {
        const mentah = itemsMasuk[i] || {};
        const itemId = String(mentah.id ?? '').trim();
        if (!itemId) throw new HttpError(400, 'Setiap item wajib punya id yang stabil');
        if (idTerlihat.has(itemId)) throw new HttpError(400, `Id item dobel: ${itemId}`);
        idTerlihat.add(itemId);
        const qty = angka(mentah.qty ?? 0);
        const harga = angka(mentah.harga ?? 0);
        // Item selalu material: baris kosong (belum dipilih materialnya /
        // qty 0) ditolak, bukan disimpan sebagai baris hantu. DDL menegakkan
        // hal yang sama (material_id NOT NULL, qty > 0).
        if (!Number.isFinite(qty) || qty <= 0) throw new HttpError(400, `Qty item ${itemId} harus lebih dari 0`);
        if (!Number.isFinite(harga) || harga < 0) throw new HttpError(400, `Harga item ${itemId} tidak sah`);
        const materialId = idPositif(mentah.material_id);
        const variantId = idPositif(mentah.material_variant_id);
        const fotoId = idPositif(mentah.foto_file_id);
        if (materialId === undefined || variantId === undefined || fotoId === undefined) {
          throw new HttpError(400, `Referensi item ${itemId} tidak sah`);
        }
        if (!materialId) {
          throw new HttpError(400, `Item ${itemId} wajib punya material_id — baris kosong tidak bisa disimpan`);
        }
        items.push({
          id: itemId,
          material_id: materialId,
          material_variant_id: variantId,
          kode: teks(mentah.kode, 200),
          nama: teks(mentah.nama, 300),
          varian: teks(mentah.varian, 300),
          satuan: teks(mentah.satuan, 50),
          qty,
          harga,
          foto_file_id: fotoId,
          datang: mentah.datang === true,
          urut: i,
        });
      }

      const kartu = await db.transaction(async (tx) => {
        // Advisory lock per id kartu SEBELUM membaca apa pun: FOR UPDATE
        // saja tidak mengunci kartu yang belum ada, jadi dua PUT create
        // berbarengan bisa sama-sama melihat "belum ada" lalu yang kedua
        // menimpa yang pertama (termasuk melewati pemeriksaan arrived).
        // Kunci transaksi ini membuat create-vs-update serial per kartu.
        await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`material_po_cards:${id}`]);
        const kartuLama = (
          await tx.query(`SELECT ${KOLOM_KARTU} FROM material_po_cards WHERE id = $1 FOR UPDATE`, [id])
        ).rows[0] ?? null;
        const lama = (
          await tx.query(
            `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = $1 FOR UPDATE`,
            [id],
          )
        ).rows;
        const lamaPerId = new Map(lama.map((r) => [r.id, r]));
        const masukPerId = new Map(items.map((r) => [r.id, r]));

        let vendor = teks(body.vendor, 300);
        if (vendorId) {
          const v = (await tx.query('SELECT id, nama FROM vendors WHERE id = $1', [vendorId])).rows[0];
          if (!v) throw new HttpError(400, `Vendor ${vendorId} tidak ditemukan`);
          if (!vendor) vendor = v.nama;
        }
        // Material (dan variannya) harus benar-benar ada, bukan hanya
        // angka positif — FK saja memberi error generik, dan varian milik
        // material lain baru ketahuan saat arrive kalau tidak dicek di sini.
        for (const item of items) {
          const m = (
            await tx.query('SELECT id FROM raw_materials WHERE id = $1', [item.material_id])
          ).rows[0];
          if (!m) throw new HttpError(400, `Material ${item.material_id} tidak ditemukan`);
          if (item.material_variant_id) {
            const v = (
              await tx.query(
                'SELECT id, raw_material_id FROM raw_material_variants WHERE id = $1',
                [item.material_variant_id],
              )
            ).rows[0];
            if (!v) throw new HttpError(400, `Varian material ${item.material_variant_id} tidak ditemukan`);
            if (v.raw_material_id !== item.material_id) {
              throw new HttpError(400, 'Varian bukan milik material item ini');
            }
          }
        }
        await validasiReferensiBerkas(tx, id, [
          { fileId: fotoNotaId, jenis: 'fotoNota', label: 'foto nota' },
          { fileId: buktiBayarId, jenis: 'buktiBayar', label: 'bukti bayar' },
          ...items.map((item) => ({ fileId: item.foto_file_id, jenis: 'itemFoto', label: `foto item ${item.id}` })),
        ]);

        // ---- gate stage (cermin UI, lihat catatan di kepala berkas) ----
        const fieldBaru = {
          no_po: teks(body.no_po, 200), vendor_id: vendorId, vendor,
          kategori: teks(body.kategori, 100), jenis: teks(body.jenis, 100),
          workcodes, tgl_po: teks(body.tgl_po, 50), pic: teks(body.pic, 200),
          inisial: teks(body.inisial, 50), catatan: teks(body.catatan, 2000),
        };
        const sudahArrived = (row) => row && (row.datang === true || row.stock_batch_id != null);
        if (!kartuLama) {
          if (stage !== 'diajukan') {
            throw new HttpError(409, 'Kartu PO baru harus lahir di stage diajukan');
          }
          if (items.some((item) => item.datang)) {
            throw new HttpError(409, 'Item hanya bisa ditandai datang di stage diterima');
          }
        } else {
          const selisih = STAGE_PO.indexOf(stage) - STAGE_PO.indexOf(kartuLama.stage);
          if (selisih !== 0 && selisih !== 1) {
            throw new HttpError(
              409,
              `Stage hanya boleh tetap atau maju satu tahap (${kartuLama.stage} -> ${stage} ditolak)`,
            );
          }
          if (!STAGE_BOLEH_EDIT.includes(kartuLama.stage)) {
            // diterima/selesai: field + item beku. Yang masih boleh:
            // diskusi, centang datang (diterima), dan maju ke selesai.
            const fieldBerubah = Object.entries(fieldBaru).some(([k, v]) => !samaJson(v, kartuLama[k] ?? (k === 'vendor_id' ? null : k === 'workcodes' ? [] : '')));
            const itemBerubah = lama.length !== items.length || items.some((item) => {
              const sebelum = lamaPerId.get(item.id);
              return !sebelum
                || (sebelum.material_id ?? null) !== item.material_id
                || (sebelum.material_variant_id ?? null) !== item.material_variant_id
                || teks(sebelum.kode) !== item.kode || teks(sebelum.nama) !== item.nama
                || teks(sebelum.varian) !== item.varian || teks(sebelum.satuan) !== item.satuan
                || Number(sebelum.qty) !== item.qty || Number(sebelum.harga) !== item.harga
                || (sebelum.foto_file_id ?? null) !== item.foto_file_id
                || Number(sebelum.urut ?? 0) !== item.urut;
            });
            if (fieldBerubah || itemBerubah) {
              throw new HttpError(
                409,
                `Kartu di stage ${kartuLama.stage} sudah tidak bisa diedit field/item-nya (hanya diskusi${kartuLama.stage === 'diterima' ? ' dan tanda datang' : ''})`,
              );
            }
          }
          // Dokumen nota/bukti hanya berubah saat kartu di dipesan
          // (bolehUnggahFoto UI); di stage lain pointer harus tetap.
          if (kartuLama.stage !== 'dipesan'
            && ((kartuLama.foto_nota_file_id ?? null) !== fotoNotaId
              || (kartuLama.bukti_bayar_file_id ?? null) !== buktiBayarId)) {
            throw new HttpError(409, 'Foto nota/bukti bayar hanya bisa diubah di stage dipesan');
          }
          // Arrive baru lewat PUT hanya di diterima (tetap di diterima);
          // pindah ke selesai tidak boleh sekalian mencentang item.
          const adaArriveBaru = items.some(
            (item) => item.datang && !sudahArrived(lamaPerId.get(item.id)),
          );
          if (adaArriveBaru && !(kartuLama.stage === 'diterima' && stage === 'diterima')) {
            throw new HttpError(409, 'Item hanya bisa ditandai datang di stage diterima');
          }
        }
        if (['disetujui', 'dipesan', 'diterima'].includes(stage)) {
          if (!vendorId && !vendor.trim()) {
            throw new HttpError(400, `Stage ${stage} wajib punya vendor`);
          }
          if (items.length === 0) {
            throw new HttpError(400, `Stage ${stage} wajib punya minimal satu item material`);
          }
        }
        if (stage === 'selesai') {
          const lengkap = items.length > 0
            && items.every((item) => sudahArrived(lamaPerId.get(item.id)));
          if (!lengkap) {
            throw new HttpError(409, 'Kartu hanya bisa selesai bila semua item sudah datang');
          }
        }

        for (const sebelum of lama) {
          const sudahDatang = sebelum.datang === true || sebelum.stock_batch_id != null;
          if (!sudahDatang) continue;
          const sesudah = masukPerId.get(sebelum.id);
          if (!sesudah) {
            throw new HttpError(409, `Item ${sebelum.id} sudah datang dan tidak bisa dihapus`);
          }
          if (!sesudah.datang) {
            throw new HttpError(409, `Item ${sebelum.id} sudah datang dan tidak bisa di-uncheck`);
          }
          const berubah =
            (sebelum.material_id ?? null) !== sesudah.material_id ||
            (sebelum.material_variant_id ?? null) !== sesudah.material_variant_id ||
            Number(sebelum.qty) !== sesudah.qty ||
            Number(sebelum.harga) !== sesudah.harga ||
            teks(sebelum.satuan).trim().toLowerCase() !== sesudah.satuan.trim().toLowerCase();
          if (berubah) {
            throw new HttpError(
              409,
              `Item ${sebelum.id} sudah datang; material/varian/qty/harga/satuan tidak bisa diubah karena batch FIFO-nya sudah masuk stok`,
            );
          }
        }

        await tx.query(
          `INSERT INTO material_po_cards
             (id, stage, no_po, vendor_id, vendor, kategori, jenis, workcodes,
              tgl_po, pic, inisial, catatan, foto_nota_file_id, bukti_bayar_file_id, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14, NOW())
           ON CONFLICT (id) DO UPDATE SET
             stage = EXCLUDED.stage, no_po = EXCLUDED.no_po,
             vendor_id = EXCLUDED.vendor_id, vendor = EXCLUDED.vendor,
             kategori = EXCLUDED.kategori, jenis = EXCLUDED.jenis,
             workcodes = EXCLUDED.workcodes, tgl_po = EXCLUDED.tgl_po,
             pic = EXCLUDED.pic, inisial = EXCLUDED.inisial,
             catatan = EXCLUDED.catatan,
             foto_nota_file_id = EXCLUDED.foto_nota_file_id,
             bukti_bayar_file_id = EXCLUDED.bukti_bayar_file_id,
             updated_at = NOW()`,
          [
            id, stage, teks(body.no_po, 200), vendorId, vendor,
            teks(body.kategori, 100), teks(body.jenis, 100),
            JSON.stringify(workcodes), teks(body.tgl_po, 50),
            teks(body.pic, 200), teks(body.inisial, 50), teks(body.catatan, 2000),
            fotoNotaId, buktiBayarId,
          ],
        );

        // Item yang dibuang dari kartu (yang arrived sudah ditolak di atas).
        for (const sebelum of lama) {
          if (!masukPerId.has(sebelum.id)) {
            await tx.query(
              'DELETE FROM material_po_items WHERE card_id = $1 AND id = $2',
              [id, sebelum.id],
            );
          }
        }
        for (const item of items) {
          // datang/arrived_at/stock_batch_id SENGAJA tidak ditulis di sini:
          // ketiganya milik peristiwa arrive, bukan milik simpan kartu.
          // Item baru lahir datang=false; item lama mempertahankan
          // keadaannya; yang dicentang diproses arriveItem di bawah.
          await tx.query(
            `INSERT INTO material_po_items
               (id, card_id, material_id, material_variant_id, kode, nama, varian,
                satuan, qty, harga, foto_file_id, urut, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
             ON CONFLICT (card_id, id) DO UPDATE SET
               material_id = EXCLUDED.material_id,
               material_variant_id = EXCLUDED.material_variant_id,
               kode = EXCLUDED.kode, nama = EXCLUDED.nama,
               varian = EXCLUDED.varian, satuan = EXCLUDED.satuan,
               qty = EXCLUDED.qty, harga = EXCLUDED.harga,
               foto_file_id = EXCLUDED.foto_file_id, urut = EXCLUDED.urut,
               updated_at = NOW()`,
            [
              item.id, id, item.material_id, item.material_variant_id, item.kode,
              item.nama, item.varian, item.satuan, item.qty, item.harga,
              item.foto_file_id, item.urut,
            ],
          );
        }
        for (const item of items) {
          if (!item.datang) continue;
          const baris = (
            await tx.query(
              `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = $1 AND id = $2 FOR UPDATE`,
              [id, item.id],
            )
          ).rows[0];
          await arriveItem(tx, id, baris, req.user?.id);
        }

        if (gantiDiskusi) {
          // Merge by pesan_id, BUKAN replace: body yang basi (sesi lain
          // baru saja mengirim pesan) tidak boleh menghapus pesan server
          // yang tidak ada di body. Pesan lama dipertahankan apa adanya,
          // pesan baru ditambah di belakang dengan urut sesudah yang
          // terbesar — urutan stabil, tidak ada yang bergeser.
          const tersimpan = (
            await tx.query(
              `SELECT pesan_id, urut FROM material_po_diskusi
                WHERE card_id = $1 ORDER BY urut ASC, id ASC FOR UPDATE`,
              [id],
            )
          ).rows;
          const idTersimpan = new Set(tersimpan.map((r) => r.pesan_id));
          let urutBerikut = tersimpan.reduce((maks, r) => Math.max(maks, Number(r.urut) || 0), -1) + 1;
          const terlihat = new Set();
          for (let i = 0; i < body.diskusi.length; i++) {
            const pesan = normalisasiPesan(body.diskusi[i], i);
            if (idTersimpan.has(pesan.pesan_id) || terlihat.has(pesan.pesan_id)) continue;
            terlihat.add(pesan.pesan_id);
            await tx.query(
              `INSERT INTO material_po_diskusi
                 (card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               ON CONFLICT (card_id, pesan_id) DO NOTHING`,
              [
                id, pesan.pesan_id, pesan.tipe, pesan.pengirim, pesan.teks,
                pesan.waktu, pesan.tanggal,
                tersimpan.length === 0 ? pesan.urut : urutBerikut++,
              ],
            );
          }
        }

        // Berkas yang pointer-nya dilepas PUT ini (item dihapus / foto
        // diganti / dokumen dihapus) ikut dibuang; yang masih dirujuk
        // pointer lain di kartu yang sama dipertahankan.
        const duluTerujuk = new Set(
          [kartuLama?.foto_nota_file_id, kartuLama?.bukti_bayar_file_id,
            ...lama.map((i) => i.foto_file_id)]
            .filter((v) => v != null).map(Number),
        );
        const kiniTerujuk = new Set(
          [fotoNotaId, buktiBayarId, ...items.map((i) => i.foto_file_id)]
            .filter((v) => v != null).map(Number),
        );
        await bersihkanBerkasYatim(tx, id, duluTerujuk, kiniTerujuk);
        return bacaKartu(tx, id);
      });
      return res.json({ ok: true, data: kartu });
    } catch (e) {
      return gagal(res, e, 'PUT /po-cards/:id');
    }
  });

  router.post('/po-cards/:id/items/:itemId/arrive', ...mutasi, async (req, res) => {
    const id = String(req.params.id || '').trim();
    const itemId = String(req.params.itemId || '').trim();
    try {
      if (typeof req.body?.datang !== 'boolean') {
        throw new HttpError(400, 'Body wajib { datang: true|false }');
      }
      const hasil = await db.transaction(async (tx) => {
        await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`material_po_cards:${id}`]);
        const kartu = (
          await tx.query(`SELECT ${KOLOM_KARTU} FROM material_po_cards WHERE id = $1 FOR UPDATE`, [id])
        ).rows[0];
        if (!kartu) throw new HttpError(404, 'Kartu PO tidak ditemukan');
        // Centang Datang hanya hidup di diterima (STAGE_BOLEH_DATANG UI).
        // Uncheck item yang sudah arrived tetap 409 di bawah, stage apa pun.
        if (req.body.datang === true && kartu.stage !== 'diterima') {
          throw new HttpError(409, 'Item hanya bisa ditandai datang di stage diterima');
        }
        const item = (
          await tx.query(
            `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = $1 AND id = $2 FOR UPDATE`,
            [id, itemId],
          )
        ).rows[0];
        if (!item) throw new HttpError(404, 'Item PO tidak ditemukan');
        const sudahDatang = item.datang === true || item.stock_batch_id != null;
        if (req.body.datang === false) {
          if (sudahDatang) {
            throw new HttpError(409, 'Item sudah datang dan tidak bisa di-uncheck');
          }
          return { item: mapItem(item), already_arrived: false };
        }
        return arriveItem(tx, id, item, req.user?.id);
      });
      return res.json({
        ok: true,
        data: { card_id: id, ...hasil.item, already_arrived: hasil.already_arrived },
      });
    } catch (e) {
      return gagal(res, e, 'POST arrive');
    }
  });

  router.delete('/po-cards/:id', ...mutasi, async (req, res) => {
    const id = String(req.params.id || '').trim();
    try {
      await db.transaction(async (tx) => {
        await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`material_po_cards:${id}`]);
        const kartu = (
          await tx.query(`SELECT ${KOLOM_KARTU} FROM material_po_cards WHERE id = $1 FOR UPDATE`, [id])
        ).rows[0];
        if (!kartu) throw new HttpError(404, 'Kartu PO tidak ditemukan');
        const items = (
          await tx.query(
            `SELECT ${KOLOM_ITEM} FROM material_po_items WHERE card_id = $1 FOR UPDATE`,
            [id],
          )
        ).rows;
        if (items.some((i) => i.datang === true || i.stock_batch_id != null)) {
          throw new HttpError(409, 'Kartu punya item yang sudah datang; kartu tidak bisa dihapus');
        }
        // Berkas milik kartu ikut dibuang supaya tidak jadi yatim; item dan
        // diskusi terhapus lewat ON DELETE CASCADE.
        await tx.query("DELETE FROM berkas_bukti WHERE owner_type = 'po' AND owner_id = $1", [id]);
        await tx.query('DELETE FROM material_po_cards WHERE id = $1', [id]);
      });
      return res.json({ ok: true, data: { id } });
    } catch (e) {
      return gagal(res, e, 'DELETE /po-cards/:id');
    }
  });

  // ---- berkas bukti ----
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAKS_BERKAS, files: 1 },
  });
  const tanganiErrorUpload = (err, req, res, next) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ ok: false, error: 'Berkas lebih dari 10MB' });
    }
    return res.status(400).json({ ok: false, error: `Unggahan ditolak: ${err.message}` });
  };

  // Auth + CSRF SEBELUM multer (pola purchase-order foto): permintaan
  // anonim/tanpa token ditolak sebelum isi berkas sempat dibaca ke memori.
  // Token CSRF dikirim lewat header x-csrf-token karena body-nya multipart.
  router.post('/files', ...mutasi, upload.single('file'), tanganiErrorUpload, async (req, res) => {
    try {
      const ownerType = teks(req.body?.owner_type).trim();
      const ownerId = teks(req.body?.owner_id, 200).trim();
      const store = teks(req.body?.store, 100).trim();
      const jenis = teks(req.body?.jenis, 100).trim();
      const kedatanganId = teks(req.body?.kedatangan_id, 200).trim() || null;
      if (ownerType !== 'fulfillment' && ownerType !== 'po') {
        throw new HttpError(400, 'owner_type harus fulfillment atau po');
      }
      if (!ownerId) throw new HttpError(400, 'owner_id wajib diisi');
      const jenisSah = STORE_BERKAS[ownerType][store];
      if (!jenisSah) {
        throw new HttpError(
          400,
          `store harus salah satu: ${Object.keys(STORE_BERKAS[ownerType]).join(', ')}`,
        );
      }
      if (!jenisSah.includes(jenis)) {
        throw new HttpError(400, `jenis untuk store ${store} harus salah satu: ${jenisSah.join(', ')}`);
      }
      const salah = validasiBerkas(req.file);
      if (salah) throw new HttpError(400, salah);

      const data = await db.transaction(async (tx) => {
        // Kunci yang sama dengan PUT/DELETE kartu PO: unggahan tidak boleh
        // menyelinap di antara cek owner dan hapus kartu (berkas yatim).
        if (ownerType === 'po') {
          await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`material_po_cards:${ownerId}`]);
        }
        await pastikanOwnerBerkas(tx, ownerType, ownerId);
        const r = await tx.query(
          `INSERT INTO berkas_bukti
             (owner_type, owner_id, store, jenis, kedatangan_id, nama, mime, ukuran, isi)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id::int AS id, owner_type, owner_id, store, jenis,
                     kedatangan_id, nama, mime, ukuran, created_at`,
          [
            ownerType, ownerId, store, jenis, kedatanganId,
            teks(req.file.originalname, 300) || 'berkas',
            req.file.mimetype, req.file.buffer.length, req.file.buffer,
          ],
        );
        return mapFileMeta(r.rows[0]);
      });
      return res.status(201).json({ ok: true, data });
    } catch (e) {
      return gagal(res, e, 'POST /files');
    }
  });

  router.get('/files', requireAuth, async (req, res) => {
    try {
      const ownerType = teks(req.query.owner_type).trim();
      const ownerId = teks(req.query.owner_id, 200).trim();
      if (ownerType !== 'fulfillment' && ownerType !== 'po') {
        throw new HttpError(400, 'owner_type harus fulfillment atau po');
      }
      if (!ownerId) throw new HttpError(400, 'owner_id wajib diisi');
      return res.json({ ok: true, data: await fetchFiles(db, { ownerType, ownerId }) });
    } catch (e) {
      return gagal(res, e, 'GET /files');
    }
  });

  router.get('/files/:id/content', requireAuth, async (req, res) => {
    try {
      const fileId = idPositif(req.params.id);
      if (!fileId) throw new HttpError(404, 'Berkas tidak ditemukan');
      const row = (
        await db.query(
          'SELECT id::int AS id, nama, mime, ukuran, isi FROM berkas_bukti WHERE id = $1',
          [fileId],
        )
      ).rows[0];
      if (!row) throw new HttpError(404, 'Berkas tidak ditemukan');
      const isi = Buffer.isBuffer(row.isi) ? row.isi : Buffer.from(row.isi);
      // Nama berkas dari unggahan tidak dipercaya: buang karakter yang bisa
      // memecah header, dan nosniff supaya browser tidak menebak tipe lain
      // dari yang sudah divalidasi saat unggah.
      const namaAman = String(row.nama || 'berkas').replace(/["\r\n\\]/g, '_');
      res.set('Content-Type', row.mime);
      res.set('Content-Length', String(isi.length));
      res.set('Content-Disposition', `inline; filename="${namaAman}"; filename*=UTF-8''${encodeURIComponent(namaAman)}`);
      res.set('X-Content-Type-Options', 'nosniff');
      res.set('Cache-Control', 'private, max-age=3600');
      return res.send(isi);
    } catch (e) {
      return gagal(res, e, 'GET /files/:id/content');
    }
  });

  router.delete('/files/:id', ...mutasi, async (req, res) => {
    try {
      const fileId = idPositif(req.params.id);
      if (!fileId) throw new HttpError(404, 'Berkas tidak ditemukan');
      const r = await db.query(
        'DELETE FROM berkas_bukti WHERE id = $1 RETURNING id::int AS id',
        [fileId],
      );
      if (r.rows.length === 0) throw new HttpError(404, 'Berkas tidak ditemukan');
      return res.json({ ok: true, data: { id: fileId } });
    } catch (e) {
      return gagal(res, e, 'DELETE /files/:id');
    }
  });

  // ---- checklist Kunci Prepare ----
  router.get('/kunci', requireAuth, async (req, res) => {
    try {
      const r = await db.query('SELECT card_id, kunci FROM fulfillment_kunci ORDER BY card_id ASC');
      const data = {};
      for (const row of r.rows) data[row.card_id] = Array.isArray(row.kunci) ? row.kunci : [];
      return res.json({ ok: true, data });
    } catch (e) {
      return gagal(res, e, 'GET /kunci');
    }
  });

  router.put('/kunci/:cardId', ...mutasi, async (req, res) => {
    const cardId = String(req.params.cardId || '').trim();
    try {
      if (!cardId) throw new HttpError(400, 'cardId wajib diisi');
      if (!Array.isArray(req.body?.kunci)) throw new HttpError(400, 'Body wajib { kunci: [...] }');
      const kunci = [];
      for (const k of req.body.kunci) {
        if (typeof k !== 'string' && typeof k !== 'number') {
          throw new HttpError(400, 'Isi kunci harus string');
        }
        const nilai = String(k).trim();
        if (nilai && !kunci.includes(nilai)) kunci.push(nilai);
      }
      await db.transaction(async (tx) => {
        // Kartu fulfillment hanya bisa dicek bila tabelnya ada; di database
        // yang DDL fulfillment-nya belum jalan, kunci tetap disimpan
        // (card_id teks, tanpa FK) supaya checklist tidak hilang.
        const ada = (
          await tx.query("SELECT to_regclass('public.fulfillment_cards') IS NOT NULL AS ada")
        ).rows[0];
        if (ada?.ada) {
          const kartu = (
            await tx.query('SELECT id FROM fulfillment_cards WHERE id = $1', [cardId])
          ).rows[0];
          if (!kartu) throw new HttpError(404, 'Kartu fulfillment tidak ditemukan');
        }
        await tx.query(
          `INSERT INTO fulfillment_kunci (card_id, kunci, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (card_id) DO UPDATE SET kunci = EXCLUDED.kunci, updated_at = NOW()`,
          [cardId, JSON.stringify(kunci)],
        );
      });
      return res.json({ ok: true, data: { card_id: cardId, kunci } });
    } catch (e) {
      return gagal(res, e, 'PUT /kunci/:cardId');
    }
  });

  // Tambah/hapus SATU kunci secara atomic + idempotent. PUT replace di
  // atas rawan race: dua sesi yang mencentang baris berbeda dari salinan
  // basi yang sama akan saling menimpa. Di sini perubahan satu kunci
  // dihitung di dalam satu statement jsonb, jadi centang sesi lain tidak
  // hilang; mengulang permintaan yang sama tidak mengubah apa pun.
  router.post('/kunci/:cardId', ...mutasi, async (req, res) => {
    const cardId = String(req.params.cardId || '').trim();
    try {
      if (!cardId) throw new HttpError(400, 'cardId wajib diisi');
      const mentah = req.body?.kunci;
      if (typeof mentah !== 'string' && typeof mentah !== 'number') {
        throw new HttpError(400, 'Body wajib { kunci, terkunci: boolean }');
      }
      const satuKunci = String(mentah).trim();
      if (!satuKunci) throw new HttpError(400, 'kunci tidak boleh kosong');
      if (typeof req.body?.terkunci !== 'boolean') {
        throw new HttpError(400, 'Body wajib { kunci, terkunci: boolean }');
      }
      const terkunci = req.body.terkunci;
      const kunci = await db.transaction(async (tx) => {
        const ada = (
          await tx.query("SELECT to_regclass('public.fulfillment_cards') IS NOT NULL AS ada")
        ).rows[0];
        if (ada?.ada) {
          const kartu = (
            await tx.query('SELECT id FROM fulfillment_cards WHERE id = $1', [cardId])
          ).rows[0];
          if (!kartu) throw new HttpError(404, 'Kartu fulfillment tidak ditemukan');
        }
        const r = await tx.query(
          `INSERT INTO fulfillment_kunci /*live-semua:kunci-toggle*/ (card_id, kunci, updated_at)
           VALUES ($1, CASE WHEN $3 THEN jsonb_build_array($2::text) ELSE '[]'::jsonb END, NOW())
           ON CONFLICT (card_id) DO UPDATE SET
             kunci = CASE
               WHEN $3 THEN CASE
                 WHEN fulfillment_kunci.kunci @> jsonb_build_array($2::text)
                   THEN fulfillment_kunci.kunci
                 ELSE fulfillment_kunci.kunci || jsonb_build_array($2::text)
               END
               ELSE COALESCE(
                 (SELECT jsonb_agg(e ORDER BY ord)
                    FROM jsonb_array_elements(fulfillment_kunci.kunci)
                      WITH ORDINALITY AS t(e, ord)
                   WHERE e <> to_jsonb($2::text)),
                 '[]'::jsonb)
             END,
             updated_at = NOW()
           RETURNING kunci`,
          [cardId, satuKunci, terkunci],
        );
        return Array.isArray(r.rows[0]?.kunci) ? r.rows[0].kunci : [];
      });
      return res.json({ ok: true, data: { card_id: cardId, kunci } });
    } catch (e) {
      return gagal(res, e, 'POST /kunci/:cardId');
    }
  });

  // ---- snapshot HPP ----
  router.get('/hpp-snapshots', requireAuth, async (req, res) => {
    try {
      return res.json({ ok: true, data: await fetchHppSnapshots(db) });
    } catch (e) {
      return gagal(res, e, 'GET /hpp-snapshots');
    }
  });

  router.post('/hpp-snapshots', ...mutasi, async (req, res) => {
    try {
      if (!Array.isArray(req.body?.snapshots)) {
        throw new HttpError(400, 'Body wajib { snapshots: [...] }');
      }
      const snapshots = req.body.snapshots.map((mentah, i) => {
        const s = mentah || {};
        const cardId = teks(s.card_id, 200).trim();
        const pcs = angka(s.pcs);
        const hpp = angka(s.hpp);
        const hargaJual = angka(s.harga_jual);
        if (!cardId) throw new HttpError(400, `snapshots[${i}].card_id wajib diisi`);
        if (!Number.isFinite(pcs) || pcs <= 0) throw new HttpError(400, `snapshots[${i}].pcs harus lebih dari 0`);
        if (!Number.isFinite(hpp) || hpp < 0) throw new HttpError(400, `snapshots[${i}].hpp tidak sah`);
        if (!Number.isFinite(hargaJual) || hargaJual < 0) throw new HttpError(400, `snapshots[${i}].harga_jual tidak sah`);
        const detail = s.detail === undefined ? {} : s.detail;
        if (detail === null || typeof detail !== 'object') {
          throw new HttpError(400, `snapshots[${i}].detail harus objek/array`);
        }
        const bersih = {
          card_id: cardId,
          sumber: teks(s.sumber, 100),
          workcode: teks(s.workcode, 200),
          design_code: teks(s.design_code, 200),
          batch: teks(s.batch, 100),
          pcs,
          hpp,
          harga_jual: hargaJual,
          detail,
        };
        return { ...bersih, fingerprint: fingerprintSnapshot(bersih) };
      });

      const hasil = await db.transaction(async (tx) => {
        let inserted = 0;
        const rincian = [];
        for (const s of snapshots) {
          const r = await tx.query(
            `INSERT INTO hpp_snapshots
               (fingerprint, card_id, sumber, workcode, design_code, batch, pcs, hpp, harga_jual, detail)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
             ON CONFLICT (fingerprint) DO NOTHING
             RETURNING id::int AS id`,
            [
              s.fingerprint, s.card_id, s.sumber, s.workcode, s.design_code,
              s.batch, s.pcs, s.hpp, s.harga_jual, JSON.stringify(s.detail),
            ],
          );
          const baru = r.rows.length > 0;
          if (baru) inserted++;
          rincian.push({ card_id: s.card_id, fingerprint: s.fingerprint, inserted: baru });
        }
        return { inserted, existing: snapshots.length - inserted, snapshots: rincian };
      });
      return res.json({ ok: true, data: hasil });
    } catch (e) {
      return gagal(res, e, 'POST /hpp-snapshots');
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.validasiBerkas = validasiBerkas;
router.fingerprintSnapshot = fingerprintSnapshot;
router.STAGE_PO = STAGE_PO;
router.STORE_BERKAS = STORE_BERKAS;

module.exports = router;
