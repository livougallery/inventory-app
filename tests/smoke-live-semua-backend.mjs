// Smoke test backend live-semua (node:test, tanpa jest, tanpa DB live).
//
// Seam yang diuji adalah API HTTP-nya: router dibuat lewat createRouter()
// dengan db mock in-memory di bawah ini, jadi yang berjalan adalah kode
// route asli (validasi, transaksi, urutan middleware), hanya SQL-nya yang
// dijawab mock berdasarkan pola query. Sintaks SQL terhadap Postgres asli
// TIDAK terverifikasi di sini — itu baru terbukti setelah DDL dijalankan
// pemilik dan endpoint dipukul di live.
//
// Jalankan: node --test tests/smoke-live-semua-backend.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const express = require('express');
const { createRouter } = require('../features/live-semua/backend/routes');
const { fetchLiveSemuaForMasterData } = require('../features/live-semua/backend/queries');

// ---------------------------------------------------------------- mock db
function buatState() {
  return {
    cards: new Map(), // id -> row
    items: new Map(), // `${card_id}|${id}` -> row
    diskusi: [], // rows
    files: new Map(), // id -> row (isi: Buffer)
    kunci: new Map(), // card_id -> array
    snapshots: new Map(), // fingerprint -> row
    materials: new Map([
      [10, { id: 10, kode_bahan: 'KB-10', nama: 'Kain Uji', satuan: 'yard', stok: 5 }],
      [11, { id: 11, kode_bahan: 'KB-11', nama: 'Kancing Uji', satuan: 'pcs', stok: 100 }],
    ]),
    variants: new Map([
      [101, { id: 101, raw_material_id: 10, nama_varian: 'Black', satuan: 'yard', stok: 2 }],
      [102, { id: 102, raw_material_id: 11, nama_varian: 'Putih', satuan: 'pcs', stok: 50 }],
    ]),
    vendors: new Map([[7, { id: 7, nama: 'Vendor Uji' }]]),
    batches: [],
    movements: [],
    fulfillmentCards: new Set(['kartu-1']), // null = tabel fulfillment tidak ada
    ddlMissing: new Set(), // nama tabel yang "belum ada" -> ddlErrorCode
    ddlErrorCode: '42P01',
    seq: { file: 1, batch: 1, snapshot: 1, diskusi: 1 },
  };
}

function cloneState(s) {
  const c = structuredClone({
    ...s,
    cards: [...s.cards], items: [...s.items], files: [...s.files],
    kunci: [...s.kunci], snapshots: [...s.snapshots],
    materials: [...s.materials], variants: [...s.variants], vendors: [...s.vendors],
    fulfillmentCards: s.fulfillmentCards ? [...s.fulfillmentCards] : null,
    ddlMissing: [...s.ddlMissing],
  });
  c.cards = new Map(c.cards); c.items = new Map(c.items);
  c.files = new Map(c.files.map(([k, v]) => [k, { ...v, isi: Buffer.from(v.isi) }]));
  c.kunci = new Map(c.kunci); c.snapshots = new Map(c.snapshots);
  c.materials = new Map(c.materials); c.variants = new Map(c.variants);
  c.vendors = new Map(c.vendors);
  c.fulfillmentCards = c.fulfillmentCards ? new Set(c.fulfillmentCards) : null;
  c.ddlMissing = new Set(c.ddlMissing);
  return c;
}

const TABEL_BARU = [
  'material_po_cards', 'material_po_items', 'material_po_diskusi',
  'berkas_bukti', 'fulfillment_kunci', 'hpp_snapshots',
];

