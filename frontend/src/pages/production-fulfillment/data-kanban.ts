// ===== Data contoh papan Kanban Production Fulfillment (pratinjau) =====
//
// Halaman ini BELUM tersambung ke database — ini pratinjau tampilan untuk
// presentasi, sama seperti tabel 40 kolom yang sudah ada.
//
// Satu aturan yang dipegang di berkas ini: **tidak ada angka yang diketik dua
// kali.** `planQty` dan jumlah baris varian dihitung dari tabel warna/ukuran,
// dan `Total Require` di BOM dihitung dari qty x kebutuhan per pcs. Alasannya
// bukan kerapian: di presentasi owner sering menjumlahkan sendiri di kepala,
// dan satu angka yang tidak cocok akan menghabiskan sisa presentasi.
//
// Badge di kartu ("Ready" / "Not Enough — Short X m") juga TIDAK disimpan —
// ia diturunkan dari baris BOM. Jadi tidak mungkin ada kartu bertanda "Ready"
// yang isinya masih kurang, atau sebaliknya.

export interface BarisUkuran {
  ukuran: string;
  qty: number;
  /**
   * Stok yang bisa dijual untuk variasi ini (dari Register).
   *
   * Opsional: data lama tidak punya angka ini, dan "belum dicatat" harus
   * tampil sebagai "—", bukan 0 — stok nol dan stok belum dicatat adalah dua
   * keadaan berbeda, dan menyamakannya membuat kolom Sellable Stock di popup
   * berbohong untuk semua kartu lama.
   */
  stokBisaJual?: number;
  /**
   * Kode varian milik pengguna untuk pasangan warna+ukuran ini.
   *
   * Ada karena pemilik meminta kolomnya bisa disunting: rumus kode variasi
   * belum dibuat, jadi yang dipakai adalah hasil ketikan orang, bukan tebakan
   * sistem. Selama field ini opsional, `kartuRegister` tetap menurunkan
   * `kodeVarian` dari `designCode` + kode warna + ukuran seperti biasa — jadi
   * produk lama yang kodenya belum pernah diisi tidak ikut berubah.
   *
   * Tanpa field ini, kode yang diketik di form akan dibuang begitu kartu
   * dirakit: bentuk simpanannya tidak punya tempat untuk menampungnya.
   */
  kode?: string;
  /** Stable database identity for Register Produk variant edits. */
  variantId?: number;
}

/** Satu warna bisa punya jumlah ukuran berbeda dari warna lain — itu wajar. */
export interface BarisWarna {
  nama: string;
  kode: string;
  pcs: BarisUkuran[];
}

export interface SpesifikasiKain {
  nama: string;
  satuan: string;
  /**
   * Kebutuhan dan stok per kode warna. Warna yang tidak tercantum dilewati.
   *
   * `tersedia` boleh kosong: stok yang belum pernah dicatat berbeda dari stok
   * yang habis, dan hanya yang kedua yang boleh jadi badge merah. Lihat
   * `push()` di `bahanKartu()`.
   */
  perWarna: Record<string, { perPcs: number; tersedia?: number }>;
}

export interface SpesifikasiAksesori {
  nama: string;
  varian: string;
  berlaku: string;
  perPcs: number;
  satuan: string;
  /** Boleh kosong — stok yang belum dicatat, bukan stok nol. Lihat `push()`. */
  tersedia?: number;
  /**
   * Jenis material di master (`label`, `kancing`, `resleting`, …).
   *
   * Dipakai dialog Register Produk, yang menyusun satu baris per jenis supaya
   * kelengkapan BOM bisa dinilai: baris yang `nama`-nya masih kosong berarti
   * jenis itu belum diputuskan. Di papan produksi field ini tidak dibaca —
   * di sana hanya baris yang sudah terisi yang muncul.
   */
  jenis?: string;
}

export type ModeRoundingPricing =
  | 'none'
  | 'ceil-1000'
  | 'ceil-5000'
  | 'ceil-10000'
  | 'psikologis-9000'
  | 'manual';

export interface KomponenPricingPersen {
  operasional: number;
  manpower: number;
  marketing: number;
  creative: number;
  marketplaceFee: number;
  margin: number;
  roundingMode: ModeRoundingPricing;
  roundingManual: number;
}

export interface DetailKartu {
  designCode: string;
  kategori: string;
  dibuatOleh: string;
  tanggalDibuat: string;
  warna: BarisWarna[];
  /** Stok label per ukuran, dipakai untuk baris "Label Size X". */
  labelTersedia: Record<string, number>;
  aksesori: SpesifikasiAksesori[];
  kain: SpesifikasiKain[];
  /**
   * Ongkos jahit per pcs — kategori material `cmt_cost`.
   *
   * Opsional karena ketiadaannya harus bisa ditampilkan sebagai MASALAH, bukan
   * sebagai nol. Keputusan pemilik: "tidak mungkin hpp produksi tidak punya ongkos
   * jahit, pasti punya. Kalau masih kosong biarin stuck di hpp." Jadi kartu yang
   * belum mengisinya belum boleh dihitung HPP-nya — lihat `gerbangHpp()` di
   * `hpp.ts`.
   *
   * Papan White Label tidak pernah mengisinya: barangnya dibeli utuh, tidak ada
   * jahit di sini.
   */
  ongkosJahit?: { perPcs: number };
  /**
   * Persentase komponen pricing harga jual final per kartu (dapat diubah di
   * stage HPP & Price). Opsional — bila belum diatur, memakai bawaan di `hpp.ts`.
   * Disimpan persisten lewat `tahap_akhir.pricingHargaJual` (lihat
   * fulfillmentApi) supaya tidak perlu kolom/DDL baru.
   */
  pricingHargaJual?: KomponenPricingPersen;
}

export interface KartuPdff {
  id: string;
  /** Id stage — harus salah satu id di PAPAN_PRODUCTION / PAPAN_WHITELABEL. */
  stage: string;
  productName: string;
  brand: string;
  workcode: string;
  batch: string;
  kategoriVendor: string;
  namaVendor: string;
  dateRequest: string;
  pic: string;
  inisial: string;
  detail: DetailKartu;
  /**
   * Kartu Propose yang masih draft: isinya masih boleh diedit (vendor, plan
   * qty, dsb.) dan tombol Approve-nya mati sampai kartu disimpan.
   *
   * Opsional dan TANPA nilai bawaan: kartu lama yang tidak punya field ini
   * dianggap tersimpan (perilaku lama) — `kartu.draft === true` saja yang
   * berarti draft. Sengaja tidak masuk glosarium: status ini diputuskan di
   * layar, bukan istilah domain baru.
   */
  draft?: boolean;
  /**
   * Diskusi kartu ini — menempel di kartu, jadi chat satu kartu tidak pernah
   * tercampur dengan kartu lain. Isinya pesan biasa dan breaker pindah stage
   * (breaker membawa pengirim = yang memindahkan stage).
   *
   * Opsional: kartu tanpa field ini menampilkan empty state "Belum ada
   * diskusi", bukan error.
   */
  diskusi?: PesanDiskusi[];
  /**
   * Isi tiga tahap akhir — Invoice Logistic, Invoice Product, Upload.
   *
   * Ada di kartu, bukan di store terpisah seperti `cuttingPcs`, karena isinya
   * BUKAN hasil ketikan orang di popup: ini kolom yang memang dimiliki satu
   * kartu, sama seperti `batch` atau `namaVendor`. Yang diketik orang di popup
   * ditumpuk di atasnya lewat `ubahTahap` — lihat `PapanFulfillment.tsx`.
   *
   * Opsional seluruhnya: kartu yang belum sampai tahap itu belum punya isinya,
   * dan `undefined` di sini berarti "belum ada", bukan "kosong".
   */
  tahapAkhir?: DataTahapAkhir;
}

/**
 * Data yang diisi di tiga tahap akhir, dikelompokkan jadi satu.
 *
 * Digabung dalam satu objek, bukan ditulis satu per satu di `KartuPdff`,
 * supaya "tahap ini belum diisi" bisa dibedakan dari "tahap ini kosong": satu
 * objek yang tidak ada jauh lebih jelas daripada lima field `undefined` yang
 * harus diperiksa satu per satu.
 *
 * Semuanya opsional. `flowTransaction` yang kosong BUKAN berarti
 * `livou_transfer` — ia berarti "belum diputuskan", dan pemilih bukti mana yang
 * muncul bergantung pada jawaban itu.
 */
export interface DataTahapAkhir {
  /**
   * Nomor shipment Livou.
   *
   * Disimpan di kartu karena di tabel 40 kolom ia memang kolom kartu
   * (`kodeShipmentLivou`). Sengaja TIDAK dipakai untuk mencocokkan HPP: `hpp.ts`
   * mencocokkan lewat `namaProduct`, dan menambah kunci kedua di sana berarti
   * dua kunci yang bisa berbeda diam-diam.
   */
  kodeShipmentLivou?: string;
  /** Tanggal invoice logistik — tahap Invoice Logistic, papan White Label. */
  dateInvoiceLogistic?: string;
  /**
   * Total yang dibayar untuk logistik — tahap Invoice Logistic, papan White
   * Label (fany 2026-11-10).
   *
   * `0` dan `undefined` dibedakan seperti `totalPaymentProduct`: `0` berarti
   * sudah diisi dan totalnya memang nol, `undefined` berarti belum diisi.
   * Wajib buat Lanjut, sama seperti total payment di Invoice Product.
   */
  totalPaymentLogistic?: number;
  /** Tanggal invoice produk — tahap Invoice Product, kedua papan. */
  dateInvoiceProduct?: string;
  /**
   * Solusi atas selisih jumlah datang. Nilainya dari `SOLUSI` di `lib/opsi.ts`,
   * tapi tipenya sengaja `string`: daftar pilihan boleh bertambah tanpa
   * membuat kartu lama gagal dibaca.
   */
  solution?: string;
  /**
   * Catatan kenapa solusi itu dipilih (Q9: "Solution + Log Solution terisi").
   *
   * Dipisah dari `solution`, bukan digabung jadi satu teks: yang satu KODE
   * yang dipakai untuk menyaring dan menghitung, yang satu kalimat bebas yang
   * dibaca manusia. Menggabungkannya membuat "berapa kartu yang diselesaikan
   * dengan refund" tidak bisa dijawab tanpa membaca semua catatannya.
   *
   * Diisi di stage Receive, saat selisihnya memang harus diputuskan sebelum
   * kartu boleh lanjut.
   */
  logSolution?: string;
  /**
   * Ke mana barang dibayar — `FLOW_TRANSAKSI` di `lib/opsi.ts`.
   *
   * `livou_transfer` dan `reimbursement` meminta BUKTI YANG BERBEDA, jadi
   * kosongnya bukan sekadar kolom yang belum diisi: selama nilainya kosong,
   * belum diketahui bukti mana yang harus diunggah.
   */
  flowTransaction?: string;
  /**
   * Total yang dibayar untuk produk — tahap Invoice Product, kedua papan.
   *
   * `0` dan `undefined` dibedakan seperti `jumlahUploadPos`: `0` berarti
   * sudah diisi dan totalnya memang nol, `undefined` berarti belum diisi.
   */
  totalPaymentProduct?: number;
  /** Tanggal pembayaran produk — tahap Invoice Product, kedua papan. */
  datePaymentProduct?: string;
  /**
   * Ada masalah dengan invoice ini — tahap Invoice Product, kedua papan
   * (fany 2026-11-10).
   *
   * Kalau tidak dicentang, Solution + Log Solution tidak ditampilkan:
   * Solution itu keputusan atas selisih jumlah pcs, jadi di Invoice Product
   * dia cuma muncul kalau memang ada masalah yang perlu diputuskan.
   */
  adaMasalahInvoiceProduct?: boolean;
  /**
   * Berapa pcs yang sudah masuk POS. Angka, bukan hitungan berkas.
   *
   * `0` dan `undefined` sengaja dibedakan: `0` berarti "belum ada yang masuk
   * POS" dan itu temuan di Finance Validate, sedangkan `undefined` berarti
   * belum diisi sama sekali.
   */
  jumlahUploadPos?: number;
  /**
   * ID voucher dari import POS — tahap Upload, kedua papan (fany 2026-11-10).
   *
   * Referensi saja, BUKAN syarat lanjut: gerbang Upload tetap jumlah pcs +
   * dua bukti. Kosong berarti belum dicatat, bukan belum diunggah.
   */
  voucherIdImportPos?: string;
  /**
   * Persentase pricing harga jual final — slot simpan persisten untuk
   * `detail.pricingHargaJual`. Di layar dibaca lewat detail; di database
   * menempel di JSONB tahap_akhir yang sudah ada.
   */
  pricingHargaJual?: KomponenPricingPersen;
}

export interface BarisBahan {
  material: string;
  varian: string;
  berlaku: string;
  /**
   * Kunci stabil satu baris bahan — identitas barisnya di tabel dan dot progres.
   *
   * Sengaja dibentuk dari isi barisnya, bukan dari nomor baris: kalau urutan
   * BOM berubah, nomor bergeser dan identitas baris menempel ke baris yang
   * salah — diam-diam, tanpa error.
   *
   * Isi baris saja TIDAK cukup: dua baris kain bernama sama (kain utama dan
   * furing, misalnya) menghasilkan teks yang identik, jadi keduanya berbagi
   * satu kunci. Karena itu nomor kemunculannya ikut disertakan — lihat
   * `nomorKemunculan` di `bahanKartu()`.
   */
  kunci: string;
  perPcs: string;
  total: string;
  fifo: string;
  /** Satuan baris ini (pcs/m) — dipakai teks "Beli ..." di kolom Perlu Beli. */
  satuan: string;
  status: 'ready' | 'kurang';
  catatan?: string;
  /** Besarnya kekurangan, dipakai untuk memilih badge kartu. */
  kurangQty?: number;
}

