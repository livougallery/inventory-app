/**
 * Smoke test seam mapper/API frontend live-semua (PO + bukti + Kunci).
 *
 * Yang diuji fungsi ASLI dari lib/liveSemuaApi.ts + data-po/data-kanban,
 * bukan salinannya: pemetaan kartu PO server<->layar (termasuk item arrived
 * dan id berkas), pengelompokan metadata berkas ke empat store, checklist
 * Kunci, id kedatangan deterministik, dan penolakan item tanpa master.
 *
 * Cara pakai (dari folder frontend/):
 *   node ../tests/smoke-live-semua-frontend.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend');
const gagal = [];
const ok = (l) => console.log(`  OK   ${l}`);
const salah = (l, d) => {
  gagal.push(l);
  console.log(`  GAGAL ${l} — ${d}`);
};
const cek = (kondisi, label, detail) => (kondisi ? ok(label) : salah(label, detail));

mkdirSync(path.join(frontendDir, 'node_modules', '.tmp'), { recursive: true });
const kerja = mkdtempSync(path.join(frontendDir, 'node_modules', '.tmp', 'smoke-live-'));
const nama = path.basename(kerja);
const konfig = path.join(frontendDir, `_${nama}.vite.config.ts`);
const masuk = path.join(frontendDir, `_${nama}.entry.tsx`);
const bersihkan = () => {
  rmSync(kerja, { recursive: true, force: true });
  for (const f of [konfig, masuk]) rmSync(f, { force: true });
};
process.on('exit', bersihkan);

// Tanpa backtick di dalam entri (menutup template literal).
const entri = `
import {
  poCardKeKartu, kartuKePoCard, kelompokkanBerkas, berkasKeBukti,
  kunciKeBahanTerkunci, itemTanpaMaster, materialMasterKeLayar, pesanGalat,
  LiveSemuaError, cariMasterSama, toggleKunci, buatMaterialMaster,
  jalankanBerurutan,
} from './src/lib/liveSemuaApi';
import { ringkasDatang, kunciItem, bisaLanjutPo } from './src/pages/material-fulfillment/data-po';
import { kartuBolehPersist } from './src/lib/fulfillmentApi';
import { pastikanIdKedatangan } from './src/pages/production-fulfillment/data-kanban';
import { barisKeKartu } from './src/lib/fulfillmentApi';

const barisServer = {
  id: 'po-uji-1', stage: 'diterima', no_po: 'PO-1', vendor_id: 7,
  vendor: 'Vendor Uji', kategori: 'kain', jenis: 'Roll',
  workcodes: ['WC-1'], tgl_po: '1 Des 2026', pic: 'Fany', inisial: 'F',
  catatan: '',
  items: [
    { id: 'item-a', material_id: 11, material_variant_id: 21, kode: 'MT-1',
      nama: 'Kain Uji', varian: 'Black', satuan: 'm', qty: 10, harga: 5000,
      foto_file_id: 31, foto_url: '/api/live-semua/files/31/content',
      datang: true, arrived_at: '2026-12-01T00:00:00Z', stock_batch_id: 41 },
    { id: 'item-b', material_id: 12, material_variant_id: null, kode: 'MT-2',
      nama: 'Kain Lain', varian: '', satuan: 'm', qty: 5, harga: 6000,
      foto_file_id: null, foto_url: null, datang: false,
      arrived_at: null, stock_batch_id: null },
  ],
  diskusi: [
    { pesan_id: 'd2', tipe: 'pesan', pengirim: 'Fany', teks: 'kedua', waktu: '10:01', tanggal: '1 Des 2026', urut: 1 },
    { pesan_id: 'd1', tipe: 'pesan', pengirim: 'Kamu', teks: 'pertama', waktu: '10:00', tanggal: '1 Des 2026', urut: 0 },
  ],
  foto_nota_file_id: 51, foto_nota_url: '/api/live-semua/files/51/content',
  bukti_bayar_file_id: null, bukti_bayar_url: null,
};
export const kartu = poCardKeKartu(barisServer);
export const payload = kartuKePoCard(kartu);
export const ringkas = ringkasDatang(kartu.id, kartu.items, {});
export const kunciA = kunciItem(kartu.items[0]);
export const tanpaMaster = itemTanpaMaster([
  { key: 1, materialId: null, kode: '', nama: 'Nama Bebas', varian: '', satuan: 'pcs', qty: 1, harga: 1, foto: null },
  { key: 2, materialId: 3, kode: 'X', nama: 'Sudah Master', varian: '', satuan: 'pcs', qty: 1, harga: 1, foto: null },
  { key: 3, materialId: null, kode: '', nama: '  ', varian: '', satuan: 'pcs', qty: 0, harga: 0, foto: null },
]).map((b) => b.nama);

const meta = (id, store, jenis, kedatangan_id) => ({
  id, store, jenis, kedatangan_id: kedatangan_id ?? null,
  nama: 'berkas-' + id + '.jpg', mime: 'image/jpeg', ukuran: 123,
  url: '/api/live-semua/files/' + id + '/content',
});
export const kelompok = kelompokkanBerkas([
  meta(1, 'buktiCutting', 'laporan-potong'),
  meta(2, 'buktiHpp', 'kalkulasi-hpp'),
  meta(3, 'buktiTahap', 'invoiceLogistic'),
  meta(4, 'buktiReceive', 'bukti-terima', 'ked-1'),
  meta(5, 'store-asing', 'apa-aja'),
]);
export const buktiSatu = berkasKeBukti(meta(4, 'buktiReceive', 'bukti-terima', 'ked-1'));
export const kunci = kunciKeBahanTerkunci({ 'kartu-1': ['kain|Black', 'kancing'], 'kartu-2': [] });
export const kedatanganLama = pastikanIdKedatangan('kartu-9', {
  urut: 2, tanggal: '2026-12-01', lokasi: 'gudang', sumber: 'stok',
  datang: {}, dicatatOleh: '', status: 'final',
});
export const kedatanganTetap = pastikanIdKedatangan('kartu-9', { ...kedatanganLama, id: 'ked-asli' });
export const master = materialMasterKeLayar({
  id: 11, kode_bahan: 'MT-1', nama: 'Kain Uji', tipe: 'kain', satuan: 'm',
  foto_path: 'foto-uji.jpg', variants: [{ id: 21, nama_varian: 'Black' }],
});
export const galatDdl = pesanGalat(new LiveSemuaError('relation tidak ada', 503, 'DDL_BELUM_JALAN'));

// Kedatangan lama tanpa id yang dimuat dari baris fulfillment mendapat id
// deterministik yang sama seperti pastikanIdKedatangan.
export const simpananKedatangan = barisKeKartu({
  id: 'kartu-9', sumber: 'production', stage: 'receive', workcode: 'WC',
  product_name: 'Produk', brand: 'LVU', batch: 'B-00', kategori_vendor: '',
  nama_vendor: '', date_request: '', pic: '', inisial: '', dibuat_oleh: '',
  tanggal_dibuat: '', design_code: '', kategori: '', draft: false,
  ongkos_jahit_per_pcs: null, warna: [], aksesori: [], kain: [],
  label_tersedia: {}, tahap_akhir: {}, cutting_pcs: {},
  kedatangan: [{ urut: 2, tanggal: '2026-12-01', lokasi: 'gudang', sumber: 'stok', datang: {}, dicatatOleh: '', status: 'final' }],
  riwayat_kembalikan: [], disetujui_cutting: false, sudah_lewat: [],
  temuan_tertutup: [], diskusi: [],
}).simpanan.kedatangan;

// Gerbang PO: hanya item valid bermaterial qty>0; baris kosong tidak
// membuka gerbang dan tidak ikut terkirim ke server.
const barisUji = (patch) => ({
  key: 1, materialId: 11, kode: 'MT-1', nama: 'Kain Uji', varian: '',
  satuan: 'm', qty: 2, harga: 1000, foto: null, ...patch,
});
const barisKosongUji = barisUji({ key: 9, materialId: null, kode: '', nama: '', qty: 0, harga: 0 });
export const gerbangPo = {
  kosongSaja: bisaLanjutPo([barisKosongUji]),
  validPlusKosong: bisaLanjutPo([barisUji({}), barisKosongUji]),
  qtyNol: bisaLanjutPo([barisUji({ qty: 0 })]),
  tanpaMaster: bisaLanjutPo([barisUji({}), barisUji({ key: 2, materialId: null, nama: 'Nama Bebas' })]),
  payloadTanpaKosong: kartuKePoCard({ ...kartu, items: [kartu.items[0], barisKosongUji] }).items.length,
};

// Dedupe master: nama/kode sama di kategori sama = master yang sama.
const masterAda = [
  { id: 5, kode_bahan: 'MT-9', nama: 'Kain  Pleats', kategori: 'kain', satuan: 'm', varian_list: [], foto_path: '' },
  { id: 6, kode_bahan: 'AK-1', nama: 'Kain Pleats', kategori: 'aksesoris', satuan: 'pcs', varian_list: [], foto_path: '' },
];
export const dedupeMaster = {
  namaSama: cariMasterSama(masterAda, { nama: ' kain pleats ', kategori: 'kain' })?.id,
  kodeSama: cariMasterSama(masterAda, { nama: 'Lain', kode: 'mt-9', kategori: 'kain' })?.id,
  kategoriLain: cariMasterSama(masterAda, { nama: 'Kain Pleats', kategori: 'cmt_cost' })?.id ?? null,
};

// Kartu contoh fallback tidak boleh persist; kartu server/baru tersimpan boleh.
export const persist = {
  contoh: kartuBolehPersist({ serverSiap: false, idServer: new Set(['a']), idTersimpan: new Set(), kartuId: 'a' }),
  server: kartuBolehPersist({ serverSiap: true, idServer: new Set(['a']), idTersimpan: new Set(), kartuId: 'a' }),
  baruTersimpan: kartuBolehPersist({ serverSiap: true, idServer: new Set(), idTersimpan: new Set(['b']), kartuId: 'b' }),
  baruBelum: kartuBolehPersist({ serverSiap: true, idServer: new Set(['a']), idTersimpan: new Set(), kartuId: 'b' }),
};

// Multi-upload sequential: tidak pernah dua pekerjaan bersamaan.
export async function ujiBerurutan() {
  let jalan = 0;
  let maks = 0;
  const urutan = [];
  await jalankanBerurutan([30, 5, 15], async (ms) => {
    jalan += 1;
    maks = Math.max(maks, jalan);
    await new Promise((r) => setTimeout(r, ms));
    urutan.push(ms);
    jalan -= 1;
  });
  return { maks, urutan };
}

// Kontrak jaringan: toggle Kunci POST atomic + buat master membawa
// jenis/varian/satuan. fetch distub; yang diperiksa permintaan ASLI
// yang dibuat fungsi API, bukan salinannya.
export async function ujiKontrakJaringan() {
  const permintaan = [];
  const fetchAsli = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    permintaan.push({ url: String(url), method: init.method ?? 'GET', body: init.body ?? null });
    const jawab = (obj) => ({ ok: true, status: 200, json: async () => obj });
    if (String(url) === '/api/csrf') return jawab({ csrfToken: 'token-uji' });
    if (String(url).startsWith('/api/live-semua/kunci/')) {
      return jawab({ ok: true, data: { card_id: 'kartu-1', kunci: ['kain|Black'] } });
    }
    if (String(url) === '/api/materials') {
      return jawab({ ok: true, data: { id: 77, kode_bahan: 'MT-77', nama: 'Kain Baru', tipe: 'kain', jenis: 'roll', satuan: 'm', foto_path: '', variants: [{ id: 88, nama_varian: 'Black' }] } });
    }
    throw new Error('URL tak dikenal: ' + url);
  };
  try {
    const kunci = await toggleKunci('kartu-1', 'kain|Black', true);
    const master = await buatMaterialMaster({
      nama: 'Kain Baru', tipe: 'kain', jenis: 'Roll', varian: 'Black', satuan: 'm', kode: 'MT-77',
    });
    return { permintaan, kunci, master };
  } finally {
    globalThis.fetch = fetchAsli;
  }
}
`;

try {
  writeFileSync(
    konfig,
    `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': path.resolve(${JSON.stringify(frontendDir)}, 'src') }, dedupe: ['react', 'react-dom'] },
  build: { ssr: ${JSON.stringify(masuk)}, outDir: ${JSON.stringify(kerja)}, emptyOutDir: true, minify: false, rollupOptions: { output: { format: 'esm', entryFileNames: 'live.mjs' } } },
});
`,
    'utf8'
  );
  writeFileSync(masuk, entri, 'utf8');
  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  execFileSync(npx, ['vite', 'build', '--config', konfig], {
    cwd: frontendDir,
    stdio: 'pipe',
    shell: true,
  });
} catch (e) {
  console.error('GAGAL membangun bundel smoke live-semua:');
  console.error(String([e.stdout, e.stderr, e.message].filter(Boolean).join('\n')).slice(-3000));
  process.exit(1);
}

const berkas = readdirSync(kerja).filter((f) => f.endsWith('.mjs') || f.endsWith('.js'));
if (berkas.length !== 1) {
  console.error(`GAGAL: diharapkan 1 bundel, dapat ${berkas.length}`);
  process.exit(1);
}
const m = await import(pathToFileURL(path.join(kerja, berkas[0])).href);

console.log('\n== Mapper kartu PO ==');
cek(m.kartu.vendorId === 7 && m.kartu.vendor === 'Vendor Uji', 'vendor_id + nama terbawa', JSON.stringify(m.kartu.vendorId));
cek(m.kartu.items[0].datang === true && m.kartu.items[0].stockBatchId === 41, 'item arrived + batch terbawa', JSON.stringify(m.kartu.items[0]));
cek(m.kartu.items[0].fotoFileId === 31 && m.kartu.fotoNotaFileId === 51, 'id berkas foto item/nota terbawa', '');
cek(m.kartu.diskusi[0].teks === 'pertama' && m.kartu.diskusi[1].teks === 'kedua', 'diskusi terurut urut', JSON.stringify(m.kartu.diskusi));
cek(m.payload.items[0].id === 'item-a' && m.payload.items[0].datang === true, 'payload mempertahankan id + datang item arrived', JSON.stringify(m.payload.items[0]));
cek(m.payload.foto_nota_file_id === 51 && m.payload.vendor_id === 7, 'payload foto nota + vendor_id', '');
cek(m.ringkas.sudah === 1 && m.ringkas.totalBaris === 2 && !m.ringkas.lengkap, 'ringkasDatang membaca flag datang server', JSON.stringify(m.ringkas));
cek(m.kunciA === 'item:item-a', 'kunciItem memakai id server', m.kunciA);
cek(JSON.stringify(m.tanpaMaster) === JSON.stringify(['Nama Bebas']), 'item nama bebas tanpa master ditolak, baris kosong tidak', JSON.stringify(m.tanpaMaster));

console.log('\n== Berkas bukti ==');
cek(m.kelompok.buktiCutting['laporan-potong']?.length === 1, 'store buktiCutting terisi', '');
cek(m.kelompok.buktiHpp['kalkulasi-hpp']?.length === 1, 'store buktiHpp terisi', '');
cek(m.kelompok.buktiTahap['invoiceLogistic']?.length === 1, 'store buktiTahap terisi', '');
cek(m.kelompok.buktiReceive['bukti-terima']?.[0]?.kedatanganId === 'ked-1', 'buktiReceive membawa kedatanganId', '');
const semuaStore = JSON.stringify(m.kelompok);
cek(!semuaStore.includes('store-asing') && !semuaStore.includes('berkas-5'), 'store asing dibuang, bukan ditumpuk', semuaStore);
cek(m.buktiSatu.id === 4 && m.buktiSatu.tipe === 'image/jpeg', 'berkasKeBukti membawa id + mime', JSON.stringify(m.buktiSatu));

console.log('\n== Kunci & kedatangan ==');
cek(m.kunci['kartu-1']['kain|Black'] === true && m.kunci['kartu-1']['kancing'] === true, 'kunci server jadi BahanTerkunci', JSON.stringify(m.kunci));
cek(m.kedatanganLama.id === 'ked-kartu-9-2', 'kedatangan lama dapat id deterministik', m.kedatanganLama.id);
cek(m.kedatanganTetap.id === 'ked-asli', 'id kedatangan yang ada dipertahankan', m.kedatanganTetap.id);
cek(m.simpananKedatangan[0].id === 'ked-kartu-9-2', 'muat kartu fulfillment memastikan id kedatangan', JSON.stringify(m.simpananKedatangan));

console.log('\n== Master & error ==');
cek(m.master.kategori === 'kain' && m.master.varian_list[0] === 'Black' && m.master.variants[0].id === 21, 'master material: tipe->kategori + varian terstruktur', JSON.stringify(m.master));
cek(m.master.foto_path === '/uploads/foto-uji.jpg', 'foto_path master jadi URL uploads', m.master.foto_path);
cek(m.galatDdl.includes('DDL belum jalan'), 'error 503 DDL ditampilkan jujur', m.galatDdl);

console.log('\n== Gerbang PO, dedupe, persist ==');
cek(m.gerbangPo.kosongSaja === false, 'baris kosong saja tidak membuka gerbang Lanjut', JSON.stringify(m.gerbangPo));
cek(m.gerbangPo.validPlusKosong === true, 'item valid + baris kosong boleh lanjut', JSON.stringify(m.gerbangPo));
cek(m.gerbangPo.qtyNol === false, 'qty 0 tidak membuka gerbang', JSON.stringify(m.gerbangPo));
cek(m.gerbangPo.tanpaMaster === false, 'baris nama bebas tanpa master menahan gerbang', JSON.stringify(m.gerbangPo));
cek(m.gerbangPo.payloadTanpaKosong === 1, 'baris kosong tidak ikut terkirim ke server', String(m.gerbangPo.payloadTanpaKosong));
cek(m.dedupeMaster.namaSama === 5, 'dedupe master nama sama (spasi/kapital diabaikan)', JSON.stringify(m.dedupeMaster));
cek(m.dedupeMaster.kodeSama === 5, 'dedupe master kode sama', JSON.stringify(m.dedupeMaster));
cek(m.dedupeMaster.kategoriLain === null, 'nama sama kategori lain bukan dedupe', JSON.stringify(m.dedupeMaster));
cek(m.persist.contoh === false, 'kartu contoh fallback tidak boleh persist', JSON.stringify(m.persist));
cek(m.persist.server === true && m.persist.baruTersimpan === true, 'kartu server + kartu baru tersimpan boleh persist', JSON.stringify(m.persist));
cek(m.persist.baruBelum === false, 'kartu baru belum tersimpan tidak boleh persist', JSON.stringify(m.persist));

const berurutan = await m.ujiBerurutan();
cek(berurutan.maks === 1, 'multi-upload sequential, tidak paralel', JSON.stringify(berurutan));
cek(JSON.stringify(berurutan.urutan) === JSON.stringify([30, 5, 15]), 'urutan multi-upload dipertahankan', JSON.stringify(berurutan));

const kontrak = await m.ujiKontrakJaringan();
const reqKunci = kontrak.permintaan.find((r) => r.url.startsWith('/api/live-semua/kunci/'));
cek(reqKunci?.method === 'POST' && reqKunci.url === '/api/live-semua/kunci/kartu-1', 'toggle Kunci POST atomic per kartu', JSON.stringify(reqKunci));
cek(JSON.parse(reqKunci.body).kunci === 'kain|Black' && JSON.parse(reqKunci.body).terkunci === true, 'body toggle Kunci {kunci, terkunci}', reqKunci.body);
cek(JSON.stringify(kontrak.kunci) === JSON.stringify(['kain|Black']), 'state Kunci dari respons server', JSON.stringify(kontrak.kunci));
const reqMaster = kontrak.permintaan.find((r) => r.url === '/api/materials');
const bodyMaster = JSON.parse(reqMaster.body);
cek(bodyMaster.jenis === 'roll' && bodyMaster.varian === 'Black' && bodyMaster.satuan === 'm', 'buat master membawa jenis/varian/satuan', reqMaster.body);
cek(kontrak.master.jenis === 'roll' && kontrak.master.variants[0].id === 88, 'master balasan membawa jenis + varian', JSON.stringify(kontrak.master));

if (gagal.length > 0) {
  console.error(`\n${gagal.length} check GAGAL`);
  process.exit(1);
}
console.log('\nSemua check live-semua frontend lulus.');
