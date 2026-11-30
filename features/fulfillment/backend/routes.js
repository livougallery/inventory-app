// Production Fulfillment — JSON API untuk React SPA papan
// /modul/production-fulfillment (PROGRESS > Production Fulfillment).
//
// Pola mengikuti features/register-produk/backend/routes.js:
//   - respons { ok: true, data } / { ok: false, error }
//   - auth 401 JSON lewat requireAuth (bukan redirect)
//   - mutasi dilindungi validateToken CSRF
//
// Bentuk simpanan mengikuti bentuk layar: satu kartu disimpan sebagai satu
// baris utuh (kepala kartu jadi kolom, isi bersarang jadi JSONB), diskusi
// jadi baris sendiri. Pemetaan baris <-> KartuPdff hidup di frontend
// (lib/fulfillmentApi.ts); backend ini tidak tahu field di dalam JSONB.
//
// Endpoint:
//   GET  /api/fulfillment/cards?sumber=production|whitelabel — daftar kartu + diskusi
//   POST /api/fulfillment/cards                              — buat kartu baru
//   PUT  /api/fulfillment/cards/:id                         — simpan kartu utuh (upsert;
//                                                              diskusi diganti hanya bila
//                                                              body membawa array diskusi)
//
// Skema: features/fulfillment/sql/schema.sql (dijalankan pemilik di SQL Editor).
// Seed: features/fulfillment/sql/seed.sql (dari kartu contoh, id dipertahankan).

const express = require('express');
const db = require('../../../db');
const { requireAuth } = require('../../../middleware/apiAuth');
const { validateToken } = require('../../../middleware/csrf');

const router = express.Router();

const KOLOM_KARTU = [
  'id',
  'sumber',
  'stage',
  'workcode',
  'product_name',
  'brand',
  'batch',
  'kategori_vendor',
  'nama_vendor',
  'date_request',
  'pic',
  'inisial',
  'dibuat_oleh',
  'tanggal_dibuat',
  'design_code',
  'kategori',
  'draft',
  'ongkos_jahit_per_pcs',
  'warna',
  'aksesori',
  'kain',
  'label_tersedia',
  'tahap_akhir',
  'cutting_pcs',
  'kedatangan',
  'riwayat_kembalikan',
  'disetujui_cutting',
  'sudah_lewat',
  'temuan_tertutup',
  'created_at',
  'updated_at',
].join(', ');

const KOLOM_JSONB = [
  'warna',
  'aksesori',
  'kain',
  'label_tersedia',
  'tahap_akhir',
  'cutting_pcs',
  'kedatangan',
  'riwayat_kembalikan',
  'sudah_lewat',
  'temuan_tertutup',
];

/** Nilai default bentuk layar untuk kolom JSONB yang tidak dibawa body. */
function jsonbDefault(kolom) {
  return kolom === 'label_tersedia' ||
    kolom === 'tahap_akhir' ||
    kolom === 'cutting_pcs'
    ? {}
    : [];
}

/** Ambil isi body untuk satu kartu; undefined = kolom tidak dibawa. */
function bacaKartu(body) {
  const kartu = {
    id: typeof body.id === 'string' ? body.id.trim() : '',
    sumber: body.sumber,
    stage: typeof body.stage === 'string' ? body.stage.trim() : '',
    workcode: typeof body.workcode === 'string' ? body.workcode.trim() : '',
    product_name: typeof body.product_name === 'string' ? body.product_name : '',
    brand: typeof body.brand === 'string' ? body.brand : '',
    batch: typeof body.batch === 'string' ? body.batch : '',
    kategori_vendor:
      typeof body.kategori_vendor === 'string' ? body.kategori_vendor : '',
    nama_vendor: typeof body.nama_vendor === 'string' ? body.nama_vendor : '',
    date_request: typeof body.date_request === 'string' ? body.date_request : '',
    pic: typeof body.pic === 'string' ? body.pic : '',
    inisial: typeof body.inisial === 'string' ? body.inisial : '',
    dibuat_oleh: typeof body.dibuat_oleh === 'string' ? body.dibuat_oleh : '',
    tanggal_dibuat:
      typeof body.tanggal_dibuat === 'string' ? body.tanggal_dibuat : '',
    design_code: typeof body.design_code === 'string' ? body.design_code : '',
    kategori: typeof body.kategori === 'string' ? body.kategori : '',
    draft: body.draft === true,
    ongkos_jahit_per_pcs:
      typeof body.ongkos_jahit_per_pcs === 'number'
        ? body.ongkos_jahit_per_pcs
        : null,
    disetujui_cutting: body.disetujui_cutting === true,
  };
  for (const kolom of KOLOM_JSONB) {
    kartu[kolom] =
      body[kolom] === undefined ? jsonbDefault(kolom) : body[kolom];
  }
  return kartu;
}

function kartuValid(kartu) {
  return (
    kartu.id.length > 0 &&
    (kartu.sumber === 'production' || kartu.sumber === 'whitelabel') &&
    kartu.stage.length > 0 &&
    kartu.workcode.length > 0 &&
    kartu.product_name.trim().length > 0
  );
}