// ===== Tahap =====
//
// Delapan tahap untuk papan Production, persis daftar owner. Papan White Label
// memakai urutan yang sama dengan DUA perbedaan: Cutting digantikan Invoice
// Logistic (barang white label tidak dipotong di sini, ia datang utuh dari
// vendor luar negeri), dan Prepare dihapus — usulan white label yang di-approve
// langsung ke Invoice Logistic, jadi papannya tujuh kolom.

export interface StagePapan {
  id: string;
  label: string;
  /**
   * Kelas Tailwind untuk titik penanda tahap di header kolom.
   *
   * ReUI tidak mewarnai kolomnya sendiri — contoh resminya pun menambahkan
   * penanda ini per kolom. Ditulis sebagai kelas utuh (bukan dirangkai dari
   * nama warna) supaya pemindai Tailwind menemukannya sebagai string biasa.
   */
  warna: string;
}

export const PAPAN_PRODUCTION: StagePapan[] = [
  { id: 'propose', label: 'Propose', warna: 'bg-slate-400' },
  { id: 'prepare', label: 'Prepare', warna: 'bg-amber-500' },
  { id: 'cutting', label: 'Cutting', warna: 'bg-violet-500' },
  { id: 'receive', label: 'Receive', warna: 'bg-blue-500' },
  { id: 'invoice-product', label: 'Invoice Product', warna: 'bg-pink-500' },
  { id: 'hpp-price', label: 'HPP & Price', warna: 'bg-emerald-500' },
  { id: 'upload', label: 'Upload', warna: 'bg-indigo-500' },
  { id: 'finance-validate', label: 'Finance Validate', warna: 'bg-green-600' },
];

export const PAPAN_WHITELABEL: StagePapan[] = [
  { id: 'propose', label: 'Propose', warna: 'bg-slate-400' },
  { id: 'invoice-logistic', label: 'Invoice Logistic', warna: 'bg-cyan-500' },
  { id: 'receive', label: 'Receive', warna: 'bg-blue-500' },
  { id: 'invoice-product', label: 'Invoice Product', warna: 'bg-pink-500' },
  { id: 'hpp-price', label: 'HPP & Price', warna: 'bg-emerald-500' },
  { id: 'upload', label: 'Upload', warna: 'bg-indigo-500' },
  { id: 'finance-validate', label: 'Finance Validate', warna: 'bg-green-600' },
];

// ===== Perhitungan =====

/** Bulatkan ke 2 desimal lalu tulis apa adanya — titik desimal, seperti mockup. */
export function angka(n: number): string {
  return (Math.round(n * 100) / 100).toString();
}

/**
 * Kolom "Qty / Pcs" ditulis apa adanya, bukan dibulatkan.
 *
 * Ini bukan detail gaya. Kalau `0.756` ditampilkan sebagai `0.76`, pembaca yang
 * mengalikan sendiri — 145 x 0.76 = 110.2 — akan mendapat angka berbeda dari
 * kolom Total Need (109.62), dan menyangka tabelnya salah. Angka yang tampil
 * harus angka yang dipakai menghitung.
 */
function presisi(n: number): string {
  return parseFloat(n.toFixed(4)).toString();
}

export function totalPcs(kartu: KartuPdff): number {
  return kartu.detail.warna.reduce(
    (s, w) => s + w.pcs.reduce((a, p) => a + p.qty, 0),
    0
  );
}

export function jumlahVarian(kartu: KartuPdff): number {
  return kartu.detail.warna.reduce((s, w) => s + w.pcs.length, 0);
}

export function skuVarian(kartu: KartuPdff, kodeWarna: string, ukuran: string): string {
  const kode = kartu.detail.designCode.replace(/^CSC-/, '');
  return `LVU-${kode}-${kodeWarna}-${ukuran}`;
}

/**
 * Susun baris BOM dari spesifikasi kartu.
 *
 * Urutannya: aksesori umum, lalu label per ukuran, lalu kain per warna —
 * supaya yang dibaca lebih dulu adalah bahan yang berlaku untuk semua varian,
 * baru yang spesifik.
 */
export function bahanKartu(kartu: KartuPdff): BarisBahan[] {
  const { warna, aksesori, kain, labelTersedia } = kartu.detail;
  const semuaPcs = totalPcs(kartu);
  const baris: BarisBahan[] = [];

  // Berapa kali satu teks baris sudah muncul. Dipakai untuk membedakan baris
  // yang isinya kebetulan sama — tanpa ini, dua baris "Kain Rayon | Black |
  // Color Black" berbagi satu kunci dan satu centang membuka gate untuk
  // keduanya. Penghitungnya per-teks, bukan nomor urut global, supaya kunci
  // tetap stabil kalau ada baris lain yang ditambah atau dihapus di atasnya.
  const nomorKemunculan = new Map<string, number>();

  const push = (
    material: string,
    varian: string,
    berlaku: string,
    perPcs: number,
    satuan: string,
    qty: number,
    // `undefined` = stoknya belum pernah dicatat. Itu BUKAN nol: menampilkannya
    // sebagai 0 membuat baris yang datanya cuma belum diisi langsung bertanda
    // merah "Not Enough", dan pembaca menyimpulkan stoknya habis padahal tidak
    // ada yang tahu. Barisnya tetap tampil — kebutuhannya nyata — hanya kolom
    // stoknya yang jujur mengatakan belum ada angkanya.
    tersedia: number | undefined
  ) => {
    const total = perPcs * qty;
    const kurang = tersedia !== undefined && total > tersedia;
    const teks = `${material}|${varian}|${berlaku}`;
    const ke = (nomorKemunculan.get(teks) ?? 0) + 1;
    nomorKemunculan.set(teks, ke);
    baris.push({
      // `#1` hanya muncul kalau teksnya memang berulang, supaya kunci baris
      // yang lazim tetap persis seperti sebelumnya.
      kunci: ke === 1 ? teks : `${teks}#${ke}`,
      material,
      varian,
      berlaku,
      perPcs: `${presisi(perPcs)} ${satuan}`,
      total: `${angka(total)} ${satuan}`,
      fifo: tersedia === undefined ? 'Belum dicatat' : `${angka(tersedia)} ${satuan}`,
      satuan,
      status: kurang ? 'kurang' : 'ready',
      ...(kurang
        ? {
            catatan: `Short ${angka(total - tersedia)} ${satuan}`,
            kurangQty: total - tersedia,
          }
        : {}),
    });
  };

  for (const a of aksesori) {
    push(a.nama, a.varian, a.berlaku, a.perPcs, a.satuan, semuaPcs, a.tersedia);
  }

  const ukuranUnik = [...new Set(warna.flatMap((w) => w.pcs.map((p) => p.ukuran)))];
  for (const u of ukuranUnik) {
    const tersedia = labelTersedia[u];
    // Ukuran yang stok labelnya belum dicatat dilewati, bukan dianggap nol.
    // "Belum ada catatannya" dan "stoknya habis" adalah dua hal berbeda;
    // menampilkan yang pertama sebagai kekurangan membuat kartu baru — yang
    // memang belum punya catatan label — selalu bertanda merah.
    if (tersedia === undefined) continue;
    const qty = warna.reduce(
      (s, w) => s + w.pcs.filter((p) => p.ukuran === u).reduce((a, p) => a + p.qty, 0),
      0
    );
    push(`Label Size ${u}`, '—', `Size ${u}`, 1, 'pcs', qty, tersedia);
  }

  for (const k of kain) {
    for (const w of warna) {
      const spec = k.perWarna[w.kode];
      if (!spec) continue;
      const qty = w.pcs.reduce((a, p) => a + p.qty, 0);
      push(k.nama, w.nama, `Color ${w.nama}`, spec.perPcs, k.satuan, qty, spec.tersedia);
    }
  }

  return baris;
}

/**
 * Kekurangan yang paling besar, kalau ada — inilah yang jadi badge kartu.
 *
 * Sengaja yang TERBESAR, bukan yang pertama. Satu kartu bisa kurang di dua
 * bahan sekaligus (Elodie Top kurang di Kain Pleats 19.28 m dan di Karet
 * Pinggang 12.53 m). Menampilkan yang pertama saja membuat urutan baris BOM
 * menentukan isi badge — dan urutan itu bisa berubah tanpa ada yang sadar.
 * Yang terbesar adalah yang paling mendesak, jadi itu yang ditampilkan.
 */
export function kekurangan(kartu: KartuPdff): string | null {
  const kurang = bahanKartu(kartu).filter((b) => b.status === 'kurang');
  if (kurang.length === 0) return null;
  const terbesar = kurang.reduce((a, b) => ((b.kurangQty ?? 0) > (a.kurangQty ?? 0) ? b : a));
  return terbesar.catatan ?? null;
}

// ===== Kesiapan bahan (tahap Prepare) =====
//
// Di tahap Prepare, kesiapan tiap baris bahan DIHITUNG dari stok: Ready kalau
// stok tersedia (FIFO) mencukupi Total Require, Run Out kalau masih kurang.
// Tidak ada penanda manual — pill Perlu Beli dan dot progresnya cuma
// menampilkan hasil rumus ini, dan tombol Lanjut aktif hanya kalau semua
// baris Ready. Baris yang stoknya belum dicatat dianggap Ready (sama seperti
// badge stok lama): "belum ada catatannya" bukan "stoknya habis".

/**
 * Perpindahan kartu antar stage, per id kartu.
 *
 * Peta ini yang menang atas `stage` bawaan kartu, jadi satu peta cukup untuk
 * dua hal sekaligus: kartu contoh yang di-approve dari Propose, dan kartu yang
 * lanjut dari Prepare ke kolom berikutnya.
 */
export type PindahKartu = Record<string, string>;

export interface DataProduksiBaru {
  productName: string;
  designCode: string;
  kategori: string;
  batch: string;
  kategoriVendor: string;
  namaVendor: string;
  dateRequest: string;
  pic: string;
  inisial: string;
  warna: BarisWarna[];
  labelTersedia: Record<string, number>;
  aksesori: SpesifikasiAksesori[];
  kain: SpesifikasiKain[];
}

/**
 * Akhiran workcode per papan.
 *
 * Dipisah jadi peta, bukan ditulis di dalam `kartuBaru()`: akhiran ini milik
 * PAPAN, dan papan itu yang tahu dirinya Production atau White Label. Versi
 * sebelumnya menulis `_PRDN` tetap di dalam fungsinya, jadi usulan yang dibuat
 * dari papan White Label mendapat workcode produksi — terlihat di kartu dan
 * popup, tanpa error apa pun.
 */
export const AKHIRAN_WORKCODE: Record<'production' | 'whitelabel', string> = {
  production: 'PRDN',
  whitelabel: 'WHLB',
};

/**
 * Margin global untuk harga jual — SATU konstanta untuk semua produk.
 *
 * Berpindah ke sini dari `hpp.ts` karena tiket 4 menaruhnya di satu tempat
 * yang jadi pusat data papan, dan karena file ini tidak mengimpor apa pun —
 * jadi memindahkan konstanta ke sini tetap tanpa lingkaran, sementara
 * `hpp.ts` sudah mengimpor `AKHIRAN_WORKCODE` dan `totalPcs` dari file ini.
 *
 * CATATAN UNTUK PEMILIK: nilai 2,4 dipilih karena angka lama di tabel HPP
 * menyiratkan dua margin yang saling bertentangan (189.000/78.000 = 2,42 dan
 * 299.000/132.000 = 2,27), jadi tidak ada nilai lama yang bisa dipertahankan.
 * Kalau margin yang benar berbeda, ubah hanya baris ini — harga jual di
 * halaman HPP, di tabel Production Fulfillment, dan di kartu popup semuanya
 * membaca konstanta yang sama.
 */
/**
 * @deprecated Harga jual final sekarang HPP + komponen pricing persentase
 * per kartu (`hitungPricingHargaJual` di hpp.ts, commit master 796a0ac).
 * Konstanta margin global lama dipertahankan hanya agar pemanggil lama tidak
 * pecah; jangan pakai untuk angka baru.
 */
export const MARGIN_HARGA_JUAL = 2.4;

/**
 * Kartu dari form "Tambah Produksi" di kolom Propose.
 *
 * Lahir di stage `propose` — persis seperti usulan baru: belum disetujui, dan
 * baru naik ke kolom setelah Propose setelah di-approve lewat popupnya (Prepare
 * di papan Production, Invoice Logistic di papan White Label). `id` ditentukan
 * pemanggil supaya tidak mungkin bentrok dengan kartu yang sudah ada.
 *
 * `sumber` WAJIB dioper, bukan punya nilai bawaan: kartu yang lahir di papan
 * White Label harus berakhiran `_WHLB` seperti delapan kartu contoh di
 * sebelahnya. Nilai bawaan akan membuat pemanggil yang lupa mengoper tetap
 * mendapat workcode yang terlihat benar — persis kegagalan yang paling sulit
 * ketahuan, karena tidak ada yang error.
 */
export function kartuBaru(
  id: string,
  b: DataProduksiBaru,
  sumber: 'production' | 'whitelabel'
): KartuPdff {
  return {
    id,
    stage: 'propose',
    productName: b.productName,
    brand: 'CASSCA',
    workcode: `PDFF_${b.designCode}_${b.batch}_${AKHIRAN_WORKCODE[sumber]}`,
    batch: b.batch,
    kategoriVendor: b.kategoriVendor,
    namaVendor: b.namaVendor,
    dateRequest: b.dateRequest,
    pic: b.pic,
    inisial: b.inisial,
    detail: {
      designCode: b.designCode,
      kategori: b.kategori,
      dibuatOleh: b.pic,
      tanggalDibuat: b.dateRequest,
      warna: b.warna,
      labelTersedia: b.labelTersedia,
      aksesori: b.aksesori,
      kain: b.kain,
    },
  };
}

