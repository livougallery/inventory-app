/**
 * Mutation test untuk smoke "HPP & Harga Jual" live.
 *
 * Tiap mutasi merusak SATU hal yang dijaga smoke: baris current mapper,
 * alasan spesifik, riwayat snapshot, payload anti-loop, gerbang popup live,
 * dan ketiadaan fixture contoh. Mutasi yang tidak membuat smoke gagal
 * berarti pemeriksaannya kosong.
 *
 * Jalankan: node tests/mutasi-hpp-harga-jual.mjs [--dari=N]
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const frontend = path.join(root, 'frontend');

const HALAMAN = path.join(frontend, 'src/pages/HppHargaJual.tsx');
const HPP = path.join(frontend, 'src/pages/production-fulfillment/hpp.ts');
const SEKSI = path.join(frontend, 'src/pages/production-fulfillment/SeksiHppPrice.tsx');
const MASTER = path.join(frontend, 'src/lib/masterData.ts');
const KARTU = path.join(frontend, 'src/pages/production-fulfillment/KartuFulfillment.tsx');
const POPUP = path.join(frontend, 'src/pages/production-fulfillment/PopupKartu.tsx');

const MUTASI = [
  {
    nama: 'daftar kartu live dipotong satu',
    berkas: HALAMAN,
    dari: 'return data.kartuHpp.map((kartu) => ({',
    ke: 'return data.kartuHpp.slice(0, 3).map((kartu) => ({',
    harusGagal: ['baris current per kartu live'],
  },
  {
    nama: 'CMT tidak ikut total biaya mapper',
    berkas: MASTER,
    dari: 'totalBiaya += cmt * pcsKartu;',
    ke: 'totalBiaya += 0;',
    harusGagal: ['HPP Production dari Register+FIFO+CMT'],
  },
  {
    nama: 'prefix LVU tidak dibuang dari design code',
    berkas: HALAMAN,
    dari: "const bersih = designCode.trim().toUpperCase().replace(/^(CSC|LVU|JCR)-/, '');",
    ke: "const bersih = designCode.trim().toUpperCase().replace(/^(CSC|JCR)-/, '');",
    harusGagal: ['SKU dari design code'],
  },
  {
    nama: 'alasan belum Register diganti generik',
    berkas: MASTER,
    dari: 'Produk belum terdaftar di Register',
    ke: 'Produk belum ada',
    harusGagal: ['kartu CSC tertahan', 'popup tertahan', 'gerbang live CSC'],
  },
  {
    nama: 'pembagi HPP White Label diganti 1',
    berkas: MASTER,
    dari: 'hitungHppWhiteLabel(actualProduct, actualLogistic, pcsKartu)',
    ke: 'hitungHppWhiteLabel(actualProduct, actualLogistic, 1)',
    harusGagal: ['HPP White Label dari tahapAkhir'],
  },
  {
    nama: 'alasan payment product diganti generik',
    berkas: MASTER,
    dari: 'Total payment product belum diisi di Invoice Product.',
    ke: 'Data belum lengkap.',
    harusGagal: ['White Label belum bayar'],
  },
  {
    nama: 'HPP null diubah jadi 0',
    berkas: HALAMAN,
    dari: "    hpp: kartu.hpp,\n    hargaJual: kartu.hargaJual,",
    ke: "    hpp: kartu.hpp ?? 0,\n    hargaJual: kartu.hargaJual,",
    harusGagal: ['tidak ada HPP nol karangan'],
  },
  {
    nama: 'current ditandai sudah tersimpan',
    berkas: HALAMAN,
    dari: 'belumSnapshot: true,',
    ke: 'belumSnapshot: false,',
    harusGagal: ['riwayat snapshot lama plus current jujur'],
  },
  {
    nama: 'batch snapshot dibuang',
    berkas: HALAMAN,
    dari: "batch: snap.batch || '—',",
    ke: "batch: '—',",
    harusGagal: ['riwayat snapshot lama', 'popup riwayat'],
  },
  {
    nama: 'perubahan HPP selalu null',
    berkas: HALAMAN,
    dari: 'return ((kartu.hpp - sebelumnya.hpp) / sebelumnya.hpp) * 100;',
    ke: 'return null;',
    harusGagal: ['perubahan HPP dari snapshot sebelumnya'],
  },
  {
    nama: 'rincian perhitungan popup dikosongkan',
    berkas: HALAMAN,
    dari: '{detail.baris.map((b, i) => (',
    ke: '{detail.baris.slice(0, 0).map((b, i) => (',
    harusGagal: ['popup perhitungan'],
  },
  {
    nama: 'payload snapshot memuat baris tertahan',
    berkas: HALAMAN,
    dari: '.filter((b) => b.hpp !== null)',
    ke: '.filter(() => true)',
    harusGagal: ['payload snapshot hanya baris terhitung'],
  },
  {
    nama: 'fingerprint snapshot dikosongkan',
    berkas: HALAMAN,
    dari: ".join(';');",
    ke: ".join(';').slice(0, 0);",
    harusGagal: ['fingerprint snapshot stabil'],
  },
  {
    nama: 'payment product tahapAkhir tidak dibaca',
    berkas: HPP,
    dari: 'const product = kartu.tahapAkhir?.totalPaymentProduct;',
    ke: 'const product = undefined;',
    harusGagal: ['gerbang White Label mengabaikan shipment contoh', 'seksi White Label', 'badge White Label payment live'],
  },
  {
    nama: 'gerbang White Label kosong dibolehkan lanjut',
    berkas: HPP,
    dari: `    const hasil = hppWhiteLabelKartu(kartu);
    if (hasil.hpp === null) {
      return {
        bolehLanjut: false,`,
    ke: `    const hasil = hppWhiteLabelKartu(kartu);
    if (hasil.hpp === null) {
      return {
        bolehLanjut: true,`,
    harusGagal: ['gerbang White Label kosong tetap macet'],
  },
  {
    nama: 'material tanpa harga tidak jadi alasan',
    berkas: HPP,
    dari: 'if (b.harga === null && b.kategori !== KATEGORI_CMT) {',
    ke: 'if (false) {',
    harusGagal: ['gerbang Production kain generik'],
  },
  {
    nama: 'CMT kosong tidak menahan gerbang',
    berkas: HPP,
    dari: 'const tanpaOngkosJahit = cmt === undefined || cmt === null || cmt <= 0;',
    ke: 'const tanpaOngkosJahit = false;',
    harusGagal: ['gerbang Production tanpa CMT macet'],
  },
  {
    nama: 'HARGA_FIFO contoh diisi lagi',
    berkas: HPP,
    dari: 'export const HARGA_FIFO: Record<string, number> = {};',
    ke: "export const HARGA_FIFO: Record<string, number> = { 'Kain Generik': 42000 };",
    harusGagal: ['HARGA_FIFO contoh kosong', 'hpp.ts tanpa fixture'],
  },
  {
    nama: 'loading halaman diganti generik',
    berkas: HALAMAN,
    dari: 'Memuat kartu Production, White Label, Register, dan FIFO…',
    ke: 'Memuat…',
    harusGagal: ['halaman Report loading live'],
  },
  {
    nama: 'loading seksi Production diganti generik',
    berkas: SEKSI,
    dari: 'Memuat Register dan lapisan FIFO…',
    ke: 'Memuat…',
    harusGagal: ['seksi Production memuat Register FIFO'],
  },
  {
    nama: 'fixture kartu contoh kembali ke halaman',
    berkas: HALAMAN,
    dari: "import { hitungPricingHargaJual } from './production-fulfillment/hpp';",
    ke: "import { hitungPricingHargaJual } from './production-fulfillment/hpp'; // KARTU_PRODUCTION",
    harusGagal: ['HppHargaJual.tsx tanpa fixture'],
  },
  {
    nama: 'fixture shipment contoh kembali ke seksi',
    berkas: SEKSI,
    dari: "import { DetailPayment } from './DetailPayment';",
    ke: "import { DetailPayment } from './DetailPayment'; // BARIS_SHIPMENT_CONTOH",
    harusGagal: ['SeksiHppPrice.tsx tanpa fixture'],
  },
  {
    nama: 'gerbang live siap ditutup',
    berkas: HPP,
    dari: `    return {
      bolehLanjut: true,
      alasan: null,
      alasanList: [],
      peringatan,
      hpp,
      sellingPrice: hargaJual(hpp, kartu.detail.pricingHargaJual),
    };
  }

  const hasil = hppProduksi`,
    ke: `    return {
      bolehLanjut: false,
      alasan: null,
      alasanList: [],
      peringatan,
      hpp,
      sellingPrice: hargaJual(hpp, kartu.detail.pricingHargaJual),
    };
  }

  const hasil = hppProduksi`,
    harusGagal: ['gerbang live siap', 'badge HPP live siap', 'popup Lanjut live siap'],
  },
  {
    nama: 'keadaan live memuat/error diabaikan gerbang',
    berkas: HPP,
    dari: "if (opsi.keadaanLive && opsi.keadaanLive.status !== 'siap') {",
    ke: 'if (false) {',
    harusGagal: ['gerbang live memuat', 'gerbang live error'],
  },
  {
    nama: 'CMT kosong hasil live diabaikan',
    berkas: HPP,
    dari: `  if (cmt === undefined || cmt === null || cmt <= 0) {
    alasan.push('Ongkos jahit (CMT) belum diisi — kartu macet di HPP & Price.');
  }
  const baris = (barisLive.detail?.baris ?? []).filter((b) => b.komponen !== 'Ongkos Jahit');`,
    ke: `  if (false) {
    alasan.push('Ongkos jahit (CMT) belum diisi — kartu macet di HPP & Price.');
  }
  const baris = (barisLive.detail?.baris ?? []).filter((b) => b.komponen !== 'Ongkos Jahit');`,
    harusGagal: ['hasil live CMT kosong'],
  },
  {
    nama: 'badge memuat mengaku lengkap',
    berkas: KARTU,
    dari: "return { teks: 'Memuat Register/FIFO…', lengkap: false };",
    ke: "return { teks: 'Bukti HPP lengkap', lengkap: true };",
    harusGagal: ['badge HPP live memuat'],
  },
  {
    nama: 'badge error mengaku lengkap',
    berkas: KARTU,
    dari: "return { teks: 'Register/FIFO gagal dimuat', lengkap: false };",
    ke: "return { teks: 'Bukti HPP lengkap', lengkap: true };",
    harusGagal: ['badge HPP live error'],
  },
  {
    nama: 'popup Lanjut selalu terbuka',
    berkas: POPUP,
    dari: 'bolehLanjutChat = gerbangChat.bolehLanjut;',
    ke: 'bolehLanjutChat = true;',
    harusGagal: ['popup Lanjut live memuat', 'popup Lanjut live error'],
  },
  {
    nama: 'seksi lookup kartu live salah',
    berkas: SEKSI,
    dari: 'hasilHppLiveUntukKartu(kartu, live.perKartu.get(kartu.id))',
    ke: "hasilHppLiveUntukKartu(kartu, live.perKartu.get('__tidak-ada'))",
    harusGagal: ['seksi HPP live siap'],
  },
  {
    nama: 'seksi error mengaku siap',
    berkas: SEKSI,
    dari: 'Register/FIFO belum bisa dimuat',
    ke: 'Register/FIFO siap',
    harusGagal: ['seksi HPP live error'],
  },
  {
    nama: 'fingerprint snapshot tanpa batch',
    berkas: HALAMAN,
    dari: "batch: snapshot.batch ?? '',",
    ke: "batch: '',",
    harusGagal: ['snapshot batch beda', 'fingerprint snapshot mencakup'],
  },
  {
    nama: 'fingerprint snapshot tanpa detail',
    berkas: HALAMAN,
    dari: 'detail: snapshot.detail ?? {},',
    ke: 'detail: {},',
    harusGagal: ['snapshot detail beda'],
  },
  {
    nama: 'fingerprint snapshot tanpa harga jual',
    berkas: HALAMAN,
    dari: 'harga_jual: snapshot.harga_jual ?? null,',
    ke: 'harga_jual: null,',
    harusGagal: ['snapshot harga jual beda'],
  },
  {
    nama: 'fingerprint snapshot tanpa workcode design sumber',
    berkas: HALAMAN,
    dari: `    sumber: snapshot.sumber ?? '',
    workcode: snapshot.workcode ?? '',
    design_code: snapshot.design_code ?? '',`,
    ke: `    sumber: '',
    workcode: '',
    design_code: '',`,
    harusGagal: ['fingerprint snapshot mencakup'],
  },
  {
    nama: 'payload snapshot tanpa dedupe',
    berkas: HALAMAN,
    dari: '.filter((snapshot) => !sudahAda.has(fingerprintSatuSnapshot(snapshot)))',
    ke: '.filter(() => true)',
    harusGagal: ['snapshot sama persis tidak disimpan ulang'],
  },
  {
    nama: 'riwayat current beda disembunyikan',
    berkas: HALAMAN,
    dari: 'if (!samaDenganTerakhir) {',
    ke: 'if (false) {',
    harusGagal: ['riwayat current beda', 'riwayat snapshot lama plus current'],
  },
  {
    nama: 'riwayat current sama didobelkan',
    berkas: HALAMAN,
    dari: 'if (!samaDenganTerakhir) {',
    ke: 'if (true) {',
    harusGagal: ['riwayat current sama persis tidak dobel'],
  },
  {
    nama: 'delta dari snapshot pertama bukan terakhir',
    berkas: HALAMAN,
    dari: 'const sebelumnya = indeks >= 0 ? seDesign[indeks] : undefined;',
    ke: 'const sebelumnya = seDesign[0];',
    harusGagal: ['delta snapshot dari snapshot terakhir'],
  },
  {
    nama: 'delta tercatat membandingkan dirinya',
    berkas: HALAMAN,
    dari: 'fingerprintSatuSnapshot(payloadDariSnapshot(seDesign[indeks])) === fpCurrent',
    ke: 'false',
    harusGagal: ['delta snapshot tercatat terhadap sebelumnya'],
  },
];

const argDari = process.argv.find((a) => a.startsWith('--dari='));
const nomorDari = argDari ? Number(argDari.slice('--dari='.length)) : 1;
if (!Number.isInteger(nomorDari) || nomorDari < 1 || nomorDari > MUTASI.length) {
  console.log(
    `Nilai --dari tidak sah: ${argDari ?? '(kosong)'} — pakai --dari=N, N = 1..${MUTASI.length}.`
  );
  process.exit(1);
}
const mulaiDari = nomorDari - 1;

/**
 * Cari `dari` di berkas, toleran terhadap CRLF/LF, dan kembalikan posisinya di
 * koordinat berkas ASLI (mulai dan akhir).
 *
 * Pola di daftar mutasi ditulis dengan LF, jadi pencariannya harus di versi LF —
 * kalau tidak, pola multi-baris tidak pernah ketemu. Pemetaan baliknya dibangun
 * dengan MENYUSURI berkas aslinya, bukan aritmetika yang mengasumsikan akhiran
 * baris seragam: satu berkas boleh CRLF dan tetangganya LF. Kesalahan di sini
 * pernah membuat berkas hasil mutasi rusak sintaks, bundel SSR gagal dibangun,
 * dan test keluar non-zero tanpa satu pun baris GAGAL — harness-nya membaca itu
 * sebagai "mutasi tertangkap" padahal pemeriksaannya tidak pernah jalan.
 */