function buatDb(state) {
  const db = {
    state,
    async query(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();
      for (const t of TABEL_BARU) {
        if (state.ddlMissing.has(t) && new RegExp(`\\b${t}\\b`).test(q)) {
          const e = new Error(`relation "${t}" does not exist`);
          e.code = state.ddlErrorCode;
          throw e;
        }
      }
      const rows = (r) => ({ rows: r, rowCount: r.length });

      if (q.includes('pg_advisory_xact_lock')) return rows([]);

      // --- master-data: transaksi PO board (join) ---
      if (q.includes('live-semua:po-transactions')) {
        const out = [];
        for (const item of state.items.values()) {
          const card = state.cards.get(item.card_id);
          if (!card) continue;
          const mat = state.materials.get(item.material_id);
          out.push({
            card_id: card.id, item_id: item.id, stage: card.stage, no_po: card.no_po,
            vendor_id: card.vendor_id, vendor: card.vendor, kategori: card.kategori,
            jenis: card.jenis, workcodes: card.workcodes, tgl_po: card.tgl_po,
            pic: card.pic, material_id: item.material_id,
            material_variant_id: item.material_variant_id,
            kode: item.kode || mat?.kode_bahan || '', nama: item.nama || mat?.nama || '',
            varian: item.varian, satuan: item.satuan, qty: item.qty, harga: item.harga,
            datang: item.datang, arrived_at: item.arrived_at,
            stock_batch_id: item.stock_batch_id, foto_file_id: item.foto_file_id,
            foto_nota_file_id: card.foto_nota_file_id,
            bukti_bayar_file_id: card.bukti_bayar_file_id,
          });
        }
        return rows(out);
      }
      // --- po cards ---
      if (/^SELECT .* FROM material_po_cards WHERE id = \$1/.test(q)) {
        const c = state.cards.get(params[0]);
        return rows(c ? [{ ...c }] : []);
      }
      if (/^SELECT .* FROM material_po_cards/.test(q)) {
        return rows([...state.cards.values()].map((c) => ({ ...c })));
      }
      if (/^INSERT INTO material_po_cards/.test(q)) {
        const [id, stage, no_po, vendor_id, vendor, kategori, jenis, workcodes,
          tgl_po, pic, inisial, catatan, foto_nota_file_id, bukti_bayar_file_id] = params;
        const lama = state.cards.get(id);
        const row = {
          id, stage, no_po, vendor_id, vendor, kategori, jenis,
          workcodes: JSON.parse(workcodes), tgl_po, pic, inisial, catatan,
          foto_nota_file_id, bukti_bayar_file_id,
          created_at: lama?.created_at ?? '2026-12-17T00:00:00.000Z',
          updated_at: '2026-12-17T01:00:00.000Z',
        };
        state.cards.set(id, row);
        return rows([{ ...row }]);
      }
      if (/^DELETE FROM material_po_cards WHERE id = \$1/.test(q)) {
        const ada = state.cards.delete(params[0]);
        for (const [k, it] of state.items) if (it.card_id === params[0]) state.items.delete(k);
        state.diskusi = state.diskusi.filter((d) => d.card_id !== params[0]);
        return { rows: [], rowCount: ada ? 1 : 0 };
      }
      // --- po items ---
      if (/^SELECT .* FROM material_po_items WHERE card_id = ANY/.test(q)) {
        const ids = new Set(params[0]);
        return rows([...state.items.values()].filter((i) => ids.has(i.card_id)).map((i) => ({ ...i })));
      }
      if (/^SELECT .* FROM material_po_items WHERE card_id = \$1 AND id = \$2/.test(q)) {
        const it = state.items.get(`${params[0]}|${params[1]}`);
        return rows(it ? [{ ...it }] : []);
      }
      if (/^SELECT .* FROM material_po_items WHERE card_id = \$1/.test(q)) {
        return rows([...state.items.values()].filter((i) => i.card_id === params[0]).map((i) => ({ ...i })));
      }
      if (/^INSERT INTO material_po_items/.test(q)) {
        const [id, card_id, material_id, material_variant_id, kode, nama, varian,
          satuan, qty, harga, foto_file_id, urut] = params;
        const k = `${card_id}|${id}`;
        const lama = state.items.get(k);
        const row = {
          id, card_id, material_id, material_variant_id, kode, nama, varian, satuan,
          qty, harga, foto_file_id, urut,
          datang: lama?.datang ?? false,
          arrived_at: lama?.arrived_at ?? null,
          stock_batch_id: lama?.stock_batch_id ?? null,
        };
        state.items.set(k, row);
        return rows([{ ...row }]);
      }
      if (/^UPDATE material_po_items SET datang = true/.test(q)) {
        const [stock_batch_id, satuan, card_id, id] = params;
        const it = state.items.get(`${card_id}|${id}`);
        if (!it || it.stock_batch_id != null) return { rows: [], rowCount: 0 };
        it.datang = true; it.stock_batch_id = stock_batch_id; it.satuan = satuan;
        it.arrived_at = '2026-12-17T02:00:00.000Z';
        return rows([{ ...it }]);
      }
      if (/^DELETE FROM material_po_items WHERE card_id = \$1 AND id = \$2/.test(q)) {
        const ada = state.items.delete(`${params[0]}|${params[1]}`);
        return { rows: [], rowCount: ada ? 1 : 0 };
      }
      // --- diskusi ---
      if (/^SELECT .* FROM material_po_diskusi/.test(q)) {
        const ids = Array.isArray(params[0]) ? new Set(params[0]) : new Set([params[0]]);
        return rows(state.diskusi.filter((d) => ids.has(d.card_id)).map((d) => ({ ...d })));
      }
      if (/^DELETE FROM material_po_diskusi WHERE card_id = \$1/.test(q)) {
        const n = state.diskusi.length;
        state.diskusi = state.diskusi.filter((d) => d.card_id !== params[0]);
        return { rows: [], rowCount: n - state.diskusi.length };
      }
      if (/^INSERT INTO material_po_diskusi/.test(q)) {
        const [card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut] = params;
        // ON CONFLICT (card_id, pesan_id) DO NOTHING
        if (state.diskusi.some((d) => d.card_id === card_id && d.pesan_id === pesan_id)) {
          return { rows: [], rowCount: 0 };
        }
        state.diskusi.push({ id: state.seq.diskusi++, card_id, pesan_id, tipe, pengirim, teks, waktu, tanggal, urut });
        return { rows: [], rowCount: 1 };
      }
      // --- master material/vendor ---
      if (/^SELECT .* FROM raw_materials WHERE id = \$1/.test(q)) {
        const m = state.materials.get(params[0]);
        return rows(m ? [{ ...m }] : []);
      }
      if (/^SELECT .* FROM raw_material_variants WHERE id = \$1/.test(q)) {
        const v = state.variants.get(params[0]);
        return rows(v ? [{ ...v }] : []);
      }
      if (/^SELECT .* FROM vendors WHERE id = \$1/.test(q)) {
        const v = state.vendors.get(params[0]);
        return rows(v ? [{ ...v }] : []);
      }
      // --- stok/FIFO ---
      if (/^INSERT INTO material_batches/.test(q)) {
        const [raw_material_id, qty, harga] = params;
        const id = state.seq.batch++;
        state.batches.push({ id, raw_material_id, source_type: 'material_po', source_id: null, qty_awal: qty, qty_sisa: qty, harga_satuan: harga });
        return rows([{ id }]);
      }
      if (/^INSERT INTO stock_movements/.test(q)) {
        state.movements.push({ params });
        return { rows: [], rowCount: 1 };
      }
      if (/^UPDATE raw_materials SET stok = stok \+ \$1 WHERE id = \$2/.test(q)) {
        state.materials.get(params[1]).stok += params[0];
        return { rows: [], rowCount: 1 };
      }
      if (/^UPDATE raw_material_variants SET stok = stok \+ \$1 WHERE id = \$2/.test(q)) {
        state.variants.get(params[1]).stok += params[0];
        return { rows: [], rowCount: 1 };
      }
      // --- berkas ---
      if (/^INSERT INTO berkas_bukti/.test(q)) {
        const [owner_type, owner_id, store, jenis, kedatangan_id, nama, mime, ukuran, isi] = params;
        const id = state.seq.file++;
        const row = { id, owner_type, owner_id, store, jenis, kedatangan_id, nama, mime, ukuran, isi, created_at: '2026-12-17T03:00:00.000Z' };
        state.files.set(id, row);
        const { isi: _buang, ...meta } = row;
        return rows([meta]);
      }
      if (/^SELECT .* FROM berkas_bukti WHERE id = ANY/.test(q)) {
        const ids = new Set(params[0]);
        return rows([...state.files.values()]
          .filter((f) => ids.has(f.id))
          .map(({ isi, ...m }) => m));
      }
      if (/^DELETE FROM berkas_bukti b WHERE/.test(q)) {
        // Cleanup orphan: hanya id dulu-terujuk yang kini tak dirujuk
        // pointer mana pun di kartu yang sama.
        const [cardId, yatim] = params;
        const terujuk = new Set();
        const card = state.cards.get(cardId);
        if (card?.foto_nota_file_id != null) terujuk.add(card.foto_nota_file_id);
        if (card?.bukti_bayar_file_id != null) terujuk.add(card.bukti_bayar_file_id);
        for (const it of state.items.values()) {
          if (it.card_id === cardId && it.foto_file_id != null) terujuk.add(it.foto_file_id);
        }
        let n = 0;
        for (const fileId of yatim) {
          const f = state.files.get(fileId);
          if (f && f.owner_type === 'po' && f.owner_id === cardId && !terujuk.has(fileId)) {
            state.files.delete(fileId); n++;
          }
        }
        return { rows: [], rowCount: n };
      }
      if (/^SELECT .* \bisi\b .*FROM berkas_bukti WHERE id = \$1/.test(q)) {
        const f = state.files.get(params[0]);
        return rows(f ? [{ ...f }] : []);
      }
      if (/^SELECT .* FROM berkas_bukti WHERE owner_type = \$1 AND owner_id = \$2/.test(q)) {
        return rows([...state.files.values()]
          .filter((f) => f.owner_type === params[0] && f.owner_id === params[1])
          .map(({ isi, ...m }) => m));
      }
      if (/^SELECT .* FROM berkas_bukti/.test(q)) {
        return rows([...state.files.values()].map(({ isi, ...m }) => m));
      }
      if (/^DELETE FROM berkas_bukti WHERE owner_type = 'po' AND owner_id = \$1/.test(q)) {
        let n = 0;
        for (const [id, f] of state.files) {
          if (f.owner_type === 'po' && f.owner_id === params[0]) { state.files.delete(id); n++; }
        }
        return { rows: [], rowCount: n };
      }
      if (/^DELETE FROM berkas_bukti WHERE id = \$1/.test(q)) {
        const ada = state.files.delete(params[0]);
        return rows(ada ? [{ id: params[0] }] : []);
      }
      // --- kunci ---
      if (q.includes('to_regclass')) {
        return rows([{ ada: state.fulfillmentCards !== null }]);
      }
      if (/^SELECT id FROM fulfillment_cards WHERE id = \$1/.test(q)) {
        return rows(state.fulfillmentCards?.has(params[0]) ? [{ id: params[0] }] : []);
      }
      if (/^SELECT .* FROM fulfillment_kunci/.test(q)) {
        return rows([...state.kunci].map(([card_id, kunci]) => ({ card_id, kunci })));
      }
      if (q.includes('live-semua:kunci-toggle')) {
        const [cardId, satuKunci, terkunci] = params;
        const lama = state.kunci.get(cardId) ?? [];
        const baru = terkunci
          ? (lama.includes(satuKunci) ? lama : [...lama, satuKunci])
          : lama.filter((k) => k !== satuKunci);
        state.kunci.set(cardId, baru);
        return rows([{ kunci: [...baru] }]);
      }
      if (/^INSERT INTO fulfillment_kunci/.test(q)) {
        state.kunci.set(params[0], JSON.parse(params[1]));
        return { rows: [], rowCount: 1 };
      }
      // --- hpp snapshots ---
      if (/^INSERT INTO hpp_snapshots/.test(q)) {
        const [fingerprint, card_id, sumber, workcode, design_code, batch, pcs, hpp, harga_jual, detail] = params;
        if (state.snapshots.has(fingerprint)) return { rows: [], rowCount: 0 };
        const row = {
          id: state.seq.snapshot++, fingerprint, card_id, sumber, workcode,
          design_code, batch, pcs, hpp, harga_jual,
          detail: JSON.parse(detail), created_at: '2026-12-17T04:00:00.000Z',
        };
        state.snapshots.set(fingerprint, row);
        return rows([{ id: row.id }]);
      }
      if (/^SELECT .* FROM hpp_snapshots/.test(q)) {
        return rows([...state.snapshots.values()].map((s) => ({ ...s })));
      }
      throw new Error(`mock db: query tidak dikenal: ${q.slice(0, 160)}`);
    },
    async one(sql, params) {
      const r = await db.query(sql, params);
      return r.rows[0] ?? null;
    },
    async run(sql, params) {
      const r = await db.query(sql, params);
      return { rowCount: r.rowCount, returningId: r.rows[0]?.id ?? null };
    },
    async transaction(fn) {
      const cadangan = cloneState(state);
      try {
        return await fn(db);
      } catch (e) {
        // rollback: kembalikan isi state yang sama (referensi dipertahankan)
        for (const k of Object.keys(state)) delete state[k];
        Object.assign(state, cadangan);
        throw e;
      }
    },
  };
  return db;
}

