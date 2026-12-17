import type { KartuPdff, KomponenPricingPersen, ModeRoundingPricing } from './data-kanban';
import { AKHIRAN_WORKCODE, MARGIN_HARGA_JUAL, totalPcs } from './data-kanban';

// ===== HPP: dua mode, dua rumus =====
//
// Berkas ini berdiri sendiri, bukan ditambahkan ke `data-kanban.ts`, karena tiga
// hal:
//
//  1. `data-kanban.ts` ikut disunting tiket lain yang jalan bersamaan. Rumus HPP
//     tidak perlu ikut jadi bahan perebutan baris.
//  2. Arah impornya satu arah. `data-kanban.ts` tidak tahu apa-apa soal HPP,
//     jadi berkas ini boleh memakainya tanpa risiko lingkaran.
//  3. HPP punya aturan sendiri (harga FIFO, ongkos jahit, margin global) yang
//     tidak berlaku untuk kartu di luar halaman HPP & Price.
//
//
// HPP Produksi — bahan dari kartu/Register, dibagi barang jadi
//     totalBiaya  = Σ (totalUsage × hargaFIFO live)
//     hppProduksi = totalBiaya ÷ jumlahPcsJadi
// Harga FIFO TIDAK lagi hidup di berkas ini: tidak ada peta harga contoh.
// Harga datang dari mapper Master Data (lapisan material_batches) lewat
// opsi `hargaPerMaterial`/`hasilLive`; tanpa harga live, HPP kosong dengan
// alasan spesifik — kain generik tidak pernah dihargai dari tebakan.
//
// HPP White Label — beli dan kirim dari satu shipment, dibagi pcs shipment
//     biayaBeli    = actualIdrPaidProduct ÷ totalPcs
//     biayaKirim   = actualIdrPaidLogistic ÷ totalPcs
//     hppWhiteLabel = biayaBeli + biayaKirim
//
// Dua aturan yang mengikatnya sudah diputuskan pemilik:
//
//   • Mode ditentukan PAPAN, bukan workcode. Workcode hanya pengecek: kalau
//     suffix-nya beda dengan papan, tampilkan peringatan, jangan pindah mode.
//     Alasannya tercatat di `data-kanban.ts` — dulu akhiran workcode ditulis di
//     dalam `kartuBaru()`, dan usulan yang dibuat dari papan White Label mendapat
//     workcode produksi tanpa error apa pun. Jadi workcode pernah salah, dan
//     sistemnya sudah tahu itu.
//
//   • HPP Produksi tanpa ongkos jahit = kartu MACET, bukan HPP nol. Ongkos jahit
//     adalah kategori material `cmt_cost`.


/**
 * Bulatkan ke 2 desimal.
 *
 * Ada karena float64. `65 × 1.38` = `89.69999999999999`, bukan `89.7`. Kalau
 * total biaya dijumlahkan dari angka mentah itu, HPP dan kolom Total Cost di
 * tabel bisa berbeda beberapa rupiah — dan yang terlihat di layar adalah
 * bahannya salah, bukan angkanya.
 *
 * Dipakai di SETIAP anak perhitungan, bukan cuma di akhir. Kalau pembulatan
 * baru jalan di akhir, kesalahan survives dari baris pertama sampai terakhir.
 */
