/**
 * Smoke test Report "HPP & Harga Jual" live.
 *
 * Baris berasal dari mapper Master Data (kartu Production/White Label +
 * Register + FIFO + snapshot), bukan KARTU_* contoh, BARIS_SHIPMENT_CONTOH,
 * RIWAYAT_CONTOH, atau HARGA_FIFO. Yang dijaga:
 *   1. current row per kartu + HPP/alasan spesifik mapper;
 *   2. riwayat snapshot se-design, batch lama bisa dibuka, current belum
 *      tersimpan ditandai jujur, perubahan dari snapshot sebelumnya;
 *   3. payload POST snapshot hanya baris terhitung yang belum tersimpan;
 *   4. gerbang popup: White Label dari tahapAkhir (shipment contoh diabaikan),
 *      Production tanpa CMT macet, kain generik tanpa harga tidak dihargai;
 *   5. halaman SSR menampilkan loading live, bukan banner data contoh;
 *      SeksiHppPrice White Label dari tahapAkhir, Production memuat FIFO.
 *
 * Jalankan dari root: node tests/smoke-hpp-harga-jual.mjs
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
const norm = (t) => String(t).replace(/ /g, ' ');

mkdirSync(path.join(frontendDir, 'node_modules', '.tmp'), { recursive: true });
const kerja = mkdtempSync(path.join(frontendDir, 'node_modules', '.tmp', 'smoke-hpp-'));
const nama = path.basename(kerja);
const konfig = path.join(frontendDir, `_${nama}.vite.config.ts`);
const masuk = path.join(frontendDir, `_${nama}.entry.tsx`);
const bersihkan = () => {
  rmSync(kerja, { recursive: true, force: true });
  for (const f of [konfig, masuk]) rmSync(f, { force: true });
};
process.on('exit', bersihkan);

const entri = `
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import App from './src/App';
import { petakanMasterData } from './src/lib/masterData';
import {
  susunBaris, payloadSnapshot, fingerprintSnapshot,
  IsiPopupHarga, formatDelta, skuDariDesign,
} from './src/pages/HppHargaJual';
import {
  gerbangHpp, hasilHppLiveUntukKartu, hppWhiteLabelKartu, HARGA_FIFO,
} from './src/pages/production-fulfillment/hpp';
import SeksiHppPrice from './src/pages/production-fulfillment/SeksiHppPrice';
import KartuFulfillment from './src/pages/production-fulfillment/KartuFulfillment';
import { IsiPopup } from './src/pages/production-fulfillment/PopupKartu';

const simpanan = () => ({
  cuttingPcs: {}, kedatangan: [], riwayatKembalikan: [],
  disetujuiCutting: false, sudahLewat: [], temuanTertutup: [],
});
const kartu = (id, productName, designCode, tahapAkhir = {}, ongkosJahit, qty = 10) => ({
  id, stage: 'hpp-price', productName, brand: 'CASSCA',
  workcode: 'PDFF_' + designCode + '_B-01', batch: 'B-01',
  kategoriVendor: 'Konveksi', namaVendor: 'Vendor Uji',
  dateRequest: '2026-12-17', pic: 'Fany', inisial: 'F',
  detail: {
    designCode, kategori: 'Top', dibuatOleh: 'Fany', tanggalDibuat: '2026-12-17',
    warna: [{ nama: 'Black', kode: 'BLK', pcs: [{ ukuran: 'M', qty }] }],
    labelTersedia: {}, aksesori: [], kain: [],
    ...(ongkosJahit === undefined ? {} : { ongkosJahit: { perPcs: ongkosJahit } }),
  },
  tahapAkhir,
});

const register = [{
  id: 99, nama: 'Produk Baru', kategori: 'Top', tipe_produksi: 'sendiri',
  design_code: 'LVU-TOP-99', brand: 'CASSCA', harga: 0,
  created_at: '2026-12-17T00:00:00.000Z', foto_path: null,
  varian: [{ id: 901, warna: 'Black', warna_kode: 'BLK', size: 'M', sku: 'LVU-TOP-99-BLK-M', stok: 0, hpp_saat_ini: 0 }],
  marketplaces: [],
  bom: [
    { id: 1, variant_id: 901, raw_material_id: 10, qty_per_pcs: 2, no_need: false, nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard', warna: 'Black', warna_kode: 'BLK', size: 'M' },
    ...['ecer','benang jahit','benang obras','hak kait','kancing','resleting','label','karet','renda','pita','kain keras','kain furing','kain pelapis'].map((jenis, j) => ({
      id: 10 + j, variant_id: 901, raw_material_id: null, qty_per_pcs: 0, no_need: true,
      nama: null, tipe: null, jenis, satuan: null, warna: 'Black', warna_kode: 'BLK', size: 'M',
    })),
  ],
}];

const kartuProd = kartu('p-1', 'Produk Baru', 'CSC-TOP-99', {}, 5000);
kartuProd.detail.pricingHargaJual = { operasional: 10, manpower: 5, marketing: 15, creative: 5, marketplaceFee: 15 };
const kartuCsc = kartu('p-csc', 'Produk CSC', 'CSC-TOP-77', {}, 15000);
kartuCsc.detail.kain = [{ nama: 'Kain Generik', satuan: 'yard', perWarna: { BLK: { perPcs: 2 } } }];
const kartuWl = kartu('w-1', 'Produk Impor', 'CSC-IMP-01',
  { kodeShipmentLivou: 'SH-1', totalPaymentProduct: 4000000, totalPaymentLogistic: 80000 }, undefined, 40);
const kartuWlKosong = kartu('w-2', 'Produk Belum Bayar', 'CSC-IMP-02', {}, undefined, 10);

const data = petakanMasterData({
  register,
  production: [
    { kartu: kartuProd, simpanan: simpanan() },
    { kartu: kartuCsc, simpanan: simpanan() },
  ],
  whitelabel: [
    { kartu: kartuWl, simpanan: simpanan() },
    { kartu: kartuWlKosong, simpanan: simpanan() },
  ],
  master: {
    materials: [{
      id: 10, kode_bahan: 'KB-10', nama: 'Kain Uji', tipe: 'kain', jenis: 'roll', satuan: 'yard',
      stok: 100, lokasi: 'Gudang', foto_path: null, harga_terakhir: 100,
      created_at: '2026-12-01T00:00:00.000Z', updated_at: null, variants: [],
    }],
    transactions: [],
    batches: [{ id: 1, raw_material_id: 10, qty_sisa: 100, harga_satuan: 100, tgl_masuk: '2026-12-01' }],
    shipments: [],
    poTransactions: [],
    files: [],
    hppSnapshots: [
      { id: 1, card_id: 'p-lama', sumber: 'production', workcode: 'PDFF_CSC-TOP-99_B-00', design_code: 'CSC-TOP-99', batch: 'B-00', pcs: 10, hpp: 4000, harga_jual: 9600, detail: { baris: [{ komponen: 'Kain Uji', keterangan: 'FIFO lama', kebutuhan: 20, satuan: 'yard', harga: 1000, biaya: 20000 }, { komponen: 'Ongkos Jahit', keterangan: 'CMT', kebutuhan: 10, satuan: 'pcs', harga: 2000, biaya: 20000 }], totalBiaya: 40000, pcs: 10 }, created_at: '2026-12-01T00:00:00.000Z' },
    ],
    ddlBelumJalan: false,
  },
});

export const baris = susunBaris(data);
export const skuLangsung = skuDariDesign('LVU-TOP-99');
export const snapshots = data.hppSnapshots;
export const payload = payloadSnapshot(baris, snapshots);
export const fingerprint = fingerprintSnapshot(payload);
export const fingerprintLagi = fingerprintSnapshot(payloadSnapshot(baris, snapshots));

const prod = baris.find((b) => b.id === 'p-1');
const csc = baris.find((b) => b.id === 'p-csc');
const wl = baris.find((b) => b.id === 'w-1');
export const popupProd = prod ? renderToStaticMarkup(<IsiPopupHarga baris={prod} />) : '';
export const popupProdRiwayat = prod ? renderToStaticMarkup(<IsiPopupHarga baris={prod} tabAwal="riwayat" />) : '';
export const popupCsc = csc ? renderToStaticMarkup(<IsiPopupHarga baris={csc} />) : '';
export const deltaProd = prod ? formatDelta(prod.hpp, 4000) : '';

export const halaman = renderToStaticMarkup(
  <MemoryRouter initialEntries={['/modul/hpp-harga-jual']}><App /></MemoryRouter>
);

// Gerbang popup: shipment contoh yang diteruskan pemanggil lama diabaikan.
export const gerbangWlContoh = gerbangHpp(kartuWl, 'whitelabel', undefined, {
  actualIdrPaidProduct: 999, actualIdrPaidLogistic: 1, totalPcs: 1,
});
export const gerbangWlKosong = gerbangHpp(kartuWlKosong, 'whitelabel', undefined, {
  actualIdrPaidProduct: 4000000, actualIdrPaidLogistic: 80000, totalPcs: 40,
});
export const gerbangCsc = gerbangHpp(kartuCsc, 'production', kartuCsc.detail.ongkosJahit);
const kartuTanpaCmt = kartu('p-x', 'Produk Baru', 'CSC-TOP-99', {}, undefined);
export const gerbangTanpaCmt = gerbangHpp(kartuTanpaCmt, 'production', undefined);
export const wlLive = hppWhiteLabelKartu(kartuWl);
export const hargaFifoContoh = HARGA_FIFO;

export const seksiWl = renderToStaticMarkup(
  <SeksiHppPrice kartu={kartuWl} sumber="whitelabel" bukti={{}} />
);
export const seksiProd = renderToStaticMarkup(
  <SeksiHppPrice kartu={kartuCsc} sumber="production" bukti={{}} />
);
// ===== Gerbang/badge/popup/seksi dari hasil mapper live yang sama =====
const perKartuLive = new Map(data.kartuHpp.map((r) => [r.id, r]));
const liveSiap = { status: 'siap', perKartu: perKartuLive, error: null, refresh: () => {} };
const liveMemuat = { status: 'memuat', perKartu: new Map(), error: null, refresh: () => {} };
const liveError = { status: 'error', perKartu: new Map(), error: 'tunnel putus', refresh: () => {} };
export const gerbangLiveSiap = gerbangHpp(kartuProd, 'production', kartuProd.detail.ongkosJahit, undefined, {
  hasilLive: hasilHppLiveUntukKartu(kartuProd, perKartuLive.get('p-1')),
  keadaanLive: liveSiap,
});
export const gerbangLiveMemuat = gerbangHpp(kartuProd, 'production', kartuProd.detail.ongkosJahit, undefined, {
  hasilLive: null, keadaanLive: liveMemuat,
});
export const gerbangLiveError = gerbangHpp(kartuProd, 'production', kartuProd.detail.ongkosJahit, undefined, {
  hasilLive: null, keadaanLive: liveError,
});
export const gerbangLiveCsc = gerbangHpp(kartuCsc, 'production', kartuCsc.detail.ongkosJahit, undefined, {
  hasilLive: hasilHppLiveUntukKartu(kartuCsc, perKartuLive.get('p-csc')),
  keadaanLive: liveSiap,
});
const kartuCmtEdit = kartu('p-1', 'Produk Baru', 'CSC-TOP-99', {}, undefined);
export const hasilCmtKosong = hasilHppLiveUntukKartu(kartuCmtEdit, perKartuLive.get('p-1'));
export const hasilCmtDiisi = hasilHppLiveUntukKartu(kartuProd, perKartuLive.get('p-1'));

const konteksBadge = (sumber, hppLive, buktiHpp = {}) => ({
  sumber, cuttingPcs: {}, bahanTerkunci: {}, buktiCutting: {}, buktiHpp,
  buktiTahap: {}, kedatangan: {}, temuanTertutup: {}, hppLive,
});
const buktiHppLengkap = (id) => ({
  [id]: {
    'kalkulasi-hpp': [{ nama: 'hpp.pdf', ukuran: 1, tipe: 'application/pdf', url: '/x' }],
    'kalkulasi-selling-price': [{ nama: 'sp.pdf', ukuran: 1, tipe: 'application/pdf', url: '/y' }],
  },
});
export const badgeLiveSiap = renderToStaticMarkup(
  <KartuFulfillment kartu={kartuProd} stageId="hpp-price" onBuka={() => {}}
    konteks={konteksBadge('production', liveSiap, buktiHppLengkap('p-1'))} />
);
export const badgeLiveMemuat = renderToStaticMarkup(
  <KartuFulfillment kartu={kartuProd} stageId="hpp-price" onBuka={() => {}}
    konteks={konteksBadge('production', liveMemuat, buktiHppLengkap('p-1'))} />
);
export const badgeLiveError = renderToStaticMarkup(
  <KartuFulfillment kartu={kartuProd} stageId="hpp-price" onBuka={() => {}}
    konteks={konteksBadge('production', liveError, buktiHppLengkap('p-1'))} />
);
export const badgeWlPayment = renderToStaticMarkup(
  <KartuFulfillment kartu={kartuWl} stageId="hpp-price" onBuka={() => {}}
    konteks={{ ...konteksBadge('whitelabel', undefined, buktiHppLengkap('w-1')),
      barisHpp: [
        { namaProduct: 'Produk Impor', actualIdrPaidProduct: 1, actualIdrPaidLogistic: 1, totalPcs: 1, codeShipment: 'A', currency: 'THB', kurs: 1, namaSupplier: 'X' },
        { namaProduct: 'Produk Impor', actualIdrPaidProduct: 2, actualIdrPaidLogistic: 2, totalPcs: 1, codeShipment: 'B', currency: 'THB', kurs: 1, namaSupplier: 'Y' },
      ] }} />
);

const aksiUji = new Proxy({}, { get: () => () => {} });
const renderHppUji = (props) => <SeksiHppPrice {...props} />;
const popupHppLive = (hppLive) => renderToStaticMarkup(
  <IsiPopup kartu={kartuProd} stage={{ id: 'hpp-price', label: 'HPP & Price' }}
    stageBerikutnya={{ id: 'upload', label: 'Upload' }} sumber="production"
    aksi={aksiUji} renderHpp={renderHppUji} hppLive={hppLive} />
);
export const popupLiveSiap = popupHppLive(liveSiap);
export const popupLiveMemuat = popupHppLive(liveMemuat);
export const popupLiveError = popupHppLive(liveError);

export const seksiLiveSiap = renderToStaticMarkup(
  <SeksiHppPrice kartu={kartuProd} sumber="production" bukti={{}} hppLive={liveSiap} />
);
export const seksiLiveError = renderToStaticMarkup(
  <SeksiHppPrice kartu={kartuProd} sumber="production" bukti={{}} hppLive={liveError} />
);

// ===== Snapshot: fingerprint lengkap, riwayat current, delta =====
const kartuHppProd = data.kartuHpp.find((r) => r.id === 'p-1');
const snapPersis = {
  id: 'snap-persis', cardId: 'p-1', sumber: 'production',
  workcode: kartuHppProd.workcode, designCode: kartuHppProd.designCode,
  batch: kartuHppProd.batch, pcs: kartuHppProd.pcs, hpp: kartuHppProd.hpp,
  hargaJual: kartuHppProd.hargaJual, detail: kartuHppProd.detail,
  createdAt: '2026-12-18T00:00:00.000Z',
};
const snapLama = { ...snapshots[0] };
export const payloadBatchBeda = payloadSnapshot(baris, [{ ...snapPersis, batch: 'B-02' }]);
export const payloadDetailBeda = payloadSnapshot(baris, [{
  ...snapPersis,
  detail: { ...snapPersis.detail, baris: snapPersis.detail.baris.map((b, i) => i === 0 ? { ...b, biaya: (b.biaya ?? 0) + 1 } : b) },
}]);
export const payloadHargaBeda = payloadSnapshot(baris, [{ ...snapPersis, hargaJual: snapPersis.hargaJual + 1 }]);
export const payloadPersis = payloadSnapshot(baris, [snapPersis]);
const payloadTermasukP1 = (snap) =>
  payloadSnapshot(baris, [snap]).snapshots.some((x) => x.card_id === 'p-1');
export const fingerprintBeda = {
  workcode: payloadTermasukP1({ ...snapPersis, workcode: 'LAIN' }),
  design: payloadTermasukP1({ ...snapPersis, designCode: 'LAIN' }),
  sumber: payloadTermasukP1({ ...snapPersis, sumber: 'white_label' }),
  batch: payloadTermasukP1({ ...snapPersis, batch: 'B-99' }),
};
const barisDenganSnapshot = (hppSnapshots) =>
  susunBaris({ ...data, hppSnapshots }).find((b) => b.id === 'p-1');
export const riwayatCurrentBeda = barisDenganSnapshot([
  snapLama,
  { ...snapPersis, id: 'snap-sendiri-lama', hpp: 4000, hargaJual: 9600 },
]).riwayat;
export const riwayatCurrentSama = barisDenganSnapshot([snapLama, snapPersis]).riwayat;
export const deltaTerakhir = barisDenganSnapshot([
  { ...snapLama, id: 'snap-awal', hpp: 1000 },
  { ...snapPersis, id: 'snap-tengah', cardId: 'p-lain', hpp: 4000, hargaJual: 9600 },
]).perubahan;
export const deltaTercatat = barisDenganSnapshot([snapLama, snapPersis]).perubahan;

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
  build: { ssr: ${JSON.stringify(masuk)}, outDir: ${JSON.stringify(kerja)}, emptyOutDir: true, minify: false, rollupOptions: { output: { format: 'esm', entryFileNames: 'hpp.mjs' } } },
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
  console.error('GAGAL membangun bundel smoke HPP');
  console.error(String(e.stdout ?? '') + String(e.stderr ?? e.message ?? e));
  process.exit(1);
}

const hasil = await import(pathToFileURL(path.join(kerja, 'hpp.mjs')).href);
const { baris } = hasil;
const prod = baris.find((b) => b.id === 'p-1');
const csc = baris.find((b) => b.id === 'p-csc');
const wl = baris.find((b) => b.id === 'w-1');
const wlKosong = baris.find((b) => b.id === 'w-2');

// HPP Production: kain 20 yard x 100 + CMT 5000x10 = 52000 / 10 = 5200.
cek('baris current per kartu live', baris.length === 4 && prod?.sumber === 'Production' && wl?.sumber === 'White Label', JSON.stringify(baris.map((b) => b.id)));
cek('HPP Production dari Register+FIFO+CMT, harga jual final pricing kartu 50%', dekat(prod?.hpp, 5200) && dekat(prod?.hargaJual, 7800), JSON.stringify(prod));
cek('SKU dari design code tanpa prefix ganda', prod?.sku === 'LVU-TOP-99' && hasil.skuLangsung === 'LVU-TOP-99', prod?.sku + '/' + hasil.skuLangsung);
cek('kartu CSC tertahan beralasan Register dan kain generik', csc?.hpp === null && csc?.status === 'Tertahan' && csc.alasanList.some((a) => a.includes('belum terdaftar di Register')) && csc.alasanList.some((a) => a.includes('Kain Generik')), JSON.stringify(csc?.alasanList));
cek('HPP White Label dari tahapAkhir dibagi pcs kartu', dekat(wl?.hpp, 102000), JSON.stringify(wl));
cek('White Label belum bayar tertahan beralasan payment', wlKosong?.hpp === null && wlKosong.alasanList.some((a) => a.includes('payment product')) && wlKosong.alasanList.some((a) => a.includes('payment logistic')), JSON.stringify(wlKosong?.alasanList));
cek('tidak ada HPP nol karangan', baris.every((b) => b.hpp === null || b.hpp > 0));

// Riwayat: snapshot B-00 lama + current B-01 belum tersimpan, delta vs 4000.
cek('riwayat snapshot lama plus current jujur', prod?.riwayat.length === 2 && prod.riwayat[0].batch === 'B-00' && prod.riwayat[1].ini === true && prod.riwayat[1].belumSnapshot === true, JSON.stringify(prod?.riwayat));
cek('perubahan HPP dari snapshot sebelumnya se-design', dekat(prod?.perubahan, 30), String(prod?.perubahan));
cek('popup perhitungan menampilkan rincian FIFO dan CMT', norm(hasil.popupProd).includes('Kain Uji') && norm(hasil.popupProd).includes('Ongkos Jahit'));
cek('popup riwayat menampilkan batch lama dan delta', hasil.popupProdRiwayat.includes('B-00') && hasil.popupProdRiwayat.includes(hasil.deltaProd), hasil.deltaProd);
cek('popup tertahan menampilkan alasan spesifik', hasil.popupCsc.includes('belum terdaftar di Register') && hasil.popupCsc.includes('Kain Generik'));

// Payload snapshot: hanya p-1 dan w-1 terhitung; fingerprint stabil.
cek('payload snapshot hanya baris terhitung', hasil.payload.snapshots.length === 2 && hasil.payload.snapshots.every((s) => s.hpp > 0 && s.detail), JSON.stringify(hasil.payload));
cek('fingerprint snapshot stabil untuk anti-loop', hasil.fingerprint !== '' && hasil.fingerprint === hasil.fingerprintLagi);

// Gerbang popup live.
cek('gerbang White Label mengabaikan shipment contoh', dekat(hasil.gerbangWlContoh.hpp, 102000), JSON.stringify(hasil.gerbangWlContoh));
cek('gerbang White Label kosong tetap macet walau ada contoh', hasil.gerbangWlKosong.bolehLanjut === false && hasil.gerbangWlKosong.hpp === null);
cek('gerbang Production kain generik tidak dihargai', hasil.gerbangCsc.bolehLanjut === false && hasil.gerbangCsc.hpp === null && hasil.gerbangCsc.alasanList.some((a) => a.includes('Kain Generik')));
cek('gerbang Production tanpa CMT macet', hasil.gerbangTanpaCmt.bolehLanjut === false && hasil.gerbangTanpaCmt.alasanList.some((a) => a.includes('Ongkos jahit')));
cek('HARGA_FIFO contoh kosong', Object.keys(hasil.hargaFifoContoh).length === 0);

// Halaman + seksi SSR.
cek('halaman Report loading live tanpa banner contoh', hasil.halaman.includes('Memuat kartu Production') && !hasil.halaman.includes('data contoh'));
cek('seksi White Label angka tahapAkhir', norm(hasil.seksiWl).includes('102.000') || norm(hasil.seksiWl).includes('102000'), norm(hasil.seksiWl).slice(0, 400));
cek('seksi Production memuat Register FIFO bukan harga contoh', hasil.seksiProd.includes('Memuat Register dan lapisan FIFO'));

// Gerbang/badge/popup/seksi live bersama.
cek('gerbang live siap memakai hasil mapper', hasil.gerbangLiveSiap.bolehLanjut === true && dekat(hasil.gerbangLiveSiap.hpp, 5200), JSON.stringify(hasil.gerbangLiveSiap));
cek('gerbang live memuat menahan kartu', hasil.gerbangLiveMemuat.bolehLanjut === false && hasil.gerbangLiveMemuat.alasan.includes('sedang dimuat'));
cek('gerbang live error menahan kartu', hasil.gerbangLiveError.bolehLanjut === false && hasil.gerbangLiveError.alasan.includes('tunnel putus'));
cek('gerbang live CSC memakai alasan mapper Register', hasil.gerbangLiveCsc.bolehLanjut === false && hasil.gerbangLiveCsc.alasanList.some((a) => a.includes('belum terdaftar di Register')));
cek('hasil live CMT kosong tertahan lalu terhitung saat diisi', hasil.hasilCmtKosong.hpp === null && hasil.hasilCmtKosong.alasan.some((a) => a.includes('Ongkos jahit')) && dekat(hasil.hasilCmtDiisi.hpp, 5200));
cek('badge HPP live siap lengkap', hasil.badgeLiveSiap.includes('Bukti HPP lengkap'), hasil.badgeLiveSiap.slice(0, 300));
cek('badge HPP live memuat jujur', hasil.badgeLiveMemuat.includes('Memuat Register/FIFO') && !hasil.badgeLiveMemuat.includes('Bukti HPP lengkap'));
cek('badge HPP live error jujur', hasil.badgeLiveError.includes('Register/FIFO gagal dimuat'));
cek('badge White Label payment live abaikan shipment ambigu', hasil.badgeWlPayment.includes('Bukti HPP lengkap'));
cek('popup Lanjut live siap terbuka', !/disabled=""[^>]*>Lanjut ke Upload/.test(hasil.popupLiveSiap) && hasil.popupLiveSiap.includes('Lanjut ke Upload'), hasil.popupLiveSiap.slice(Math.max(0, hasil.popupLiveSiap.indexOf('Lanjut ke Upload') - 500), hasil.popupLiveSiap.indexOf('Lanjut ke Upload') + 100));
cek('popup Lanjut live memuat terkunci', /disabled=""[^>]*>Lanjut ke Upload/.test(hasil.popupLiveMemuat));
cek('popup Lanjut live error terkunci', /disabled=""[^>]*>Lanjut ke Upload/.test(hasil.popupLiveError));
cek('seksi HPP live siap menampilkan angka mapper', norm(hasil.seksiLiveSiap).includes('5.200') || norm(hasil.seksiLiveSiap).includes('5200'), norm(hasil.seksiLiveSiap).slice(0, 400));
cek('seksi HPP live error jujur bisa dicoba lagi', hasil.seksiLiveError.includes('belum bisa dimuat') && hasil.seksiLiveError.includes('Coba lagi'));

// Snapshot fingerprint/riwayat/delta.
cek('snapshot batch beda tetap tersimpan', hasil.payloadBatchBeda.snapshots.some((x) => x.card_id === 'p-1' && x.batch === 'B-01'));
cek('snapshot detail beda tetap tersimpan', hasil.payloadDetailBeda.snapshots.some((x) => x.card_id === 'p-1'));
cek('snapshot harga jual beda tetap tersimpan', hasil.payloadHargaBeda.snapshots.some((x) => x.card_id === 'p-1'));
cek('snapshot sama persis tidak disimpan ulang', !hasil.payloadPersis.snapshots.some((x) => x.card_id === 'p-1'));
cek('fingerprint snapshot mencakup workcode design sumber batch', Object.values(hasil.fingerprintBeda).every(Boolean), JSON.stringify(hasil.fingerprintBeda));
cek('riwayat current beda dari snapshot terakhir tampil', hasil.riwayatCurrentBeda.length === 3 && hasil.riwayatCurrentBeda[2].belumSnapshot === true && hasil.riwayatCurrentBeda[2].ini === true);
cek('riwayat current sama persis tidak dobel', hasil.riwayatCurrentSama.length === 2 && hasil.riwayatCurrentSama.every((e) => !e.belumSnapshot));
cek('delta snapshot dari snapshot terakhir se-design', dekat(hasil.deltaTerakhir, 30), String(hasil.deltaTerakhir));
cek('delta snapshot tercatat terhadap sebelumnya', dekat(hasil.deltaTercatat, 30), String(hasil.deltaTercatat));

// Sumber tidak boleh membawa fixture lagi.
for (const [file, pola] of [
  ['src/pages/HppHargaJual.tsx', ['KARTU_PRODUCTION', 'KARTU_WHITELABEL', 'BARIS_SHIPMENT_CONTOH', 'RIWAYAT_CONTOH', 'HARGA_FIFO']],
  ['src/pages/production-fulfillment/SeksiHppPrice.tsx', ['BARIS_SHIPMENT_CONTOH', 'barisShipmentUntuk', 'HARGA_FIFO']],
  ['src/pages/production-fulfillment/hpp.ts', ['Kain Chiffon', '42000']],
]) {
  const isi = readFileSync(path.join(frontendDir, file), 'utf8');
  cek(`${file} tanpa fixture HPP`, pola.every((p) => !isi.includes(p)), pola.join(','));
}

if (gagal.length) {
  console.error(`\n${gagal.length} check gagal.`);
  process.exit(1);
}
console.log('\nSemua check HPP & Harga Jual live lulus.');