// ---------------------------------------------------------------- harness
let server; let base; let state; let db;
const authOk = (req, res, next) => { req.user = { id: 1, username: 'uji' }; next(); };
const csrfOk = (req, res, next) => next();

before(async () => {
  state = buatState();
  db = buatDb(state);
  const app = express();
  app.use(express.json());
  app.use('/api/live-semua', createRouter({ db, requireAuth: authOk, validateToken: csrfOk }));
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api/live-semua`;
});
after(() => server.close());

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body !== undefined ? { 'content-type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null), headers: res.headers };
}

const kartuDasar = (items, stage = 'diajukan') => ({
  stage, no_po: 'PO-1', vendor_id: 7, vendor: 'Vendor Uji',
  kategori: 'kain', jenis: 'Roll', workcodes: ['PDFF_LVU-X_B-01_PRDN'],
  tgl_po: '2026-12-17', pic: 'Jan Chun Siong', inisial: 'JCS', catatan: '',
  items,
  diskusi: [{ pesan_id: 'm-1', tipe: 'pesan', pengirim: 'JCS', teks: 'halo', waktu: '10:00', tanggal: '2026-12-17', urut: 0 }],
  foto_nota_file_id: null, bukti_bayar_file_id: null,
});
const itemDasar = {
  id: 'item-1', material_id: 10, material_variant_id: 101, kode: 'KB-10',
  nama: 'Kain Uji', varian: 'Black', satuan: 'yard', qty: 3, harga: 50000,
  foto_file_id: null, datang: false,
};

/** PUT kartu yang sama melewati stage-stage berikutnya satu per satu. */
async function majukan(id, kartu, ...stages) {
  let r;
  for (const stage of stages) {
    r = await call('PUT', `/po-cards/${id}`, { ...kartu, stage });
    assert.equal(r.status, 200, `maju ke ${stage}: ${JSON.stringify(r.body)}`);
  }
  return r;
}

// ---------------------------------------------------------------- tests
test('DDL belum jalan -> 503 DDL_BELUM_JALAN, bukan data contoh', async () => {
  state.ddlMissing.add('material_po_cards');
  const r = await call('GET', '/po-cards');
  state.ddlMissing.delete('material_po_cards');
  assert.equal(r.status, 503);
  assert.equal(r.body.ok, false);
  assert.equal(r.body.code, 'DDL_BELUM_JALAN');
});

test('PUT kartu lalu arrive dua kali: stok/FIFO tepat sekali', async () => {
  let r = await call('PUT', '/po-cards/po-1', kartuDasar([itemDasar]));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.vendor, 'Vendor Uji');
  assert.equal(r.body.data.items[0].datang, false);
  assert.equal(r.body.data.diskusi[0].teks, 'halo');
  await majukan('po-1', kartuDasar([itemDasar]), 'disetujui', 'dipesan', 'diterima');

  r = await call('POST', '/po-cards/po-1/items/item-1/arrive', { datang: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.datang, true);
  assert.ok(r.body.data.stock_batch_id);
  assert.equal(state.batches.length, 1);
  assert.equal(state.movements.length, 1);
  assert.equal(state.materials.get(10).stok, 8);
  assert.equal(state.variants.get(101).stok, 5);

  r = await call('POST', '/po-cards/po-1/items/item-1/arrive', { datang: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.already_arrived, true);
  assert.equal(state.batches.length, 1, 'arrive kedua tidak boleh batch lagi');
  assert.equal(state.materials.get(10).stok, 8);
});

test('item arrived tidak bisa di-uncheck/diedit/dihapus; kartu tidak bisa dihapus', async () => {
  let r = await call('POST', '/po-cards/po-1/items/item-1/arrive', { datang: false });
  assert.equal(r.status, 409);

  r = await call('PUT', '/po-cards/po-1', kartuDasar([{ ...itemDasar, qty: 99, datang: true }], 'diterima'));
  assert.equal(r.status, 409, 'ubah qty item arrived harus 409');

  r = await call('PUT', '/po-cards/po-1', kartuDasar([], 'diterima'));
  assert.equal(r.status, 409, 'hapus item arrived harus 409');

  r = await call('PUT', '/po-cards/po-1', kartuDasar([{ ...itemDasar, datang: false }], 'diterima'));
  assert.equal(r.status, 409, 'uncheck lewat PUT harus 409');

  r = await call('DELETE', '/po-cards/po-1');
  assert.equal(r.status, 409);

  // PUT yang sama persis (datang tetap true) boleh dan tidak dobel stok.
  r = await call('PUT', '/po-cards/po-1', kartuDasar([{ ...itemDasar, datang: true }], 'diterima'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.batches.length, 1);
});

test('item datang=true lewat PUT di diterima memicu stok sekali; satuan/varian salah ditolak', async () => {
  let r = await call('PUT', '/po-cards/po-2', kartuDasar([{ ...itemDasar, id: 'a' }]));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await majukan('po-2', kartuDasar([{ ...itemDasar, id: 'a' }]), 'disetujui', 'dipesan', 'diterima');
  r = await call('PUT', '/po-cards/po-2', kartuDasar([
    { ...itemDasar, id: 'a', datang: true },
  ], 'diterima'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.batches.length, 2);
  assert.equal(state.materials.get(10).stok, 11);

  // Satuan beda baru ketahuan saat arrive; PUT-nya rollback utuh.
  r = await call('PUT', '/po-cards/po-3', kartuDasar([{ ...itemDasar, id: 'b', satuan: 'pcs' }]));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await majukan('po-3', kartuDasar([{ ...itemDasar, id: 'b', satuan: 'pcs' }]), 'disetujui', 'dipesan', 'diterima');
  r = await call('PUT', '/po-cards/po-3', kartuDasar([
    { ...itemDasar, id: 'b', satuan: 'pcs', datang: true },
  ], 'diterima'));
  assert.equal(r.status, 400, 'satuan beda dari material harus ditolak');
  assert.equal(state.items.get('po-3|b').datang, false, 'PUT gagal harus rollback utuh');
  assert.equal(state.batches.length, 2);

  r = await call('PUT', '/po-cards/po-4', kartuDasar([
    { ...itemDasar, id: 'b', material_variant_id: 102 },
  ]));
  assert.equal(r.status, 400, 'varian milik material lain harus ditolak');
  assert.equal(state.cards.has('po-4'), false);
  assert.equal(state.batches.length, 2);
});

test('stage di luar daftar ditolak', async () => {
  const r = await call('PUT', '/po-cards/po-x', { ...kartuDasar([]), stage: 'dikirim' });
  assert.equal(r.status, 400);
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

async function upload(nama, mime, isi, fields = {}) {
  const form = new FormData();
  form.append('file', new Blob([isi], { type: mime }), nama);
  for (const [k, v] of Object.entries({
    owner_type: 'po', owner_id: 'po-1', store: 'po', jenis: 'fotoNota', ...fields,
  })) form.append(k, v);
  const res = await fetch(`${base}/files`, { method: 'POST', body: form });
  return { status: res.status, body: await res.json().catch(() => null) };
}

test('file: validasi ekstensi+mime+magic, metadata tanpa isi, content aman', async () => {
  let r = await upload('jahat.png', 'image/png', Buffer.from('bukan png sama sekali'));
  assert.equal(r.status, 400, 'magic bytes salah harus ditolak');
  r = await upload('jahat.exe', 'image/png', PNG);
  assert.equal(r.status, 400, 'ekstensi salah harus ditolak');
  r = await upload('nota.png', 'application/pdf', PNG);
  assert.equal(r.status, 400, 'mime tidak cocok ekstensi harus ditolak');

  r = await upload('nota.png', 'image/png', PNG);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.data.url, `/api/live-semua/files/${r.body.data.id}/content`);
  assert.equal(r.body.data.isi, undefined);
  const fileId = r.body.data.id;

  const list = await call('GET', '/files?owner_type=po&owner_id=po-1');
  assert.equal(list.status, 200);
  assert.equal(list.body.data.length, 1);
  assert.equal(list.body.data[0].isi, undefined);

  const content = await fetch(`${base}/files/${fileId}/content`);
  assert.equal(content.status, 200);
  assert.equal(content.headers.get('content-type'), 'image/png');
  assert.equal(content.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(Buffer.from(await content.arrayBuffer()), PNG);

  const del = await call('DELETE', `/files/${fileId}`);
  assert.equal(del.status, 200);
  const gone = await fetch(`${base}/files/${fileId}/content`);
  assert.equal(gone.status, 404);
});

test('auth+CSRF jalan sebelum multer', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/live-semua', createRouter({
    db,
    requireAuth: (req, res) => res.status(401).json({ ok: false, error: 'Unauthorized' }),
    validateToken: csrfOk,
  }));
  const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  try {
    const form = new FormData();
    form.append('file', new Blob([PNG], { type: 'image/png' }), 'nota.png');
    form.append('owner_type', 'po'); form.append('owner_id', 'po-1'); form.append('store', 'x');
    const res = await fetch(`http://127.0.0.1:${srv.address().port}/api/live-semua/files`, { method: 'POST', body: form });
    assert.equal(res.status, 401);
  } finally { srv.close(); }
});