/**
 * Kunci semua baris bahan — semuanya boleh ditandai siap.
 *
 * Termasuk baris yang stoknya kurang, dan itu memang disengaja: baris yang
 * kurang justru baris yang paling perlu dibeli. Kalau baris itu diblokir,
 * gate-nya jadi tidak mungkin terpenuhi dan kartunya tidak akan pernah bisa
 * lanjut ke kolom berikutnya.
 */
export function kunciBahan(kartu: KartuPdff): string[] {
  return bahanKartu(kartu).map((b) => b.kunci);
}

/**
 * Ringkasan kesiapan bahan satu kartu, dipakai kartu papan maupun popup.
 *
 * `siap` di sini BUKAN jumlah baris yang stoknya cukup — itu tetap terlihat
 * per baris di pill Perlu Beli (Ready/Run Out). `siap` adalah jumlah baris
 * yang sudah DIKUNCI (dicentang) di Prepare, dan `lengkap` berarti semua
 * baris sudah dikunci. Keputusan pemilik 2026-11-10: checklist kunci JADI
 * SYARAT Lanjut ke Cutting — gerbang + badge mengikuti kunci, bukan angka
 * stok. Alasannya: angka Ready cuma bilang stoknya cukup, sedangkan centang
 * adalah orangnya yang bilang "bahan ini sudah aku amankan buat kartu ini".
 * Baris yang stoknya kurang (Run Out) tidak bisa dikunci — tidak ada yang
 * bisa diamankan — jadi gerbangnya tetap tertutup sampai stoknya ada.
 */
export interface RingkasanBahan {
  /** Baris yang sudah dikunci (dicentang) di Prepare. */
  siap: number;
  total: number;
  /** Benar kalau semua baris bahan sudah dikunci. */
  lengkap: boolean;
  /** Baris yang stoknya masih kurang — informasi, bukan penghalang. */
  kurang: number;
}

export function ringkasBahan(kartu: KartuPdff, terkunci?: Record<string, boolean>): RingkasanBahan {
  const semua = bahanKartu(kartu);
  const siap = semua.filter((b) => terkunci?.[b.kunci] === true).length;
  return {
    siap,
    total: semua.length,
    lengkap: semua.length > 0 && siap === semua.length,
    kurang: semua.filter((b) => b.status === 'kurang').length,
  };
}

// ===== Cutting =====
//
// Data cutting disimpan di luar kartu: kartu contoh di sini adalah data
// pratinjau, dan angka yang diketik orang di popup tidak
// boleh ikut tersimpan di dalamnya — kalau iya, setiap kartu perlu salinannya
// sendiri dan angka hasil ketik orang hilang begitu halamannya dimuat ulang.

/**
 * Pcs hasil cutting per varian, per kartu. Kuncinya dari `barisVarian()`. */
export type CuttingPcs = Record<string, Record<string, number>>;

/**
 * Baris bahan yang sudah DIKUNCI di Prepare, per kartu. Kuncinya dari
 * `kunciBahan()` (kunci baris `bahanKartu()`), nilainya selalu `true` —
 * kunci yang dilepas DIHAPUS, bukan diisi `false` (pola yang sama dengan
 * `cuttingPcs`: nilai yang masih ada tapi kosong akan lolos pemeriksaan
 * "sudah terisi" di ringkasan).
 */
export type BahanTerkunci = Record<string, Record<string, boolean>>;

/**
 * Berkas bukti cutting, dua tingkat: id kartu -> id jenis bukti -> daftar berkas.
 *
 * Dua tingkat, bukan satu, karena satu kartu punya DUA jenis bukti yang wajib
 * dan keduanya boleh lebih dari satu berkas. Kalau satu tingkat saja, kedua
 * jenis berbagi satu daftar dan mustahil tahu mana yang sudah terkumpul — satu
 * file potong kain saja akan terlihat seperti dua bukti lengkap.
 */
export type BuktiCutting = Record<string, Record<string, BerkasBukti[]>>;

/**
 * Satu catatan pengembalian kartu dari Receive ke Cutting (Q11).
 *
 * Q1 tidak mencatat siapa yang menyetujui cutting. Kalau angka pcs boleh
 * diubah diam-diam setelah kartu lolos ke Receive, angka yang sudah dibaca
 * di sana berubah tanpa jejak — itu yang Q11 mau cegah. Jadi setiap kali data
 * dibuka kembali, catat kenapa.
 *
 * `totalPcs` bukan angka yang diketik orang: diambil dari
 * `ringkasCutting(...).totalPcs` saat tombol ditekan. Gunanya supaya kalau
 * angkanya lalu diedit lagi, selisihnya terlihat tanpa perlu dibandingkan
 * manual dengan catatan.
 *
 * "Siapa" sengaja tidak dicatat. Owner memilih jejak berupa waktu, alasan, dan
 * angka saat itu — dan tree React ini belum punya user yang bisa dialirkan
 * (tidak ada endpoint `/api/me`), jadi menambahkannya berarti menarik pekerjaan
 * yang belum diminta ke dalam tiket ini.
 */
export interface CatatanKembalikan {
  /** Kapan tombol ditekan — ISO string. */
  waktu: string;
  /** Alasan bebas dari orang yang membuka kembali data terkunci. */
  alasan: string;
  /** Total pcs yang tercatat pada saat itu. */
  totalPcs: number;
}

/**
 * Riwayat pengembalian per kartu. Nilainya daftar, bukan satu objek: satu
 * kartu bisa dikembalikan lebih dari sekali, dan jejak yang hilang di
 * pengembalian kedua sama saja artinya dengan tidak pernah ada jejak.
 */
export type KembalikanCutting = Record<string, CatatanKembalikan[]>;

/**
 * Satu temuan di stage Finance Validate — apa yang tidak cocok antara hasil
 * satu stage dan yang seharusnya, lengkap dengan dari mana asalnya.
 *
 * DIHITUNG, bukan disimpan: `temuanKartu()` di `temuan.ts` menurunkannya dari
 * data yang ada, jadi temuan yang sudah tidak berlaku lagi karena datanya
 * diperbaiki tidak terus menghantui kartu. Yang disimpan orang hanyalah id
 * temuan yang sudah DITUTUP — dan itulah yang membedakan `terbuka` dari
 * `tertutup` di bawah.
 *
 * `stage` adalah id stage ASAL temuan, bukan stage kartu sekarang. Kartu yang
 * sedang dibuka ada di finance-validate, tapi temuannya bisa berasal dari
 * cutting, receive, upload, atau hpp-price; tanpa kolom ini pembaca tidak tahu
 * ke mana harus melihat untuk membetulkannya.
 */
export interface Temuan {
  /** Id stabil. Dipakai untuk menutup temuan dan memeriksanya di test. */
  id: string;
  /** Judul singkat: apa yang tidak cocok. */
  label: string;
  /** Penjelasan + angkanya — "berapa" yang diminta pemilik. */
  detail: string;
  /** Id stage asal temuan: 'cutting' | 'receive' | 'upload' | 'hpp-price'. */
  stage: string;
  /**
   * `terbuka` = masih menahan kartu; `tertutup` = sudah ditangani.
   *
   * Temuan tertutup TETAP ditampilkan dengan statusnya, bukan dihapus —
   * keputusan pemilik: riwayatnya harus terlihat, supaya orang bisa
   * membedakan "tidak pernah ada masalah" dari "masalahnya sudah selesai".
   */
  status: 'terbuka' | 'tertutup';
}

/**
 * Satu berkas bukti yang sudah persisten di server
 * (`/api/live-semua/files`): metadata + URL kontennya. State layar hanya
 * diisi dari metadata balasan server setelah unggah berhasil — berkas
 * yang gagal unggah tidak pernah tampil sebagai bukti terkumpul, dan
 * kartu contoh fallback tidak boleh mengunggah sama sekali.
 */
export interface BerkasBukti {
  /** Id berkas di server (/api/live-semua/files). Kosong = belum persisten. */
  id?: string | number;
  /** Kedatangan pemilik bukti Receive ini, bila terkait receipt tertentu. */
  kedatanganId?: string;
  nama: string;
  ukuran: number;
  tipe: string;
  /**
   * URL konten berkas di server. Wajib ada karena tanpa ini user tidak
   * bisa MELIHAT apa yang baru diunggah — daftar nama berkas bukan bukti
   * apa pun, dan untuk "foto SS register" isi fotonya justru satu-satunya
   * yang perlu diperiksa.
   */
  url: string;
}

