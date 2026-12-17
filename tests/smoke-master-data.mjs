/**
 * Smoke test Master Data: mapper sumber database -> tujuh tabel.
 *
 * Tidak menyentuh database dan tidak memakai data contoh halaman. Fixture di
 * bawah adalah bentuk respons API/kartu yang sama dengan yang diterima hook,
 * supaya tambahan Register/Progress dan batas data yang belum tersimpan
 * (bukti berkas, Kunci, kota-negara, tanggal finance) teruji sebagai perilaku,
 * bukan sekadar tipe.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontendDir = path.join(rootDir, 'frontend');
const gagal = [];
const ok = (l) => console.log(`  OK   ${l}`);
const salah = (l, d) => {
  gagal.push(l);
  console.log(`  GAGAL ${l} — ${d}`);
};
const cek = (label, kondisi, detail = '') => (kondisi ? ok(label) : salah(label, detail));
const dekat = (a, b) => typeof a === 'number' && Math.abs(a - b) < 0.01;

mkdirSync(path.join(frontendDir, 'node_modules', '.tmp'), { recursive: true });
const kerja = mkdtempSync(path.join(frontendDir, 'node_modules', '.tmp', 'smoke-master-'));
const nama = path.basename(kerja);
const konfig = path.join(frontendDir, `_${nama}.vite.config.ts`);
const masuk = path.join(frontendDir, `_${nama}.entry.tsx`);
const bersihkan = () => {
  rmSync(kerja, { recursive: true, force: true });
  for (const f of [konfig, masuk]) rmSync(f, { force: true });
};
process.on('exit', bersihkan);

const entri = `
import { petakanMasterData } from './src/lib/masterData';

const simpanan = (cuttingPcs = {}, kedatangan = []) => ({
  cuttingPcs,
  kedatangan,
  riwayatKembalikan: [],
  disetujuiCutting: false,
  sudahLewat: [],
  temuanTertutup: [],
});

const kartu = (id, productName, designCode, warna, tahapAkhir = {}, ongkosJahit) => ({
  id,
  stage: 'receive',
  productName,
  brand: 'CASSCA',
  workcode: 'PDFF_' + designCode + '_B-01',
  batch: 'B-01',
  kategoriVendor: 'Konveksi',
  namaVendor: 'Vendor Uji',
  dateRequest: '2026-12-17',
  pic: 'Fany',
  inisial: 'F',
  detail: {
    designCode,
    kategori: 'Top',
    dibuatOleh: 'Fany',
    tanggalDibuat: '2026-12-17',
    warna,
    labelTersedia: {},
    aksesori: [],
    kain: [],
    ...(ongkosJahit === undefined ? {} : { ongkosJahit: { perPcs: ongkosJahit } }),
  },
  tahapAkhir,
});

const register = [
  {
    id: 99,
    nama: 'Produk Baru',
    kategori: 'Top',
    tipe_produksi: 'sendiri',
    design_code: 'LVU-TOP-99',
    brand: 'CASSCA',
    harga: 100000,
    created_at: '2026-12-17T01:00:00.000Z',
    foto_path: 'produk-baru.jpg',
    varian: [
      { id: 901, warna: 'Black', warna_kode: 'BLK', size: 'M', sku: 'LVU-TOP-99-BLK-M', stok: 0, hpp_saat_ini: 0 },
      { id: 902, warna: 'Black', warna_kode: 'BLK', size: 'L', sku: 'LVU-TOP-99-BLK-L', stok: 0, hpp_saat_ini: 0 },
      { id: 903, warna: 'White', warna_kode: 'WHT', size: 'M', sku: 'LVU-TOP-99-WHT-M', stok: 0, hpp_saat_ini: 0 },
    ],
    marketplaces: [],
    bom: [
      ...[901, 902].map((variant_id, i) => ({
        id: 1 + i, variant_id, raw_material_id: 10, qty_per_pcs: 2, no_need: false,
        nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard', warna: 'Black', warna_kode: 'BLK', size: i ? 'L' : 'M',
      })),
      {
        id: 3, variant_id: 903, raw_material_id: 10, qty_per_pcs: 2, no_need: false,
        nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard', warna: 'White', warna_kode: 'WHT', size: 'M',
      },
      ...[901, 902, 903].map((variant_id, i) => ({
        id: 10 + i, variant_id, raw_material_id: 11, qty_per_pcs: 0.1, no_need: false,
        nama: 'Benang Uji', tipe: 'aksesoris', jenis: 'benang jahit', satuan: 'pcs',
        warna: i === 2 ? 'White' : 'Black', warna_kode: i === 2 ? 'WHT' : 'BLK', size: i === 1 ? 'L' : 'M',
      })),
      ...[901, 902, 903].map((variant_id, i) => ({
        id: 20 + i, variant_id, raw_material_id: 12, qty_per_pcs: 1, no_need: false,
        nama: 'Label Uji', tipe: 'aksesoris', jenis: 'label', satuan: 'pcs',
        warna: i === 2 ? 'White' : 'Black', warna_kode: i === 2 ? 'WHT' : 'BLK', size: i === 1 ? 'L' : 'M',
      })),
      // 11 jenis lain diputuskan no-need per varian: BOM 14 jenis lengkap.
      ...[901, 902, 903].flatMap((variant_id, i) =>
        ['ecer','benang obras','hak kait','kancing','resleting','karet','renda','pita','kain keras','kain furing','kain pelapis'].map((jenis, j) => ({
          id: 100 + i * 20 + j, variant_id, raw_material_id: null, qty_per_pcs: 0, no_need: true,
          nama: null, tipe: null, jenis, satuan: null,
          warna: i === 2 ? 'White' : 'Black', warna_kode: i === 2 ? 'WHT' : 'BLK', size: i === 1 ? 'L' : 'M',
        }))),
    ],
  },
  {
    id: 101, nama: 'Produk BOM Kurang', kategori: 'Top', tipe_produksi: 'sendiri',
    design_code: 'LVU-TOP-101', brand: 'CASSCA', harga: 0,
    created_at: '2026-12-17T03:00:00.000Z', foto_path: null,
    varian: [{ id: 911, warna: 'Black', warna_kode: 'BLK', size: 'M', sku: 'LVU-TOP-101-BLK-M', stok: 0, hpp_saat_ini: 0 }],
    marketplaces: [],
    bom: [{ id: 301, variant_id: 911, raw_material_id: 10, qty_per_pcs: 1, no_need: false, nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard', warna: 'Black', warna_kode: 'BLK', size: 'M' }],
  },
  {
    id: 102, nama: 'Produk Satuan Beda', kategori: 'Top', tipe_produksi: 'sendiri',
    design_code: 'LVU-TOP-102', brand: 'CASSCA', harga: 0,
    created_at: '2026-12-17T04:00:00.000Z', foto_path: null,
    varian: [{ id: 921, warna: 'Black', warna_kode: 'BLK', size: 'M', sku: 'LVU-TOP-102-BLK-M', stok: 0, hpp_saat_ini: 0 }],
    marketplaces: [],
    bom: [
      { id: 401, variant_id: 921, raw_material_id: 10, qty_per_pcs: 1, no_need: false, nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'meter', warna: 'Black', warna_kode: 'BLK', size: 'M' },
      ...['ecer','benang jahit','benang obras','hak kait','kancing','resleting','label','karet','renda','pita','kain keras','kain furing','kain pelapis'].map((jenis, j) => ({
        id: 410 + j, variant_id: 921, raw_material_id: null, qty_per_pcs: 0, no_need: true,
        nama: null, tipe: null, jenis, satuan: null, warna: 'Black', warna_kode: 'BLK', size: 'M',
      })),
    ],
  },
  {
    id: 104, nama: 'Produk Satuan Label', kategori: 'Top', tipe_produksi: 'sendiri',
    design_code: 'LVU-TOP-104', brand: 'CASSCA', harga: 0,
    created_at: '2026-12-17T05:00:00.000Z', foto_path: null,
    varian: [{ id: 941, warna: 'Black', warna_kode: 'BLK', size: 'M', sku: 'LVU-TOP-104-BLK-M', stok: 0, hpp_saat_ini: 0 }],
    marketplaces: [],
    bom: [
      { id: 501, variant_id: 941, raw_material_id: 10, qty_per_pcs: 2, no_need: false, nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'meter', warna: 'Black', warna_kode: 'BLK', size: 'M' },
      { id: 502, variant_id: 941, raw_material_id: 12, qty_per_pcs: 1, no_need: false, nama: 'Label Uji', tipe: 'aksesoris', jenis: 'label', satuan: 'pcs', warna: 'Black', warna_kode: 'BLK', size: 'M' },
      ...['ecer','benang jahit','benang obras','hak kait','kancing','resleting','karet','renda','pita','kain keras','kain furing','kain pelapis'].map((jenis, j) => ({
        id: 510 + j, variant_id: 941, raw_material_id: null, qty_per_pcs: 0, no_need: true,
        nama: null, tipe: null, jenis, satuan: null, warna: 'Black', warna_kode: 'BLK', size: 'M',
      })),
    ],
  },
  {
    id: 100, nama: 'Produk Tanpa Varian', kategori: 'Top', tipe_produksi: 'beli_jadi',
    design_code: 'LVU-TOP-100', brand: 'LIVOU', harga: 0,
    created_at: '2026-12-17T02:00:00.000Z', foto_path: null, varian: [], marketplaces: [], bom: [],
  },
];

const productionCard = kartu(
  'p-baru', 'Produk Baru', 'CSC-TOP-99',
  [
    { nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }, { ukuran: 'L', qty: 20 }] },
    { nama: 'White', kode: 'WHT', pcs: [{ ukuran: 'M', qty: 30 }] },
  ],
  { jumlahUploadPos: 0, dateInvoiceProduct: '2026-12-18', flowTransaction: 'livou_transfer' },
  5000,
);
const productionCard2 = kartu(
  'p-baru-2', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }],
  {},
  5000,
);
const kartuCsc = kartu('p-csc', 'Produk CSC Belum Register', 'CSC-TOP-77',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 15000);
kartuCsc.detail.kain = [{ nama: 'Kain Generik', satuan: 'yard', perWarna: { BLK: { perPcs: 2 } } }];
kartuCsc.dateRequest = '2026-12-19';
const kartuBomKurang = kartu('p-bom-kurang', 'Produk BOM Kurang', 'CSC-TOP-101',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 15000);
kartuBomKurang.dateRequest = '2026-12-20';
const kartuSatuan = kartu('p-satuan', 'Produk Satuan Beda', 'CSC-TOP-102',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 15000);
kartuSatuan.dateRequest = '2026-12-21';
const kartuFifoKurang = kartu('p-fifo-kurang', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 1000 }] }], {}, 5000);
kartuFifoKurang.dateRequest = '2026-12-22';
const kartuTanpaCmtPcs = kartu('p-kosong', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 0 }] }], {});
kartuTanpaCmtPcs.dateRequest = '2026-12-23';
productionCard2.dateRequest = '2026-12-18';
productionCard2.workcode = 'PDFF_CSC-TOP-99_B-02';
productionCard2.batch = 'B-02';

const wlCard = kartu(
  'w-baru', 'Produk Impor Baru', 'CSC-IMP-01',
  [{ nama: 'Cream', kode: 'CRM', pcs: [{ ukuran: 'M', qty: 40, kode: 'CSC-IMP-01-CRM-M' }] }],
  {
    kodeShipmentLivou: 'SH-TEST-001',
    dateInvoiceLogistic: '2026-12-18',
    totalPaymentLogistic: 80000,
    totalPaymentProduct: 4000000,
    dateInvoiceProduct: '2026-12-18',
  },
);
wlCard.kategoriVendor = 'Thailand';
wlCard.namaVendor = 'Supplier Impor';
const wlMissing = kartu(
  'w-kosong', 'Produk Belum Bayar', 'CSC-IMP-02',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }],
  { kodeShipmentLivou: 'SH-TEST-002' },
);
const wlZero = kartu(
  'w-nol', 'Produk Nol', 'CSC-IMP-03',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }],
  { totalPaymentLogistic: 0, totalPaymentProduct: 0 },
);

const master = {
  materials: [
    {
      id: 10, kode_bahan: 'KB-10', nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard',
      stok: 150, lokasi: 'Gudang', foto_path: 'kain.jpg', harga_terakhir: 200,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-02T00:00:00.000Z',
      variants: [
        { id: 101, nama_varian: 'Black', stok: 80, satuan: 'yard' },
        { id: 102, nama_varian: 'White', stok: 70, satuan: 'yard' },
      ],
    },
    {
      id: 11, kode_bahan: 'KB-11', nama: 'Benang Uji', tipe: 'aksesoris', jenis: 'benang jahit', satuan: 'pcs',
      stok: 100, lokasi: 'Gudang', foto_path: null, harga_terakhir: 50,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', variants: [],
    },
    {
      id: 12, kode_bahan: 'KB-12', nama: 'Label Uji', tipe: 'aksesoris', jenis: 'label', satuan: 'pcs',
      stok: 100, lokasi: 'Gudang', foto_path: null, harga_terakhir: 10,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', variants: [],
    },
    {
      id: 13, kode_bahan: 'KB-13', nama: 'Kain Sudah Datang', tipe: 'kain', jenis: 'roll', satuan: 'yard',
      stok: 40, lokasi: 'Gudang', foto_path: null, harga_terakhir: 90,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z',
      variants: [{ id: 131, nama_varian: 'Red', stok: 40, satuan: 'yard' }],
    },
    {
      id: 14, kode_bahan: 'KB-14', nama: 'Kain Belum Datang', tipe: 'kain', jenis: 'roll', satuan: 'yard',
      stok: 33, lokasi: 'Gudang', foto_path: null, harga_terakhir: 80,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', variants: [],
    },
  ],
  transactions: [
    {
      id: 501, purchase_order_id: 51, raw_material_id: 10, raw_material_variant_id: 101,
      tanggal: '2026-12-10', kategori: 'kain', workcode: 'KB-10', jenis: 'roll', nama: 'Kain Uji',
      foto_path: 'kain.jpg', variasi: 'Black', qty: 50, unit: 'yard', harga_per_unit: 100,
      supplier: 'Supplier Kain', pic: 'fany', flow_transaction: 'Livou Transfer', lokasi: 'Gudang',
      proof_of_invoice_path: 'nota-po.jpg', status: 'validated', finance_validation: '2026-12-11T00:00:00.000Z',
    },
  ],
  batches: [
    { id: 1, raw_material_id: 10, qty_sisa: 50, harga_satuan: 100, tgl_masuk: '2026-12-01' },
    { id: 2, raw_material_id: 10, qty_sisa: 100, harga_satuan: 200, tgl_masuk: '2026-12-10' },
    { id: 3, raw_material_id: 11, qty_sisa: 100, harga_satuan: 50, tgl_masuk: '2026-12-01' },
    { id: 4, raw_material_id: 12, qty_sisa: 100, harga_satuan: 10, tgl_masuk: '2026-12-01' },
  ],
  shipments: [
    {
      id: 71, kode_shipment: 'SH-TEST-001', tgl_kirim: '2026-12-15', freight_forwarder: 'Logistik Uji',
      no_invoice_logistic: 'INV-LOG-1', harga_per_kg: 20000, total_kg: 4, total_pcs: 40,
      invoices: [{
        id: 711, nama_supplier: 'Supplier Impor', no_invoice_supplier: 'INV-SUP-1', sku_supplier: 'SUP-1',
        qty: 40, harga_per_pcs: 250, mata_uang: 'THB', kurs: 400, subtotal_idr: 4000000,
        nama_product: 'Produk Impor Baru', design_code: 'CSC-IMP-01', gram_per_pcs: 100,
      }],
    },
    {
      id: 72, kode_shipment: 'SH-LEGACY-001', tgl_kirim: '2026-12-01', freight_forwarder: 'Logistik Lama',
      no_invoice_logistic: 'INV-LOG-2', harga_per_kg: 10000, total_kg: 2, total_pcs: 10,
      invoices: [{
        id: 721, nama_supplier: 'Supplier Lama', no_invoice_supplier: 'INV-SUP-2', sku_supplier: 'SUP-2',
        qty: 10, harga_per_pcs: 100, mata_uang: 'THB', kurs: 400, subtotal_idr: 400000,
        nama_product: 'Produk Lama', design_code: 'CSC-OLD-01', gram_per_pcs: 200,
      }],
    },
  ],
  poTransactions: [
    { source: 'po-board', id: 'po-board:po-1:601', card_id: 'po-1', item_id: 601, stage: 'ordered', tanggal: '2026-12-16', kategori: 'kain', workcode: 'PO-BOARD-1', jenis: 'roll', nama: 'Kain Board Belum Datang', variasi: 'Black', qty: 25, unit: 'yard', harga_per_unit: 110, supplier: 'Supplier Board', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: '', material_id: 10, material_variant_id: 101, datang: false },
    { source: 'po-board', id: 'po-board:po-1:601', card_id: 'po-1', item_id: 601, stage: 'ordered', tanggal: '2026-12-16', kategori: 'kain', workcode: 'PO-BOARD-1', jenis: 'roll', nama: 'Kain Board Belum Datang', variasi: 'Black', qty: 25, unit: 'yard', harga_per_unit: 110, supplier: 'Supplier Board', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: '', material_id: 10, material_variant_id: 101, datang: false },
    { source: 'po-board', id: 'po-board:po-2:601', card_id: 'po-2', item_id: 601, stage: 'ordered', tanggal: '2026-12-16', kategori: 'kain', workcode: 'PO-BOARD-2', jenis: 'roll', nama: 'Kain Board Kartu Lain', variasi: 'White', qty: 15, unit: 'yard', harga_per_unit: 110, supplier: 'Supplier Board', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: '', material_id: 10, material_variant_id: 102, datang: false },
    { source: 'po-board', id: 'po-board:po-3:item-1', card_id: 'po-3', item_id: 'item-1', stage: 'received', tanggal: '2026-12-15', kategori: 'kain', workcode: 'PO-BOARD-3', jenis: 'roll', nama: 'Kain Sudah Datang', variasi: 'Red', qty: 40, unit: 'yard', harga_per_unit: 90, supplier: 'Supplier Board', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: 'Gudang', material_id: 13, material_variant_id: 131, datang: true, arrived_at: '2026-12-15T00:00:00.000Z' },
    { source: 'po-board', id: 'po-board:po-4:item-1', card_id: 'po-4', item_id: 'item-1', stage: 'ordered', tanggal: '2026-12-16', kategori: 'kain', workcode: 'PO-BOARD-4', jenis: 'roll', nama: 'Kain Belum Datang', variasi: '', qty: 20, unit: 'yard', harga_per_unit: 80, supplier: 'Supplier Board', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: '', material_id: 14, material_variant_id: null, datang: false },
    { source: 'po_lama', item_id: 501, status: 'validated', tanggal: '2026-12-10', kategori: 'kain', workcode: 'KB-10', jenis: 'roll', nama: 'Kain Uji', variasi: 'Black', qty: 50, unit: 'yard', harga_per_unit: 100, supplier: 'Supplier Kain', pic: 'fany', flow_transaction: 'livou_transfer', lokasi: 'Gudang', raw_material_id: 10, raw_material_variant_id: 101 },
  ],
  files: [
    { id: 1, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'tahapAkhir', jenis: 'invoiceProduct', kedatangan_id: null, nama: 'inv-prod.pdf', mime: 'application/pdf', ukuran: 10, url: '/uploads/inv-prod.pdf', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 2, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'hpp', jenis: 'kalkulasi-hpp', kedatangan_id: null, nama: 'hpp.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/hpp.jpg', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 3, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'receive', jenis: 'bukti-terima', kedatangan_id: 1, nama: 'terima.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/terima.jpg', created_at: '2026-12-20T00:00:00.000Z' },
    { id: 4, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'receive', jenis: 'surat-jalan', kedatangan_id: 1, nama: 'sj.pdf', mime: 'application/pdf', ukuran: 10, url: '/uploads/sj.pdf', created_at: '2026-12-20T00:00:00.000Z' },
    { id: 5, owner_type: 'fulfillment', owner_id: 'w-baru', store: 'tahapAkhir', jenis: 'invoiceLogistic', kedatangan_id: null, nama: 'inv-log.pdf', mime: 'application/pdf', ukuran: 10, url: '/uploads/inv-log.pdf', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 6, owner_type: 'fulfillment', owner_id: 'w-baru', store: 'tahapAkhir', jenis: 'proofPaymentLogistic', kedatangan_id: null, nama: 'pay-log.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/pay-log.jpg', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 7, owner_type: 'fulfillment', owner_id: 'w-baru', store: 'tahapAkhir', jenis: 'invoiceProduct', kedatangan_id: null, nama: 'inv-prod-wl.pdf', mime: 'application/pdf', ukuran: 10, url: '/uploads/inv-prod-wl.pdf', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 8, owner_type: 'fulfillment', owner_id: 'w-baru', store: 'tahapAkhir', jenis: 'proofPaymentProduct', kedatangan_id: null, nama: 'pay-prod-wl.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/pay-prod-wl.jpg', created_at: '2026-12-18T00:00:00.000Z' },
    { id: 9, owner_type: 'po', owner_id: '51', store: 'po', jenis: 'mutasi', kedatangan_id: null, nama: 'mutasi.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/mutasi-po.jpg', created_at: '2026-12-11T00:00:00.000Z' },
    { id: 10, owner_type: 'po', owner_id: 'po-1', store: 'po', jenis: 'fotoNota', kedatangan_id: null, nama: 'nota-board.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/nota-board.jpg', created_at: '2026-12-16T00:00:00.000Z' },
    { id: 11, owner_type: 'fulfillment', owner_id: 'w-baru', store: 'receive', jenis: 'bukti-terima', kedatangan_id: 1, nama: 'terima-wl.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/terima-wl.jpg', created_at: '2026-12-22T00:00:00.000Z' },
    { id: 12, owner_type: 'po', owner_id: 'po-1', store: 'po', jenis: 'bukti-mutasi-rekening', kedatangan_id: null, nama: 'mutasi-board.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/mutasi-board.jpg', created_at: '2026-12-16T00:00:00.000Z' },
    { id: 13, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'buktiTahap', jenis: 'bukti-mutasi-rekening', kedatangan_id: null, nama: 'mutasi-rekening.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/mutasi-rekening.jpg', created_at: '2026-12-19T00:00:00.000Z' },
    { id: 14, owner_type: 'fulfillment', owner_id: 'p-baru', store: 'buktiTahap', jenis: 'proof-register-plan-pdff', kedatangan_id: null, nama: 'register-plan.pdf', mime: 'application/pdf', ukuran: 10, url: '/uploads/register-plan.pdf', created_at: '2026-12-17T00:00:00.000Z' },
    // Umpan: owner_type salah, workcode sebagai owner, kode shipment sebagai owner.
    { id: 15, owner_type: 'po', owner_id: 'p-baru', store: 'po', jenis: 'invoiceProduct', kedatangan_id: null, nama: 'salah-owner.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/salah-owner.jpg', created_at: '2026-12-19T00:00:00.000Z' },
    { id: 16, owner_type: 'fulfillment', owner_id: 'PDFF_CSC-TOP-99_B-01', store: 'buktiTahap', jenis: 'invoiceProduct', kedatangan_id: null, nama: 'workcode.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/workcode-owner.jpg', created_at: '2026-12-19T00:00:00.000Z' },
    { id: 17, owner_type: 'fulfillment', owner_id: 'SH-TEST-001', store: 'buktiTahap', jenis: 'invoiceLogistic', kedatangan_id: null, nama: 'shipment.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/shipment-owner.jpg', created_at: '2026-12-19T00:00:00.000Z' },
    { id: 18, owner_type: 'fulfillment', owner_id: 'SH-LEGACY-001', store: 'buktiTahap', jenis: 'invoiceLogistic', kedatangan_id: null, nama: 'legacy.jpg', mime: 'image/jpeg', ukuran: 10, url: '/uploads/legacy-shipment.jpg', created_at: '2026-12-19T00:00:00.000Z' },
  ],
  hppSnapshots: [
    { id: 1, card_id: 'p-lama', sumber: 'production', workcode: 'PDFF_CSC-TOP-99_B-00', design_code: 'CSC-TOP-99', batch: 'B-00', pcs: 50, hpp: 5000, harga_jual: 12000, detail: { baris: [{ komponen: 'Kain Uji', keterangan: 'FIFO', biaya: 250000 }], totalBiaya: 250000, pcs: 50 }, created_at: '2026-12-01T00:00:00.000Z' },
  ],
  ddlBelumJalan: false,
};

export const hasilBatas = petakanMasterData({
  register: [{
    id: 200, nama: 'Produk Sama', kategori: 'Top', tipe_produksi: 'sendiri',
    design_code: 'LVU-TOP-200', brand: 'LIVOU', harga: 0,
    created_at: '2026-12-17T00:00:00.000Z', foto_path: 'salah.jpg', varian: [], marketplaces: [], bom: [],
  }],
  production: [{
    kartu: kartu('p-tanpa-bom', 'Produk Sama', 'CSC-TOP-999',
      [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 5000),
    simpanan: simpanan(),
  }],
  whitelabel: [],
  master: {
    materials: [], transactions: [], batches: [], poTransactions: [], files: [], hppSnapshots: [], ddlBelumJalan: true,
    shipments: [{
      id: 99, kode_shipment: 'SH-NOL', tgl_kirim: '2026-12-01', freight_forwarder: '',
      no_invoice_logistic: '', harga_per_kg: 0, total_kg: 0, total_pcs: 0,
      invoices: [{
        id: 991, nama_supplier: 'Supplier', no_invoice_supplier: '', sku_supplier: '',
        qty: 10, harga_per_pcs: 100, mata_uang: 'THB', kurs: 400, subtotal_idr: 400000,
        nama_product: 'Produk Lama', design_code: 'CSC-OLD-99', gram_per_pcs: 0,
      }],
    }],
  },
});

export const hasil = petakanMasterData({
  register,
  production: [
    {
      kartu: productionCard,
      simpanan: simpanan(
        { 'BLK|M': 10, 'BLK|L': 20, 'WHT|M': 30 },
        [
          {
            urut: 1, tanggal: '2026-12-20', lokasi: 'gudang', sumber: 'stok',
            datang: { 'BLK|M': 10, 'BLK|L': 20 }, dicatatOleh: 'Fany', status: 'final',
          },
          {
            urut: 2, tanggal: '2026-12-21', lokasi: 'gudang', sumber: 'stok',
            datang: { 'WHT|M': 30 }, dicatatOleh: 'Fany', status: 'draft',
          },
        ],
      ),
    },
    { kartu: productionCard2, simpanan: simpanan() },
    { kartu: kartuCsc, simpanan: simpanan() },
    { kartu: kartuBomKurang, simpanan: simpanan() },
    { kartu: kartuSatuan, simpanan: simpanan() },
    { kartu: kartuFifoKurang, simpanan: simpanan() },
    { kartu: kartuTanpaCmtPcs, simpanan: simpanan() },
  ],
  whitelabel: [
    {
      kartu: wlCard,
      simpanan: simpanan({}, [{
        urut: 1, tanggal: '2026-12-22', lokasi: 'gudang', sumber: 'stok',
        datang: { 'CRM|M': 38 }, suratJalanQty: 40, dicatatOleh: 'Fany', status: 'final',
      }]),
    },
    { kartu: wlMissing, simpanan: simpanan() },
    { kartu: wlZero, simpanan: simpanan() },
  ],
  master,
});
// FIFO transaksional: kartu tertahan (satuan/BOM/CMT/material generik/pcs)
// sebelum kartu valid tidak mengonsumsi lapisan kain/label kartu valid.
const kartuSatuanLabel = kartu('p-satuan-label', 'Produk Satuan Label', 'CSC-TOP-104',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 5000);
kartuSatuanLabel.dateRequest = '2026-12-01';
const kartuBomDulu = kartu('p-bom-dulu', 'Produk BOM Kurang', 'CSC-TOP-101',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 5000);
kartuBomDulu.dateRequest = '2026-12-02';
const kartuCmtDulu = kartu('p-cmt-dulu', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {});
kartuCmtDulu.dateRequest = '2026-12-03';
const kartuGenerikDulu = kartu('p-generik-dulu', 'Produk Generik', 'CSC-TOP-77',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 5000);
kartuGenerikDulu.detail.kain = [{ nama: 'Kain Generik', satuan: 'yard', perWarna: { BLK: { perPcs: 2 } } }];
kartuGenerikDulu.detail.aksesori = [{ nama: 'Label Uji', varian: '—', berlaku: 'Semua Varian', perPcs: 1, satuan: 'pcs', jenis: 'label' }];
kartuGenerikDulu.dateRequest = '2026-12-04';
const kartuPcsDulu = kartu('p-pcs-dulu', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 0 }] }], {}, 5000);
kartuPcsDulu.dateRequest = '2026-12-05';
const kartuValidBelakangan = kartu('p-valid', 'Produk Baru', 'CSC-TOP-99',
  [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty: 10 }] }], {}, 5000);
kartuValidBelakangan.dateRequest = '2026-12-06';
const masterFifo = {
  materials: master.materials.slice(0, 3),
  transactions: [],
  batches: [
    { id: 1, raw_material_id: 10, qty_sisa: 20, harga_satuan: 100, tgl_masuk: '2026-12-01' },
    { id: 2, raw_material_id: 11, qty_sisa: 100, harga_satuan: 50, tgl_masuk: '2026-12-01' },
    { id: 3, raw_material_id: 12, qty_sisa: 10, harga_satuan: 10, tgl_masuk: '2026-12-01' },
  ],
  shipments: [], poTransactions: [], files: [], hppSnapshots: [], ddlBelumJalan: false,
};
export const hasilFifo = petakanMasterData({
  register,
  production: [kartuSatuanLabel, kartuBomDulu, kartuCmtDulu, kartuGenerikDulu, kartuPcsDulu, kartuValidBelakangan]
    .map((kartu) => ({ kartu, simpanan: simpanan() })),
  whitelabel: [],
  master: masterFifo,
});

// Lapisan harga 0 di depan lapisan berharga: bukan gratis, tidak dilompati.
export const hasilHargaNol = petakanMasterData({
  register,
  production: [{ kartu: kartuValidBelakangan, simpanan: simpanan() }],
  whitelabel: [],
  master: {
    ...masterFifo,
    batches: [
      { id: 1, raw_material_id: 10, qty_sisa: 20, harga_satuan: 0, tgl_masuk: '2026-12-01' },
      { id: 2, raw_material_id: 10, qty_sisa: 20, harga_satuan: 100, tgl_masuk: '2026-12-02' },
      { id: 3, raw_material_id: 11, qty_sisa: 100, harga_satuan: 50, tgl_masuk: '2026-12-01' },
      { id: 4, raw_material_id: 12, qty_sisa: 10, harga_satuan: 10, tgl_masuk: '2026-12-01' },
    ],
  },
});

`;

if (entri.includes('`')) {
  console.error('GAGAL: fixture bundel tidak boleh memuat backtick.');
  process.exit(1);
}

try {
  writeFileSync(
    konfig,
    `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(${JSON.stringify(frontendDir)}, 'src') }, dedupe: ['react', 'react-dom'] },
  build: { ssr: ${JSON.stringify(masuk)}, outDir: ${JSON.stringify(kerja)}, emptyOutDir: true, minify: false, rollupOptions: { output: { format: 'esm', entryFileNames: 'master.mjs' } } },
});
`,
    'utf8'
  );
  writeFileSync(masuk, entri, 'utf8');
  execFileSync('npx', ['vite', 'build', '--config', konfig], {
    cwd: frontendDir,
    stdio: 'pipe',
    encoding: 'utf8',
  });
} catch (e) {
  console.error('GAGAL membangun bundel mapper Master Data');
  console.error(String(e.stdout ?? '') + String(e.stderr ?? e.message ?? e));
  process.exit(1);
}

const { hasil, hasilBatas, hasilFifo, hasilHargaNol } = await import(pathToFileURL(path.join(kerja, 'master.mjs')).href);

// Material: transaksi PO + master yang belum punya transaksi.
const transaksi = hasil.material.find((r) => r.id === 'po-item-501');
const masterWhite = hasil.material.find((r) => r.nama === 'Kain Uji' && r.variasi === 'White');
cek('Material memuat transaksi PO database', !!transaksi, JSON.stringify(hasil.material));
cek('Material transaksi membawa supplier/PIC/flow/bukti nota/finance', transaksi?.supplier === 'Supplier Kain' && transaksi?.pic === 'fany' && transaksi?.flowTransaction === 'livou_transfer' && transaksi?.proofOfInvoice === '/uploads/nota-po.jpg' && transaksi?.financeValidation === '2026-12-11');
cek('Mutasi SS Material dari files metadata', transaksi?.mutasiSs === '/uploads/mutasi-po.jpg', JSON.stringify(transaksi));
cek('Varian master tanpa transaksi tetap otomatis tampil', masterWhite?.qty === 70 && masterWhite?.supplier === '');
cek('Varian yang sudah punya transaksi tidak diduplikasi sebagai master', hasil.material.filter((r) => r.nama === 'Kain Uji' && r.variasi === 'Black').length === 1);

// Product: Register adalah sumber utama, kartu Progress menambah yang belum ada.
cek('Produk Register baru tampil per varian', hasil.product.filter((r) => r.nama === 'Produk Baru').length === 3);
cek('Produk Register tanpa varian tetap tampil', hasil.product.some((r) => r.nama === 'Produk Tanpa Varian' && r.sourceProduction === 'white_label' && r.warna === ''));
cek('Varian kartu White Label yang belum di Register tampil', hasil.product.some((r) => r.kode === 'CSC-IMP-01-CRM-M' && r.sourceProduction === 'white_label'));
cek('Kartu Production tidak menduplikasi varian Register yang sama', hasil.product.filter((r) => r.nama === 'Produk Baru' && r.warna === 'Black' && r.size === 'M').length === 1);

// White Label + HPP.
const wl = hasil.whitelabel.find((r) => r.workcodePdff.includes('CSC-IMP-01'));
cek('Kartu White Label baru tampil dan diperkaya shipment berkode sama', wl?.codeShipment === 'SH-TEST-001' && wl?.logisticName === 'Logistik Uji' && wl?.currency === 'THB');
cek('City-Country tidak ditebak, bukti White Label dari files', wl?.cityCountry === '' && wl?.invoiceLogistic === '/uploads/inv-log.pdf' && wl?.proofPaymentLogistic === '/uploads/pay-log.jpg', JSON.stringify(wl));
cek('Shipment lama tanpa kartu tetap tampil', hasil.whitelabel.some((r) => r.codeShipment === 'SH-LEGACY-001' && r.workcodePdff === ''));
const hppWl = hasil.hpp.find((r) => r.namaProduct === 'Produk Impor Baru');
cek('HPP White Label dari total kartu', dekat(hppWl?.hpp, 102000), JSON.stringify(hppWl));
cek('HPP White Label membawa kurs/supplier/gram shipment', hppWl?.kurs === 400 && hppWl?.skuSupplier === 'SUP-1' && hppWl?.gramPerPcs === 100);
cek('Bukti HPP White Label dari files', hppWl?.proofNotaProduct === '/uploads/inv-prod-wl.pdf' && hppWl?.proofPaymentProduct === '/uploads/pay-prod-wl.jpg' && hppWl?.proofNotaLogistic === '/uploads/inv-log.pdf' && hppWl?.proofPaymentLogistic === '/uploads/pay-log.jpg', JSON.stringify(hppWl));
cek('Total pembayaran belum diisi menghasilkan HPP kosong, bukan nol', hasil.hpp.find((r) => r.namaProduct === 'Produk Belum Bayar')?.hpp === null);
cek('Total pembayaran nol yang memang diisi menghasilkan HPP nol', hasil.hpp.find((r) => r.namaProduct === 'Produk Nol')?.hpp === 0);

// Production Fulfillment table.
const pdff = hasil.productionFulfillment.find((r) => r.id === 'p-baru');
cek('Kartu Production baru tampil di tabel PDFF', !!pdff);
cek('PDFF memakai cutting dan kedatangan final saja', pdff?.cuttingTotalPcs === 60 && pdff?.jumlahDatang === 1 && pdff?.totalRealPcs === 30);
cek('PDFF membedakan Jumlah Upload POS nol dari belum diisi', pdff?.jumlahUploadPos === 0 && hasil.productionFulfillment.find((r) => r.id === 'w-kosong')?.jumlahUploadPos === null);
cek('Bukti PDFF dari files owner fulfillment persis, alias register-plan terpetakan', pdff?.proofRegisterPlanPdff === '/uploads/register-plan.pdf' && pdff?.suratJalan === '/uploads/sj.pdf' && pdff?.invoiceProduct === '/uploads/inv-prod.pdf' && pdff?.proofKalkulasiHpp === '/uploads/hpp.jpg' && pdff?.financeValidateProducts === '' && pdff?.financeValidateLogistics === '', JSON.stringify(pdff));
cek('Bukti mutasi rekening terpetakan ke finance PDFF', pdff?.buktiMutasiRekening === '/uploads/mutasi-rekening.jpg', JSON.stringify(pdff));
cek('Files owner_type salah/workcode/shipment tidak dicocokkan', pdff?.invoiceProduct !== '/uploads/salah-owner.jpg' && pdff?.invoiceProduct !== '/uploads/workcode-owner.jpg' && wl?.invoiceLogistic === '/uploads/inv-log.pdf' && hasil.whitelabel.find((r) => r.codeShipment === 'SH-LEGACY-001')?.invoiceLogistic === null);
cek('HPP Production PDFF dari FIFO + CMT, benang tidak dihitung', dekat(pdff?.hpp, (19000 + 600 + 300000) / 60), JSON.stringify(pdff));
cek('Harga jual PDFF mengikuti margin 2,4', dekat(pdff?.sellingPrice, ((19000 + 600 + 300000) / 60) * 2.4));

// Barang Datang.
cek('Barang Datang hanya kedatangan final', hasil.barangDatang.filter((r) => r.workcodePdff === pdff?.workcodePdff).length === 2);
const datangWl = hasil.barangDatang.find((r) => r.namaProduct === 'Produk Impor Baru');
cek('Barang Datang White Label membandingkan surat jalan', datangWl?.suratJalanQty === 40 && datangWl?.realTerimaQty === 38 && datangWl?.kondisiTerakhir === 'Tidak Sesuai');
cek('Bukti Barang Datang per kedatangan dari files', datangWl?.buktiTerima === '/uploads/terima-wl.jpg' && datangWl?.uploadPos === null, JSON.stringify(datangWl));

// BOM + FIFO.
const kain = hasil.bomHpp.find((r) => r.workcodePdff === pdff?.workcodePdff && r.namaMaterial === 'Kain Uji');
cek('BOM per warna tidak menggandakan usage', kain?.totalUsage === 120, JSON.stringify(kain));
cek('FIFO kain memakai lapisan tertua lebih dulu', dekat(kain?.fifoPricePerUnit, 19000 / 120) && dekat(kain?.totalCost, 19000));
const benang = hasil.bomHpp.find((r) => r.workcodePdff === pdff?.workcodePdff && r.namaMaterial === 'Benang Uji');
cek('Benang tampil di BOM tetapi tidak masuk Total Cost HPP', benang?.totalCost === null && dekat(benang?.fifoPricePerUnit, 50));
const cmt = hasil.bomHpp.find((r) => r.workcodePdff === pdff?.workcodePdff && r.kategori === 'cmt_cost');
cek('CMT kartu menjadi baris BOM + HPP', cmt?.fifoPricePerUnit === 5000 && cmt?.totalUsage === 60 && cmt?.totalCost === 300000);
const kainKartu2 = hasil.bomHpp.find((r) => r.workcodePdff.includes('B-02') && r.namaMaterial === 'Kain Uji');
cek('Lapisan FIFO tidak dipakai ulang untuk kartu berikutnya', kainKartu2?.fifoPricePerUnit === 200 && kainKartu2?.totalCost === 4000, JSON.stringify(kainKartu2));

cek('Produk Register tanpa keputusan BOM tidak menghasilkan HPP CMT saja',
  hasilBatas.productionFulfillment[0]?.hpp === null, JSON.stringify(hasilBatas.productionFulfillment));
cek('Foto Register tidak dipinjam bila design code berbeda walau nama sama',
  hasilBatas.productionFulfillment[0]?.fotoProduct === null);
cek('Nol bawaan shipment lama dibaca belum diisi, bukan logistik gratis',
  hasilBatas.hpp[0]?.pricePerKg === null && hasilBatas.hpp[0]?.gramPerPcs === null && hasilBatas.hpp[0]?.hpp === null,
  JSON.stringify(hasilBatas.hpp));

// PO board: tampil walau belum datang, dedupe id penuh, nota/mutasi files.
const board = hasil.material.filter((r) => r.nama === 'Kain Board Belum Datang');
cek('Item PO board belum datang tampil sekali (dedupe id penuh po-board:card:item)', board.length === 1 && board[0]?.id === 'po-board:po-1:601', JSON.stringify(board));
cek('Item id sama di kartu PO lain tidak ikut ter-dedupe', hasil.material.some((r) => r.id === 'po-board:po-2:601' && r.nama === 'Kain Board Kartu Lain'));
cek('Item PO board membawa stage dan nota/mutasi files owner po', board[0]?.status === 'ordered' && board[0]?.proofOfInvoice === '/uploads/nota-board.jpg' && board[0]?.mutasiSs === '/uploads/mutasi-board.jpg', JSON.stringify(board[0]));
cek('PO lama tidak dobel dari poTransactions', hasil.material.filter((r) => r.id === 'po-item-501').length === 1);
cek('Item board belum datang tidak menutupi stok master varian', masterWhite?.qty === 70 && hasil.material.some((r) => r.sumber === 'master' && r.nama === 'Kain Belum Datang' && r.qty === 33));
cek('Item board sudah datang menutupi baris master variannya', hasil.material.filter((r) => r.nama === 'Kain Sudah Datang').length === 1 && hasil.material.find((r) => r.nama === 'Kain Sudah Datang')?.sumber === 'po-board');

// Alasan HPP spesifik per kartu.
const pdffCsc = hasil.productionFulfillment.find((r) => r.id === 'p-csc');
cek('Kartu CSC belum Register: HPP kosong + alasan design code', pdffCsc?.hpp === null && pdffCsc?.hppAlasan?.some((a) => a.includes('belum terdaftar di Register') && a.includes('CSC-TOP-77')), JSON.stringify(pdffCsc?.hppAlasan));
cek('Kain generik belum terhubung disebut namanya', pdffCsc?.hppAlasan?.some((a) => a.includes('Kain Generik') && a.includes('belum terhubung')), JSON.stringify(pdffCsc?.hppAlasan));
cek('CMT terisi tidak dituduh kosong', !pdffCsc?.hppAlasan?.some((a) => a.includes('Ongkos jahit')));
const pdffBom = hasil.productionFulfillment.find((r) => r.id === 'p-bom-kurang');
cek('BOM belum lengkap menyebut warna dan jenis belum diputuskan', pdffBom?.hpp === null && pdffBom?.hppAlasan?.some((a) => a.includes('Black') && a.includes('ecer') && a.includes('hak kait') && a.includes('belum diputuskan')), JSON.stringify(pdffBom?.hppAlasan));
const pdffSatuan = hasil.productionFulfillment.find((r) => r.id === 'p-satuan');
cek('Satuan tak sebanding disebut dua-duanya', pdffSatuan?.hpp === null && pdffSatuan?.hppAlasan?.some((a) => a.includes('meter') && a.includes('yard')), JSON.stringify(pdffSatuan?.hppAlasan));
const pdffFifo = hasil.productionFulfillment.find((r) => r.id === 'p-fifo-kurang');
cek('FIFO kurang menyebut butuh vs tersedia per material', pdffFifo?.hpp === null && pdffFifo?.hppAlasan?.some((a) => a.includes('FIFO') && a.includes('Kain Uji') && a.includes('butuh') && a.includes('tersedia')), JSON.stringify(pdffFifo?.hppAlasan));
const pdffKosong = hasil.productionFulfillment.find((r) => r.id === 'p-kosong');
cek('Pcs kosong dan CMT kosong dua-duanya jadi alasan', pdffKosong?.hppAlasan?.some((a) => a.includes('Pcs')) && pdffKosong?.hppAlasan?.some((a) => a.includes('Ongkos jahit')), JSON.stringify(pdffKosong?.hppAlasan));
cek('Kartu terhitung tidak punya alasan dan punya detail perhitungan', pdff?.hppAlasan?.length === 0 && pdff?.hppDetail?.totalBiaya > 0 && pdff?.hppDetail?.baris?.length >= 3, JSON.stringify(pdff?.hppDetail));
const bomCsc = hasil.bomHpp.filter((r) => r.workcodePdff === pdffCsc?.workcodePdff);
cek('Baris BOM+HPP kartu CSC membawa hppAlasan', bomCsc.length > 0 && bomCsc.every((r) => Array.isArray(r.hppAlasan)), JSON.stringify(bomCsc));
const wlKosong = hasil.hpp.find((r) => r.namaProduct === 'Produk Belum Bayar');
cek('HPP White Label kosong beralasan spesifik payment', wlKosong?.hppAlasan?.some((a) => a.includes('payment product')) && wlKosong?.hppAlasan?.some((a) => a.includes('payment logistic')), JSON.stringify(wlKosong?.hppAlasan));
cek('Snapshot dan ddlBelumJalan diteruskan mapper', hasil.hppSnapshots?.length === 1 && hasil.hppSnapshots[0].designCode === 'CSC-TOP-99' && hasil.ddlBelumJalan === false && hasilBatas.ddlBelumJalan === true);
cek('kartuHpp memuat kartu Production dan White Label live', hasil.kartuHpp?.some((r) => r.id === 'p-baru' && r.sumber === 'production') && hasil.kartuHpp?.some((r) => r.id === 'w-baru' && r.sumber === 'white_label'), JSON.stringify(hasil.kartuHpp?.map((r) => r.id)));

// FIFO transaksional + harga lapisan belum tercatat.
const fifoValid = hasilFifo.productionFulfillment.find((r) => r.id === 'p-valid');
cek('Kartu tertahan tidak mengonsumsi FIFO kartu valid berikutnya', dekat(fifoValid?.hpp, 5210), JSON.stringify(hasilFifo.productionFulfillment.map((r) => [r.id, r.hpp, r.hppAlasan])));
cek('Kartu satuan/BOM/CMT/generik/pcs tertahan semua beralasan', ['p-satuan-label','p-bom-dulu','p-cmt-dulu','p-generik-dulu','p-pcs-dulu'].every((id) => { const r = hasilFifo.productionFulfillment.find((x) => x.id === id); return r?.hpp === null && r.hppAlasan.length > 0; }));
const hargaNol = hasilHargaNol.productionFulfillment.find((r) => r.id === 'p-valid');
cek('Lapisan FIFO harga 0 adalah harga belum ada, bukan HPP gratis', hargaNol?.hpp === null && hargaNol.hppAlasan.some((a) => a.includes('Harga FIFO') && a.includes('belum ada')), JSON.stringify(hargaNol?.hppAlasan));

// Label Stage PO + kolom proof register plan kondisional.
const isiMaterial = readFileSync(path.join(frontendDir, 'src/pages/Material.tsx'), 'utf8');
cek('Kolom Material berlabel Stage PO', isiMaterial.includes("label: 'Stage PO'") && !isiMaterial.includes('Status PO'));
const isiPdff = readFileSync(path.join(frontendDir, 'src/pages/ProductionFulfillment.tsx'), 'utf8');
cek('Kolom Proof Register Plan hanya tampil bila ada metadata', isiPdff.includes('adaProofRegisterPlan') && isiPdff.includes('buktiMutasiRekening'));

// Tujuh halaman tidak boleh lagi membawa banner/data contoh.
for (const file of [
  'Material.tsx',
  'Product.tsx',
  'Whitelabel.tsx',
  'ProductionFulfillment.tsx',
  'HppPratinjau.tsx',
  'BarangDatang.tsx',
  'BomHpp.tsx',
]) {
  const isi = readFileSync(path.join(frontendDir, 'src/pages', file), 'utf8');
  cek(`${file} tanpa BannerPratinjau/barisContoh`, !isi.includes('BannerPratinjau') && !isi.includes('barisContoh'));
}

if (gagal.length) {
  console.error(`\n${gagal.length} check gagal.`);
  process.exit(1);
}
console.log('\nSemua check Master Data lulus.');