test('kunci: replace idempotent, kartu tidak dikenal 404', async () => {
  let r = await call('PUT', '/kunci/kartu-1', { kunci: ['kain:10', 'label:11', 'kain:10'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('PUT', '/kunci/kartu-1', { kunci: ['kain:10'] });
  assert.equal(r.status, 200);
  r = await call('GET', '/kunci');
  assert.deepEqual(r.body.data, { 'kartu-1': ['kain:10'] });
  r = await call('PUT', '/kunci/tidak-ada', { kunci: [] });
  assert.equal(r.status, 404);
});

test('hpp snapshot idempotent walau urutan kunci detail beda', async () => {
  const snap = {
    card_id: 'kartu-1', sumber: 'production', workcode: 'PDFF_LVU-X_B-01_PRDN',
    design_code: 'LVU-X', batch: 'B-01', pcs: 100, hpp: 50000, harga_jual: 99000,
    detail: { kain: 20000, cmt: 15000 },
  };
  let r = await call('POST', '/hpp-snapshots', { snapshots: [snap] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.inserted, 1);
  assert.equal(r.body.data.existing, 0);

  r = await call('POST', '/hpp-snapshots', {
    snapshots: [{ ...snap, detail: { cmt: 15000, kain: 20000 } }],
  });
  assert.equal(r.body.data.inserted, 0);
  assert.equal(r.body.data.existing, 1);

  r = await call('GET', '/hpp-snapshots');
  assert.equal(r.body.data.length, 1);
  assert.match(r.body.data[0].fingerprint, /^[0-9a-f]{64}$/);
});

test('master-data live-semua: poTransactions ber-source/id stabil; DDL belum jalan -> kosong', async () => {
  let data = await fetchLiveSemuaForMasterData(db);
  assert.equal(data.ddlBelumJalan, false);
  assert.ok(data.poTransactions.length >= 2);
  const t = data.poTransactions.find((x) => x.card_id === 'po-1');
  assert.equal(t.source, 'po-board');
  assert.equal(t.id, 'po-board:po-1:item-1');
  assert.equal(t.supplier, 'Vendor Uji');
  assert.equal(t.datang, true);
  assert.equal(data.hppSnapshots.length, 1);
  assert.ok(Array.isArray(data.files));

  state.ddlMissing.add('berkas_bukti');
  data = await fetchLiveSemuaForMasterData(db);
  state.ddlMissing.delete('berkas_bukti');
  assert.equal(data.ddlBelumJalan, true);
  assert.deepEqual(data.poTransactions, []);
  assert.deepEqual(data.files, []);
  assert.deepEqual(data.hppSnapshots, []);
});

test('gate stage: lahir diajukan, maju satu, syarat vendor+item, selesai hanya semua datang', async () => {
  // Kartu baru tidak boleh lahir di tengah papan.
  let r = await call('PUT', '/po-cards/po-gate', kartuDasar([itemDasar], 'dipesan'));
  assert.equal(r.status, 409);
  // Draft diajukan boleh kosong, tapi disetujui wajib vendor + item.
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([], 'diajukan'), vendor_id: null, vendor: '',
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([], 'disetujui'), vendor_id: null, vendor: '',
  });
  assert.equal(r.status, 400, 'disetujui tanpa vendor/item harus ditolak');
  // Lompat diajukan -> dipesan ditolak walau isinya lengkap.
  r = await call('PUT', '/po-cards/po-gate', kartuDasar([itemDasar], 'dipesan'));
  assert.equal(r.status, 409);
  r = await call('PUT', '/po-cards/po-gate', kartuDasar([itemDasar], 'disetujui'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  // Mundur ditolak.
  r = await call('PUT', '/po-cards/po-gate', kartuDasar([itemDasar], 'diajukan'));
  assert.equal(r.status, 409);
  await majukan('po-gate', kartuDasar([itemDasar]), 'dipesan', 'diterima');
  // Di diterima field beku; hanya datang + diskusi.
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([itemDasar], 'diterima'), catatan: 'diubah diam-diam',
  });
  assert.equal(r.status, 409, 'edit field di diterima harus ditolak');
  // Selesai sebelum semua datang ditolak.
  r = await call('PUT', '/po-cards/po-gate', kartuDasar([{ ...itemDasar, datang: true }], 'selesai'));
  assert.equal(r.status, 409, 'selesai sebelum item arrived di server harus ditolak');
  // Arrive di diterima, lalu selesai TANPA dokumen nota/bukti (UI tidak
  // mensyaratkannya) harus boleh.
  const batchesSebelum = state.batches.length;
  r = await call('POST', '/po-cards/po-gate/items/item-1/arrive', { datang: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.batches.length, batchesSebelum + 1);
  r = await call('PUT', '/po-cards/po-gate', kartuDasar([{ ...itemDasar, datang: true }], 'selesai'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  // Kartu selesai: field/item beku, diskusi tetap jalan dan merge.
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([{ ...itemDasar, datang: true }], 'selesai'), catatan: 'telat',
  });
  assert.equal(r.status, 409, 'edit field kartu selesai harus ditolak');
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([{ ...itemDasar, datang: true }], 'selesai'),
    diskusi: [{ pesan_id: 'm-baru', tipe: 'pesan', pengirim: 'JCS', teks: 'sudah selesai', waktu: '11:00', tanggal: '2026-12-17', urut: 0 }],
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(
    r.body.data.diskusi.map((d) => d.pesan_id),
    ['m-1', 'm-baru'],
    'diskusi basi tidak boleh menghapus pesan server yang tidak ada di body',
  );
  // pesan_id yang sama tidak menimpa isi pesan lama.
  r = await call('PUT', '/po-cards/po-gate', {
    ...kartuDasar([{ ...itemDasar, datang: true }], 'selesai'),
    diskusi: [{ pesan_id: 'm-1', tipe: 'pesan', pengirim: 'JCS', teks: 'DIUBAH', waktu: '11:00', tanggal: '2026-12-17', urut: 0 }],
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.diskusi.find((d) => d.pesan_id === 'm-1').teks, 'halo');
});

test('arrive endpoint hanya di diterima', async () => {
  let r = await call('PUT', '/po-cards/po-arrive', kartuDasar([itemDasar]));
  assert.equal(r.status, 200);
  r = await call('POST', '/po-cards/po-arrive/items/item-1/arrive', { datang: true });
  assert.equal(r.status, 409);
  assert.equal(state.items.get('po-arrive|item-1').datang, false);
});

test('material wajib: baris kosong, qty 0, harga negatif, material tidak ada ditolak', async () => {
  const kasus = [
    { ...itemDasar, material_id: null, nama: '' },
    { ...itemDasar, material_id: null },
    { ...itemDasar, qty: 0 },
    { ...itemDasar, harga: -1 },
    { ...itemDasar, material_id: 999, material_variant_id: null },
  ];
  for (const [i, item] of kasus.entries()) {
    const r = await call('PUT', `/po-cards/po-material-${i}`, kartuDasar([item]));
    assert.equal(r.status, 400, `kasus ${i}: ${JSON.stringify(r.body)}`);
    assert.equal(state.cards.has(`po-material-${i}`), false);
  }
});

test('file owner + store/jenis whitelist', async () => {
  let r = await upload('nota.png', 'image/png', PNG, { owner_id: 'tidak-ada' });
  assert.equal(r.status, 404, 'owner po tidak ada harus 404');
  r = await upload('bukti.png', 'image/png', PNG, {
    owner_type: 'fulfillment', owner_id: 'tidak-ada', store: 'buktiCutting', jenis: 'laporan-potong',
  });
  assert.equal(r.status, 404, 'owner fulfillment tidak ada harus 404');
  r = await upload('bukti.png', 'image/png', PNG, {
    owner_type: 'fulfillment', owner_id: 'kartu-1', store: 'buktiCutting', jenis: 'laporan-potong',
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  r = await upload('bukti.png', 'image/png', PNG, {
    owner_type: 'fulfillment', owner_id: 'kartu-1', store: 'store-ngawur', jenis: 'laporan-potong',
  });
  assert.equal(r.status, 400, 'store di luar whitelist harus ditolak');
  r = await upload('bukti.png', 'image/png', PNG, {
    owner_type: 'fulfillment', owner_id: 'kartu-1', store: 'buktiCutting', jenis: 'fotoNota',
  });
  assert.equal(r.status, 400, 'jenis milik store lain harus ditolak');
  r = await upload('nota.png', 'image/png', PNG, { store: 'buktiCutting', jenis: 'laporan-potong' });
  assert.equal(r.status, 400, 'store fulfillment untuk owner po harus ditolak');
});

test('referensi berkas PUT harus milik kartu yang sama + jenis sesuai; orphan dibersihkan', async () => {
  let r = await call('PUT', '/po-cards/po-orphan', kartuDasar([itemDasar]));
  assert.equal(r.status, 200);
  await majukan('po-orphan', kartuDasar([itemDasar]), 'disetujui', 'dipesan');

  // Foto nota A ditunjuk, lalu diganti B: A yatim dan harus terhapus.
  const a = await upload('a.png', 'image/png', PNG, { owner_id: 'po-orphan' });
  assert.equal(a.status, 201);
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar], 'dipesan'), foto_nota_file_id: a.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const b = await upload('b.png', 'image/png', PNG, { owner_id: 'po-orphan' });
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar], 'dipesan'), foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.files.has(a.body.data.id), false, 'berkas lama yang diganti harus terhapus');
  assert.equal(state.files.has(b.body.data.id), true);

  // Referensi berkas milik kartu lain ditolak.
  r = await call('PUT', '/po-cards/po-lain', {
    ...kartuDasar([itemDasar]), foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 400, 'berkas milik kartu lain harus ditolak');
  // Jenis salah untuk slotnya ditolak.
  const itemFoto = await upload('item.png', 'image/png', PNG, { owner_id: 'po-orphan', jenis: 'itemFoto' });
  assert.equal(itemFoto.status, 201);
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar], 'dipesan'), foto_nota_file_id: itemFoto.body.data.id,
  });
  assert.equal(r.status, 400, 'itemFoto tidak boleh jadi foto nota');

  // Foto item ditunjuk lalu dilepas: berkasnya terhapus.
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([{ ...itemDasar, foto_file_id: itemFoto.body.data.id }], 'dipesan'),
    foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar], 'dipesan'), foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.files.has(itemFoto.body.data.id), false, 'foto item yang dilepas harus terhapus');

  // Item dihapus dari kartu: foto itemnya ikut terhapus.
  const foto2 = await upload('item2.png', 'image/png', PNG, { owner_id: 'po-orphan', jenis: 'itemFoto' });
  const item2 = { ...itemDasar, id: 'item-2', foto_file_id: foto2.body.data.id };
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar, item2], 'dipesan'), foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('PUT', '/po-cards/po-orphan', {
    ...kartuDasar([itemDasar], 'dipesan'), foto_nota_file_id: b.body.data.id,
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.files.has(foto2.body.data.id), false, 'foto item yang dihapus harus terhapus');

  // Pointer dokumen dilepas: berkas terhapus. Berkas yang masih dirujuk
  // tidak disentuh PUT lain.
  r = await call('PUT', '/po-cards/po-orphan', kartuDasar([itemDasar], 'dipesan'));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.files.has(b.body.data.id), false, 'foto nota yang dilepas harus terhapus');
});

