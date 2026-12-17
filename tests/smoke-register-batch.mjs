// Smoke test GET /products/register: batch query, bukan N+1.
//
// Router asli dimuat dengan db mock lewat require cache. Mock menghitung
// query dan mengembalikan baris batch seperti Postgres (sudah terurut oleh
// ORDER BY di SQL); test membuktikan jumlah query tetap 5 untuk 3 produk,
// parameter ANY berisi semua id, dan grouping/urutan output sama seperti
// bentuk lama (produk id DESC, varian id, marketplace platform, foto
// primary menang, BOM per produk).
//
// Jalankan: node --test tests/smoke-register-batch.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const state = { products: [], queries: [] };

const rowsUntuk = (sql) => {
  const q = sql.replace(/\s+/g, ' ');
  if (q.includes('FROM products ORDER BY id DESC')) return state.products;
  if (q.includes('FROM product_variants') && q.includes('ANY')) {
    return [
      { id: 11, product_id: 1, warna: 'Black', size: 'M', sku: 'A-BLK-M', stok: '2', warna_kode: 'BLK', hpp_saat_ini: '100' },
      { id: 12, product_id: 1, warna: 'Black', size: 'L', sku: 'A-BLK-L', stok: 3, warna_kode: 'BLK', hpp_saat_ini: 100 },
      { id: 21, product_id: 2, warna: 'White', size: 'M', sku: 'B-WHT-M', stok: 0, warna_kode: 'WHT', hpp_saat_ini: 0 },
    ];
  }
  if (q.includes('FROM product_marketplaces') && q.includes('ANY')) {
    return [
      { product_id: 1, platform: 'shopify', terdaftar: 1, foto_bukti: 'a.jpg' },
      { product_id: 1, platform: 'shopee', terdaftar: 0, foto_bukti: null },
      { product_id: 2, platform: 'tiktok', terdaftar: true, foto_bukti: 'b.jpg' },
    ];
  }
  if (q.includes('FROM product_photos') && q.includes('ANY')) {
    // Urutan SQL: product_id, is_primary DESC, id DESC — baris pertama menang.
    return [
      { product_id: 1, file_path: 'primary.jpg' },
      { product_id: 1, file_path: 'lama.jpg' },
      { product_id: 3, file_path: 'c.jpg' },
    ];
  }
  if (q.includes('FROM product_bom') && q.includes('ANY')) {
    return [
      { id: 31, product_id: 1, variant_id: 11, raw_material_id: 7, qty_per_pcs: '1.25', no_need: false, jenis: 'roll', nama: 'Kain', tipe: 'kain', satuan: 'm', warna: 'Black', warna_kode: 'BLK', size: 'M' },
      { id: 32, product_id: 1, variant_id: 12, raw_material_id: null, qty_per_pcs: 0, no_need: true, jenis: 'label', nama: null, tipe: null, satuan: null, warna: 'Black', warna_kode: 'BLK', size: 'L' },
      { id: 33, product_id: 2, variant_id: 21, raw_material_id: 8, qty_per_pcs: 1, no_need: false, jenis: 'label', nama: 'Label', tipe: 'aksesoris', satuan: 'pcs', warna: 'White', warna_kode: 'WHT', size: 'M' },
    ];
  }
  throw new Error(`query tak dikenal mock: ${q}`);
};

const mockDb = {
  async query(sql, params = []) {
    state.queries.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    const rows = rowsUntuk(sql);
    return { rows, rowCount: rows.length };
  },
};

function pasangMock(relPath, exports) {
  const resolved = require.resolve(path.join(root, relPath));
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports };
}

pasangMock('db.js', mockDb);
pasangMock('middleware/csrf.js', { validateToken: (req, res, next) => next() });
pasangMock('middleware/apiAuth.js', { requireAuth: (req, res, next) => next() });
pasangMock('middleware/parseId.js', { parseId: (v) => (/^\d+$/.test(String(v)) ? Number(v) : null) });
pasangMock('services/photoUpload.js', {
  buatUploadFoto: () => ({ single: () => (req, res, next) => next() }),
  tanganiErrorUpload: (req, res, next) => next(),
  hapusBerkas: async () => {},
});

const express = require('express');
const app = express();
app.use(express.json());
app.use('/api/register-produk', require('../features/register-produk/backend/routes'));

let server;
before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const ambil = async () => {
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api/register-produk/products/register`);
  return { status: r.status, body: await r.json() };
};

test('3 produk = 5 query batch, output terkelompok dan terurut seperti lama', async () => {
  state.products = [
    { id: 3, nama_produk: 'C', kategori: '', tipe_produksi: 'sendiri', design_code: 'C-1', brand: 'LIVOU', harga_jual_default: '300', created_at: '2026-01-03' },
    { id: 2, nama_produk: 'B', kategori: 'Top', tipe_produksi: 'sendiri', design_code: 'B-1', brand: 'CASSCA', harga_jual_default: 200, created_at: '2026-01-02' },
    { id: 1, nama_produk: 'A', kategori: 'Top', tipe_produksi: 'sendiri', design_code: 'A-1', brand: 'CASSCA', harga_jual_default: 100, created_at: '2026-01-01' },
  ];
  state.queries = [];

  const { status, body } = await ambil();
  assert.equal(status, 200);
  assert.equal(state.queries.length, 5, `query: ${state.queries.map((q) => q.sql).join(' | ')}`);
  for (const q of state.queries.slice(1)) {
    assert.deepEqual(q.params, [[3, 2, 1]]);
    assert.match(q.sql, /ANY\(\$1::integer\[\]\)/);
  }
  assert.deepEqual(body.data.map((p) => p.id), [3, 2, 1]);
  const [c, b, a] = body.data;
  assert.equal(c.foto_path, 'c.jpg');
  assert.deepEqual(c.varian, []);
  assert.deepEqual(c.marketplaces, []);
  assert.deepEqual(c.bom, []);
  assert.deepEqual(b.varian.map((v) => v.id), [21]);
  assert.deepEqual(b.marketplaces, [{ platform: 'tiktok', terdaftar: true, foto_bukti: 'b.jpg' }]);
  assert.equal(b.bom[0].qty_per_pcs, 1);
  assert.equal(a.foto_path, 'primary.jpg');
  assert.deepEqual(a.varian.map((v) => [v.id, v.stok, v.hpp_saat_ini]), [[11, 2, 100], [12, 3, 100]]);
  assert.deepEqual(a.marketplaces.map((m) => [m.platform, m.terdaftar]), [['shopify', true], ['shopee', false]]);
  assert.deepEqual(a.bom.map((x) => [x.id, x.qty_per_pcs, x.no_need]), [[31, 1.25, false], [32, 0, true]]);
  assert.equal(a.harga, 100);
  assert.equal(c.harga, 300);
});

test('tanpa produk = 1 query, array kosong', async () => {
  state.products = [];
  state.queries = [];
  const { status, body } = await ambil();
  assert.equal(status, 200);
  assert.deepEqual(body, { ok: true, data: [] });
  assert.equal(state.queries.length, 1);
});
