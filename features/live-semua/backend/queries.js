// Live-semua — query baca bersama untuk router live-semua dan Master Data.
//
// Dipisah dari routes.js supaya GET /api/master-data memakai definisi yang
// sama persis (bentuk file/snapshot/transaksi PO board) tanpa menyalin SQL.
// Semua fungsi menerima dbLike ({ query }) supaya bisa diuji dengan mock.
//
// Skema: features/live-semua/sql/schema.sql — dijalankan pemilik di Supabase
// SQL Editor. Selama tabelnya belum ada (atau versi lama: kolom/index
// belum ada), query di sini melempar 42P01/42703/42P10; pemanggil yang
// memutuskan itu 503 (endpoint live-semua) atau array kosong
// + ddlBelumJalan (master-data lama tetap 200).

const FILE_COLUMNS =
  'id::int AS id, owner_type, owner_id, store, jenis, kedatangan_id, nama, mime, ukuran, created_at';

const SNAPSHOT_COLUMNS =
  'id::int AS id, fingerprint, card_id, sumber, workcode, design_code, batch, ' +
  'pcs::float8 AS pcs, hpp::float8 AS hpp, harga_jual::float8 AS harga_jual, detail, created_at';

function fileUrl(id) {
  return id == null ? null : `/api/live-semua/files/${id}/content`;
}

function mapFileMeta(row) {
  return {
    id: row.id,
    owner_type: row.owner_type,
    owner_id: row.owner_id,
    store: row.store,
    jenis: row.jenis,
    kedatangan_id: row.kedatangan_id ?? null,
    nama: row.nama,
    mime: row.mime,
    ukuran: Number(row.ukuran),
    url: fileUrl(row.id),
    created_at: row.created_at,
  };
}

function mapSnapshot(row) {
  return {
    id: row.id,
    fingerprint: row.fingerprint,
    card_id: row.card_id,
    sumber: row.sumber,
    workcode: row.workcode,
    design_code: row.design_code,
    batch: row.batch,
    pcs: Number(row.pcs),
    hpp: Number(row.hpp),
    harga_jual: Number(row.harga_jual),
    detail: row.detail ?? {},
    created_at: row.created_at,
  };
}

/** Metadata berkas (tanpa isi). Filter owner bila keduanya diberikan. */
async function fetchFiles(dbLike, { ownerType, ownerId } = {}) {
  const terfilter = ownerType !== undefined && ownerId !== undefined;
  const r = terfilter
    ? await dbLike.query(
        `SELECT ${FILE_COLUMNS} FROM berkas_bukti
          WHERE owner_type = $1 AND owner_id = $2
          ORDER BY created_at ASC, id ASC`,
        [ownerType, ownerId],
      )
    : await dbLike.query(
        `SELECT ${FILE_COLUMNS} FROM berkas_bukti ORDER BY created_at ASC, id ASC`,
      );
  return r.rows.map(mapFileMeta);
}

async function fetchHppSnapshots(dbLike) {
  const r = await dbLike.query(
    `SELECT ${SNAPSHOT_COLUMNS} FROM hpp_snapshots ORDER BY created_at ASC, id ASC`,
  );
  return r.rows.map(mapSnapshot);
}

/**
 * Item papan PO sebagai transaksi Material untuk Master Data.
 *
 * `source` + `id` stabil ('po-board:<card_id>:<item_id>') adalah kunci
 * dedupe di mapper frontend terhadap transaksi purchase_order_items lama —
 * dua sumber itu tidak punya id bersama, jadi tanpa penanda sumber baris
 * board bisa tertukar dengan baris PO lama yang id angkanya kebetulan sama.
 * Alias supplier/variasi/unit/harga_per_unit/tanggal mengikuti bentuk
 * `transactions` lama supaya mapper yang sama bisa membaca keduanya.
 */