test('DELETE kartu membuang berkas miliknya', async () => {
  let r = await call('PUT', '/po-cards/po-del', kartuDasar([itemDasar]));
  assert.equal(r.status, 200);
  const f = await upload('item.png', 'image/png', PNG, { owner_id: 'po-del', jenis: 'itemFoto' });
  assert.equal(f.status, 201);
  r = await call('DELETE', '/po-cards/po-del');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(state.files.has(f.body.data.id), false);
});

test('snapshot batch/sumber berbeda adalah snapshot berbeda', async () => {
  const snap = {
    card_id: 'kartu-1', sumber: 'production', workcode: 'PDFF_LVU-X_B-01_PRDN',
    design_code: 'LVU-X', batch: 'B-01', pcs: 100, hpp: 50000, harga_jual: 99000,
    detail: { kain: 20000, cmt: 15000 },
  };
  let r = await call('POST', '/hpp-snapshots', { snapshots: [{ ...snap, batch: 'B-02' }] });
  assert.equal(r.body.data.inserted, 1, 'batch beda tidak boleh dianggap duplikat');
  r = await call('POST', '/hpp-snapshots', { snapshots: [{ ...snap, sumber: 'whitelabel' }] });
  assert.equal(r.body.data.inserted, 1, 'sumber beda tidak boleh dianggap duplikat');
  r = await call('POST', '/hpp-snapshots', { snapshots: [{ ...snap, workcode: 'PDFF_LVU-Y_B-01_PRDN' }] });
  assert.equal(r.body.data.inserted, 1, 'workcode beda tidak boleh dianggap duplikat');
});