/** Dua jenis bukti yang wajib ada sebelum kartu boleh keluar dari Cutting. */
export const JENIS_BUKTI_CUTTING = [
  {
    id: 'laporan-potong',
    judul: 'Laporan Potong Kain',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
  {
    id: 'register-cutting',
    judul: 'Foto SS Register Cutting PDFF',
    terima: '.jpg,.jpeg,.png,.webp',
  },
] as const;

export type IdBuktiCutting = (typeof JENIS_BUKTI_CUTTING)[number]['id'];

/** Kunci jenis bukti yang dipanggil dari form — dipakai sebagai penanda silang. */
export const SEMUA_ID_BUKTI: IdBuktiCutting[] = JENIS_BUKTI_CUTTING.map((b) => b.id);

// ===== Bukti tiga tahap akhir (tiket 5) =====
//
// Setiap tahap punya daftar buktinya sendiri, dan yang paling penting: id-nya
// berbeda satu sama lain. Kalau tiga tahap berbagi id seperti 'bukti', maka
// berkas yang diunggah di Invoice Logistic akan ikut terhitung di Upload —
// dan tidak ada yang gagal, karena yang terlihat cuma "kok sudah ada isinya?".
//
// Id-nya ditulis sama persis dengan nama kolom di `ProductionFulfillment.tsx`
// (`invoiceLogistic`, `proofPaymentLogistic`, `invoiceProduct`,
// `proofPaymentProduct`, `proofReimburse`, `proofUploadEcommerce`, `uploadPos`)
// supaya tidak ada dua kamus yang harus dijaga sinkron. Kecuali satu: kolom
// 40-kolomnya bernama `invoiceLogistic`/`invoiceProduct`, dan di sini keduanya
// diunggah sebagai bukti — jadi id-nya sama, artinya sama.

/** Bukti tahap Invoice Logistic. Hanya ada di papan White Label. */
export const JENIS_BUKTI_INVOICE_LOGISTIC = [
  {
    id: 'invoiceLogistic',
    judul: 'Bukti Invoice Logistic',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
  {
    id: 'proofPaymentLogistic',
    judul: 'Bukti Pembayaran Logistic',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
] as const;

/**
 * Dua bukti tahap Invoice Product yang SELALU ada, apa pun jalur transaksinya.
 *
 * Yang berbeda antar jalur cuma bukti KETIGA-nya — lihat
 * `JENIS_BUKTI_FLOW` di bawah. Dipisah begini supaya tidak ada dua daftar
 * lengkap yang harus dijaga sama isinya.
 */
export const JENIS_BUKTI_INVOICE_PRODUCT = [
  {
    id: 'invoiceProduct',
    judul: 'Bukti Invoice Product',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
] as const;

/**
 * Bukti yang muncul BERGANTUNG jalur transaksi — dua jalur, dua field berbeda.
 *
 * `livou_transfer` = barang pindah ke Livou, jadi yang dibuktikan adalah
 * pembayarannya. `reimbursement` = barang dikembalikan ke vendor, jadi yang
 * dibuktikan adalah penggantiannya. Keduanya TIDAK PERNAH tampil bersamaan:
 * menampilkan dua kotak sekaligus membuat orang mengunggah berkas yang salah
 * tempat tanpa ada yang menahannya.
 */
export const JENIS_BUKTI_FLOW = [
  {
    value: 'livou_transfer',
    id: 'proofPaymentProduct',
    judul: 'Bukti Pembayaran Product',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
  {
    value: 'reimbursement',
    id: 'proofReimburse',
    judul: 'Bukti Reimburse',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
] as const;

/**
 * Bukti tahap Upload — dua kotak, keduanya screenshot.
 *
 * Dua-duanya bukti, bukan angka. Yang angka adalah `jumlahUploadPos`, dan ia
 * hidup di `DataTahapAkhir`, bukan di sini — tiga hal ini tidak boleh saling
 * menggantikan (lihat CONTEXT.md, "Jumlah Upload POS").
 */
export const JENIS_BUKTI_UPLOAD = [
  {
    id: 'proofUploadEcommerce',
    judul: 'Proof Upload Ecommerce',
    terima: '.jpg,.jpeg,.png,.webp',
  },
  {
    id: 'uploadPos',
    judul: 'Upload POS',
    terima: '.jpg,.jpeg,.png,.webp',
  },
] as const;

/**
 * Dua jenis bukti tahap HPP & Price.
 *
 * Pindah ke sini dari `SeksiHppPrice.tsx` supaya seluruh daftar jenis bukti
 * tinggal di satu berkas. Yang memindahkannya tiket 3: `temuan.ts` juga membaca
 * daftar ini untuk mencari "bukti belum diunggah", dan mengimpor dari berkas
 * component akan membentuk lingkaran modul — `SeksiHppPrice.tsx` mengimpor
 * `KotakBukti` dari `PopupKartu.tsx`, sedangkan `PopupKartu` yang memanggil
 * `temuanKartu()`. Satu lingkaran yang sudah pernah membuat urutan modul tidak
 * bisa ditentukan.
 *
 * Bukti ini TIDAK menahan kartu keluar dari HPP & Price (lihat `SeksiHppPrice`).
 */
export const JENIS_BUKTI_HPP = [
  {
    id: 'kalkulasi-hpp',
    judul: 'Bukti Kalkulasi HPP',
    terima: '.jpg,.jpeg,.png,.webp,.pdf',
  },
  {
    id: 'kalkulasi-selling-price',
    judul: 'Bukti Kalkulasi Selling Price',
    terima: '.jpg,.jpeg,.png,.webp,.pdf',
  },
] as const;

/**
 * Bukti tahap Finance Validate — satu kotak: screenshot mutasi rekening.
 *
 * Stage ini cuma buat upload SS mutasi (fany 2026-11-10): daftar temuan
 * dihapus, karena kartu tidak bisa sampai ke sini tanpa menyelesaikan stage
 * sebelumnya. Berbeda dengan bukti HPP, bukti ini MENAHAN kartu — tombol
 * Selesaikan validasi mati sampai SS-nya diunggah.
 */
export const JENIS_BUKTI_FINANCE_VALIDATE = [
  {
    id: 'bukti-mutasi-rekening',
    judul: 'SS Mutasi Rekening',
    terima: '.jpg,.jpeg,.png,.webp,.pdf',
  },
] as const;

/**
 * Daftar jenis bukti satu tahap, lengkap.
 *
 * Dipakai `ringkasTahapBukti()` supaya "berapa bukti yang wajib" tidak pernah
 * ditulis dua kali: satu di layar, satu di pemeriksaan kelengkapan.
 *
 * `flowTransaction` ikut masuk karena dua jalur Invoice Product meminta field
 * yang berbeda — kalau fungsi ini mengembalikan daftar yang sama untuk
 * keduanya, kotak yang salah akan ikut dituntut terisi.
 */
export function jenisBuktiTahap(
  tahap: 'invoice-logistic' | 'invoice-product' | 'upload',
  flowTransaction?: string
): readonly { id: string; judul: string; terima: string }[] {
  if (tahap === 'invoice-logistic') return JENIS_BUKTI_INVOICE_LOGISTIC;
  if (tahap === 'upload') return JENIS_BUKTI_UPLOAD;
  const jalur = JENIS_BUKTI_FLOW.find((f) => f.value === flowTransaction);
  // Tanpa jalur yang dipilih, bukti ketiganya BELUM DIKETAHUI — bukan dianggap
  // `livou_transfer`. Menebak di sini berarti menuntut bukti yang mungkin bukan
  // milik kartu itu, dan pemiliknya akan mencari berkas yang tidak pernah ada.
  return jalur ? [...JENIS_BUKTI_INVOICE_PRODUCT, jalur] : JENIS_BUKTI_INVOICE_PRODUCT;
}

/**
 * Ringkasan bukti satu tahap: berapa jenis yang sudah terisi dari yang wajib.
 *
 * `total` mengikuti daftar dari `jenisBuktiTahap()`, jadi Invoice Product tanpa
 * jalur yang dipilih menghitung satu bukti, dan sesudah jalurnya dipilih
 * menghitung dua. Itu memang yang terjadi di layar.
 */
export interface RingkasanBuktiTahap {
  terisi: number;
  total: number;
  lengkap: boolean;
}

export function ringkasTahapBukti(
  bukti: Record<string, BerkasBukti[]>,
  tahap: 'invoice-logistic' | 'invoice-product' | 'upload',
  flowTransaction?: string
): RingkasanBuktiTahap {
  const wajib = jenisBuktiTahap(tahap, flowTransaction);
  const terisi = wajib.filter((j) => (bukti[j.id]?.length ?? 0) > 0).length;
  return { terisi, total: wajib.length, lengkap: terisi === wajib.length };
}

/** Bukti tiga tahap akhir, per kartu. Bentuknya sama dengan `BuktiCutting`. */
export type BuktiTahapAkhir = Record<string, Record<string, BerkasBukti[]>>;

// ===== Receive: kedatangan barang (tiket 6) =====
//
// Bentuknya mengikuti keputusan Q5: SATU BARIS = SATU KEDATANGAN, bukan satu
// baris per kartu. Satu workcode bisa datang beberapa kali (contoh owner:
// "kekurangan 2 pcs dikirim menyusul"), dan tiap kiriman punya tanggal, surat
// jalan, dan lokasinya sendiri. Kalau kedatangan digabung jadi satu angka di
// kartu, "kapan sisanya datang" tidak bisa dijawab dari layar mana pun.
//
// Angka pcs disimpan per KUNCI varian — kunci yang sama dengan `barisVarian()`
// (`BLK|S`, `IVR|XL`). Bukan per nama varian: dua baris yang kebetulan
// berwarna sama harus bisa dibedakan, dan kunci itu sudah menghitungnya.

/**
 * Satu peristiwa kedatangan barang.
 *
 * Yang dicatat adalah pcs yang DATANG per varian — dan semuanya masuk stok.
 * Kolom Reject dan Keterangan Reject DIHAPUS dari form Catat Barang Datang
 * (keputusan pemilik 2026-10-27): barang yang datang tetap diterima dan
 * masuk stok, jadi tidak ada angka tolak yang mengurangi `Masuk Stok`.
 */
/** Satu berkas bukti untuk satu kedatangan (foto terima / surat jalan). */
export interface BuktiKedatangan {
  /** Jenis bukti Receive (`JENIS_BUKTI_RECEIVE`). */
  jenis: 'Bukti Terima' | 'Surat Jalan';
  /** Nama berkas. */
  nama: string;
}

export interface Kedatangan {
  /**
   * Id stabil kedatangan — pengait bukti Receive (kedatangan_id di metadata
   * berkas). Opsional di tipe karena data lama belum punya; saat dimuat/
   * disimpan id-nya dipastikan ada (`pastikanIdKedatangan`) dan ikut
   * tersimpan di kartu, jadi receipt yang sama selalu menunjuk id yang sama.
   */
  id?: string;
  /** Nomor urut per kartu, 1..n. Ditampilkan sebagai badge `Receipt #n`. */
  urut: number;
  tanggal: string;
  /** Id dari `LOKASI_TERIMA` di `lib/opsi.ts` — bukan teks bebas. Selalu 'gudang'. */
  lokasi: string;
  /** Id dari `SUMBER_TERIMA` — selalu 'stok': semua barang masuk stok gudang. */
  sumber: string;
  /** Pcs datang fisik per kunci varian. Sama dengan yang masuk stok. */
  datang: Record<string, number>;
  /**
   * Angka yang tertulis di surat jalan vendor, kalau ada.
   *
   * Dipakai HANYA di papan White Label sebagai dasar kesesuaian (Q10) — di sana
   * tidak ada Cutting, jadi satu-satunya pembanding yang dimiliki adalah surat
   * jalannya. Di papan Production kolom ini tidak ditampilkan: dasarnya hasil
   * cutting, dan dua angka pembanding sekaligus membuat "kok tidak sesuai"
   * muncul dari selisih yang memang bukan urusan stage ini.
   */
  suratJalanQty?: number;
  /** Nama pencatat, dari sesi yang login (`GET /api/me`). Kosong = belum ada. */
  dicatatOleh: string;
  /**
   * `draft` = masih ketikan, belum dihitung sebagai barang masuk.
   * `final` = sudah disimpan sebagai penerimaan.
   *
   * Yang membedakan keduanya penting dan bukan sekadar penanda: `Masuk Stok`
   * di kartu angka hanya menjumlahkan yang `final`. Draft yang ikut dihitung
   * membuat sisa terlihat nol padahal barangnya belum pernah disimpan — dan
   * begitu draft-nya dihapus, angkanya berubah lagi tanpa jejak.
   */
  status: 'draft' | 'final';
  /**
   * Bukti receipt ini (foto terima / surat jalan). Per receipt, bukan per
   * kartu — tiap kedatangan punya foto dan surat jalannya sendiri.
   */
  bukti?: BuktiKedatangan[];
}

/** Kedatangan per kartu, dua tingkat seperti store bukti lainnya. */
export type KedatanganKartu = Record<string, Kedatangan[]>;

/** Id kedatangan baru yang stabil selama receipt itu hidup. */
export function idKedatanganBaru(): string {
  return `ked-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Pastikan kedatangan punya id. Kedatangan lama tanpa id diberi id
 * DETERMINISTIK dari kartu+urut — muat ulang sebelum tersimpan menghasilkan
 * id yang sama, bukan id baru yang mengyatimkan bukti yang sudah terunggah.
 */
export function pastikanIdKedatangan(kartuId: string, k: Kedatangan): Kedatangan {
  return k.id ? k : { ...k, id: `ked-${kartuId}-${k.urut}` };
}

/** Jenis bukti Receive. Id-nya unik, tidak dipakai tahap lain. */
export const JENIS_BUKTI_RECEIVE = [
  {
    id: 'bukti-terima',
    judul: 'Bukti Terima',
    terima: '.jpg,.jpeg,.png,.webp',
  },
  {
    id: 'surat-jalan',
    judul: 'Surat Jalan',
    terima: '.pdf,.jpg,.jpeg,.png,.webp',
  },
] as const;

/**
 * Bukti penerimaan, per kartu. Bentuknya sama dengan `BuktiTahapAkhir`, tapi
 * store-nya SENDIRI — bukan ditumpangkan ke sana.
 *
 * Alasannya sama dengan pemisahan store HPP dan tiga tahap akhir: id-nya
 * berbeda (`bukti-terima`, `surat-jalan`), dan Finance Validate menggabungkan
 * store tahap akhir jadi satu peta untuk menghitung temuan. Berkas penerimaan
 * yang ikut ke peta itu akan muncul sebagai "bukti" di tahap yang tidak pernah
 * mengunggahnya — tanpa ada yang gagal.
 */
export type BuktiReceive = Record<string, Record<string, BerkasBukti[]>>;

/** Masuk stok satu varian pada satu kedatangan: sama dengan yang datang. */
export function masukStokKedatangan(k: Kedatangan, kunci: string): number {
  // Semua barang yang datang masuk stok (keputusan pemilik 2026-10-27 —
  // kolom Reject dihapus dari form). Tidak pernah negatif: angka datang
  // negatif itu salah ketik, dan mengembalikannya akan mengurangi stok
  // varian lain lewat penjumlahan total — diam-diam, tanpa ada baris yang
  // terlihat salah.
  return Math.max(0, k.datang[kunci] ?? 0);
}

/** Ringkasan penerimaan satu kartu — sumber empat kartu angka di mockup. */
export interface RingkasanTerima {
  plan: number;
  /** Pcs yang sudah masuk stok dari kedatangan FINAL saja. */
  masukStok: number;
  /** `plan − masukStok`, tidak negatif. */
  sisa: number;
  /** Berapa kali barang datang (kedatangan final). */
  jumlahKedatangan: number;
  /** Tanggal kedatangan terakhir, sudah diformat. Kosong kalau belum ada. */
  terakhir: string;
  /** Persentase `masukStok` terhadap `plan`, dibulatkan. */
  persen: number;
  /** Per kunci varian: yang sudah masuk stok dari kedatangan final. */
  sudahDatang: Record<string, number>;
}

/**
 * Rekap kedatangan satu kartu.
 *
 * Hanya kedatangan `final` yang dihitung, dan itu disengaja: draft adalah
 * ketikan yang belum disimpan, jadi menampilkannya sebagai barang masuk membuat
 * "Sisa" berkurang sebelum ada yang menekan Simpan — angka di layar tidak
 * pernah cocok dengan apa yang benar-benar tercatat.
 */
export function ringkasTerima(kartu: KartuPdff, kedatangan: Kedatangan[]): RingkasanTerima {
  const final = kedatangan.filter((k) => k.status === 'final');
  const sudahDatang: Record<string, number> = {};
  for (const k of final) {
    for (const b of barisVarian(kartu)) {
      const n = masukStokKedatangan(k, b.kunci);
      if (n > 0) sudahDatang[b.kunci] = (sudahDatang[b.kunci] ?? 0) + n;
    }
  }
  const masukStok = Object.values(sudahDatang).reduce((s, n) => s + n, 0);
  const plan = totalPcs(kartu);
  const urut = [...final].sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  return {
    plan,
    masukStok,
    sisa: Math.max(0, plan - masukStok),
    jumlahKedatangan: final.length,
    terakhir: urut.length > 0 ? urut[urut.length - 1].tanggal : '',
    persen: plan > 0 ? Math.round((masukStok / plan) * 100) : 0,
    sudahDatang,
  };
}

/**
 * Satu baris tabel penerimaan per varian — persis kolom mockup owner.
 *
 * `draft` adalah kedatangan yang SEDANG diisi. Kalau tidak ada, kolom "Datang
 * Sekarang" dan "Masuk Stok" berisi nol dan "Sisa" tetap dihitung dari yang
 * sudah tercatat.
 *
 * "Sisa" sengaja IKUT menghitung draft, bukan hanya yang tersimpan. Yang
 * mengetik perlu melihat sisanya bergerak saat ia mengetik — kalau angkanya
 * baru berubah setelah disimpan, tidak ada cara tahu ketikannya salah sebelum
 * menekan tombol, dan kesalahannya baru ketahuan dari stok yang tidak cocok.
 */
export interface BarisPenerimaan {
  kunci: string;
  warna: string;
  ukuran: string;
  sku: string;
  plan: number;
  /** Sudah masuk stok dari kedatangan FINAL sebelumnya. */
  sudahDatang: number;
  /** Datang fisik pada draft yang sedang diisi. */
  datang: number;
  /** Sama dengan `datang` pada draft: semua yang datang masuk stok. */
  masuk: number;
  /** `plan − (sudahDatang + masuk)`, tidak negatif. */
  sisa: number;
}

export function barisPenerimaan(
  kartu: KartuPdff,
  ringkas: RingkasanTerima,
  draft?: Kedatangan
): BarisPenerimaan[] {
  return barisVarian(kartu).map((b) => {
    const sudah = ringkas.sudahDatang[b.kunci] ?? 0;
    const datang = draft?.datang[b.kunci] ?? 0;
    const masuk = draft ? masukStokKedatangan(draft, b.kunci) : 0;
    return {
      kunci: b.kunci,
      warna: b.warna,
      ukuran: b.ukuran,
      sku: skuVarian(kartu, b.kode, b.ukuran),
      plan: b.qty,
      sudahDatang: sudah,
      datang,
      masuk,
      sisa: Math.max(0, b.qty - (sudah + masuk)),
    };
  });
}

/**
 * Data contoh kedatangan — bahan presentasi, bukan data dari database.
 *
 * Dua kartu, dua keadaan yang sengaja berbeda supaya keduanya bisa ditunjukkan
 * tanpa mengetik apa pun saat presentasi:
 *
 *   * `p-06` Aluna Top (Production) — dua kedatangan selesai, formulirnya
 *     KOSONG. Yang dipertunjukkan: sisa per varian dan "Receipt #3" yang siap
 *     diisi.
 *   * `w-04` Belle Cardigan (White Label) — satu kedatangan selesai + satu
 *     DRAFT berisi angka. Yang dipertunjukkan: `Masuk Stok` sama dengan yang
 *     datang sudah terlihat di layar, dan badge-nya berbunyi "Draft".
 */
export const KEDATANGAN_CONTOH: KedatanganKartu = {
  'p-06': [
    {
      urut: 1,
      tanggal: '2026-09-08',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'BLK|S': 25, 'BLK|M': 30, 'BLK|L': 25 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-aluna-080926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-ALN-080926.pdf' },
      ],
    },
    {
      urut: 2,
      tanggal: '2026-09-15',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'IVR|S': 25, 'IVR|M': 30 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-aluna-150926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-ALN-150926.pdf' },
      ],
    },
  ],
  'p-07': [
    {
      urut: 1,
      tanggal: '2026-09-10',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'CRM|S': 24, 'CRM|M': 24, 'CRM|L': 24, 'CRM|XL': 24 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-livia-100926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-LIV-100926.pdf' },
      ],
    },
  ],
  'p-08': [
    {
      urut: 1,
      tanggal: '2026-09-12',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'BLK|S': 20, 'BLK|M': 25, 'BLK|L': 20, 'SGE|S': 20, 'SGE|M': 25, 'SGE|L': 20 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-vera-120926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-VRA-120926.pdf' },
      ],
    },
  ],
  'p-09': [
    {
      urut: 1,
      tanggal: '2026-09-15',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'NVY|S': 30, 'NVY|M': 40, 'NVY|L': 40, 'WHT|S': 25, 'WHT|M': 35, 'WHT|L': 30 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-nara-150926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-NRA-150926.pdf' },
      ],
    },
  ],
  // Rowe Tee (fany 2026-11-04): Receive cukup 1× datang, dan datang SEMUA —
  // tidak ada lebih atau kurang, jadi tidak ada solution. Satu receipt ini
  // yang dipakai tanggal invoice product-nya (tanggal datang terakhir).
  'p-10': [
    {
      urut: 1,
      tanggal: '2026-09-18',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'BLK|S': 35, 'BLK|M': 45, 'BLK|L': 45, 'CRM|S': 25, 'CRM|M': 30, 'CRM|L': 20 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-rowe-180926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-ROWE-180926.pdf' },
      ],
    },
  ],
  'w-04': [
    {
      urut: 1,
      tanggal: '2026-09-10',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'CRM|S': 25, 'CRM|M': 30, 'NVY|S': 20 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      suratJalanQty: 75,
    },
    {
      urut: 2,
      tanggal: '2026-09-22',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'CRM|L': 25, 'NVY|M': 25, 'NVY|L': 25 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'draft',
    },
  ],
  // Belle Cardigan (w-04) DIBIARKAN apa adanya (fany 2026-11-05): 1 receipt
  // final 75 pcs + 1 draft 75 pcs, supaya badge Draft-nya kelihatan.
  'w-05': [
    {
      urut: 1,
      tanggal: '2026-09-11',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'WHT|S': 25, 'WHT|M': 30, 'WHT|L': 30, 'CRM|S': 25, 'CRM|M': 30, 'CRM|L': 25 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      suratJalanQty: 165,
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-iris-110926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-IRIS-110926.pdf' },
      ],
    },
  ],
  'w-06': [
    {
      urut: 1,
      tanggal: '2026-09-14',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'BLK|S': 35, 'BLK|M': 40, 'BLK|L': 40, 'BLK|XL': 35, 'NVY|S': 35, 'NVY|M': 40, 'NVY|L': 40, 'NVY|XL': 35 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      suratJalanQty: 300,
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-luna-140926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-LUNA-140926.pdf' },
      ],
    },
  ],
  'w-07': [
    {
      urut: 1,
      tanggal: '2026-09-17',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'CRM|S': 35, 'CRM|M': 40, 'CRM|L': 35, 'NVY|S': 30, 'NVY|M': 35, 'NVY|L': 35 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      suratJalanQty: 210,
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-maya-170926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-MAYA-170926.pdf' },
      ],
    },
  ],
  // Zara Dress: 1× datang, semua 120 pcs, tanpa solution — sama seperti
  // Rowe Tee di Production.
  'w-08': [
    {
      urut: 1,
      tanggal: '2026-09-21',
      lokasi: 'gudang',
      sumber: 'stok',
      datang: { 'NVY|XS': 20, 'NVY|S': 25, 'NVY|M': 30, 'NVY|L': 25, 'NVY|XL': 20 },
      dicatatOleh: 'Jan Chun Siong',
      status: 'final',
      suratJalanQty: 120,
      bukti: [
        { jenis: 'Bukti Terima', nama: 'terima-zara-210926.jpg' },
        { jenis: 'Surat Jalan', nama: 'SJ-ZARA-210926.pdf' },
      ],
    },
  ],
};

// ===== Data contoh stage sebelumnya (fany 2026-11-04) =====
//
// Kartu di stage lanjut HARUS membawa isi stage sebelumnya: kartu yang sudah
// lewat Cutting menampilkan pcs + buktinya, yang sudah lewat Receive
// menampilkan receipt-nya, dan seterusnya. Stage yang belum sampai tetap
// kosong — tidak ada datanya di sini, karena kartunya memang belum sampai
// situ. Prinsip yang sama dipakai di `KEDATANGAN_CONTOH` di atas.
//
// Bukti-buktinya gambar PLACEHOLDER (SVG data URI, bukan berkas sungguhan):
// "bukti upload harusnya udah ada, image kosongan aja gapapa". `<img>` di
// `KotakBukti` bisa menampilkannya seperti foto biasa, tanpa berkas di
// `public/` dan tanpa blob URL.

/** Satu berkas bukti contoh: gambar placeholder berlabel, bukan berkas asli. */
function buktiContoh(nama: string, label: string): BerkasBukti {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">` +
    `<rect width="400" height="300" fill="#e2e8f0"/>` +
    `<text x="200" y="140" font-family="sans-serif" font-size="26" fill="#64748b" text-anchor="middle">${label}</text>` +
    `<text x="200" y="178" font-family="sans-serif" font-size="16" fill="#94a3b8" text-anchor="middle">CONTOH</text>` +
    `</svg>`;
  return { nama, ukuran: svg.length, tipe: 'image/svg+xml', url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` };
}

/**
 * Pcs cutting per kartu yang sudah lewat Cutting — isinya plan qty tiap
 * varian (tidak ada varian yang tidak dipotong di kartu contoh ini).
 *
 * Aluna (p-06) dan semua kartu sesudahnya; kartu di Cutting atau sebelumnya
 * tidak ada di sini, karena pekerjaannya memang masih berjalan.
 */
export const CUTTING_PCS_CONTOH: CuttingPcs = {
  'p-06': { 'BLK|S': 25, 'BLK|M': 30, 'BLK|L': 25, 'IVR|S': 25, 'IVR|M': 30, 'IVR|L': 30, 'IVR|XL': 15 },
  'p-07': { 'CRM|S': 24, 'CRM|M': 24, 'CRM|L': 24, 'CRM|XL': 24 },
  'p-08': { 'BLK|S': 20, 'BLK|M': 25, 'BLK|L': 20, 'SGE|S': 20, 'SGE|M': 25, 'SGE|L': 20 },
  'p-09': { 'NVY|S': 30, 'NVY|M': 40, 'NVY|L': 40, 'WHT|S': 25, 'WHT|M': 35, 'WHT|L': 30 },
  'p-10': { 'BLK|S': 35, 'BLK|M': 45, 'BLK|L': 45, 'CRM|S': 25, 'CRM|M': 30, 'CRM|L': 20 },
};

/** Bukti Cutting per kartu yang sudah lewat Cutting (dua jenis, placeholder). */
export const BUKTI_CUTTING_CONTOH: BuktiCutting = {
  'p-06': {
    'laporan-potong': [buktiContoh('laporan-potong-aluna.png', 'Laporan Potong Kain')],
    'register-cutting': [buktiContoh('register-cutting-aluna.png', 'Register Cutting PDFF')],
  },
  'p-07': {
    'laporan-potong': [buktiContoh('laporan-potong-livia.png', 'Laporan Potong Kain')],
    'register-cutting': [buktiContoh('register-cutting-livia.png', 'Register Cutting PDFF')],
  },
  'p-08': {
    'laporan-potong': [buktiContoh('laporan-potong-vera.png', 'Laporan Potong Kain')],
    'register-cutting': [buktiContoh('register-cutting-vera.png', 'Register Cutting PDFF')],
  },
  'p-09': {
    'laporan-potong': [buktiContoh('laporan-potong-nara.png', 'Laporan Potong Kain')],
    'register-cutting': [buktiContoh('register-cutting-nara.png', 'Register Cutting PDFF')],
  },
  'p-10': {
    'laporan-potong': [buktiContoh('laporan-potong-rowe.png', 'Laporan Potong Kain')],
    'register-cutting': [buktiContoh('register-cutting-rowe.png', 'Register Cutting PDFF')],
  },
};

/**
 * Bukti HPP & Price per kartu yang sudah lewat HPP — Vera (p-08) dan
 * seterusnya. Livia (p-07) tidak ada di sini: ia masih di Invoice Product,
 * HPP-nya belum dihitung.
 */
export const BUKTI_HPP_CONTOH: Record<string, Record<string, BerkasBukti[]>> = {
  'p-08': {
    'kalkulasi-hpp': [buktiContoh('kalkulasi-hpp-vera.png', 'Kalkulasi HPP')],
    'kalkulasi-selling-price': [buktiContoh('kalkulasi-selling-price-vera.png', 'Kalkulasi Selling Price')],
  },
  'p-09': {
    'kalkulasi-hpp': [buktiContoh('kalkulasi-hpp-nara.png', 'Kalkulasi HPP')],
    'kalkulasi-selling-price': [buktiContoh('kalkulasi-selling-price-nara.png', 'Kalkulasi Selling Price')],
  },
  'p-10': {
    'kalkulasi-hpp': [buktiContoh('kalkulasi-hpp-rowe.png', 'Kalkulasi HPP')],
    'kalkulasi-selling-price': [buktiContoh('kalkulasi-selling-price-rowe.png', 'Kalkulasi Selling Price')],
  },
  // White Label (fany 2026-11-05): Maya Top masih di Upload, jadi bukti
  // HPP-nya sudah ada; Luna Pants masih di HPP, jadi belum.
  'w-07': {
    'kalkulasi-hpp': [buktiContoh('kalkulasi-hpp-maya.png', 'Kalkulasi HPP')],
    'kalkulasi-selling-price': [buktiContoh('kalkulasi-selling-price-maya.png', 'Kalkulasi Selling Price')],
  },
  'w-08': {
    'kalkulasi-hpp': [buktiContoh('kalkulasi-hpp-zara.png', 'Kalkulasi HPP')],
    'kalkulasi-selling-price': [buktiContoh('kalkulasi-selling-price-zara.png', 'Kalkulasi Selling Price')],
  },
};

/**
 * Bukti tiga tahap akhir per kartu yang sudah melewatinya.
 *
 * Invoice Product (semua `livou_transfer`, fany 2026-11-04): Vera, Nara,
 * Rowe. Upload: hanya Rowe yang sudah lewat — Nara masih di Upload, jadi
 * bukti + jumlah upload POS-nya memang masih kosong.
 */
export const BUKTI_TAHAP_CONTOH: BuktiTahapAkhir = {
  'p-08': {
    invoiceProduct: [buktiContoh('invoice-product-vera.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-vera.png', 'Bukti Pembayaran Product')],
  },
  'p-09': {
    invoiceProduct: [buktiContoh('invoice-product-nara.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-nara.png', 'Bukti Pembayaran Product')],
  },
  'p-10': {
    invoiceProduct: [buktiContoh('invoice-product-rowe.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-rowe.png', 'Bukti Pembayaran Product')],
    proofUploadEcommerce: [buktiContoh('proof-upload-ecommerce-rowe.png', 'Proof Upload Ecommerce')],
    uploadPos: [buktiContoh('upload-pos-rowe.png', 'Upload POS')],
  },
  // White Label (fany 2026-11-05): bukti Invoice Logistic untuk semua kartu
  // yang sudah lewat tahap itu; Invoice Product untuk yang sudah lewat
  // tahap itu; Upload hanya untuk Zara Dress yang sudah lewat semuanya.
  // Belle Cardigan (w-04) baru lewat Invoice Logistic — Receive-nya masih
  // berjalan (draft).
  'w-04': {
    invoiceLogistic: [buktiContoh('invoice-logistic-belle.png', 'Invoice Logistic')],
    proofPaymentLogistic: [buktiContoh('bukti-pembayaran-logistic-belle.png', 'Bukti Pembayaran Logistic')],
  },
  'w-05': {
    invoiceLogistic: [buktiContoh('invoice-logistic-iris.png', 'Invoice Logistic')],
    proofPaymentLogistic: [buktiContoh('bukti-pembayaran-logistic-iris.png', 'Bukti Pembayaran Logistic')],
  },
  'w-06': {
    invoiceLogistic: [buktiContoh('invoice-logistic-luna.png', 'Invoice Logistic')],
    proofPaymentLogistic: [buktiContoh('bukti-pembayaran-logistic-luna.png', 'Bukti Pembayaran Logistic')],
    invoiceProduct: [buktiContoh('invoice-product-luna.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-luna.png', 'Bukti Pembayaran Product')],
  },
  'w-07': {
    invoiceLogistic: [buktiContoh('invoice-logistic-maya.png', 'Invoice Logistic')],
    proofPaymentLogistic: [buktiContoh('bukti-pembayaran-logistic-maya.png', 'Bukti Pembayaran Logistic')],
    invoiceProduct: [buktiContoh('invoice-product-maya.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-maya.png', 'Bukti Pembayaran Product')],
  },
  'w-08': {
    invoiceLogistic: [buktiContoh('invoice-logistic-zara.png', 'Invoice Logistic')],
    proofPaymentLogistic: [buktiContoh('bukti-pembayaran-logistic-zara.png', 'Bukti Pembayaran Logistic')],
    invoiceProduct: [buktiContoh('invoice-product-zara.png', 'Invoice Product')],
    proofPaymentProduct: [buktiContoh('bukti-pembayaran-zara.png', 'Bukti Pembayaran Product')],
    proofUploadEcommerce: [buktiContoh('proof-upload-ecommerce-zara.png', 'Proof Upload Ecommerce')],
    uploadPos: [buktiContoh('upload-pos-zara.png', 'Upload POS')],
  },
};

/**
 * Ringkasan stage Cutting: sudahkah pekerjaan cutting satu kartu selesai.
 *
 * Punya tiga syarat, dan semuanya harus benar:
 *   1. SETIAP varian punya pcs cutting yang sudah diisi (boleh 0 — 0 itu
 *      keputusan "tidak ada yang dipotong dari varian ini", bukan "belum diisi";
 *      yang membedakan keduanya adalah kotak input yang masih kosong).
 *   2. Kedua jenis bukti sudah diunggah.
 *
 * Syarat (1) sengaja membedakan "0" dari "kosong". Kalau angka 0 diperlakukan
 * sama dengan belum diisi, maka varian yang memang tidak dipotong tidak akan
 * pernah bisa diselesaikan — dan gerbangnya mustahil dibuka tanpa data palsu.
 */
export interface RingkasanCutting {
  /** Berapa varian yang pcs cutting-nya sudah diisi. */
  terisi: number;
  /** Total varian di kartu ini. */
  total: number;
  /** Berapa jenis bukti yang sudah terisi. */
  bukti: number;
  /** Total jenis bukti yang wajib ada. */
  totalBukti: number;
  /** Total pcs hasil cutting. */
  totalPcs: number;
  /** Benar kalau kedua syarat di atas terpenuhi. */
  lengkap: boolean;
}

export function ringkasCutting(
  kartu: KartuPdff,
  pcs: CuttingPcs,
  bukti: BuktiCutting
): RingkasanCutting {
  const varian = barisVarian(kartu);
  const isiKartu: Record<string, number> = pcs[kartu.id] ?? {};
  const terisi = varian.filter((v) => isiKartu[v.kunci] !== undefined).length;
  const buktiKartu: Record<string, BerkasBukti[]> = bukti[kartu.id] ?? {};
  let buktiTerisi = 0;
  for (const id of SEMUA_ID_BUKTI) {
    if ((buktiKartu[id] ?? []).length > 0) buktiTerisi++;
  }
  return {
    terisi,
    total: varian.length,
    bukti: buktiTerisi,
    totalBukti: SEMUA_ID_BUKTI.length,
    totalPcs: varian.reduce((s, v) => s + (isiKartu[v.kunci] ?? 0), 0),
    lengkap: terisi === varian.length && buktiTerisi === SEMUA_ID_BUKTI.length,
  };
}

/**
 * Satu baris warna/ukuran, flatten dari `detail.warna`, lengkap dengan kuncinya.
 *
 * `kunci` dihitung DI SINI, sekali jalan, bukan di setiap tempat yang
 * membutuhkannya. Kalau tiap pemanggil menghitungnya sendiri, tiap pemanggil
 * harus membangun ulang peta nomor kemunculan dari nol — dan pemanggil yang
 * paling sering jalan (satu per baris tabel) berubah jadi O(baris^2). Yang lebih
 * penting daripada kecepatan: kalau kuncinya dihitung di dua tempat dengan cara
 * berbeda, input cutting yang mengetik orang menempel ke baris yang salah.
 *
 * `[kodeWarna, ukuran]` saja tidak cukup sebagai kunci: satu warna boleh punya
 * ukuran yang sama tercatat dua kali, dan dua baris seperti itu akan berbagi
 * satu kunci sehingga mengetik angka di satu baris ikut mengubah baris lain.
 */
/** Satu entri diskusi kartu: pesan biasa atau breaker pindah stage. */
export interface PesanDiskusi {
  id: string;
  /** 'pesan' = chat biasa; 'breaker' = penanda pindah stage di tengah chat. */
  tipe: 'pesan' | 'breaker';
  /**
   * Pengirim pesan; untuk breaker = orang yang memindahkan stage (pic kartu
   * untuk contoh, nama akun untuk breaker baru). Breaker tanpa pengirim
   * tampil tanpa nama (judul aslinya saja).
   */
  pengirim?: string;
  /** Isi pesan, atau teks breaker ("Disetujui, lanjut ke Prepare. • 26 Okt 2026 · 15:40"). */
  teks: string;
  /** Jam kirim, sudah berbentuk tampil ("15:40") — bukan ISO mentah. */
  waktu: string;
  /** Tanggal kirim, sudah berbentuk tampil ("26 Okt 2026"). */
  tanggal: string;
}

export interface BarisVarian {
  warna: string;
  kode: string;
  ukuran: string;
  qty: number;
  /** Stok yang bisa dijual — lihat `BarisUkuran.stokBisaJual`. */
  stokBisaJual?: number;
  /** Kunci stabil baris ini di dalam kartunya — dihitung oleh `barisVarian()`. */
  kunci: string;
}

export function barisVarian(kartu: KartuPdff): BarisVarian[] {
  const nomor = new Map<string, number>();
  return kartu.detail.warna.flatMap((w) =>
    w.pcs.map((p) => {
      const teks = `${w.kode}|${p.ukuran}`;
      const ke = (nomor.get(teks) ?? 0) + 1;
      nomor.set(teks, ke);
      return {
        warna: w.nama,
        kode: w.kode,
        ukuran: p.ukuran,
        qty: p.qty,
        stokBisaJual: p.stokBisaJual,
        kunci: ke === 1 ? teks : `${teks}#${ke}`,
      };
    })
  );
}

/**
 * Stage setelah `id` di papan ini. `undefined` kalau `id` kolom terakhir atau
 * tidak ada di papan.
 *
 * Dipakai untuk semua perpindahan kartu. Tujuannya TIDAK PERNAH ditulis tetap
 * seperti `'prepare'`: papan White Label tidak punya kolom itu, jadi kartu yang
 * dipindah ke sana tidak cocok dengan kolom mana pun dan lenyap dari papan —
 * tanpa error, tanpa jejak, dan datanya sendiri terlihat benar.
 */
export function stageSetelah(stages: StagePapan[], id: string): StagePapan | undefined {
  const i = stages.findIndex((s) => s.id === id);
  return i >= 0 ? stages[i + 1] : undefined;
}

/**
 * Stage tempat sebuah kartu berada sekarang.
 *
 * Urutan menangnya penting: perpindahan yang sudah dikerjakan MENANG atas stage
 * bawaan kartu. Kalau dibalik, approve di Propose tidak akan memindahkan apa
 * pun — kartunya ada di daftar bawaan, jadi stage bawaannya selalu dianggap
 * yang berlaku, dan tombolnya seperti tidak bekerja.
 *
 * Dua penjagaan di bawah sama-sama menjaga satu hal: kartu tidak boleh lenyap
 * dari papan. Kolom yang tidak ada di papan ini — misalnya tujuan perpindahan
 * lama yang menunjuk `prepare` di papan White Label — diabaikan, dan kartunya
 * tetap tampil di kolom yang masuk akal. Kartu yang hilang tanpa pesan jauh
 * lebih sulit dilacak daripada kartu yang muncul di kolom yang salah.
 *
 * Kartu yang tidak ada di daftar (hasil form) ditaruh di kolom setelah Propose
 * di papan itu: kartu lahir dari approve, jadi tempat paling masuk akalnya
 * memang stage setelah Propose — di papan White Label Invoice Logistic, bukan
 * Prepare.
 */
export function stageKartu(
  id: string,
  daftar: KartuPdff[],
  pindah: Record<string, string>,
  stages: StagePapan[]
): string {
  const tujuan = pindah[id];
  if (tujuan && stages.some((s) => s.id === tujuan)) return tujuan;

  const kartu = daftar.find((k) => k.id === id);
  if (kartu && stages.some((s) => s.id === kartu.stage)) return kartu.stage;

  return stageSetelah(stages, 'propose')?.id ?? stages[0]?.id ?? 'propose';
}

// ===== Satu usulan baru, dipakai smoke test =====
//
// Sama dengan yang dihasilkan form "Tambah Produksi": lahir di Propose, naik ke
// Prepare setelah di-approve. Bahannya sengaja belum lengkap (Karet Pinggang
// 60 m untuk 130 pcs), jadi alur gate di Prepare bisa diperagakan sampai
// selesai: centang satu per satu, lalu tombol lanjut baru hidup setelah baris
// terakhir siap.

export const KARTU_BARU: DataProduksiBaru = {
  productName: 'Celeste Dress',
  designCode: 'CSC-DRS-31',
  kategori: 'Dress',
  batch: 'B-04',
  kategoriVendor: 'Inhouse',
  namaVendor: 'Livou',
  dateRequest: '15 Sep 2026',
  pic: 'Jan Chun Siong',
  inisial: 'JS',
  warna: [
    {
      nama: 'Black',
      kode: 'BLK',
      pcs: [
        { ukuran: 'S', qty: 20 },
        { ukuran: 'M', qty: 25 },
        { ukuran: 'L', qty: 20 },
      ],
    },
    {
      nama: 'Ivory',
      kode: 'IVR',
      pcs: [
        { ukuran: 'S', qty: 20 },
        { ukuran: 'M', qty: 25 },
        { ukuran: 'L', qty: 20 },
      ],
    },
  ],
  labelTersedia: { S: 120, M: 150, L: 120 },
  aksesori: [
    { nama: 'Label Brand', varian: 'LIVOU', berlaku: 'All variations', perPcs: 1, satuan: 'pcs', tersedia: 500 },
    // 130 pcs x 0.756 = 98.28 m, tersedia 60 m -> kurang 38.28 m.
    { nama: 'Karet Pinggang', varian: '—', berlaku: 'All variations', perPcs: 0.756, satuan: 'm', tersedia: 60 },
  ],
  kain: [
    {
      nama: 'Kain Rayon',
      satuan: 'm',
      perWarna: {
        BLK: { perPcs: 1.5, tersedia: 120 },
        IVR: { perPcs: 1.5, tersedia: 115 },
      },
    },
  ],
};

// ===== Pabrik kartu =====

interface BahanKartu {
  id: string;
  stage: string;
  productName: string;
  workcode: string;
  batch: string;
  kategoriVendor: string;
  namaVendor: string;
  dateRequest: string;
  pic: string;
  inisial: string;
  designCode: string;
  kategori: string;
  tanggalDibuat: string;
  warna: BarisWarna[];
  labelTersedia: Record<string, number>;
  aksesori: SpesifikasiAksesori[];
  kain: SpesifikasiKain[];
  /** Diisi papan Production saja — lihat `ongkosJahit` di `DetailKartu`. */
  ongkosJahit?: { perPcs: number };
  /**
   * Contoh isi diskusi (data contoh saja, permintaan pemilik 2026-10-30
   * supaya panel Discussion tidak kosong saat pertama dibuka).
   */
  diskusi?: PesanDiskusi[];
  /**
   * Isi tahap akhir yang sudah dilewati kartu ini (data contoh saja).
   *
   * Kartu di stage lanjut HARUS membawa isian stage sebelumnya (fany
   * 2026-11-04): tanggal invoice product, jalur transaksi, jumlah upload
   * POS, kode shipment. Stage yang belum sampai tetap kosong — `undefined`
   * berarti "belum sampai situ", bukan "kosong".
   */
  tahapAkhir?: DataTahapAkhir;
}

function kartu(b: BahanKartu): KartuPdff {
  return {
    id: b.id,
    stage: b.stage,
    productName: b.productName,
    brand: 'CASSCA',
    workcode: b.workcode,
    batch: b.batch,
    kategoriVendor: b.kategoriVendor,
    namaVendor: b.namaVendor,
    dateRequest: b.dateRequest,
    pic: b.pic,
    inisial: b.inisial,
    detail: {
      designCode: b.designCode,
      kategori: b.kategori,
      dibuatOleh: b.pic,
      tanggalDibuat: b.dateRequest,
      warna: b.warna,
      labelTersedia: b.labelTersedia,
      aksesori: b.aksesori,
      kain: b.kain,
      // Disalin apa adanya, termasuk `undefined`. Yang tidak diteruskan adalah
      // nilai bawaan — kalau `kartu()` memberi ongkos jahit sendiri, kartu
      // White Label ikut dapat ongkos jahit dan HPP-nya dihitung dengan rumus
      // yang salah, tanpa ada yang salah.
      ...(b.ongkosJahit ? { ongkosJahit: b.ongkosJahit } : {}),
    },
    ...(b.diskusi ? { diskusi: b.diskusi } : {}),
    ...(b.tahapAkhir ? { tahapAkhir: b.tahapAkhir } : {}),
  };
}

/** Tiga aksesori yang hampir selalu ada di setiap produk. */
function aksesoriUmum(labelBrandTersedia: number, karetTersedia: number): SpesifikasiAksesori[] {
  return [
    {
      nama: 'Label Brand',
      varian: 'LIVOU',
      berlaku: 'All variations',
      perPcs: 1,
      satuan: 'pcs',
      tersedia: labelBrandTersedia,
    },
    {
      nama: 'Karet Pinggang',
      varian: '—',
      berlaku: 'All variations',
      perPcs: 0.756,
      satuan: 'm',
      tersedia: karetTersedia,
    },
  ];
}

// ===== Papan Production =====

export const KARTU_PRODUCTION: KartuPdff[] = [
  kartu({
    id: 'p-01',
    stage: 'propose',
    diskusi: [
      {
        id: 'p-01-d1',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Elodie Top sudah masuk Propose, plan 145 pcs Black dan Ivory. Mohon dicek dulu sebelum di-approve ya.',
        waktu: '09:20',
        tanggal: '26 May 2026',
      },
      {
        id: 'p-01-d2',
        tipe: 'pesan',
        pengirim: 'Kamu',
        teks: 'Sudah dicek, plan qty-nya sesuai. Vendor Inhouse sudah konfirmasi bisa jalan.',
        waktu: '09:34',
        tanggal: '26 May 2026',
      },
      {
        id: 'p-01-d3',
        tipe: 'pesan',
        pengirim: 'Jan Chun Siong',
        teks: 'Sip, tinggal approve saja kalau begitu.',
        waktu: '10:02',
        tanggal: '26 May 2026',
      },
      // Rangkaian 3 bubble dari orang lain (contoh fany 2026-11-02, buat
      // lihat tampilan grouping: avatar + nama hanya di bubble pertama).
      {
        id: 'p-01-d4',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Oh iya, rinciannya Black 90 pcs, Ivory 55 pcs ya.',
        waktu: '10:15',
        tanggal: '26 May 2026',
      },
      {
        id: 'p-01-d5',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Kainnya sudah dicek, stoknya cukup untuk 145 pcs.',
        waktu: '10:16',
        tanggal: '26 May 2026',
      },
      {
        id: 'p-01-d6',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Jadi tinggal approve aja, habis itu langsung jalan.',
        waktu: '10:17',
        tanggal: '26 May 2026',
      },
    ],
    productName: 'Elodie Top',
    workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
    batch: 'B-00',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '26 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TOP-17',
    kategori: 'Top',
    tanggalDibuat: '26 May 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 30 },
        ],
      },
      {
        nama: 'Ivory',
        kode: 'IVR',
        pcs: [
          { ukuran: 'S', qty: 15 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 25 },
        ],
      },
    ],
    labelTersedia: { S: 120, M: 140, L: 140 },
    aksesori: aksesoriUmum(600, 97.09),
    kain: [
      {
        nama: 'Kain Pleats',
        satuan: 'm',
        perWarna: {
          // Black 20+30+30 = 80 pcs; 80 x 1.116 = 89.28 m, tersedia 70 m
          // -> kurang 19.28 m. Angka itulah yang jadi badge kartu ini.
          BLK: { perPcs: 1.116, tersedia: 70 },
          IVR: { perPcs: 1.785, tersedia: 200 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-02',
    stage: 'propose',
    productName: 'Rhea Top',
    workcode: 'PDFF_CSC-TOP-09_B-00_PRDN',
    batch: 'B-00',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '03 Jun 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TOP-09',
    kategori: 'Top',
    tanggalDibuat: '03 Jun 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 40 },
          { ukuran: 'L', qty: 40 },
        ],
      },
      {
        nama: 'Ivory',
        kode: 'IVR',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 35 },
          { ukuran: 'L', qty: 35 },
        ],
      },
    ],
    labelTersedia: { S: 180, M: 200, L: 200 },
    aksesori: aksesoriUmum(900, 200),
    kain: [
      {
        nama: 'Kain Linen',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.24, tersedia: 180 },
          IVR: { perPcs: 1.31, tersedia: 160 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-03',
    stage: 'prepare',
    productName: 'Sora Top',
    workcode: 'PDFF_CSC-TOP-21_B-01_PRDN',
    diskusi: [
      {
        id: 'p-03-d1',
        tipe: 'breaker',
        // Pemindah = pic kartu (provisional — siapa yang dulu memindahkan
        // kartu contoh ini tidak tercatat di mana pun).
        pengirim: 'Jan Chun Siong',
        teks: 'Disetujui, lanjut ke Prepare. • 07 May 2026 · 11:05',
        waktu: '11:05',
        tanggal: '07 May 2026',
      },
      {
        id: 'p-03-d2',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Bahan Sora Top sudah dicek, 7 dari 7 siap. Kain crepe black dan ivory aman.',
        waktu: '11:20',
        tanggal: '07 May 2026',
      },
      {
        id: 'p-03-d3',
        tipe: 'pesan',
        pengirim: 'Kamu',
        teks: 'Sip, kalau semua ready bisa lanjut ke Cutting hari ini.',
        waktu: '11:47',
        tanggal: '07 May 2026',
      },
      {
        id: 'p-03-d4',
        tipe: 'pesan',
        pengirim: 'Jan Chun Siong',
        teks: 'Label size M tinggal 150 pcs, cukup untuk 55 pcs. Lanjut ya.',
        waktu: '13:15',
        tanggal: '07 May 2026',
      },
    ],
    batch: 'B-01',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '07 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TOP-21',
    kategori: 'Top',
    tanggalDibuat: '07 May 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
        ],
      },
      {
        nama: 'Ivory',
        kode: 'IVR',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 25 },
        ],
      },
    ],
    labelTersedia: { S: 130, M: 150, L: 150 },
    aksesori: aksesoriUmum(700, 150),
    kain: [
      {
        nama: 'Kain Crepe',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.18, tersedia: 100 },
          IVR: { perPcs: 1.22, tersedia: 95 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-04',
    stage: 'prepare',
    productName: 'Noir Pants',
    workcode: 'PDFF_CSC-PNT-08_B-01_PRDN',
    batch: 'B-01',
    kategoriVendor: 'Garment',
    namaVendor: 'Kouji',
    dateRequest: '24 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-PNT-08',
    kategori: 'Pants',
    tanggalDibuat: '24 Apr 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 40 },
          { ukuran: 'M', qty: 50 },
          { ukuran: 'L', qty: 50 },
          { ukuran: 'XL', qty: 40 },
        ],
      },
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 40 },
          { ukuran: 'M', qty: 50 },
          { ukuran: 'L', qty: 50 },
          { ukuran: 'XL', qty: 40 },
        ],
      },
    ],
    labelTersedia: { S: 200, M: 240, L: 240, XL: 200 },
    aksesori: aksesoriUmum(1200, 300),
    kain: [
      {
        nama: 'Kain Drill',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.42, tersedia: 280 },
          NVY: { perPcs: 1.42, tersedia: 300 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-05',
    stage: 'cutting',
    productName: 'Midi Dress',
    workcode: 'PDFF_CSC-DRS-02_B-02_PRDN',
    batch: 'B-02',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '20 Jun 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-DRS-02',
    kategori: 'Dress',
    tanggalDibuat: '20 Jun 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'XS', qty: 20 },
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
          { ukuran: 'XL', qty: 20 },
        ],
      },
    ],
    labelTersedia: { XS: 80, S: 110, M: 130, L: 110, XL: 80 },
    aksesori: aksesoriUmum(500, 150),
    kain: [
      {
        nama: 'Kain Satin',
        satuan: 'm',
        perWarna: {
          // 120 pcs x 1.85 = 222 m, tersedia 209.47 -> kurang 12.53 m.
          BLK: { perPcs: 1.85, tersedia: 209.47 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-06',
    stage: 'receive',
    productName: 'Aluna Top',
    workcode: 'PDFF_CSC-TOP-33_B-02_PRDN',
    diskusi: [
      {
        id: 'p-06-d1',
        tipe: 'breaker',
        // Pemindah = pic kartu (provisional — lihat p-03-d1).
        pengirim: 'Jan Chun Siong',
        teks: 'Pindah ke Receive. • 26 Apr 2026 · 14:10',
        waktu: '14:10',
        tanggal: '26 Apr 2026',
      },
      {
        id: 'p-06-d2',
        tipe: 'pesan',
        pengirim: 'Rani',
        teks: 'Kedatangan pertama Aluna Top sudah masuk 135 pcs, sisa 45 pcs.',
        waktu: '14:32',
        tanggal: '26 Apr 2026',
      },
      {
        id: 'p-06-d3',
        tipe: 'pesan',
        pengirim: 'Kamu',
        teks: 'Oke, ditunggu kedatangan keduanya. Kalau sudah lengkap langsung lanjut.',
        waktu: '14:50',
        tanggal: '26 Apr 2026',
      },
    ],
    batch: 'B-02',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '26 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TOP-33',
    kategori: 'Top',
    tanggalDibuat: '26 Apr 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
        ],
      },
      {
        nama: 'Ivory',
        kode: 'IVR',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 30 },
          { ukuran: 'XL', qty: 15 },
        ],
      },
    ],
    labelTersedia: { S: 160, M: 180, L: 170, XL: 100 },
    aksesori: aksesoriUmum(800, 190),
    kain: [
      {
        nama: 'Kain Voile',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.15, tersedia: 110 },
          IVR: { perPcs: 1.2, tersedia: 130 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-07',
    stage: 'invoice-product',
    productName: 'Livia Blouse',
    workcode: 'PDFF_CSC-BLS-05_B-01_PRDN',
    batch: 'B-01',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '12 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-BLS-05',
    kategori: 'Top',
    tanggalDibuat: '12 May 2026',
    warna: [
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 24 },
          { ukuran: 'M', qty: 24 },
          { ukuran: 'L', qty: 24 },
          { ukuran: 'XL', qty: 24 },
        ],
      },
    ],
    labelTersedia: { S: 90, M: 90, L: 90, XL: 90 },
    aksesori: aksesoriUmum(400, 100),
    kain: [
      {
        nama: 'Kain Sifon',
        satuan: 'm',
        perWarna: {
          CRM: { perPcs: 1.32, tersedia: 150 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
  }),

  kartu({
    id: 'p-08',
    stage: 'hpp-price',
    productName: 'Vera Skirt',
    workcode: 'PDFF_CSC-SKT-14_B-01_PRDN',
    batch: 'B-01',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '15 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-SKT-14',
    kategori: 'Bottom',
    tanggalDibuat: '15 May 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 20 },
        ],
      },
      {
        nama: 'Sage',
        kode: 'SGE',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 20 },
        ],
      },
    ],
    labelTersedia: { S: 120, M: 140, L: 120 },
    aksesori: aksesoriUmum(600, 130),
    kain: [
      {
        nama: 'Kain Twill',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.38, tersedia: 95 },
          SGE: { perPcs: 1.38, tersedia: 100 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
    // Sudah lewat Invoice Product (fany 2026-11-04): tanggal invoice =
    // tanggal datang terakhir, jalur transaksi livou_transfer.
    tahapAkhir: {
      kodeShipmentLivou: 'SHP-2026-0912',
      dateInvoiceProduct: '2026-09-12',
      flowTransaction: 'livou_transfer',
      // CONTOH (fany 2026-11-10): Rp100.000 × plan pcs (130 pcs) — bukan angka
      // asli; tanggal payment = tanggal invoice.
      totalPaymentProduct: 13000000,
      datePaymentProduct: '2026-09-12',
    },
  }),

  kartu({
    id: 'p-09',
    stage: 'upload',
    productName: 'Nara Shirt',
    workcode: 'PDFF_CSC-SHR-03_B-00_PRDN',
    batch: 'B-00',
    kategoriVendor: 'Inhouse',
    namaVendor: 'Livou',
    dateRequest: '08 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-SHR-03',
    kategori: 'Top',
    tanggalDibuat: '08 May 2026',
    warna: [
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 40 },
          { ukuran: 'L', qty: 40 },
        ],
      },
      {
        nama: 'White',
        kode: 'WHT',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 35 },
          { ukuran: 'L', qty: 30 },
        ],
      },
    ],
    labelTersedia: { S: 180, M: 220, L: 210 },
    aksesori: aksesoriUmum(900, 210),
    kain: [
      {
        nama: 'Kain Poplin',
        satuan: 'm',
        perWarna: {
          NVY: { perPcs: 1.48, tersedia: 180 },
          WHT: { perPcs: 1.48, tersedia: 150 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
    // Sudah lewat Invoice Product (fany 2026-11-04): tanggal invoice =
    // tanggal datang terakhir, jalur transaksi livou_transfer.
    tahapAkhir: {
      kodeShipmentLivou: 'SHP-2026-0915',
      dateInvoiceProduct: '2026-09-15',
      flowTransaction: 'livou_transfer',
      totalPaymentProduct: 20000000,
      datePaymentProduct: '2026-09-15',
    },
  }),

  kartu({
    id: 'p-10',
    stage: 'finance-validate',
    productName: 'Rowe Tee',
    workcode: 'PDFF_CSC-TEE-11_B-00_PRDN',
    batch: 'B-00',
    kategoriVendor: 'Konveksi',
    namaVendor: 'Kouji',
    dateRequest: '30 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TEE-11',
    kategori: 'Top',
    tanggalDibuat: '30 Apr 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 35 },
          { ukuran: 'M', qty: 45 },
          { ukuran: 'L', qty: 45 },
        ],
      },
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 20 },
        ],
      },
    ],
    labelTersedia: { S: 150, M: 190, L: 170 },
    aksesori: aksesoriUmum(800, 180),
    kain: [
      {
        nama: 'Kain Cotton Combed',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.05, tersedia: 140 },
          CRM: { perPcs: 1.05, tersedia: 90 },
        },
      },
    ],
    ongkosJahit: { perPcs: 15000 },
    // Sudah lewat semua tahap (fany 2026-11-04): tanggal invoice product =
    // tanggal datang terakhir (18 Sep 2026), jalur transaksi livou_transfer,
    // jumlah upload POS = seluruh plan (200 pcs). Tidak ada solution: tidak
    // ada masalah, barang datang semua.
    tahapAkhir: {
      kodeShipmentLivou: 'SHP-2026-0918',
      dateInvoiceProduct: '2026-09-18',
      flowTransaction: 'livou_transfer',
      totalPaymentProduct: 20000000,
      datePaymentProduct: '2026-09-18',
      jumlahUploadPos: 200,
    },
  }),
];