/** Sisipkan baris diskusi untuk satu kartu di dalam transaksi. */
async function simpanDiskusi(tx, cardId, diskusi) {
  for (let i = 0; i < diskusi.length; i++) {
    const pesan = diskusi[i] || {};
    await tx.query(
      `INSERT INTO fulfillment_diskusi
        (card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (card_id, pesan_id) DO UPDATE SET
         tipe = EXCLUDED.tipe,
         pengirim = EXCLUDED.pengirim,
         teks = EXCLUDED.teks,
         waktu = EXCLUDED.waktu,
         tanggal = EXCLUDED.tanggal,
         urut = EXCLUDED.urut`,
      [
        cardId,
        typeof pesan.pesan_id === 'string' && pesan.pesan_id
          ? pesan.pesan_id
          : `m-${i}`,
        pesan.tipe === 'breaker' ? 'breaker' : 'pesan',
        typeof pesan.pengirim === 'string' ? pesan.pengirim : null,
        typeof pesan.teks === 'string' ? pesan.teks : '',
        typeof pesan.waktu === 'string' ? pesan.waktu : '',
        typeof pesan.tanggal === 'string' ? pesan.tanggal : '',
        i,
      ],
    );
  }
}

router.get('/cards', requireAuth, async (req, res) => {
  const sumber = req.query.sumber;
  if (sumber !== 'production' && sumber !== 'whitelabel') {
    return res
      .status(400)
      .json({ ok: false, error: 'Parameter sumber wajib: production atau whitelabel' });
  }
  try {
    const kartu = await db.query(
      `SELECT ${KOLOM_KARTU} FROM fulfillment_cards WHERE sumber = $1 ORDER BY created_at ASC, id ASC`,
      [sumber],
    );
    const diskusi =
      kartu.rows.length === 0
        ? { rows: [] }
        : await db.query(
            `SELECT card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut
               FROM fulfillment_diskusi
              WHERE card_id = ANY($1)
              ORDER BY urut ASC, id ASC`,
            [kartu.rows.map((k) => k.id)],
          );
    const perKartu = new Map();
    for (const baris of diskusi.rows) {
      if (!perKartu.has(baris.card_id)) perKartu.set(baris.card_id, []);
      perKartu.get(baris.card_id).push(baris);
    }
    return res.json({
      ok: true,
      data: kartu.rows.map((k) => ({
        ...k,
        diskusi: perKartu.get(k.id) || [],
      })),
    });
  } catch (e) {
    // Tabel belum dibuat (SQL belum dijalankan) dibaca sebagai "belum ada
    // data", bukan 500: papan tetap tampil dengan data contohnya.
    if (e && e.code === '42P01') {
      return res.json({ ok: true, data: [], tabelBelumAda: true });
    }
    console.error('[fulfillment] GET /cards gagal:', e);
    return res.status(500).json({ ok: false, error: 'Gagal memuat kartu' });
  }
});