test('kunci toggle satu kunci idempotent tanpa menimpa kunci lain', async () => {
  // State dari test kunci replace: kartu-1 = ['kain:10'].
  let r = await call('POST', '/kunci/kartu-1', { kunci: 'label:11', terkunci: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.data.kunci, ['kain:10', 'label:11']);
  r = await call('POST', '/kunci/kartu-1', { kunci: 'label:11', terkunci: true });
  assert.deepEqual(r.body.data.kunci, ['kain:10', 'label:11'], 'toggle ulang tidak boleh dobel');
  r = await call('POST', '/kunci/kartu-1', { kunci: 'kain:10', terkunci: false });
  assert.deepEqual(r.body.data.kunci, ['label:11']);
  r = await call('POST', '/kunci/kartu-1', { kunci: 'kain:10', terkunci: false });
  assert.deepEqual(r.body.data.kunci, ['label:11'], 'lepas ulang idempotent');
  r = await call('POST', '/kunci/kartu-1', { kunci: 'x', terkunci: 'ya' });
  assert.equal(r.status, 400);
  r = await call('POST', '/kunci/tidak-ada', { kunci: 'x', terkunci: true });
  assert.equal(r.status, 404);
});

test('DDL versi lama (42703/42P10) juga DDL_BELUM_JALAN', async () => {
  for (const code of ['42703', '42P10']) {
    state.ddlErrorCode = code;
    state.ddlMissing.add('material_po_cards');
    const r = await call('GET', '/po-cards');
    assert.equal(r.status, 503, code);
    assert.equal(r.body.code, 'DDL_BELUM_JALAN');
    const data = await fetchLiveSemuaForMasterData(db);
    assert.equal(data.ddlBelumJalan, true, code);
    state.ddlMissing.delete('material_po_cards');
  }
  state.ddlErrorCode = '42P01';
});