// ===== Papan White Label =====
//
// Dua perbedaan dari papan Production, keduanya keputusan pemilik:
//
//   1. Tidak ada Cutting. Vendor-nya di luar negeri (China), barang datang
//      utuh — tidak dipotong di sini. Digantikan Invoice Logistic.
//   2. Tidak ada Prepare. Usulan yang di-approve langsung ke Invoice Logistic,
//      jadi tidak ada tahap menyiapkan bahan di papan ini.
//
// Konsekuensinya penting dan disengaja: papan ini TIDAK punya gate kesiapan
// bahan sama sekali. Centang bahan per baris hanya hidup di papan Production,
// karena hanya di sana bahan itu disiapkan sendiri. Kartu white label tidak
// pernah tertahan menunggu bahan.
//
// Di data sungguhan kedua papan ini BUKAN dua daftar seperti ini: keduanya
// membaca tabel yang sama, dan yang menentukan sebuah kartu masuk papan mana
// adalah `source_production`. Dua daftar terpisah di sini hanya karena
// pratinjau belum punya database.

export const KARTU_WHITELABEL: KartuPdff[] = [
  kartu({
    id: 'w-01',
    stage: 'propose',
    productName: 'Camille Set',
    workcode: 'PDFF_CSC-SET-06_B-03_WHLB',
    batch: 'B-03',
    kategoriVendor: 'China',
    namaVendor: 'Guangzhou Fashion',
    dateRequest: '02 Jun 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-SET-06',
    kategori: 'Set',
    tanggalDibuat: '02 Jun 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 35 },
          { ukuran: 'L', qty: 35 },
          { ukuran: 'XL', qty: 20 },
        ],
      },
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 35 },
          { ukuran: 'L', qty: 35 },
          { ukuran: 'XL', qty: 20 },
        ],
      },
    ],
    labelTersedia: { S: 150, M: 180, L: 180, XL: 110 },
    aksesori: aksesoriUmum(1000, 260),
    kain: [
      {
        nama: 'Kain Rayon',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.62, tersedia: 210 },
          CRM: { perPcs: 1.62, tersedia: 220 },
        },
      },
    ],
  }),

  kartu({
    id: 'w-02',
    stage: 'invoice-logistic',
    productName: 'Odette Gown',
    workcode: 'PDFF_CSC-GWN-19_B-03_WHLB',
    batch: 'B-03',
    kategoriVendor: 'China',
    namaVendor: 'Haining Silk Co',
    dateRequest: '11 Jun 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-GWN-19',
    kategori: 'Dress',
    tanggalDibuat: '11 Jun 2026',
    warna: [
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 25 },
          { ukuran: 'XL', qty: 20 },
        ],
      },
    ],
    labelTersedia: { S: 60, M: 80, L: 80, XL: 60 },
    aksesori: aksesoriUmum(300, 80),
    kain: [
      {
        nama: 'Kain Silk',
        satuan: 'm',
        perWarna: {
          // 90 pcs x 2.1 = 189 m, tersedia 180.6 -> kurang 8.4 m.
          NVY: { perPcs: 2.1, tersedia: 180.6 },
        },
      },
    ],
  }),

  kartu({
    id: 'w-03',
    stage: 'invoice-logistic',
    productName: 'Allure Dress',
    workcode: 'PDFF_CSC-DRS-11_B-02_WHLB',
    batch: 'B-02',
    kategoriVendor: 'China',
    namaVendor: 'Guangzhou Fashion',
    dateRequest: '26 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-DRS-11',
    kategori: 'Dress',
    tanggalDibuat: '26 Apr 2026',
    warna: [
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
        ],
      },
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 30 },
          { ukuran: 'XL', qty: 15 },
        ],
      },
    ],
    labelTersedia: { S: 160, M: 180, L: 170, XL: 100 },
    aksesori: aksesoriUmum(800, 190),
    kain: [
      {
        nama: 'Kain Georgette',
        satuan: 'm',
        perWarna: {
          NVY: { perPcs: 1.72, tersedia: 150 },
          CRM: { perPcs: 1.72, tersedia: 200 },
        },
      },
    ],
  }),

  kartu({
    id: 'w-04',
    stage: 'receive',
    productName: 'Belle Cardigan',
    workcode: 'PDFF_CSC-CRD-07_B-02_WHLB',
    batch: 'B-02',
    kategoriVendor: 'China',
    namaVendor: 'Guangzhou Fashion',
    dateRequest: '19 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-CRD-07',
    kategori: 'Outer',
    tanggalDibuat: '19 May 2026',
    warna: [
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
        ],
      },
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 20 },
          { ukuran: 'M', qty: 25 },
          { ukuran: 'L', qty: 25 },
        ],
      },
    ],
    labelTersedia: { S: 130, M: 160, L: 150 },
    aksesori: aksesoriUmum(700, 160),
    kain: [
      {
        nama: 'Kain Rajut',
        satuan: 'm',
        perWarna: {
          CRM: { perPcs: 1.55, tersedia: 130 },
          NVY: { perPcs: 1.55, tersedia: 120 },
        },
      },
    ],
    // Sudah lewat Invoice Logistic (fany 2026-11-05): tanggal invoice
    // logistik + 2 bukti terisi. Receive masih berjalan (1 receipt final
    // 75 pcs + 1 draft 75 pcs — dibiarkan apa adanya supaya badge Draft-nya
    // kelihatan).
    tahapAkhir: {
      dateInvoiceLogistic: '2026-09-08',
    },
  }),

  kartu({
    id: 'w-05',
    stage: 'invoice-product',
    productName: 'Iris Blouse',
    workcode: 'PDFF_CSC-BLS-22_B-02_WHLB',
    batch: 'B-02',
    kategoriVendor: 'China',
    namaVendor: 'Haining Silk Co',
    dateRequest: '22 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-BLS-22',
    kategori: 'Top',
    tanggalDibuat: '22 May 2026',
    warna: [
      {
        nama: 'White',
        kode: 'WHT',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 30 },
        ],
      },
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
        ],
      },
    ],
    labelTersedia: { S: 140, M: 170, L: 160 },
    aksesori: aksesoriUmum(700, 170),
    kain: [
      {
        nama: 'Kain Satin',
        satuan: 'm',
        perWarna: {
          WHT: { perPcs: 1.44, tersedia: 140 },
          CRM: { perPcs: 1.44, tersedia: 130 },
        },
      },
    ],
    // Sudah lewat Invoice Logistic (fany 2026-11-05). Invoice Product masih
    // berjalan, jadi tanggal/flow/kode + buktinya memang masih kosong.
    tahapAkhir: {
      dateInvoiceLogistic: '2026-09-09',
    },
  }),

  kartu({
    id: 'w-06',
    stage: 'hpp-price',
    productName: 'Luna Pants',
    workcode: 'PDFF_CSC-PNT-31_B-01_WHLB',
    batch: 'B-01',
    kategoriVendor: 'China',
    namaVendor: 'Guangzhou Fashion',
    dateRequest: '05 May 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-PNT-31',
    kategori: 'Pants',
    tanggalDibuat: '05 May 2026',
    warna: [
      {
        nama: 'Black',
        kode: 'BLK',
        pcs: [
          { ukuran: 'S', qty: 35 },
          { ukuran: 'M', qty: 40 },
          { ukuran: 'L', qty: 40 },
          { ukuran: 'XL', qty: 35 },
        ],
      },
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 35 },
          { ukuran: 'M', qty: 40 },
          { ukuran: 'L', qty: 40 },
          { ukuran: 'XL', qty: 35 },
        ],
      },
    ],
    labelTersedia: { S: 180, M: 220, L: 220, XL: 180 },
    aksesori: aksesoriUmum(1100, 290),
    kain: [
      {
        nama: 'Kain Polyester',
        satuan: 'm',
        perWarna: {
          BLK: { perPcs: 1.36, tersedia: 200 },
          NVY: { perPcs: 1.36, tersedia: 210 },
        },
      },
    ],
    // Sudah lewat Invoice Logistic + Invoice Product. Angka 30jt yang lama
    // adalah CONTOH (Rp100.000 × 300 pcs, bukan angka asli) — diganti angka
    // shipment yang sebenarnya (fany 2026-11-10 15:13 WIB, "5,2 juta yg
    // bener"): 5.200.000 buat produk, 78.000 buat logistik, kode SH-ID-2609-004,
    // tanggal 09 Sep 2026. Flow belum diketahui, jadi belum diisi.
    tahapAkhir: {
      kodeShipmentLivou: 'SH-ID-2609-004',
      dateInvoiceLogistic: '2026-09-09',
      totalPaymentLogistic: 78000,
      dateInvoiceProduct: '2026-09-09',
      totalPaymentProduct: 5200000,
      datePaymentProduct: '2026-09-09',
    },
  }),

  kartu({
    id: 'w-07',
    stage: 'upload',
    productName: 'Maya Top',
    workcode: 'PDFF_CSC-TOP-44_B-01_WHLB',
    batch: 'B-01',
    kategoriVendor: 'China',
    namaVendor: 'Guangzhou Fashion',
    dateRequest: '28 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-TOP-44',
    kategori: 'Top',
    tanggalDibuat: '28 Apr 2026',
    warna: [
      {
        nama: 'Cream',
        kode: 'CRM',
        pcs: [
          { ukuran: 'S', qty: 35 },
          { ukuran: 'M', qty: 40 },
          { ukuran: 'L', qty: 35 },
        ],
      },
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'S', qty: 30 },
          { ukuran: 'M', qty: 35 },
          { ukuran: 'L', qty: 35 },
        ],
      },
    ],
    labelTersedia: { S: 180, M: 210, L: 200 },
    aksesori: aksesoriUmum(900, 220),
    kain: [
      {
        nama: 'Kain Chiffon',
        satuan: 'm',
        perWarna: {
          CRM: { perPcs: 1.28, tersedia: 150 },
          NVY: { perPcs: 1.28, tersedia: 140 },
        },
      },
    ],
    // Sudah lewat Invoice Product (fany 2026-11-05): tanggal invoice =
    // tanggal datang terakhir, jalur transaksi livou_transfer. Upload masih
    // berjalan, jadi jumlah + bukti upload-nya memang masih kosong.
    tahapAkhir: {
      dateInvoiceLogistic: '2026-09-15',
      kodeShipmentLivou: 'SHP-2026-0917',
      dateInvoiceProduct: '2026-09-17',
      flowTransaction: 'livou_transfer',
      totalPaymentProduct: 21000000,
      datePaymentProduct: '2026-09-17',
    },
  }),

  kartu({
    id: 'w-08',
    stage: 'finance-validate',
    productName: 'Zara Dress',
    workcode: 'PDFF_CSC-DRS-28_B-00_WHLB',
    batch: 'B-00',
    kategoriVendor: 'China',
    namaVendor: 'Haining Silk Co',
    dateRequest: '20 Apr 2026',
    pic: 'Jan Chun Siong',
    inisial: 'JS',
    designCode: 'CSC-DRS-28',
    kategori: 'Dress',
    tanggalDibuat: '20 Apr 2026',
    warna: [
      {
        nama: 'Navy',
        kode: 'NVY',
        pcs: [
          { ukuran: 'XS', qty: 20 },
          { ukuran: 'S', qty: 25 },
          { ukuran: 'M', qty: 30 },
          { ukuran: 'L', qty: 25 },
          { ukuran: 'XL', qty: 20 },
        ],
      },
    ],
    labelTersedia: { XS: 70, S: 90, M: 110, L: 90, XL: 70 },
    aksesori: aksesoriUmum(400, 110),
    kain: [
      {
        nama: 'Kain Velvet',
        satuan: 'm',
        perWarna: {
          NVY: { perPcs: 1.95, tersedia: 240 },
        },
      },
    ],
    // Sudah lewat semua tahap (fany 2026-11-05): tanggal invoice product =
    // tanggal datang terakhir (21 Sep 2026), jalur transaksi livou_transfer,
    // jumlah upload POS = seluruh plan (120 pcs). Tidak ada solution: tidak
    // ada masalah, barang datang semua.
    tahapAkhir: {
      dateInvoiceLogistic: '2026-09-18',
      kodeShipmentLivou: 'SHP-2026-0921',
      dateInvoiceProduct: '2026-09-21',
      flowTransaction: 'livou_transfer',
      totalPaymentProduct: 12000000,
      datePaymentProduct: '2026-09-21',
      jumlahUploadPos: 120,
    },
  }),
];