router.post('/cards', requireAuth, validateToken, async (req, res) => {
  const kartu = bacaKartu(req.body || {});
  if (!kartuValid(kartu)) {
    return res
      .status(400)
      .json({ ok: false, error: 'Id, sumber, stage, workcode, dan nama produk wajib diisi' });
  }
  const diskusi = Array.isArray(req.body.diskusi) ? req.body.diskusi : [];
  try {
    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO fulfillment_cards
          (id, sumber, stage, workcode, product_name, brand, batch,
           kategori_vendor, nama_vendor, date_request, pic, inisial,
           dibuat_oleh, tanggal_dibuat, design_code, kategori, draft,
           ongkos_jahit_per_pcs, warna, aksesori, kain, label_tersedia,
           tahap_akhir, cutting_pcs, kedatangan, riwayat_kembalikan,
           disetujui_cutting, sudah_lewat, temuan_tertutup, updated_at)
         VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
           $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, NOW())`,
        [
          kartu.id,
          kartu.sumber,
          kartu.stage,
          kartu.workcode,
          kartu.product_name,
          kartu.brand,
          kartu.batch,
          kartu.kategori_vendor,
          kartu.nama_vendor,
          kartu.date_request,
          kartu.pic,
          kartu.inisial,
          kartu.dibuat_oleh,
          kartu.tanggal_dibuat,
          kartu.design_code,
          kartu.kategori,
          kartu.draft,
          kartu.ongkos_jahit_per_pcs,
          JSON.stringify(kartu.warna),
          JSON.stringify(kartu.aksesori),
          JSON.stringify(kartu.kain),
          JSON.stringify(kartu.label_tersedia),
          JSON.stringify(kartu.tahap_akhir),
          JSON.stringify(kartu.cutting_pcs),
          JSON.stringify(kartu.kedatangan),
          JSON.stringify(kartu.riwayat_kembalikan),
          kartu.disetujui_cutting,
          JSON.stringify(kartu.sudah_lewat),
          JSON.stringify(kartu.temuan_tertutup),
        ],
      );
      await simpanDiskusi(tx, kartu.id, diskusi);
    });
    return res.status(201).json({ ok: true, data: { id: kartu.id } });
  } catch (e) {
    if (e && e.code === '23505') {
      return res
        .status(409)
        .json({ ok: false, error: 'Id atau workcode sudah dipakai kartu lain' });
    }
    console.error('[fulfillment] POST /cards gagal:', e);
    return res.status(500).json({ ok: false, error: 'Gagal menyimpan kartu' });
  }
});

router.put('/cards/:id', requireAuth, validateToken, async (req, res) => {
  const id = String(req.params.id || '').trim();
  const kartu = bacaKartu({ ...(req.body || {}), id });
  if (!id || !kartuValid(kartu)) {
    return res
      .status(400)
      .json({ ok: false, error: 'Id, sumber, stage, workcode, dan nama produk wajib diisi' });
  }
  const gantiDiskusi = Array.isArray(req.body.diskusi);
  const diskusi = gantiDiskusi ? req.body.diskusi : [];
  try {
    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO fulfillment_cards
          (id, sumber, stage, workcode, product_name, brand, batch,
           kategori_vendor, nama_vendor, date_request, pic, inisial,
           dibuat_oleh, tanggal_dibuat, design_code, kategori, draft,
           ongkos_jahit_per_pcs, warna, aksesori, kain, label_tersedia,
           tahap_akhir, cutting_pcs, kedatangan, riwayat_kembalikan,
           disetujui_cutting, sudah_lewat, temuan_tertutup, updated_at)
         VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
           $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, NOW())
         ON CONFLICT (id) DO UPDATE SET
           sumber = EXCLUDED.sumber,
           stage = EXCLUDED.stage,
           workcode = EXCLUDED.workcode,
           product_name = EXCLUDED.product_name,
           brand = EXCLUDED.brand,
           batch = EXCLUDED.batch,
           kategori_vendor = EXCLUDED.kategori_vendor,
           nama_vendor = EXCLUDED.nama_vendor,
           date_request = EXCLUDED.date_request,
           pic = EXCLUDED.pic,
           inisial = EXCLUDED.inisial,
           dibuat_oleh = EXCLUDED.dibuat_oleh,
           tanggal_dibuat = EXCLUDED.tanggal_dibuat,
           design_code = EXCLUDED.design_code,
           kategori = EXCLUDED.kategori,
           draft = EXCLUDED.draft,
           ongkos_jahit_per_pcs = EXCLUDED.ongkos_jahit_per_pcs,
           warna = EXCLUDED.warna,
           aksesori = EXCLUDED.aksesori,
           kain = EXCLUDED.kain,
           label_tersedia = EXCLUDED.label_tersedia,
           tahap_akhir = EXCLUDED.tahap_akhir,
           cutting_pcs = EXCLUDED.cutting_pcs,
           kedatangan = EXCLUDED.kedatangan,
           riwayat_kembalikan = EXCLUDED.riwayat_kembalikan,
           disetujui_cutting = EXCLUDED.disetujui_cutting,
           sudah_lewat = EXCLUDED.sudah_lewat,
           temuan_tertutup = EXCLUDED.temuan_tertutup,
           updated_at = NOW()`,
        [
          kartu.id,
          kartu.sumber,
          kartu.stage,
          kartu.workcode,
          kartu.product_name,
          kartu.brand,
          kartu.batch,
          kartu.kategori_vendor,
          kartu.nama_vendor,
          kartu.date_request,
          kartu.pic,
          kartu.inisial,
          kartu.dibuat_oleh,
          kartu.tanggal_dibuat,
          kartu.design_code,
          kartu.kategori,
          kartu.draft,
          kartu.ongkos_jahit_per_pcs,
          JSON.stringify(kartu.warna),
          JSON.stringify(kartu.aksesori),
          JSON.stringify(kartu.kain),
          JSON.stringify(kartu.label_tersedia),
          JSON.stringify(kartu.tahap_akhir),
          JSON.stringify(kartu.cutting_pcs),
          JSON.stringify(kartu.kedatangan),
          JSON.stringify(kartu.riwayat_kembalikan),
          kartu.disetujui_cutting,
          JSON.stringify(kartu.sudah_lewat),
          JSON.stringify(kartu.temuan_tertutup),
        ],
      );
      if (gantiDiskusi) {
        await tx.query('DELETE FROM fulfillment_diskusi WHERE card_id = $1', [
          kartu.id,
        ]);
        await simpanDiskusi(tx, kartu.id, diskusi);
      }
    });
    return res.json({ ok: true, data: { id: kartu.id } });
  } catch (e) {
    if (e && e.code === '23505') {
      return res
        .status(409)
        .json({ ok: false, error: 'Workcode sudah dipakai kartu lain' });
    }
    console.error('[fulfillment] PUT /cards gagal:', e);
    return res.status(500).json({ ok: false, error: 'Gagal menyimpan kartu' });
  }
});

module.exports = router;