function cari(isi, dari) {
  const lf = isi.replace(/\r\n/g, '\n');
  const mulaiLf = lf.indexOf(dari);
  if (mulaiLf < 0) return null;

  const peta = [];
  let i = 0;
  while (i < isi.length) {
    if (isi[i] === '\r' && isi[i + 1] === '\n') {
      peta.push(i);
      i += 2;
    } else {
      peta.push(i);
      i += 1;
    }
  }
  peta.push(isi.length);

  const akhirLf = mulaiLf + dari.length;
  return { mulai: peta[mulaiLf], akhir: peta[akhirLf] };
}

const jalankan = () => {
  try {
    execFileSync(process.execPath, [path.join(root, 'tests/smoke-hpp-harga-jual.mjs')], {
      cwd: frontend,
      stdio: 'pipe',
      encoding: 'utf8',
    });
    return { kode: 0, keluaran: '' };
  } catch (e) {
    return { kode: e.status ?? 1, keluaran: String(e.stdout || '') + String(e.stderr || '') };
  }
};

// Pre-check SEMUA pola sebelum menjalankan mutasi satu pun. Dua hal yang
// dicegah, dua-duanya sudah pernah terjadi di repo ini:
//
//   1. Pola yang basi (berkasnya sudah berubah) — tanpa ini baru ketahuan
//      setelah puluhan build, dan setiap mutasi "LEWAT" adalah satu putaran
//      yang tidak membuktikan apa pun.
//   2. Pola yang TIDAK UNIK — `cari()` mengambil kemunculan pertama, jadi pola
//      yang muncul dua kali bisa memutasi lokasi yang salah: berkasnya rusak
//      di tempat lain, test gagal karena sebab yang berbeda, dan hasilnya
//      terbaca "mutasi tertangkap" padahal bukan pemeriksaan itu yang gagal.
{
  const masalah = [];
  for (const m of MUTASI) {
    const asli = readFileSync(m.berkas, 'utf8');
    const lf = asli.replace(/\r\n/g, '\n');
    let n = 0;
    for (let i = lf.indexOf(m.dari); i >= 0; i = lf.indexOf(m.dari, i + 1)) n += 1;
    if (n === 0) masalah.push(`  - ${m.nama} (${path.basename(m.berkas)}) — pola tidak ditemukan`);
    else if (n > 1)
      masalah.push(`  - ${m.nama} (${path.basename(m.berkas)}) — pola muncul ${n}×, tidak unik`);
  }
  if (masalah.length) {
    console.log('DAFTAR MUTASI BERMASALAH — perbaiki dulu sebelum menjalankan:');
    console.log(masalah.join('\n'));
    process.exit(1);
  }
  console.log(`Pre-check: ${MUTASI.length} pola mutasi ada dan unik.`);

  // Coverage: SETIAP label `salah(...)` di smoke test harus bisa dipicu oleh
  // minimal satu mutasi. Check yang tidak terpetakan ke mutasi mana pun adalah
  // check yang tidak pernah dibuktikan — persis kelas kesalahan yang tiket ini
  // ada untuk mencegahnya. Dijalankan di sini (bukan saat iterasi) supaya
  // check yang lupa dimutasi ketahuan sebelum puluhan build berjalan.
  const isiSmoke = readFileSync(path.join(root, 'tests/smoke-hpp-harga-jual.mjs'), 'utf8');
  // `\s*` wajib: separuh pemanggilan `salah()` menaruh labelnya di baris
  // berikutnya (`salah(\n      'urutan Production',`). Tanpa itu, check-check
  // itu terlihat "tidak ada" dan coverage-nya lolos karena alasan yang salah.
  const labelSmoke = [...isiSmoke.matchAll(/cek\(\s*'([^']+)'/g)].map((x) => x[1]);
  const semuaHarusGagal = MUTASI.flatMap((m) => m.harusGagal);
  const takTercakup = labelSmoke.filter(
    (label) => !semuaHarusGagal.some((h) => label.includes(h))
  );
  if (takTercakup.length) {
    console.log('CHECK TANPA MUTASI — tambahkan mutasi untuk label berikut:');
    for (const l of takTercakup) console.log(`  - ${l}`);
    process.exit(1);
  }
  console.log(`Pre-check: ${labelSmoke.length} label check punya mutasi yang membuktikannya.\n`);
}

const dasar = jalankan();
console.log(`BASELINE: exit=${dasar.kode} (harus 0)\n`);
if (dasar.kode !== 0) {
  console.log(dasar.keluaran.slice(-3000));
  process.exit(1);
}

if (mulaiDari > 0) {
  console.log(
    `Melanjutkan dari mutasi ${nomorDari} — ${MUTASI.length - mulaiDari} mutasi akan dijalankan.\n`
  );
}

let semuaTertangkap = true;
for (const m of MUTASI.slice(mulaiDari)) {
  const asli = readFileSync(m.berkas, 'utf8');
  const pos = cari(asli, m.dari);
  if (!pos) {
    console.log(`LEWAT  ${m.nama} — pola tidak ditemukan di ${path.basename(m.berkas)}`);
    semuaTertangkap = false;
    continue;
  }

  // Restore WAJIB di `finally`: kalau tidak, proses yang mati di tengah
  // meninggalkan berkas termutasi dan run berikutnya melaporkan baseline
  // gagal — yang terlihat seperti masalah test padahal berkasnya rusak.
  let hasil;
  try {
    writeFileSync(m.berkas, asli.slice(0, pos.mulai) + m.ke + asli.slice(pos.akhir), 'utf8');
    hasil = jalankan();
  } finally {
    writeFileSync(m.berkas, asli, 'utf8');
  }

  if (hasil.kode === 0) {
    console.log(`TIDAK KETANGKAP  ${m.nama} — test tetap LULUS`);
    semuaTertangkap = false;
    continue;
  }

  // Label yang dilaporkan cek() adalah argumen pertamanya, bukan teks OK.
  const gagal = [...hasil.keluaran.matchAll(/^  GAGAL (.+?) —/gm)].map((x) => x[1]);

  // Keluar non-zero TANPA satu pun baris GAGAL berarti testnya tidak sampai ke
  // bagian pemeriksaan — mis. bundel SSR gagal dibangun karena berkas hasil
  // mutasinya rusak sintaks. Itu BUKAN mutasi tertangkap.
  if (gagal.length === 0) {
    console.log(`TIDAK SAH  ${m.nama} — test gagal tanpa satu pun pemeriksaan jalan`);
    console.log(
      `          keluaran mentah (ekor):\n${hasil.keluaran
        .trim()
        .split('\n')
        .slice(-12)
        .map((l) => `            ${l}`)
        .join('\n')}`
    );
    semuaTertangkap = false;
    continue;
  }

  const ketemu = m.harusGagal.filter((h) => gagal.some((g) => g.includes(h)));
  // Asersi negatif: check yang TIDAK boleh ikut gagal. Lihat catatan pada
  // mutasi rename rute — tanpa ini, mutasi yang seharusnya hanya memicu satu
  // pemeriksaan bisa "lulus" karena pemeriksaan lain ikut runtuh, dan yang
  // terbukti bukan yang dimaksud.
  const bocor = (m.tidakBolehGagal ?? []).filter((h) => gagal.some((g) => g.includes(h)));
  const lengkap = ketemu.length === m.harusGagal.length && bocor.length === 0;
  if (!lengkap) semuaTertangkap = false;
  console.log(`${lengkap ? 'KETANGKAP' : 'SEBAGIAN'}  ${m.nama}`);
  console.log(`          gagal: ${gagal.join(' | ')}`);
  if (bocor.length) console.log(`          BOCOR (tidak seharusnya gagal): ${bocor.join(' | ')}`);
  if (ketemu.length !== m.harusGagal.length) {
    const kurang = m.harusGagal.filter((h) => !gagal.some((g) => g.includes(h)));
    console.log(`          KURANG (tidak ikut gagal): ${kurang.join(' | ')}`);
  }
}

const rentang = mulaiDari > 0 ? ` (${nomorDari}–${MUTASI.length})` : '';
console.log(
  semuaTertangkap ? `\nSEMUA MUTASI${rentang} KETANGKAP` : `\nADA MUTASI${rentang} YANG LOLOS`
);
process.exit(semuaTertangkap ? 0 : 1);