export function presisiFix(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Margin global untuk harga jual.
 *
 * SATU konstanta untuk semua produk — bukan per produk, bukan per kanal.
 * Mengubah angka di sini mengubah semua harga jual sekaligus, dan tidak ada
 * tempat lain yang perlu ikut diubah supaya tidak satunya.
 *
 * Dideklarasikan di `data-kanban.ts`, bukan di sini: file itu tidak mengimpor
 * apa pun, jadi konstantanya bisa ditarik ke sana tanpa membuat arah impor
 * berbalik. `hpp.ts` sudah mengimpor `AKHIRAN_WORKCODE` dan `totalPcs` dari
 * sana, jadi menambah satu import searah tidak mengubah apa pun.
 *
 * Diekspor ulang di sini supaya pemanggil yang sudah bekerja dengan rumus HPP
 * cukup mengimpor dari satu modul.
 */
export { MARGIN_HARGA_JUAL };

export type SumberPapan = 'production' | 'whitelabel';

/** Kategori material yang menandai ongkos jahit konveksi. */
export const KATEGORI_CMT = 'cmt_cost';

// ===== Harga FIFO bahan =====
//
// Dulu berkas ini memuat HARGA_FIFO contoh. Itu dihapus: angka contoh yang
// tampil sebagai HPP live lebih berbahaya daripada HPP kosong. Harga live
// disuplai pemanggil dari mapper Master Data; ekspor kosong di bawah hanya
// menjaga impor lama tidak pecah dan TIDAK boleh diisi lagi.

/** @deprecated Selalu kosong — harga FIFO live datang dari mapper Master Data. */
export const HARGA_FIFO: Record<string, number> = {};

/** @deprecated Label size tidak lagi dihargai dari konstanta contoh. */
export const HARGA_LABEL_SIZE: number | null = null;

// ===== Bentuk hasil hitung =====

/** Satu baris biaya bahan, sudah dihitung semua. Angka, bukan teks. */
export interface BarisBiaya {
  material: string;
  varian: string;
  berlaku: string;
  /** Kategori material — `cmt_cost` berarti ongkos jahit. */
  kategori: string;
  perPcs: number;
  satuan: string;
  /** Kebutuhan keseluruhan, sudah dibulatkan ke 2 desimal. */
  totalUsage: number;
  /** Harga FIFO per satuan, atau `null` kalau materialnya tidak ada di peta harga. */
  harga: number | null;
  /** `totalUsage × harga`, sudah dibulatkan. `null` kalau harganya tidak ada. */
  biaya: number | null;
}

export interface HasilHppProduksi {
  /** Biaya bahan + ongkos jahit, dijumlahkan dari baris yang harganya ada. */
  totalBiaya: number;
  /** Pembagi: barang jadi yang masuk stok. */
  jumlahPcsJadi: number;
  /** `null` kalau ongkos jahit belum diisi — HPP belum boleh dihitung. */
  hpp: number | null;
  /** Alasan HPP `null`, kalau ada. */
  tanpaOngkosJahit: boolean;
  baris: BarisBiaya[];
  /** Material tanpa harga FIFO — HPP meremehkannya, dan itu harus kelihatan. */
  tanpaHarga: string[];
  /** Alasan spesifik HPP null; [] bila terhitung. */
  alasan: string[];
}

export interface HasilHppWhiteLabel {
  /** `actualIdrPaidProduct ÷ totalPcs`. */
  biayaBeli: number;
  /** `actualIdrPaidLogistic ÷ totalPcs` — ongkos kirim ikut masuk HPP. */
  biayaKirim: number;
  hpp: number;
}

// ===== HPP Produksi =====

/**
 * Susun baris biaya dari spesifikasi kartu, lengkap dengan harga dan biayanya.
 *
 * Urutannya sama dengan `bahanKartu()`: aksesori umum, label per ukuran, kain
 * per warna, lalu ongkos jahit. Baris yang tidak punya harga FIFO tetap ikut
 *dikirim, dengan `harga: null` — disembunyikan saja bukan berarti tidak ada.
 */
export function barisBiayaKartu(
  kartu: KartuPdff,
  ongkosJahit: { perPcs: number } | undefined,
  /** Harga FIFO live per nama material; tanpa ini bahan tidak berharga. */
  hargaPerMaterial: Record<string, number | null> = {}
): BarisBiaya[] {
  const { warna, aksesori, kain, labelTersedia } = kartu.detail;
  const semuaPcs = totalPcs(kartu);
  const baris: BarisBiaya[] = [];

  const push = (
    material: string,
    varian: string,
    berlaku: string,
    perPcs: number,
    satuan: string,
    qty: number,
    // Override harga. Hanya untuk ongkos jahit, yang harganya datang dari
    // parameter dan bukan dari peta harga. `undefined` berarti "tidak ada
    // override"; `null` berarti override yang sengaja dikosongkan. Dua keadaan
    // itu dibedakan, jadi keduanya harus dinyatakan eksplisit di tipe.
    hargaOpsi?: number | null
  ) => {
    const totalUsage = presisiFix(perPcs * qty);
    const hargaMentah =
      hargaOpsi !== undefined ? hargaOpsi : (hargaPerMaterial[material] ?? null);
    // Harga 0/kosong dari lapisan FIFO berarti harga belum tercatat, bukan
    // bahan gratis. Ongkos jahit 0 juga ditolak gerbang CMT di bawah.
    const harga = hargaMentah !== null && hargaMentah > 0 ? hargaMentah : null;
    baris.push({
      material,
      varian,
      berlaku,
      kategori: material === 'Ongkos Jahit Konveksi' ? KATEGORI_CMT : 'bahan',
      perPcs: presisiFix(perPcs),
      satuan,
      totalUsage,
      harga,
      // `null`, bukan `totalUsage × 0`. Kalau harga tidak ada, biaya ini belum
      // diketahui — dan 0 akan ikut dijumlahkan sehingga HPP terlihat sudah
      // lengkap padahal ada bahan yang belum dihargai.
      //
      // Dihitung dari `totalUsage`, yang sendiri diturunkan dari `perPcs` — bukan
      // dihitung terpisah. Kalau ongkos jahit punya jalur sendiri, ada dua
      // tempat yang bisayai berbeda pendapat soal biayanya tanpa ada yang salah.
      biaya: harga === null ? null : presisiFix(totalUsage * harga),
    });
  };

  for (const a of aksesori) {
    push(a.nama, a.varian, a.berlaku, a.perPcs, a.satuan, semuaPcs);
  }

  const ukuranUnik = [...new Set(warna.flatMap((w) => w.pcs.map((p) => p.ukuran)))];
  for (const u of ukuranUnik) {
    // Sama seperti `bahanKartu()`: ukuran yang stok labelnya belum dicatat
    // dilewati, bukan dianggap nol.
    if (labelTersedia[u] === undefined) continue;
    const qty = warna.reduce(
      (s, w) => s + w.pcs.filter((p) => p.ukuran === u).reduce((a, p) => a + p.qty, 0),
      0
    );
    push(`Label Size ${u}`, '—', `Size ${u}`, 1, 'pcs', qty);
  }

  for (const k of kain) {
    for (const w of warna) {
      const spec = k.perWarna[w.kode];
      if (!spec) continue;
      const qty = w.pcs.reduce((a, p) => a + p.qty, 0);
      push(k.nama, w.nama, `Color ${w.nama}`, spec.perPcs, k.satuan, qty);
    }
  }

  if (ongkosJahit) {
    // `ongkosJahit.perPcs` sudah adalah HARGA per pcs, bukan kebutuhan bahan.
    // Jadi kebutuhannya 1 pcs per barang jadi — persis seperti bahan lain, dan
    // dihitung lewat `push()` yang sama. Jalur terpisah dulu membuat ongkos jahit
    // bisa terhitung dua kali tanpa ada yang salah: {kebutuhan} × {harga}, yang
    // angkanya melonjak jadi 225.092.008 dan tidak pernah muncul sebagai error.
    push('Ongkos Jahit Konveksi', '—', 'Semua Varian', 1, 'pcs', semuaPcs, ongkosJahit.perPcs);
  }

  return baris;
}

/**
 * HPP Produksi.
 *
 * `jumlahPcsJadi` = `totalPcs(kartu)`, yaitu barang jadi yang masuk stok.
 * Keputusan pemilik: semua barang yang datang dianggap masuk — tidak ada
 * pengurangan apa pun — supaya HPP sama dengan perhitungan di luar app.
 * Pembaginya adalah jumlah yang sama dengan kebutuhan bahannya, jadi tidak
 * ada bahan yang ditanggung separuh.
 */
export function hppProduksi(
  kartu: KartuPdff,
  ongkosJahit: { perPcs: number } | undefined,
  opsi: {
    hargaPerMaterial?: Record<string, number | null>;
    /** Alasan dari mapper live (Register/BOM/FIFO) yang ikut menahan HPP. */
    alasanTambahan?: string[];
  } = {}
): HasilHppProduksi {
  const baris = barisBiayaKartu(kartu, ongkosJahit, opsi.hargaPerMaterial ?? {});
  const jumlahPcsJadi = totalPcs(kartu);
  const tanpaHarga = baris
    .filter((b) => b.harga === null)
    .map((b) => `${b.material} (${b.varian})`);
  const cmt = ongkosJahit?.perPcs;
  const tanpaOngkosJahit = cmt === undefined || cmt === null || cmt <= 0;

  const alasan: string[] = [...(opsi.alasanTambahan ?? [])];
  if (jumlahPcsJadi <= 0) alasan.push('Pcs kartu kosong (0) — HPP tidak bisa dibagi.');
  if (tanpaOngkosJahit) {
    alasan.push('Ongkos jahit (CMT) belum diisi — kartu macet di HPP & Price.');
  }
  for (const b of baris) {
    if (b.harga === null && b.kategori !== KATEGORI_CMT) {
      alasan.push(
        `Material "${b.material}" (${b.varian}) belum terhubung ke master/FIFO — harga FIFO belum ada.`
      );
    }
  }
  const alasanUnik = [...new Set(alasan)];

  const totalBiaya = presisiFix(baris.reduce((s, b) => s + (b.biaya ?? 0), 0));

  return {
    totalBiaya,
    jumlahPcsJadi,
    // HPP hanya bila tidak ada satu pun alasan: tanpa CMT kartu macet, dan
    // bahan tanpa harga live tidak boleh dihitung setengah jadi.
    hpp:
      alasanUnik.length === 0 && jumlahPcsJadi > 0
        ? presisiFix(totalBiaya / jumlahPcsJadi)
        : null,
    tanpaOngkosJahit,
    baris,
    tanpaHarga,
    alasan: alasanUnik,
  };
}

// ===== HPP White Label =====

/**
 * Bagian shipment yang dipakai rumus HPP.
 *
 * Ditulis sebagai bentuk terpisah, bukan `BarisHpp` dari `HppPratinjau.tsx`:
 * berkas itu mengimpor fungsi ini, jadi bentuknya harus di sini —
 * kalau dibalik, baru ada lingkaran.
 */
export interface BarisBiayaWhiteLabel {
  actualIdrPaidProduct: number;
  actualIdrPaidLogistic: number;
  totalPcs: number;
}

/**
 * HPP White Label: beli + kirim, dibagi pcs.
 *
 * `pricePerPcs` SENGAJA TIDAK dipakai. Di tiga dari empat baris contoh, ia tidak
 * cocok dengan `totalPrice ÷ totalPcs` (52 vs 52,5; 42 vs 52,5; 95 vs 308,33),
 * jadi ia tidak bisa jadi sumber. Yang dipakai `actualIdrPaidProduct`, yang
 * sudah terverifikasi sama dengan `totalPrice × kurs` di semua baris.
 *
 * `totalPcs` adalah pcs SEORANG SHIPMENT, bukan pcs baris ini. Baris 1 dan 2 satu
 * shipment yang sama dan dua-duanya menulis 80 — dan itu benar, bukan data yang
 * terulang dua kali. Karena itu baris per shipment TIDAK boleh dijumlahkan:
 * menjumlahkan akan menghitung ongkos kirim dua kali.
 */
export function hppWhiteLabel(baris: BarisBiayaWhiteLabel): HasilHppWhiteLabel {
  const biayaBeli = presisiFix(baris.actualIdrPaidProduct / baris.totalPcs);
  const biayaKirim = presisiFix(baris.actualIdrPaidLogistic / baris.totalPcs);
  return { biayaBeli, biayaKirim, hpp: presisiFix(biayaBeli + biayaKirim) };
}

export interface HasilHppWhiteLabelLive {
  hpp: number | null;
  biayaBeli: number | null;
  biayaKirim: number | null;
  totalPaymentProduct: number | null;
  totalPaymentLogistic: number | null;
  pcs: number;
  alasan: string[];
}

/**
 * HPP White Label LIVE dari kartu sendiri: totalPaymentProduct +
 * totalPaymentLogistic tahap akhir, dibagi pcs kartu. Bukan baris shipment
 * contoh dan bukan pencocokan nama produk. Nilai 0 yang memang diisi tetap
 * dihitung; yang menahan hanya yang belum diisi (undefined) atau pcs kosong.
 */
export function hppWhiteLabelKartu(kartu: KartuPdff): HasilHppWhiteLabelLive {
  const pcs = totalPcs(kartu);
  const product = kartu.tahapAkhir?.totalPaymentProduct;
  const logistic = kartu.tahapAkhir?.totalPaymentLogistic;
  const alasan: string[] = [];
  if (pcs <= 0) alasan.push('Pcs kartu kosong (0) — HPP White Label tidak bisa dibagi.');
  if (product === undefined || product === null)
    alasan.push('Total payment product belum diisi di Invoice Product.');
  if (logistic === undefined || logistic === null)
    alasan.push('Total payment logistic belum diisi di Invoice Logistic.');
  if (alasan.length > 0) {
    return {
      hpp: null,
      biayaBeli: null,
      biayaKirim: null,
      totalPaymentProduct: product ?? null,
      totalPaymentLogistic: logistic ?? null,
      pcs,
      alasan,
    };
  }
  const hasil = hppWhiteLabel({
    actualIdrPaidProduct: product as number,
    actualIdrPaidLogistic: logistic as number,
    totalPcs: pcs,
  });
  return {
    ...hasil,
    totalPaymentProduct: product as number,
    totalPaymentLogistic: logistic as number,
    pcs,
    alasan: [],
  };
}

// ===== Memasangkan kartu White Label ke baris shipment =====

/** Bentuk yang dipakai fungsi ini — cukup kolom yang benar-benar dibaca. */
export interface BarisShipmentRingkas {
  namaProduct: string;
  actualIdrPaidProduct: number;
  actualIdrPaidLogistic: number;
  totalPcs: number;
  codeShipment: string;
  currency: string;
  kurs: number;
  namaSupplier: string;
}

/**
 * Baris shipment milik kartu ini, kalau ada.
 *
 * Dicocokkan lewat `namaProduct`. Bukan pilihan stylistic: kartu White Label
 * TIDAK punya field `kodeShipmentLivou` — field itu ada di tabel
 * `ProductionFulfillment`, bukan di `KartuPdff`. Jadi nama produk adalah satu-
 * satu kunci yang ada di kedua tempat.
 *
 * Kalau nama itu nanti tidak lagi unik, yang benar bukan menebak dengan potongan
 * teks — potongan yang cocok ke nama yang mirip akan mengembalikan angka kartu
 * LAIN tanpa error sama sekali — tapi menambahkan workcode yang sama ke kedua
 * tempat dan mencocokkan lewat itu. Sampai itu terjadi, lebih baik HPP-nya
 * kosong dengan alasan yang tampil daripada terisi angka yang salah.
 *
 * `produkAmbigu` mengembalikan nama yang cocok lebih dari sekali, supaya pemanggil
 * bisa MENOLAK menampilkannya alih-alih diam-diam memilih yang pertama.
 */
export function barisShipmentUntuk(
  kartu: KartuPdff,
  baris: readonly BarisShipmentRingkas[]
): { baris: BarisShipmentRingkas | null; produkAmbigu: string | null } {
  const cocok = baris.filter((b) => b.namaProduct === kartu.productName);
  if (cocok.length === 0) return { baris: null, produkAmbigu: null };
  if (cocok.length > 1) return { baris: null, produkAmbigu: kartu.productName };
  return { baris: cocok[0], produkAmbigu: null };
}

// ===== Harga jual =====

// ===== Pricing Harga Jual Final (komponen persentase fleksibel) =====

export type { KomponenPricingPersen };
export type KunciKomponenPricing = keyof KomponenPricingPersen;

export interface DefinisiKomponenPricing {
  id: KunciKomponenPricing;
  label: string;
}

export const DAFTAR_KOMPONEN_PRICING: readonly DefinisiKomponenPricing[] = [
  { id: 'operasional', label: 'Biaya Operasional' },
  { id: 'manpower', label: 'Manpower' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'creative', label: 'Creative' },
  { id: 'marketplaceFee', label: 'Marketplace Fee' },
] as const;

export const DEFAULT_PRICING_PERSEN: KomponenPricingPersen = {
  operasional: 15,
  manpower: 10,
  marketing: 15,
  creative: 10,
  marketplaceFee: 15,
};

export interface BarisPricingHargaJual {
  id: KunciKomponenPricing;
  label: string;
  persen: number;
  /** `hpp × (persen / 100)`, atau `null` bila HPP belum tersedia. */
  nominal: number | null;
}

export interface HasilPricingHargaJual {
  hpp: number | null;
  persen: KomponenPricingPersen;
  baris: BarisPricingHargaJual[];
  totalPersen: number;
  /** Jumlah nominal seluruh komponen, atau `null` bila HPP belum tersedia. */
  totalKomponen: number | null;
  /** `hpp + totalKomponen`, atau `null` bila HPP belum tersedia. */
  hargaJualFinal: number | null;
}

export function normalisasiPricingPersen(
  nilai?: Partial<KomponenPricingPersen>
): KomponenPricingPersen {
  const bersih = (v: number | undefined, bawaan: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? presisiFix(v) : bawaan;
  return {
    operasional: bersih(nilai?.operasional, DEFAULT_PRICING_PERSEN.operasional),
    manpower: bersih(nilai?.manpower, DEFAULT_PRICING_PERSEN.manpower),
    marketing: bersih(nilai?.marketing, DEFAULT_PRICING_PERSEN.marketing),
    creative: bersih(nilai?.creative, DEFAULT_PRICING_PERSEN.creative),
    marketplaceFee: bersih(nilai?.marketplaceFee, DEFAULT_PRICING_PERSEN.marketplaceFee),
  };
}

export function hitungPricingHargaJual(
  hpp: number | null,
  nilai?: Partial<KomponenPricingPersen>
): HasilPricingHargaJual {
  const persen = normalisasiPricingPersen(nilai);
  const baris: BarisPricingHargaJual[] = DAFTAR_KOMPONEN_PRICING.map((k) => {
    const p = persen[k.id];
    return {
      id: k.id,
      label: k.label,
      persen: p,
      nominal: hpp === null ? null : presisiFix((hpp * p) / 100),
    };
  });
  const totalPersen = presisiFix(baris.reduce((s, b) => s + b.persen, 0));
  if (hpp === null) {
    return {
      hpp: null,
      persen,
      baris,
      totalPersen,
      totalKomponen: null,
      hargaJualFinal: null,
    };
  }
  const totalKomponen = presisiFix(baris.reduce((s, b) => s + (b.nominal ?? 0), 0));
  const hargaJualFinal = presisiFix(hpp + totalKomponen);
  return {
    hpp,
    persen,
    baris,
    totalPersen,
    totalKomponen,
    hargaJualFinal,
  };
}

/** Harga jual final = HPP + komponen pricing persentase kartu. Terhitung, bukan input bebas. */
export function hargaJual(
  hpp: number,
  pricing?: Partial<KomponenPricingPersen>,
): number {
  return hitungPricingHargaJual(hpp, pricing).hargaJualFinal ?? presisiFix(hpp);
}

// ===== Pricing Harga Jual Final (komponen persentase fleksibel + margin + rounding) =====

export type { KomponenPricingPersen, ModeRoundingPricing };
export type KunciKomponenPricing =
  | 'operasional'
  | 'manpower'
  | 'marketing'
  | 'creative'
  | 'marketplaceFee'
  | 'margin';

export interface DefinisiKomponenPricing {
  id: KunciKomponenPricing;
  label: string;
}

export const DAFTAR_KOMPONEN_PRICING: readonly DefinisiKomponenPricing[] = [
  { id: 'operasional', label: 'Biaya Operasional' },
  { id: 'manpower', label: 'Manpower' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'creative', label: 'Creative' },
  { id: 'marketplaceFee', label: 'Marketplace Fee' },
  { id: 'margin', label: 'Margin' },
] as const;

export interface OpsiRoundingPricing {
  id: ModeRoundingPricing;
  label: string;
  labelRingkas: string;
}

export const DAFTAR_MODE_ROUNDING: readonly OpsiRoundingPricing[] = [
  { id: 'none', label: 'Tanpa rounding', labelRingkas: 'tanpa rounding' },
  { id: 'ceil-1000', label: 'Ke atas Rp 1.000', labelRingkas: 'rounding Rp 1.000' },
  { id: 'ceil-5000', label: 'Ke atas Rp 5.000', labelRingkas: 'rounding Rp 5.000' },
  { id: 'ceil-10000', label: 'Ke atas Rp 10.000', labelRingkas: 'rounding Rp 10.000' },
  { id: 'psikologis-9000', label: 'Akhir 9.000', labelRingkas: 'rounding .9.000' },
  { id: 'manual', label: 'Manual (Rp)', labelRingkas: 'rounding manual' },
] as const;

const SET_MODE_ROUNDING = new Set<string>(DAFTAR_MODE_ROUNDING.map((o) => o.id));

export const DEFAULT_PRICING_PERSEN: KomponenPricingPersen = {
  operasional: 15,
  manpower: 10,
  marketing: 15,
  creative: 10,
  marketplaceFee: 15,
  margin: 30,
  roundingMode: 'ceil-1000',
  roundingManual: 0,
};

export interface BarisPricingHargaJual {
  id: KunciKomponenPricing;
  label: string;
  persen: number;
  /** `hpp × (persen / 100)`, atau `null` bila HPP belum tersedia. */
  nominal: number | null;
}

export interface HasilPricingHargaJual {
  hpp: number | null;
  persen: KomponenPricingPersen;
  baris: BarisPricingHargaJual[];
  totalPersen: number;
  /** Jumlah nominal seluruh komponen (termasuk margin), atau `null` bila HPP belum tersedia. */
  totalKomponen: number | null;
  /** `hpp + totalKomponen` sebelum pembulatan, atau `null` bila HPP belum tersedia. */
  hargaSebelumRounding: number | null;
  roundingMode: ModeRoundingPricing;
  roundingManual: number;
  /** Selisih pembulatan (`hargaJualFinal - hargaSebelumRounding`), atau `null` bila HPP belum tersedia. */
  nominalRounding: number | null;
  /** Harga jual final sesudah rounding, atau `null` bila HPP belum tersedia. */
  hargaJualFinal: number | null;
  /** Persentase efektif `hargaJualFinal / hpp × 100`, atau `100 + totalPersen` bila HPP belum tersedia/nol. */
  persenEfektif: number;
}

export function normalisasiPricingPersen(
  nilai?: Partial<KomponenPricingPersen>
): KomponenPricingPersen {
  const bersihPersen = (v: number | undefined, bawaan: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? presisiFix(v) : bawaan;
  const roundingMode: ModeRoundingPricing =
    typeof nilai?.roundingMode === 'string' && SET_MODE_ROUNDING.has(nilai.roundingMode)
      ? (nilai.roundingMode as ModeRoundingPricing)
      : DEFAULT_PRICING_PERSEN.roundingMode;
  const roundingManual =
    typeof nilai?.roundingManual === 'number' && Number.isFinite(nilai.roundingManual)
      ? presisiFix(nilai.roundingManual)
      : DEFAULT_PRICING_PERSEN.roundingManual;

  return {
    operasional: bersihPersen(nilai?.operasional, DEFAULT_PRICING_PERSEN.operasional),
    manpower: bersihPersen(nilai?.manpower, DEFAULT_PRICING_PERSEN.manpower),
    marketing: bersihPersen(nilai?.marketing, DEFAULT_PRICING_PERSEN.marketing),
    creative: bersihPersen(nilai?.creative, DEFAULT_PRICING_PERSEN.creative),
    marketplaceFee: bersihPersen(nilai?.marketplaceFee, DEFAULT_PRICING_PERSEN.marketplaceFee),
    margin: bersihPersen(nilai?.margin, DEFAULT_PRICING_PERSEN.margin),
    roundingMode,
    roundingManual,
  };
}

export function terapkanRoundingHarga(
  hargaSebelumRounding: number,
  mode: ModeRoundingPricing,
  roundingManual: number
): { hargaJualFinal: number; nominalRounding: number } {
  const dasar = presisiFix(Math.max(0, hargaSebelumRounding));
  let final = dasar;

  if (mode === 'ceil-1000') {
    final = Math.ceil(dasar / 1000) * 1000;
  } else if (mode === 'ceil-5000') {
    final = Math.ceil(dasar / 5000) * 5000;
  } else if (mode === 'ceil-10000') {
    final = Math.ceil(dasar / 10000) * 10000;
  } else if (mode === 'psikologis-9000') {
    if (dasar <= 0) {
      final = 0;
    } else if (dasar <= 9000) {
      final = 9000;
    } else {
      final = Math.ceil((dasar - 9000) / 10000) * 10000 + 9000;
    }
  } else if (mode === 'manual') {
    final = presisiFix(Math.max(0, dasar + roundingManual));
  }

  final = presisiFix(final);
  return {
    hargaJualFinal: final,
    nominalRounding: presisiFix(final - dasar),
  };
}

export function hitungPricingHargaJual(
  hpp: number | null,
  nilai?: Partial<KomponenPricingPersen>
): HasilPricingHargaJual {
  const persen = normalisasiPricingPersen(nilai);
  const baris: BarisPricingHargaJual[] = DAFTAR_KOMPONEN_PRICING.map((k) => {
    const p = persen[k.id];
    return {
      id: k.id,
      label: k.label,
      persen: p,
      nominal: hpp === null ? null : presisiFix((hpp * p) / 100),
    };
  });
  const totalPersen = presisiFix(baris.reduce((s, b) => s + b.persen, 0));
  if (hpp === null) {
    return {
      hpp: null,
      persen,
      baris,
      totalPersen,
      totalKomponen: null,
      hargaSebelumRounding: null,
      roundingMode: persen.roundingMode,
      roundingManual: persen.roundingManual,
      nominalRounding: null,
      hargaJualFinal: null,
      persenEfektif: presisiFix(100 + totalPersen),
    };
  }
  const totalKomponen = presisiFix(baris.reduce((s, b) => s + (b.nominal ?? 0), 0));
  const hargaSebelumRounding = presisiFix(hpp + totalKomponen);
  const { hargaJualFinal, nominalRounding } = terapkanRoundingHarga(
    hargaSebelumRounding,
    persen.roundingMode,
    persen.roundingManual
  );
  const persenEfektif =
    hpp > 0 ? presisiFix((hargaJualFinal / hpp) * 100) : presisiFix(100 + totalPersen);

  return {
    hpp,
    persen,
    baris,
    totalPersen,
    totalKomponen,
    hargaSebelumRounding,
    roundingMode: persen.roundingMode,
    roundingManual: persen.roundingManual,
    nominalRounding,
    hargaJualFinal,
    persenEfektif,
  };
}

// ===== Pengecek workcode =====

export interface PengecekSumber {
  /** Suffix workcode, huruf kapital. `null` kalau workcode tidak berakhir apa pun. */
  suffix: string | null;
  /** True kalau suffix workcode cocok dengan papan kartunya. */
  cocok: boolean;
  /** Peringatan untuk ditampilkan. `null` kalau cocok. */
  peringatan: string | null;
}

/**
 * Bandingkan suffix workcode dengan papan kartunya.
 *
 * Ini PENGECEK, bukan penentu mode — papan yang menang. Fungsinya cuma memberi
 * tahu kalau workcode kelihatan salah, supaya orang membetulkannya, bukan
 * supaya sistem diam-diam memakai rumus yang berbeda.
 */
export function cekSumberWorkcode(kartu: KartuPdff, sumber: SumberPapan): PengecekSumber {
  const workcode = kartu.workcode ?? '';
  const pieces = workcode.split('_');
  const suffix = pieces.length ? pieces[pieces.length - 1] : '';
  const diharapkan = AKHIRAN_WORKCODE[sumber];
  if (suffix === diharapkan) return { suffix, cocok: true, peringatan: null };
  return {
    suffix: suffix || null,
    cocok: false,
    peringatan: `Workcode berakhiran "${suffix || '(kosong)'}", bukan "${diharapkan}" seperti papan ${
      sumber === 'production' ? 'Production' : 'White Label'
    }. HPP tetap dihitung memakai rumus papan.`,
  };
}

// ===== Hasil mapper live bersama (badge + popup + seksi) =====

/** Satu baris rincian dari mapper Master Data (`kartuHpp[].detail.baris`). */
export interface BarisDetailHppLive {
  komponen: string;
  keterangan: string;
  kebutuhan: number | null;
  satuan: string;
  harga: number | null;
  biaya: number | null;
}

/**
 * Bentuk minimal satu `kartuHpp` mapper yang dibutuhkan gerbang. Ditulis
 * struktural di sini supaya `hpp.ts` tidak mengimpor `masterData.ts`
 * (mapper mengimpor konstanta papan, bukan berkas ini).
 */
export interface BarisMapperHppLive {
  id: string;
  hpp: number | null;
  hppAlasan: string[];
  pcs: number;
  detail: {
    baris: BarisDetailHppLive[];
    totalBiaya: number | null;
    pcs: number;
  } | null;
}

/**
 * Keadaan hasil HPP live satu papan, diteruskan Papan ke Kartu/Popup/Seksi.
 * `memuat`/`error` BUKAN boleh lanjut: gerbang jujur menahan kartu sampai
 * Register/FIFO benar-benar terbaca.
 */
export interface KeadaanHppLive {
  status: 'memuat' | 'error' | 'siap' | 'tidak-aktif';
  perKartu: ReadonlyMap<string, BarisMapperHppLive>;
  error?: string | null;
  refresh?: () => void;
}

export interface HasilHppLiveKartu {
  hpp: number | null;
  alasan: string[];
  baris: BarisDetailHppLive[];
  totalBiaya: number | null;
  pcs: number;
}

/**
 * Hasil HPP satu kartu dari mapper live, disesuaikan ongkos jahit yang
 * sedang diedit di popup: CMT dari kartu menggantikan baris CMT mapper,
 * alasan Register/BOM/FIFO/satuan mapper tetap apa adanya. Ini SATU
 * perhitungan yang dipakai badge papan, tombol Lanjut popup, dan seksi
 * HPP & Price — tiga permukaan tidak boleh berbeda pendapat.
 *
 * Kartu yang belum ada di hasil mapper (baru dibuat/belum tersimpan)
 * jatuh ke alasan snapshot kartu + penanda belum ditemukan di database,
 * tanpa harga karangan.
 */
export function hasilHppLiveUntukKartu(
  kartu: KartuPdff,
  barisLive: BarisMapperHppLive | undefined,
): HasilHppLiveKartu {
  const ongkosJahit = kartu.detail.ongkosJahit;
  if (!barisLive) {
    const snapshot = hppProduksi(kartu, ongkosJahit);
    return {
      hpp: null,
      alasan: [
        ...new Set([
          'Kartu ini belum ditemukan di database Production — Register/FIFO belum bisa dicocokkan.',
          ...snapshot.alasan,
        ]),
      ],
      baris: snapshot.baris
        .filter((b) => b.kategori !== KATEGORI_CMT)
        .map((b) => ({
          komponen: b.material,
          keterangan: `${b.varian} · ${b.berlaku}`,
          kebutuhan: b.totalUsage,
          satuan: b.satuan,
          harga: b.harga,
          biaya: b.biaya,
        })),
      totalBiaya: null,
      pcs: snapshot.jumlahPcsJadi,
    };
  }

  const pcs = barisLive.pcs > 0 ? barisLive.pcs : (barisLive.detail?.pcs ?? totalPcs(kartu));
  const cmt = ongkosJahit?.perPcs;
  const alasan = barisLive.hppAlasan.filter((a) => !a.startsWith('Ongkos jahit'));
  if (pcs <= 0 && !alasan.some((a) => a.includes('Pcs kartu kosong'))) {
    alasan.push('Pcs kartu kosong (0) — HPP tidak bisa dibagi.');
  }
  if (cmt === undefined || cmt === null || cmt <= 0) {
    alasan.push('Ongkos jahit (CMT) belum diisi — kartu macet di HPP & Price.');
  }
  const baris = (barisLive.detail?.baris ?? []).filter((b) => b.komponen !== 'Ongkos Jahit');
  if (!barisLive.detail) {
    const hpp = alasan.length === 0 ? barisLive.hpp : null;
    return {
      hpp,
      alasan: [...new Set(alasan)],
      baris,
      totalBiaya: hpp === null ? null : presisiFix(hpp * pcs),
      pcs,
    };
  }
  // Benang memang berbiaya null (tidak dihitung di HPP); komponen lain yang
  // belum berharga harus sudah jadi alasan mapper — kalau tidak, tahan di
  // sini daripada menjumlah sebagian.
  const belumBerharga = baris.some(
    (b) => b.biaya === null && !b.keterangan.includes('benang tidak dihitung'),
  );
  if (belumBerharga && alasan.length === 0) {
    alasan.push('Rincian HPP live belum lengkap — ada komponen belum berharga.');
  }
  const totalBahan = baris.reduce((total, b) => total + (b.biaya ?? 0), 0);
  const totalBiaya =
    alasan.length === 0 && cmt !== undefined && cmt !== null && cmt > 0 && pcs > 0
      ? presisiFix(totalBahan + cmt * pcs)
      : null;
  return {
    hpp: totalBiaya !== null && pcs > 0 ? presisiFix(totalBiaya / pcs) : null,
    alasan: [...new Set(alasan)],
    baris,
    totalBiaya,
    pcs,
  };
}

// ===== Gerbang HPP & Price =====

export interface GerbangHpp {
  /** Boleh kartu lanjut ke stage berikutnya? */
  bolehLanjut: boolean;
  /** Alasan tidak boleh — ditampilkan di tombol yang dinonaktifkan. */
  alasan: string | null;
  /** Alasan spesifik satu per satu; [] bila boleh lanjut. */
  alasanList: string[];
  /** Peringatan workcode. Tidak menahan kartu; hanya memberi tahu. */
  peringatan: string | null;
  /** HPP kalau sudah boleh dihitung, `null` kalau belum. */
  hpp: number | null;
  /** Harga jual, `null` kalau HPP-nya belum ada. */
  sellingPrice: number | null;
}

/**
 * Gerbang tunggal untuk HPP & Price, dipanggil dari dua mode.
 *
 * Satu fungsi, bukan dua: kalau masing-masing mode punya gynya sendiri, aturan
 * "kartu Production tanpa ongkos jahit tidak boleh lanjut" bisa berlaku di satu
 * tempat dan hilang di tempat lain.
 *
 * Syaratnya:
 *   - Production: hasil mapper live (Register/BOM/FIFO/CMT/pcs) harus
 *     terhitung. Pemanggil papan WAJIB meneruskan `keadaanLive` +
 *     `hasilLive` dari `hasilHppLiveUntukKartu`; memuat/error menahan
 *     kartu, bukan mengaku boleh lanjut. Jalur tanpa keadaan live hanya
 *     untuk pemanggil unit lama yang memberi harga eksplisit.
 *   - White Label: payment product + logistic tahap akhir kartu live
 *     harus terisi (0 yang memang diisi tetap dihitung).
 */
export function gerbangHpp(
  kartu: KartuPdff,
  sumber: SumberPapan,
  ongkosJahit: { perPcs: number } | undefined,
  /**
   * @deprecated Baris shipment contoh tidak lagi dipakai untuk angka live.
   * Parameter dipertahankan agar pemanggil lama (Popup/Kartu) tidak pecah;
   * White Label selalu dihitung dari tahapAkhir kartu.
   */
  _whiteLabel?: BarisBiayaWhiteLabel,
  opsi: {
    /** Hasil mapper live (Register/FIFO) untuk Production, bila tersedia. */
    hasilLive?: { hpp: number | null; alasan: string[] } | null;
    /** Keadaan muat hasil live papan; memuat/error selalu menahan Production. */
    keadaanLive?: KeadaanHppLive;
    hargaPerMaterial?: Record<string, number | null>;
  } = {}
): GerbangHpp {
  const { peringatan } = cekSumberWorkcode(kartu, sumber);
  if (sumber === 'whitelabel') {
    const hasil = hppWhiteLabelKartu(kartu);
    if (hasil.hpp === null) {
      return {
        bolehLanjut: false,
        alasan: hasil.alasan.join(' '),
        alasanList: hasil.alasan,
        peringatan,
        hpp: null,
        sellingPrice: null,
      };
    }
    return {
      bolehLanjut: true,
      alasan: null,
      alasanList: [],
      peringatan,
      hpp: hasil.hpp,
      sellingPrice: hargaJual(hasil.hpp, kartu.detail.pricingHargaJual),
    };
  }

  if (opsi.keadaanLive && opsi.keadaanLive.status !== 'siap') {
    const alasan =
      opsi.keadaanLive.status === 'memuat'
        ? 'Register/FIFO sedang dimuat — HPP belum bisa dinilai, kartu belum boleh lanjut.'
        : opsi.keadaanLive.status === 'error'
          ? `Register/FIFO belum bisa dimuat${opsi.keadaanLive.error ? ` (${opsi.keadaanLive.error})` : ''} — HPP belum bisa dinilai, kartu belum boleh lanjut.`
          : 'Hasil HPP live belum diteruskan papan — kartu belum boleh lanjut.';
    return {
      bolehLanjut: false,
      alasan,
      alasanList: [alasan],
      peringatan,
      hpp: null,
      sellingPrice: null,
    };
  }

  if (opsi.hasilLive !== undefined) {
    const { hpp, alasan } = opsi.hasilLive ?? {
      hpp: null,
      alasan: [
        'Kartu ini belum ditemukan di database Production — Register/FIFO belum bisa dicocokkan.',
      ],
    };
    if (hpp === null) {
      return {
        bolehLanjut: false,
        alasan: alasan.join(' ') || 'HPP belum bisa dihitung.',
        alasanList: alasan,
        peringatan,
        hpp: null,
        sellingPrice: null,
      };
    }
    return {
      bolehLanjut: true,
      alasan: null,
      alasanList: [],
      peringatan,
      hpp,
      sellingPrice: hargaJual(hpp, kartu.detail.pricingHargaJual),
    };
  }

  const hasil = hppProduksi(kartu, ongkosJahit, {
    hargaPerMaterial: opsi.hargaPerMaterial,
  });
  if (hasil.hpp === null) {
    return {
      bolehLanjut: false,
      alasan: hasil.alasan.join(' '),
      alasanList: hasil.alasan,
      peringatan,
      hpp: null,
      sellingPrice: null,
    };
  }
  return {
    bolehLanjut: true,
    alasan: null,
    alasanList: [],
    peringatan,
    hpp: hasil.hpp,
    sellingPrice: hargaJual(hasil.hpp, kartu.detail.pricingHargaJual),
  };
}