async function fetchPoTransactions(dbLike) {
  const r = await dbLike.query(`
    SELECT /*live-semua:po-transactions*/
           i.card_id, i.id AS item_id, c.stage, c.no_po, c.vendor_id, c.vendor,
           c.kategori, c.jenis, c.workcodes, c.tgl_po, c.pic,
           i.material_id, i.material_variant_id,
           COALESCE(NULLIF(i.kode, ''), rm.kode_bahan, '') AS kode,
           COALESCE(NULLIF(i.nama, ''), rm.nama, '') AS nama,
           i.varian, i.satuan, i.qty::float8 AS qty, i.harga::float8 AS harga,
           i.datang, i.arrived_at, i.stock_batch_id,
           i.foto_file_id::int AS foto_file_id,
           c.foto_nota_file_id::int AS foto_nota_file_id,
           c.bukti_bayar_file_id::int AS bukti_bayar_file_id,
           fn.nama AS foto_nota_nama, fb.nama AS bukti_bayar_nama
      FROM material_po_items i
      JOIN material_po_cards c ON c.id = i.card_id
      LEFT JOIN raw_materials rm ON rm.id = i.material_id
      LEFT JOIN berkas_bukti fn ON fn.id = c.foto_nota_file_id
      LEFT JOIN berkas_bukti fb ON fb.id = c.bukti_bayar_file_id
     ORDER BY c.tgl_po DESC, i.card_id, i.urut, i.id
  `);
  return r.rows.map((row) => ({
    source: 'po-board',
    id: `po-board:${row.card_id}:${row.item_id}`,
    card_id: row.card_id,
    item_id: row.item_id,
    stage: row.stage,
    no_po: row.no_po,
    vendor_id: row.vendor_id ?? null,
    vendor: row.vendor,
    supplier: row.vendor,
    kategori: row.kategori,
    jenis: row.jenis,
    workcodes: row.workcodes ?? [],
    tgl_po: row.tgl_po,
    tanggal: row.tgl_po,
    pic: row.pic,
    material_id: row.material_id ?? null,
    material_variant_id: row.material_variant_id ?? null,
    kode: row.kode,
    workcode: row.kode,
    nama: row.nama,
    varian: row.varian,
    variasi: row.varian,
    satuan: row.satuan,
    unit: row.satuan,
    qty: Number(row.qty),
    harga: Number(row.harga),
    harga_per_unit: Number(row.harga),
    datang: row.datang === true,
    arrived_at: row.arrived_at ?? null,
    stock_batch_id: row.stock_batch_id ?? null,
    foto_file_id: row.foto_file_id ?? null,
    foto_url: fileUrl(row.foto_file_id),
    foto_nota_file_id: row.foto_nota_file_id ?? null,
    foto_nota_url: fileUrl(row.foto_nota_file_id),
    foto_nota_nama: row.foto_nota_nama ?? null,
    bukti_bayar_file_id: row.bukti_bayar_file_id ?? null,
    bukti_bayar_url: fileUrl(row.bukti_bayar_file_id),
    bukti_bayar_nama: row.bukti_bayar_nama ?? null,
  }));
}

/**
 * Blok live-semua untuk GET /api/master-data. Tabel/kolom/index belum ada
 * (42P01/42703/42P10 — DDL belum jalan atau masih versi lama) bukan
 * kegagalan master-data: jawab array kosong + ddlBelumJalan supaya halaman
 * lama tetap 200 dan frontend tahu kenapa blok barunya kosong. Error lain
 * diteruskan — menyembunyikannya akan membuat data hilang diam-diam.
 */
async function fetchLiveSemuaForMasterData(dbLike) {
  try {
    const [poTransactions, files, hppSnapshots] = await Promise.all([
      fetchPoTransactions(dbLike),
      fetchFiles(dbLike),
      fetchHppSnapshots(dbLike),
    ]);
    return { poTransactions, files, hppSnapshots, ddlBelumJalan: false };
  } catch (e) {
    if (e && ['42P01', '42703', '42P10'].includes(e.code)) {
      return { poTransactions: [], files: [], hppSnapshots: [], ddlBelumJalan: true };
    }
    throw e;
  }
}

module.exports = {
  FILE_COLUMNS,
  SNAPSHOT_COLUMNS,
  fileUrl,
  mapFileMeta,
  mapSnapshot,
  fetchFiles,
  fetchHppSnapshots,
  fetchPoTransactions,
  fetchLiveSemuaForMasterData,
};
