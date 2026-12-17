// ===== Master Data: sumber database -> baris tujuh tabel =====
//
// Halaman Master Data tidak lagi memiliki baris contoh. File ini adalah satu
// seam pemetaan yang dipakai semuanya:
//
//   Register Produk  -> Product + resep BOM
//   Progress         -> Product, White Label, Production Fulfillment,
//                       HPP White Label, Barang Datang, BOM + HPP Production
//   /api/master-data -> material master, transaksi PO database, lapisan FIFO,
//                       shipment/invoice lama
//
// Aturan kejujuran yang dijaga di sini:
//   - nilai yang belum tersimpan tetap kosong/null, tidak diganti contoh;
//   - bukti berkas hanya dari metadata `files` backend (owner/store/jenis/
//     kedatangan), tidak ditebak dari nama berkas;
//   - harga FIFO hanya dari material_batches yang masih tersisa;
//   - HPP kosong SELALU beralasan spesifik (`hppAlasan`): belum Register,
//     BOM belum lengkap per warna/jenis, material belum terhubung, satuan
//     tak sebanding, FIFO kurang (butuh vs tersedia), CMT kosong, pcs kosong;
//   - pencocokan antar-sumber harus persis dan tidak ambigu. Kalau ambigu,
//     field pinjaman dikosongkan daripada mengambil milik record lain.

import { urlUnggahan } from './api';
import type { ProdukApi } from './registerProduk';
import type { SimpananKartu } from './fulfillmentApi';
import {
  barisVarian,
  skuVarian,
  totalPcs,
  type KartuPdff,
  type Kedatangan,
  type KomponenPricingPersen,
} from '@/pages/production-fulfillment/data-kanban';
import {
  hitungPricingHargaJual,
  normalisasiPricingPersen,
} from '@/pages/production-fulfillment/hpp';

// ===== Bentuk respons /api/master-data =====

export interface MaterialMasterApi {
  id: number;
  kode_bahan: string | null;
  nama: string;
  tipe: string;
  jenis: string | null;
  satuan: string;
  stok: number | string;
  lokasi: string | null;
  foto_path: string | null;
  harga_terakhir: number | string | null;
  created_at: string | null;
  updated_at: string | null;
  variants: { id: number; nama_varian: string; stok: number | string; satuan: string }[];
}

export interface TransaksiMaterialApi {
  id: number;
  purchase_order_id: number;
  raw_material_id: number;
  raw_material_variant_id: number | null;
  tanggal: string | null;
  kategori: string;
  workcode: string | null;
  jenis: string | null;
  nama: string;
  foto_path: string | null;
  variasi: string | null;
  qty: number | string;
  unit: string;
  harga_per_unit: number | string;
  supplier: string | null;
  pic: string | null;
  flow_transaction: string | null;
  lokasi: string | null;
  proof_of_invoice_path: string | null;
  status: string;
  finance_validation: string | null;
}

export interface BatchMaterialApi {
  id: number;
  raw_material_id: number;
  qty_sisa: number | string;
  harga_satuan: number | string;
  tgl_masuk: string | null;
}

export interface InvoiceShipmentApi {
  id: number;
  nama_supplier: string | null;
  no_invoice_supplier: string | null;
  sku_supplier: string | null;
  qty: number | string;
  harga_per_pcs: number | string;
  mata_uang: string | null;
  kurs: number | string | null;
  subtotal_idr: number | string | null;
  nama_product: string | null;
  design_code: string | null;
  gram_per_pcs: number | string | null;
}

export interface ShipmentApi {
  id: number;
  kode_shipment: string;
  tgl_kirim: string | null;
  freight_forwarder: string | null;
  no_invoice_logistic: string | null;
  harga_per_kg: number | string | null;
  total_kg: number | string | null;
  total_pcs: number | string | null;
  invoices: InvoiceShipmentApi[];
}

/**
 * Satu item PO dari papan Material Fulfillment (atau PO lama) yang sudah
 * diratakan backend. Bentuk field mengikuti transaksi PO lama, ditambah
 * id penuh `po-board:<card>:<item>` sebagai identitas dedupe (item id saja
 * bisa sama di dua kartu PO) dan `stage`/`status` supaya
 * item yang belum datang tetap tampil dengan statusnya. Alias dibaca toleran
 * karena papan dan tabel lama tidak memakai nama kolom yang sama persis.
 */
export interface PoTransactionApi {
  [key: string]: unknown;
  source?: string | null;
  sumber?: string | null;
  item_id?: number | string | null;
  itemId?: number | string | null;
  id?: number | string | null;
  stage?: string | null;
  status?: string | null;
}

/** Metadata satu berkas bukti persisten dari backend. */
export interface FileApi {
  id: number | string;
  owner_type: string | null;
  owner_id: string | number | null;
  store: string | null;
  jenis: string | null;
  kedatangan_id: string | number | null;
  nama: string | null;
  mime: string | null;
  ukuran: number | string | null;
  url: string | null;
  created_at: string | null;
}

/** Satu snapshot HPP tersimpan (riwayat), bentuk mentah backend. */
export interface HppSnapshotApi {
  id: number | string;
  card_id: string | null;
  sumber: string | null;
  workcode: string | null;
  design_code: string | null;
  batch: string | null;
  pcs: number | string | null;
  hpp: number | string | null;
  harga_jual: number | string | null;
  detail: unknown;
  created_at: string | null;
}

export interface SumberMasterApi {
  materials: MaterialMasterApi[];
  transactions: TransaksiMaterialApi[];
  batches: BatchMaterialApi[];
  shipments: ShipmentApi[];
  /** Item PO papan + lama; opsional agar backend lama tetap terbaca. */
  poTransactions?: PoTransactionApi[];
  files?: FileApi[];
  hppSnapshots?: HppSnapshotApi[];
  /** True bila tabel snapshot/berkas belum dibuat (DDL belum dijalankan). */
  ddlBelumJalan?: boolean;
}

export interface KartuMasterData {
  kartu: KartuPdff;
  simpanan: SimpananKartu;
}

export interface SumberMasterData {
  register: ProdukApi[];
  production: KartuMasterData[];
  whitelabel: KartuMasterData[];
  master: SumberMasterApi;
}

// ===== Bentuk baris tabel =====

export interface BarisMaterial {
  id: string;
  tanggal: string;
  kategori: string;
  workcode: string;
  jenis: string;
  nama: string;
  foto: string | null;
  variasi: string;
  hargaPerUnit: number | null;
  qty: number;
  unit: string;
  supplier: string;
  pic: string;
  flowTransaction: string;
  lokasi: string;
  proofOfInvoice: string | null;
  mutasiSs: string | null;
  financeValidation: string;
  /** Stage papan PO / status PO lama; kosong untuk baris master. */
  status: string;
  /** Asal baris: 'board' | 'po_lama' | 'master' (atau source backend). */
  sumber: string;
}

export interface BarisProduct {
  id: string;
  sourceProduction: string;
  kode: string;
  nama: string;
  foto: string | null;
  brand: string;
  registerDate: string;
  warna: string;
  size: string;
}

export interface BarisWhitelabel {
  id: string;
  codeShipment: string;
  cityCountry: string;
  currency: string;
  logisticName: string;
  noInvoiceLogistic: string;
  dateInvoiceLogistic: string;
  invoiceLogistic: string | null;
  proofPaymentLogistic: string | null;
  workcodePdff: string;
}

export interface BarisPdff {
  id: string;
  workcodePdff: string;
  productName: string;
  fotoProduct: string | null;
  batch: string;
  dateRequest: string;
  brand: string;
  sourceProduction: string;
  kategoriVendor: string;
  namaVendor: string;
  skuDesign: string;
  pic: string;
  proofRegisterPlanPdff: string | null;
  suratJalan: string | null;
  buktiCuttingVendor: string | null;
  cuttingTotalPcs: number | null;
  registerCuttingPdff: string | null;
  kodeShipmentLivou: string;
  dateInvoiceLogistic: string;
  invoiceLogistic: string | null;
  proofPaymentLogistic: string | null;
  tanggalTerima: string;
  jumlahDatang: number;
  totalRealPcs: number;
  kesesuaianRealStock: string;
  solution: string;
  logSolution: string;
  dateInvoiceProduct: string;
  invoiceProduct: string | null;
  flowTransaction: string;
  proofPaymentProduct: string | null;
  proofReimburse: string | null;
  proofKalkulasiHpp: string | null;
  proofKalkulasiSellingPrice: string | null;
  proofUploadEcommerce: string | null;
  jumlahUploadPos: number | null;
  uploadPos: string | null;
  /** SS mutasi rekening Finance Validate (`bukti-mutasi-rekening`). */
  buktiMutasiRekening: string | null;
  financeValidateProducts: string;
  financeValidateLogistics: string;
  hpp: number | null;
  sellingPrice: number | null;
  /** Alasan spesifik HPP kosong; [] bila terhitung. */
  hppAlasan: string[];
  /** Rincian perhitungan bila bisa disusun, walau HPP-nya tertahan. */
  hppDetail: DetailHpp | null;
}

export interface BarisHpp {
  id: string;
  codeShipment: string;
  currency: string;
  pricePerKg: number | null;
  totalKg: number | null;
  totalPaymentLogistic: number | null;
  actualIdrPaidLogistic: number | null;
  proofNotaLogistic: string | null;
  proofPaymentLogistic: string | null;
  namaSupplier: string;
  totalPcs: number | null;
  totalPrice: number | null;
  actualIdrPaidProduct: number | null;
  skuSupplier: string;
  proofNotaProduct: string | null;
  proofPaymentProduct: string | null;
  workcodePdff: string;
  namaProduct: string;
  pcs: number | null;
  pricePerPcs: number | null;
  kurs: number | null;
  gramPerPcs: number | null;
  hpp: number | null;
  hppAlasan: string[];
}

export interface BarisBarangDatang {
  id: string;
  workcodePdff: string;
  namaProduct: string;
  warnaProduct: string;
  sizeProduct: string;
  brand: string;
  sourceProduction: string;
  kategoriVendor: string;
  supplier: string;
  tanggalTerima: string;
  buktiTerima: string | null;
  suratJalan: string | null;
  suratJalanQty: number | null;
  realTerimaQty: number;
  kondisiTerakhir: string;
  registerStockToPdff: string | null;
  uploadPos: string | null;
}

export interface BarisBom {
  id: string;
  workcodePdff: string;
  namaProduct: string;
  kategori: string;
  kodeMaterial: string;
  jenisMaterial: string;
  namaMaterial: string;
  variasiMaterial: string;
  qtyPerUnit: number;
  unit: string;
  scope: string;
  appliesTo: string;
  jumlahVarian: number;
  jumlahPcs: number;
  fifoPricePerUnit: number | null;
  totalUsage: number;
  totalCost: number | null;
  /** Masalah baris ini (belum terhubung/satuan/FIFO kurang); [] bila beres. */
  hppAlasan: string[];
  /** Sisa lapisan FIFO material ini saat kartu diproses; null bila tak terhubung. */
  fifoTersedia: number | null;
}

/** Satu baris rincian perhitungan HPP (detail snapshot memakai bentuk ini). */
export interface BarisDetailHpp {
  komponen: string;
  keterangan: string;
  kebutuhan: number | null;
  satuan: string;
  harga: number | null;
  biaya: number | null;
}

export interface DetailHpp {
  baris: BarisDetailHpp[];
  /** Null bila ada komponen belum berharga — bukan jumlah sebagian. */
  totalBiaya: number | null;
  pcs: number;
  /** Komponen pricing harga jual final saat snapshot/current dihitung. */
  pricingHargaJual?: KomponenPricingPersen;
}

/** HPP satu kartu live — sumber baris Report HPP & Harga Jual. */
export interface BarisHppKartu {
  id: string;
  sumber: 'production' | 'white_label';
  kartu: KartuPdff;
  workcode: string;
  designCode: string;
  produk: string;
  batch: string;
  pcs: number;
  hpp: number | null;
  hargaJual: number | null;
  /** Persentase pricing ternormalisasi (bawaan bila kartu belum mengatur). */
  pricingHargaJual: KomponenPricingPersen;
  hppAlasan: string[];
  detail: DetailHpp | null;
}

/** Snapshot HPP ternormalisasi untuk riwayat Report. */
export interface SnapshotHpp {
  id: string;
  cardId: string;
  sumber: string;
  workcode: string;
  designCode: string;
  batch: string;
  pcs: number;
  hpp: number;
  hargaJual: number | null;
  detail: DetailHpp | null;
  createdAt: string;
}

export interface HasilMasterData {
  material: BarisMaterial[];
  product: BarisProduct[];
  whitelabel: BarisWhitelabel[];
  productionFulfillment: BarisPdff[];
  hpp: BarisHpp[];
  barangDatang: BarisBarangDatang[];
  bomHpp: BarisBom[];
  kartuHpp: BarisHppKartu[];
  hppSnapshots: SnapshotHpp[];
  ddlBelumJalan: boolean;
}

/** Empat belas jenis BOM yang wajib diputuskan per warna (keputusan 2026-10-30). */
export const JENIS_BOM_WAJIB = [
  'roll',
  'ecer',
  'benang jahit',
  'benang obras',
  'hak kait',
  'kancing',
  'resleting',
  'label',
  'karet',
  'renda',
  'pita',
  'kain keras',
  'kain furing',
  'kain pelapis',
] as const;

// ===== Helper kecil =====

const teks = (nilai: unknown): string => (typeof nilai === 'string' ? nilai.trim() : '');
const tanggal = (nilai: unknown): string => teks(nilai).slice(0, 10);
const angka = (nilai: unknown): number | null => {
  if (nilai === null || nilai === undefined || nilai === '') return null;
  const n = Number(nilai);
  return Number.isFinite(n) ? n : null;
};
const angkaAtauNol = (nilai: unknown): number => angka(nilai) ?? 0;
const angkaPositif = (nilai: unknown): number | null => {
  const n = angka(nilai);
  return n !== null && n > 0 ? n : null;
};
const normal = (nilai: unknown): string =>
  teks(nilai).toLowerCase().replace(/\s+/g, ' ');
const unikTeks = (nilai: (string | null | undefined)[]): string[] => [
  ...new Set(nilai.map(teks).filter(Boolean)),
];
const gabungUnik = (nilai: (string | null | undefined)[]): string => unikTeks(nilai).join(', ');

function normalDesign(nilai: unknown): string {
  return teks(nilai)
    .toUpperCase()
    .replace(/^PDFF[_-]/, '')
    .replace(/^(LVU|CSC|JCR)-/, '');
}

function kategoriMaterial(tipe: unknown): string {
  const nilai = normal(tipe);
  if (nilai === 'kain' || nilai === 'fabric') return 'fabric';
  if (nilai === 'aksesoris' || nilai === 'accessories') return 'accessories';
  if (nilai === 'cmt_cost') return 'cmt_cost';
  return teks(tipe);
}

function flowSlug(nilai: unknown): string {
  const nilaiNormal = normal(nilai).replace(/[\s-]+/g, '_');
  if (nilaiNormal === 'livou_transfer' || nilaiNormal === 'reimbursement') return nilaiNormal;
  return teks(nilai);
}

function kategoriVendorSlug(sumber: 'production' | 'white_label', nilai: unknown): string {
  const nilaiNormal = normal(nilai);
  const peta: Record<string, string> =
    sumber === 'production'
      ? { inhouse: 'inhouse', konveksi: 'konveksi', garment: 'garment' }
      : { china: 'china', thailand: 'thailand', indonesia: 'indonesia' };
  return peta[nilaiNormal] ?? teks(nilai);
}

function fotoUrl(path: string | null | undefined): string | null {
  const nilai = teks(path);
  if (!nilai) return null;
  // Metadata files mengirim url siap pakai; kolom lama mengirim nama berkas.
  if (/^https?:\/\//i.test(nilai) || nilai.startsWith('/')) return nilai;
  return urlUnggahan(nilai) || null;
}

// ===== Indeks berkas bukti (files) =====
//
// Satu berkas dikenali dari owner_type + owner_id PERSIS (fulfillment +
// id kartu, atau po + id kartu PO), jenis bukti, dan — untuk Receive —
// kedatangannya. Workcode, kode shipment, id item, dan nama berkas BUKAN
// owner: mencocokkannya membuat bukti kartu/PO lain tampil di baris ini
// hanya karena kodenya kebetulan sama. Jenis dinormalisasi tanpa pemisah
// supaya 'kalkulasi-hpp' dan 'kalkulasiHpp' tetap satu bukti; `store`
// tidak ikut dicocokkan (store adalah kelompok, bukan jenis bukti).
// Alias per kolom ditulis eksplisit di pemanggil: menebak dari substring
// akan membuat 'invoiceProduct' ikut tertangkap kolom
// 'proofPaymentProduct'.

const kunciBerkas = (nilai: unknown): string =>
  teks(nilai).toLowerCase().replace(/[^a-z0-9]/g, '');

export type OwnerBerkasMaster = 'fulfillment' | 'po';

export interface IndeksBerkas {
  cari: (
    ownerType: OwnerBerkasMaster,
    ownerId: string | number | null | undefined,
    aliasJenis: string[],
    opsi?: {
      kedatanganId?: string | number | (string | number | null | undefined)[] | null;
      bolehTanpaKedatangan?: boolean;
    },
  ) => string | null;
}

export function indeksBerkas(files: FileApi[] | undefined): IndeksBerkas {
  const urut = [...(files ?? [])]
    .filter((f) => teks(f.url))
    .sort(
      (a, b) =>
        teks(a.created_at).localeCompare(teks(b.created_at)) ||
        String(a.id).localeCompare(String(b.id)),
    );
  return {
    cari(ownerType, ownerId, aliasJenis, opsi) {
      const owner = String(ownerId ?? '').trim();
      if (!owner) return null;
      const alias = new Set(aliasJenis.map(kunciBerkas));
      const cocok = urut.filter(
        (f) =>
          teks(f.owner_type) === ownerType &&
          String(f.owner_id ?? '').trim() === owner &&
          alias.has(kunciBerkas(f.jenis)),
      );
      if (cocok.length === 0) return null;
      const kedatanganMentah = opsi?.kedatanganId;
      const kedatanganIds = (Array.isArray(kedatanganMentah)
        ? kedatanganMentah
        : [kedatanganMentah]
      )
        .map((v) => String(v ?? '').trim())
        .filter(Boolean);
      if (kedatanganIds.length > 0) {
        const persis = cocok.filter((f) =>
          kedatanganIds.includes(String(f.kedatangan_id ?? '').trim()),
        );
        if (persis.length > 0) return fotoUrl(persis[persis.length - 1].url);
        if (!opsi?.bolehTanpaKedatangan) return null;
        const tanpa = cocok.filter((f) => String(f.kedatangan_id ?? '').trim() === '');
        return tanpa.length > 0 ? fotoUrl(tanpa[tanpa.length - 1].url) : null;
      }
      return fotoUrl(cocok[cocok.length - 1].url);
    },
  };
}

/** Alias jenis bukti per kolom — satu kamus untuk semua tabel. */
export const ALIAS_BUKTI = {
  proofRegisterPlanPdff: [
    'proofRegisterPlanPdff',
    'proof-register-plan-pdff',
    'registerPlan',
    'register-plan',
    'registerPlanPdff',
    'register-plan-pdff',
    'proofRegisterPlan',
  ],
  suratJalan: ['suratJalan', 'surat-jalan'],
  buktiTerima: ['buktiTerima', 'bukti-terima'],
  buktiCuttingVendor: ['buktiCuttingVendor', 'laporanPotong', 'laporan-potong', 'buktiCutting'],
  registerCuttingPdff: ['registerCuttingPdff', 'registerCutting', 'register-cutting'],
  invoiceLogistic: ['invoiceLogistic', 'buktiInvoiceLogistic', 'notaLogistic', 'proofNotaLogistic'],
  proofPaymentLogistic: ['proofPaymentLogistic', 'buktiPembayaranLogistic', 'paymentLogistic'],
  invoiceProduct: ['invoiceProduct', 'buktiInvoiceProduct', 'notaProduct', 'proofNotaProduct'],
  proofPaymentProduct: ['proofPaymentProduct', 'buktiPembayaranProduct', 'paymentProduct'],
  proofReimburse: ['proofReimburse', 'buktiReimburse', 'reimburse'],
  proofKalkulasiHpp: ['proofKalkulasiHpp', 'kalkulasiHpp', 'kalkulasi-hpp', 'buktiKalkulasiHpp'],
  proofKalkulasiSellingPrice: [
    'proofKalkulasiSellingPrice',
    'kalkulasiSellingPrice',
    'kalkulasi-selling-price',
    'buktiKalkulasiSellingPrice',
  ],
  proofUploadEcommerce: ['proofUploadEcommerce', 'uploadEcommerce', 'proof-upload-ecommerce'],
  uploadPos: ['uploadPos', 'upload-pos', 'proofUploadPos'],
  registerStockToPdff: ['registerStockToPdff', 'registerStock', 'ssRegisterStock'],
  notaPo: ['nota', 'notaPo', 'fotoNota', 'invoice', 'proofOfInvoice', 'buktiNota', 'nota-po'],
  mutasiPo: [
    'mutasi',
    'mutasiSs',
    'ssMutasi',
    'buktiMutasi',
    'mutasi-ss',
    'buktiBayar',
    'bukti-mutasi-rekening',
  ],
  buktiMutasiRekening: ['bukti-mutasi-rekening', 'buktiMutasiRekening', 'mutasiRekening'],
} as const;

function produkRegisterUntukKartu(
  register: ProdukApi[],
  kartu: KartuPdff,
): ProdukApi | undefined {
  const designKartu = teks(kartu.detail.designCode).toUpperCase();
  const persis = register.filter(
    (p) => teks(p.design_code).toUpperCase() === designKartu && designKartu !== '',
  );
  if (persis.length === 1) return persis[0];
  if (persis.length > 1) return undefined;

  const designNormal = normalDesign(kartu.detail.designCode);
  const cocokDesign = register.filter(
    (p) => designNormal !== '' && normalDesign(p.design_code) === designNormal,
  );
  if (cocokDesign.length === 1) return cocokDesign[0];
  if (cocokDesign.length > 1) return undefined;

  // Nama sama tidak cukup bila kedua design code terisi tetapi berbeda:
  // itu produk lain yang kebetulan bernama sama, bukan sumber foto/resep.
  const registerTanpaDesign = register.filter((p) => normalDesign(p.design_code) === '');
  const cocokNama = registerTanpaDesign.filter(
    (p) => normal(p.nama) === normal(kartu.productName),
  );
  return cocokNama.length === 1 ? cocokNama[0] : undefined;
}

// ===== Material =====

const ambil = (row: Record<string, unknown>, kunci: string[]): unknown => {
  for (const k of kunci) {
    const v = row[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
};

function petakanMaterial(master: SumberMasterApi): BarisMaterial[] {
  const berkas = indeksBerkas(master.files);
  const dariTransaksi = (t: TransaksiMaterialApi): BarisMaterial => ({
    id: `po-item-${t.id}`,
    tanggal: tanggal(t.tanggal),
    kategori: kategoriMaterial(t.kategori),
    workcode: teks(t.workcode),
    jenis: teks(t.jenis),
    nama: teks(t.nama),
    foto: fotoUrl(t.foto_path),
    variasi: teks(t.variasi),
    hargaPerUnit: angka(t.harga_per_unit),
    qty: angkaAtauNol(t.qty),
    unit: teks(t.unit),
    supplier: teks(t.supplier),
    pic: teks(t.pic),
    flowTransaction: flowSlug(t.flow_transaction),
    lokasi: teks(t.lokasi),
    proofOfInvoice:
      fotoUrl(t.proof_of_invoice_path) ??
      berkas.cari('po', t.purchase_order_id, [...ALIAS_BUKTI.notaPo]),
    mutasiSs: berkas.cari('po', t.purchase_order_id, [...ALIAS_BUKTI.mutasiPo]),
    financeValidation:
      t.status === 'validated' || t.status === 'received' ? tanggal(t.finance_validation) : '',
    status: teks(t.status),
    sumber: 'po_lama',
  });

  // Dedupe PO lama vs board memakai id PENUH board
  // (`po-board:<card>:<item>`): item id yang sama di dua kartu PO adalah
  // dua item berbeda, dan item board yang id angkanya kebetulan sama
  // dengan transaksi lama bukan item yang sama. Entri poTransactions
  // bersumber lama yang id-nya sama dengan transaksi lama adalah item
  // yang sama dari dua jalur, jadi tidak ditampilkan dua kali.
  //
  // Item board tampil walau belum datang — stage-nya yang menjelaskan,
  // bukan ketiadaannya — tetapi item yang BELUM datang tidak menutupi
  // baris stok master material/variannya: stok yang ada sekarang tetap
  // harus terlihat di samping pesanan yang belum tiba. Hanya item yang
  // sudah datang (datang/arrived_at/stock_batch_id) yang menutupi baris
  // master, sama seperti transaksi lama.
  const kunciTerlihat = new Set<string>();
  const idLama = new Set(master.transactions.map((t) => String(t.id)));
  const transaksi: BarisMaterial[] = master.transactions.map((t) => {
    kunciTerlihat.add(`po_lama|${t.id}`);
    return dariTransaksi(t);
  });
  const terCover = new Set(
    master.transactions.map((t) => `${t.raw_material_id}|${t.raw_material_variant_id ?? ''}`),
  );

  for (const mentah of master.poTransactions ?? []) {
    const row = mentah as Record<string, unknown>;
    const source = teks(ambil(row, ['source', 'sumber'])) || 'board';
    const idPenuh = teks(ambil(row, ['id']));
    const bagianBoard = idPenuh.startsWith('po-board:')
      ? idPenuh.split(':')
      : null;
    const cardId =
      ambil(row, ['card_id', 'cardId']) ??
      (bagianBoard && bagianBoard.length >= 3
        ? bagianBoard.slice(1, -1).join(':')
        : null);
    const itemId =
      ambil(row, ['item_id', 'itemId']) ??
      (bagianBoard && bagianBoard.length >= 3
        ? bagianBoard[bagianBoard.length - 1]
        : ambil(row, ['id']));
    const dariBoard =
      bagianBoard !== null || /^(po-board|board)$/i.test(source);
    const identitas = dariBoard
      ? bagianBoard
        ? idPenuh
        : cardId !== null && itemId !== null
          ? `po-board:${cardId}:${itemId}`
          : itemId !== null
            ? `po-board::${itemId}`
            : null
      : itemId !== null
        ? `${source}|${itemId}`
        : null;
    if (identitas !== null && kunciTerlihat.has(identitas)) continue;
    const sumberLama = /lama|legacy|database/i.test(source);
    if (
      sumberLama &&
      ((itemId !== null && idLama.has(String(itemId))) ||
        (idPenuh !== '' && idLama.has(idPenuh)))
    ) {
      continue;
    }
    if (identitas !== null) kunciTerlihat.add(identitas);

    const rawMaterialId = ambil(row, ['raw_material_id', 'rawMaterialId', 'material_id']);
    const rawVariantId = ambil(row, [
      'raw_material_variant_id',
      'rawMaterialVariantId',
      'material_variant_id',
      'variant_id',
    ]);
    const sudahDatang =
      row.datang === true ||
      teks(row.datang) === 'true' ||
      teks(ambil(row, ['arrived_at', 'arrivedAt'])) !== '' ||
      ambil(row, ['stock_batch_id', 'stockBatchId']) !== null;
    if (rawMaterialId !== null && (sudahDatang || sumberLama)) {
      terCover.add(`${rawMaterialId}|${rawVariantId ?? ''}`);
    }
    const workcode = teks(ambil(row, ['workcode', 'kode', 'po_code', 'kode_po']));
    transaksi.push({
      id: identitas ?? `po-${source}-${transaksi.length}`,
      tanggal: tanggal(ambil(row, ['tanggal', 'date', 'date_request', 'created_at', 'tgl_po'])),
      kategori: kategoriMaterial(ambil(row, ['kategori', 'category', 'tipe'])),
      workcode,
      jenis: teks(ambil(row, ['jenis', 'type'])),
      nama: teks(ambil(row, ['nama', 'nama_material', 'material', 'name'])),
      foto: fotoUrl(teks(ambil(row, ['foto_url', 'foto_path', 'foto'])) || null),
      variasi: teks(ambil(row, ['variasi', 'varian', 'variant'])),
      hargaPerUnit: angka(ambil(row, ['harga_per_unit', 'harga', 'price', 'harga_satuan'])),
      qty: angkaAtauNol(ambil(row, ['qty', 'jumlah', 'quantity'])),
      unit: teks(ambil(row, ['unit', 'satuan'])),
      supplier: teks(ambil(row, ['supplier', 'vendor', 'nama_vendor'])),
      pic: teks(ambil(row, ['pic'])),
      flowTransaction: flowSlug(ambil(row, ['flow_transaction', 'flowTransaction', 'flow'])),
      lokasi: teks(ambil(row, ['lokasi', 'location'])),
      proofOfInvoice:
        fotoUrl(
          teks(ambil(row, ['foto_nota_url', 'proof_of_invoice_path', 'nota_path', 'nota'])) ||
            null,
        ) ??
        berkas.cari(
          'po',
          cardId as string | number | null,
          [...ALIAS_BUKTI.notaPo],
        ),
      mutasiSs:
        fotoUrl(teks(ambil(row, ['bukti_bayar_url'])) || null) ??
        berkas.cari(
          'po',
          cardId as string | number | null,
          [...ALIAS_BUKTI.mutasiPo],
        ),
      financeValidation: tanggal(ambil(row, ['finance_validation', 'financeValidation'])),
      status: teks(ambil(row, ['stage', 'status', 'status_po'])),
      sumber: source,
    });
  }

  const masterRows: BarisMaterial[] = [];

  for (const material of master.materials) {
    const varian = material.variants.length > 0 ? material.variants : [null];
    for (const variant of varian) {
      const kunci = `${material.id}|${variant?.id ?? ''}`;
      const kunciTanpaVarian = `${material.id}|`;
      if (terCover.has(kunci) || (!variant && terCover.has(kunciTanpaVarian))) continue;
      // Transaksi tanpa varian menutupi baris master tanpa varian, tetapi
      // varian master yang spesifik tetap ditampilkan agar stoknya terlihat.
      masterRows.push({
        id: `material-${material.id}-${variant?.id ?? 'master'}`,
        tanggal: tanggal(material.created_at),
        kategori: kategoriMaterial(material.tipe),
        workcode: teks(material.kode_bahan),
        jenis: teks(material.jenis),
        nama: teks(material.nama),
        foto: fotoUrl(material.foto_path),
        variasi: teks(variant?.nama_varian),
        hargaPerUnit: angka(material.harga_terakhir),
        qty: angkaAtauNol(variant?.stok ?? material.stok),
        unit: teks(variant?.satuan ?? material.satuan),
        supplier: '',
        pic: '',
        flowTransaction: '',
        lokasi: teks(material.lokasi),
        proofOfInvoice: null,
        mutasiSs: null,
        financeValidation: '',
        status: '',
        sumber: 'master',
      });
    }
  }

  return [...transaksi, ...masterRows].sort(
    (a, b) => b.tanggal.localeCompare(a.tanggal) || a.nama.localeCompare(b.nama, 'id') || a.id.localeCompare(b.id),
  );
}

// ===== Product =====

function petakanProduct(sumber: SumberMasterData): BarisProduct[] {
  const rows: BarisProduct[] = [];
  const kunci = new Set<string>();

  const tambah = (row: BarisProduct, kunciTambahan: string) => {
    const kunciUtama = `${row.sourceProduction}|${normal(row.kode)}`;
    if (kunci.has(kunciUtama) || kunci.has(kunciTambahan)) return;
    kunci.add(kunciUtama);
    kunci.add(kunciTambahan);
    rows.push(row);
  };

  for (const produk of sumber.register) {
    const sourceProduction = produk.tipe_produksi === 'beli_jadi' ? 'white_label' : 'production';
    const foto = fotoUrl(produk.foto_path);
    if (produk.varian.length === 0) {
      tambah(
        {
          id: `register-${produk.id}`,
          sourceProduction,
          kode: teks(produk.design_code),
          nama: teks(produk.nama),
          foto,
          brand: teks(produk.brand),
          registerDate: tanggal(produk.created_at),
          warna: '',
          size: '',
        },
        `${sourceProduction}|design:${normalDesign(produk.design_code)}|nama:${normal(produk.nama)}`,
      );
      continue;
    }
    for (const varian of produk.varian) {
      tambah(
        {
          id: `register-variant-${varian.id}`,
          sourceProduction,
          kode: teks(varian.sku),
          nama: teks(produk.nama),
          foto,
          brand: teks(produk.brand),
          registerDate: tanggal(produk.created_at),
          warna: teks(varian.warna),
          size: teks(varian.size),
        },
        `${sourceProduction}|design:${normalDesign(produk.design_code)}|${normal(varian.warna)}|${normal(varian.size)}`,
      );
    }
  }

  const tambahKartu = (items: KartuMasterData[], sourceProduction: 'production' | 'white_label') => {
    for (const { kartu } of items) {
      const register = produkRegisterUntukKartu(sumber.register, kartu);
      for (const warna of kartu.detail.warna) {
        for (const ukuran of warna.pcs) {
          const kode = teks(ukuran.kode) || skuVarian(kartu, warna.kode, ukuran.ukuran);
          tambah(
            {
              id: `card-${sourceProduction}-${kartu.id}-${warna.kode}-${ukuran.ukuran}`,
              sourceProduction,
              kode,
              nama: kartu.productName,
              foto: register ? fotoUrl(register.foto_path) : null,
              brand: kartu.brand,
              registerDate: kartu.dateRequest,
              warna: warna.nama,
              size: ukuran.ukuran,
            },
            `${sourceProduction}|design:${normalDesign(kartu.detail.designCode)}|${normal(warna.nama)}|${normal(ukuran.ukuran)}`,
          );
        }
      }
    }
  };

  tambahKartu(sumber.production, 'production');
  tambahKartu(sumber.whitelabel, 'white_label');

  return rows.sort(
    (a, b) =>
      a.nama.localeCompare(b.nama, 'id') ||
      a.sourceProduction.localeCompare(b.sourceProduction) ||
      a.warna.localeCompare(b.warna, 'id') ||
      a.size.localeCompare(b.size, 'id'),
  );
}

// ===== Shipment / White Label / HPP White Label =====

interface KonteksShipment {
  shipmentUntukKartu: Map<string, ShipmentApi>;
  shipmentTanpaKartu: ShipmentApi[];
}

function konteksShipment(sumber: SumberMasterData): KonteksShipment {
  const shipmentPerKode = new Map<string, ShipmentApi[]>();
  for (const shipment of sumber.master.shipments) {
    const kode = teks(shipment.kode_shipment);
    if (!kode) continue;
    shipmentPerKode.set(kode, [...(shipmentPerKode.get(kode) ?? []), shipment]);
  }

  const kartuPerKode = new Map<string, KartuMasterData[]>();
  for (const item of sumber.whitelabel) {
    const kode = teks(item.kartu.tahapAkhir?.kodeShipmentLivou);
    if (!kode) continue;
    kartuPerKode.set(kode, [...(kartuPerKode.get(kode) ?? []), item]);
  }

  const shipmentUntukKartu = new Map<string, ShipmentApi>();
  const kodeTerpakai = new Set<string>();
  for (const [kode, kartu] of kartuPerKode) {
    const shipments = shipmentPerKode.get(kode) ?? [];
    if (shipments.length > 0) kodeTerpakai.add(kode);
    // Pengayaan hanya bila satu kartu dan satu shipment. Kode yang dipakai
    // bersama tidak boleh membuat dua kartu meminjam invoice yang sama.
    if (kartu.length === 1 && shipments.length === 1) {
      shipmentUntukKartu.set(kartu[0].kartu.id, shipments[0]);
    }
  }

  return {
    shipmentUntukKartu,
    shipmentTanpaKartu: sumber.master.shipments.filter(
      (s) => !kodeTerpakai.has(teks(s.kode_shipment)),
    ),
  };
}

function mataUangShipment(shipment?: ShipmentApi): string {
  if (!shipment) return '';
  return gabungUnik(shipment.invoices.map((i) => i.mata_uang));
}

function petakanWhitelabel(
  sumber: SumberMasterData,
  konteks: KonteksShipment,
): BarisWhitelabel[] {
  const berkas = indeksBerkas(sumber.master.files);
  const rows: BarisWhitelabel[] = sumber.whitelabel.map(({ kartu }) => {
    const shipment = konteks.shipmentUntukKartu.get(kartu.id);
    return {
      id: `wl-card-${kartu.id}`,
      codeShipment: teks(kartu.tahapAkhir?.kodeShipmentLivou),
      // Kota-negara belum tersimpan di kartu maupun tabel shipment.
      cityCountry: '',
      currency: mataUangShipment(shipment),
      logisticName: teks(shipment?.freight_forwarder),
      noInvoiceLogistic: teks(shipment?.no_invoice_logistic),
      dateInvoiceLogistic: tanggal(kartu.tahapAkhir?.dateInvoiceLogistic),
      invoiceLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.invoiceLogistic]),
      proofPaymentLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofPaymentLogistic]),
      workcodePdff: kartu.workcode,
    };
  });

  for (const shipment of konteks.shipmentTanpaKartu) {
    rows.push({
      id: `shipment-${shipment.id}`,
      codeShipment: teks(shipment.kode_shipment),
      cityCountry: '',
      currency: mataUangShipment(shipment),
      logisticName: teks(shipment.freight_forwarder),
      noInvoiceLogistic: teks(shipment.no_invoice_logistic),
      dateInvoiceLogistic: '',
      invoiceLogistic: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      proofPaymentLogistic: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      workcodePdff: '',
    });
  }

  return rows.sort(
    (a, b) =>
      b.dateInvoiceLogistic.localeCompare(a.dateInvoiceLogistic) ||
      a.codeShipment.localeCompare(b.codeShipment) ||
      a.workcodePdff.localeCompare(b.workcodePdff),
  );
}

function invoiceUntukKartu(
  shipment: ShipmentApi | undefined,
  kartu: KartuPdff,
): InvoiceShipmentApi | undefined {
  if (!shipment) return undefined;
  const cocok = shipment.invoices.filter(
    (invoice) =>
      (teks(invoice.design_code) !== '' &&
        normalDesign(invoice.design_code) === normalDesign(kartu.detail.designCode)) ||
      normal(invoice.nama_product) === normal(kartu.productName),
  );
  if (cocok.length === 1) return cocok[0];
  if (cocok.length > 1) return undefined;
  return shipment.invoices.length === 1 ? shipment.invoices[0] : undefined;
}

function hitungHppWhiteLabel(
  actualProduct: number | null,
  actualLogistic: number | null,
  totalPcsShipment: number | null,
): number | null {
  if (actualProduct === null || actualLogistic === null || !totalPcsShipment || totalPcsShipment <= 0) {
    return null;
  }
  return actualProduct / totalPcsShipment + actualLogistic / totalPcsShipment;
}

interface HasilHppWhiteLabelKartu {
  hpp: number | null;
  alasan: string[];
  detail: DetailHpp | null;
}

function petakanHpp(
  sumber: SumberMasterData,
  konteks: KonteksShipment,
): { rows: BarisHpp[]; perKartu: Map<string, HasilHppWhiteLabelKartu> } {
  const berkas = indeksBerkas(sumber.master.files);
  const rows: BarisHpp[] = [];
  const perKartu = new Map<string, HasilHppWhiteLabelKartu>();

  for (const { kartu } of sumber.whitelabel) {
    const shipment = konteks.shipmentUntukKartu.get(kartu.id);
    const invoice = invoiceUntukKartu(shipment, kartu);
    const pcsKartu = totalPcs(kartu);
    const totalPcsShipment = pcsKartu > 0 ? pcsKartu : angkaPositif(shipment?.total_pcs);
    const pricePerKg = angkaPositif(shipment?.harga_per_kg);
    const totalKg = angkaPositif(shipment?.total_kg);
    const logisticDariShipment =
      pricePerKg !== null && totalKg !== null ? pricePerKg * totalKg : null;
    const actualLogistic = angka(kartu.tahapAkhir?.totalPaymentLogistic) ?? logisticDariShipment;
    const actualProduct = angka(kartu.tahapAkhir?.totalPaymentProduct);
    const kursUnik = unikTeks((shipment?.invoices ?? []).map((i) => String(i.kurs ?? '')));
    const kurs = angka(invoice?.kurs) ?? (kursUnik.length === 1 ? angka(kursUnik[0]) : null);
    const totalPrice =
      invoice !== undefined
        ? angkaAtauNol(invoice.qty) * angkaAtauNol(invoice.harga_per_pcs)
        : shipment && shipment.invoices.length > 0
          ? shipment.invoices.reduce(
              (total, item) => total + angkaAtauNol(item.qty) * angkaAtauNol(item.harga_per_pcs),
              0,
            )
          : actualProduct !== null && kurs !== null && kurs !== 0
            ? actualProduct / kurs
            : null;

    const alasan: string[] = [];
    if (pcsKartu <= 0) alasan.push('Pcs kartu kosong (0) — HPP White Label tidak bisa dibagi.');
    if (actualProduct === null)
      alasan.push('Total payment product belum diisi di Invoice Product.');
    if (actualLogistic === null)
      alasan.push('Total payment logistic belum diisi di Invoice Logistic.');
    const hppKartu =
      alasan.length === 0
        ? hitungHppWhiteLabel(actualProduct, actualLogistic, pcsKartu)
        : null;
    perKartu.set(kartu.id, {
      hpp: hppKartu,
      alasan,
      detail: {
        baris: [
          {
            komponen: 'Pembelian produk',
            keterangan: 'Total payment product (actual IDR)',
            kebutuhan: null,
            satuan: '',
            harga: null,
            biaya: actualProduct,
          },
          {
            komponen: 'Ongkos kirim',
            keterangan:
              angka(kartu.tahapAkhir?.totalPaymentLogistic) !== null
                ? 'Total payment logistic (actual IDR)'
                : 'Dari shipment lama (harga/kg × total kg)',
            kebutuhan: null,
            satuan: '',
            harga: null,
            biaya: actualLogistic,
          },
        ],
        totalBiaya:
          actualProduct !== null && actualLogistic !== null
            ? actualProduct + actualLogistic
            : null,
        pcs: pcsKartu,
      },
    });

    rows.push({
      id: `wl-card-${kartu.id}`,
      codeShipment: teks(kartu.tahapAkhir?.kodeShipmentLivou),
      currency: mataUangShipment(shipment),
      pricePerKg,
      totalKg,
      totalPaymentLogistic: actualLogistic,
      actualIdrPaidLogistic: actualLogistic,
      proofNotaLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.invoiceLogistic]),
      proofPaymentLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofPaymentLogistic]),
      namaSupplier: kartu.namaVendor || teks(invoice?.nama_supplier),
      totalPcs: totalPcsShipment,
      totalPrice,
      actualIdrPaidProduct: actualProduct,
      skuSupplier: teks(invoice?.sku_supplier),
      proofNotaProduct: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.invoiceProduct]),
      proofPaymentProduct: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofPaymentProduct]),
      workcodePdff: kartu.workcode,
      namaProduct: kartu.productName,
      pcs: pcsKartu > 0 ? pcsKartu : angkaPositif(invoice?.qty),
      pricePerPcs:
        angka(invoice?.harga_per_pcs) ??
        (totalPrice !== null && pcsKartu > 0 ? totalPrice / pcsKartu : null),
      kurs,
      gramPerPcs: angkaPositif(invoice?.gram_per_pcs),
      hpp: hppKartu,
      hppAlasan: alasan,
    });
  }

  for (const shipment of konteks.shipmentTanpaKartu) {
    const pricePerKg = angkaPositif(shipment.harga_per_kg);
    const totalKg = angkaPositif(shipment.total_kg);
    const actualLogistic =
      pricePerKg !== null && totalKg !== null ? pricePerKg * totalKg : null;
    const totalPcsShipment = angkaPositif(shipment.total_pcs);
    const actualProduct =
      shipment.invoices.length > 0 &&
      shipment.invoices.every((invoice) => angka(invoice.subtotal_idr) !== null)
        ? shipment.invoices.reduce((total, invoice) => total + angkaAtauNol(invoice.subtotal_idr), 0)
        : null;
    const kursUnik = unikTeks(shipment.invoices.map((i) => String(i.kurs ?? '')));
    const invoiceTunggal = shipment.invoices.length === 1 ? shipment.invoices[0] : undefined;

    const alasanShipment: string[] = [];
    if (!totalPcsShipment) alasanShipment.push('Total pcs shipment kosong (0) — HPP tidak bisa dibagi.');
    if (actualProduct === null) alasanShipment.push('Total payment product shipment belum tercatat.');
    if (actualLogistic === null) alasanShipment.push('Total payment logistic shipment belum tercatat.');
    rows.push({
      id: `shipment-${shipment.id}`,
      codeShipment: teks(shipment.kode_shipment),
      currency: mataUangShipment(shipment),
      pricePerKg,
      totalKg,
      totalPaymentLogistic: actualLogistic,
      actualIdrPaidLogistic: actualLogistic,
      proofNotaLogistic: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      proofPaymentLogistic: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      namaSupplier: gabungUnik(shipment.invoices.map((i) => i.nama_supplier)),
      totalPcs: totalPcsShipment,
      totalPrice:
        shipment.invoices.length > 0
          ? shipment.invoices.reduce(
              (total, invoice) => total + angkaAtauNol(invoice.qty) * angkaAtauNol(invoice.harga_per_pcs),
              0,
            )
          : null,
      actualIdrPaidProduct: actualProduct,
      skuSupplier: gabungUnik(shipment.invoices.map((i) => i.sku_supplier)),
      proofNotaProduct: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      proofPaymentProduct: null, // shipment lama tanpa kartu: kode shipment bukan owner berkas
      workcodePdff: '',
      namaProduct: gabungUnik(shipment.invoices.map((i) => i.nama_product)),
      pcs: totalPcsShipment,
      pricePerPcs: angka(invoiceTunggal?.harga_per_pcs),
      kurs: kursUnik.length === 1 ? angka(kursUnik[0]) : null,
      gramPerPcs: angkaPositif(invoiceTunggal?.gram_per_pcs),
      hpp:
        alasanShipment.length === 0
          ? hitungHppWhiteLabel(actualProduct, actualLogistic, totalPcsShipment)
          : null,
      hppAlasan: alasanShipment,
    });
  }

  rows.sort(
    (a, b) =>
      a.namaProduct.localeCompare(b.namaProduct, 'id') ||
      a.codeShipment.localeCompare(b.codeShipment) ||
      a.id.localeCompare(b.id),
  );
  return { rows, perKartu };
}

// ===== BOM + HPP Production =====
//
// HPP Production hanya terhitung bila SEMUA gerbangnya lolos, dan setiap
// gerbang yang gagal menyebut dirinya di `hppAlasan`:
//   produk terdaftar di Register (tidak ambigu) → BOM 14 jenis diputuskan
//   per warna/ukuran kartu → material terhubung ke master → satuan sebanding
//   → lapisan FIFO cukup (butuh vs tersedia) → CMT terisi → pcs > 0.
// Benang wajib diputuskan di BOM tetapi biayanya tidak masuk HPP (ketentuan
// pemilik), jadi FIFO benang yang kurang tidak menahan angka HPP.
//
// Alokasi FIFO TRANSAKSIONAL per kartu: kartu yang tertahan (BOM/CMT/pcs/
// material/satuan/FIFO) tidak mengonsumsi lapisan untuk kartu berikutnya —
// simulasinya dibuang, hanya kartu terhitung yang meng-commit lapisan.
// Lapisan berharga 0/kosong berarti harga FIFO belum tercatat, bukan bahan
// gratis: kartu tertahan dengan alasan itu, dan lapisan sesudahnya tidak
// boleh dilompati begitu saja (itu melanggar urutan FIFO).

interface LapisanFifo {
  qty: number;
  /** Null = harga lapisan belum tercatat (0/kosong di database). */
  harga: number | null;
}

interface HasilFifo {
  harga: number | null;
  biaya: number | null;
  tersedia: number;
  /** Lapisan yang dibutuhkan ada qty-nya, tetapi harganya belum tercatat. */
  hargaBelumAda: boolean;
}

function alokasiFifo(
  lapisan: Map<number, LapisanFifo[]>,
  materialId: number | null,
  usage: number,
): HasilFifo {
  if (materialId === null || usage <= 0) {
    return { harga: null, biaya: null, tersedia: 0, hargaBelumAda: false };
  }
  const layers = lapisan.get(materialId) ?? [];
  const tersedia = layers.reduce((total, layer) => total + layer.qty, 0);
  // Cek cukup + berharga DULU sebelum mengonsumsi apa pun: item yang gagal
  // tidak boleh menghabiskan lapisan, dan lapisan tanpa harga tidak boleh
  // dilompati ke lapisan berharga yang lebih muda.
  if (tersedia + 1e-9 < usage) {
    return { harga: null, biaya: null, tersedia, hargaBelumAda: false };
  }
  let sisaCek = usage;
  for (const layer of layers) {
    if (sisaCek <= 0) break;
    if (layer.qty <= 0) continue;
    if (layer.harga === null || layer.harga <= 0) {
      return { harga: null, biaya: null, tersedia, hargaBelumAda: true };
    }
    sisaCek -= Math.min(layer.qty, sisaCek);
  }
  let sisa = usage;
  let biaya = 0;
  for (const layer of layers) {
    if (sisa <= 0) break;
    const dipakai = Math.min(layer.qty, sisa);
    if (dipakai <= 0) continue;
    layer.qty -= dipakai;
    sisa -= dipakai;
    biaya += dipakai * (layer.harga as number);
  }
  return { harga: biaya / usage, biaya, tersedia, hargaBelumAda: false };
}

interface BahanBom {
  materialId: number | null;
  kategori: string;
  kodeMaterial: string;
  jenisMaterial: string;
  namaMaterial: string;
  variasiMaterial: string;
  qtyPerUnit: number;
  unit: string;
  scope: string;
  appliesTo: string;
  jumlahVarian: number;
  usage: number;
  /** Masalah penghubung/satuan baris ini, sebelum FIFO dinilai. */
  masalah: string[];
}

function scopeDariVarian(
  kartu: KartuPdff,
  varian: { warna: string; kode: string; ukuran: string; qty: number }[],
): { scope: string; appliesTo: string } {
  const semua = barisVarian(kartu);
  if (varian.length === semua.length) return { scope: 'all', appliesTo: 'All Variants' };
  const warna = unikTeks(varian.map((v) => v.warna));
  const ukuran = unikTeks(varian.map((v) => v.ukuran));
  if (warna.length === 1) return { scope: 'by_color', appliesTo: warna[0] };
  if (ukuran.length === 1) return { scope: 'selected', appliesTo: ukuran[0] };
  return { scope: 'selected', appliesTo: [...warna, ...ukuran].join(', ') };
}

const fmtAngka = (n: number): string =>
  n.toLocaleString('id-ID', { maximumFractionDigits: 2 });

function bahanDariRegister(
  kartu: KartuPdff,
  produk: ProdukApi,
  materialPerId: Map<number, MaterialMasterApi>,
): BahanBom[] {
  const varianKartu = barisVarian(kartu);
  const grup = new Map<
    string,
    {
      materialId: number;
      qty: number;
      jenis: string;
      tipe: string;
      nama: string;
      satuan: string;
      varian: typeof varianKartu;
    }
  >();

  for (const bom of produk.bom ?? []) {
    if (bom.no_need || bom.raw_material_id === null || angkaAtauNol(bom.qty_per_pcs) <= 0) continue;
    const cocok = varianKartu.filter(
      (v) =>
        v.ukuran === bom.size &&
        ((bom.warna_kode && v.kode === bom.warna_kode) || normal(v.warna) === normal(bom.warna)),
    );
    if (cocok.length === 0) continue;
    const qty = angkaAtauNol(bom.qty_per_pcs);
    const kunci = [
      bom.raw_material_id,
      qty,
      teks(bom.jenis),
      teks(bom.tipe),
      teks(bom.nama),
      teks(bom.satuan),
    ].join('|');
    const existing = grup.get(kunci);
    if (existing) {
      for (const varian of cocok) {
        if (!existing.varian.some((v) => v.kunci === varian.kunci)) existing.varian.push(varian);
      }
    } else {
      grup.set(kunci, {
        materialId: bom.raw_material_id,
        qty,
        jenis: teks(bom.jenis),
        tipe: teks(bom.tipe),
        nama: teks(bom.nama),
        satuan: teks(bom.satuan),
        varian: [...cocok],
      });
    }
  }

  return [...grup.values()].map((item) => {
    const material = materialPerId.get(item.materialId);
    const scope = scopeDariVarian(kartu, item.varian);
    const nama = teks(material?.nama) || item.nama || `Material #${item.materialId}`;
    const masalah: string[] = [];
    if (!material) {
      masalah.push(
        `Material BOM "${nama}" (id ${item.materialId}) tidak ditemukan di master — belum terhubung.`,
      );
    } else if (item.satuan && normal(material.satuan) !== normal(item.satuan)) {
      masalah.push(
        `Satuan BOM "${nama}" (${item.satuan}) tidak sebanding dengan satuan master (${material.satuan}).`,
      );
    }
    return {
      materialId: masalah.length === 0 ? item.materialId : null,
      kategori: kategoriMaterial(material?.tipe ?? item.tipe),
      kodeMaterial: teks(material?.kode_bahan),
      jenisMaterial: teks(material?.jenis) || item.jenis,
      namaMaterial: nama,
      variasiMaterial: '',
      qtyPerUnit: item.qty,
      unit: item.satuan || teks(material?.satuan),
      scope: scope.scope,
      appliesTo: scope.appliesTo,
      jumlahVarian: item.varian.length,
      usage: item.varian.reduce((total, varian) => total + item.qty * varian.qty, 0),
      masalah,
    };
  });
}

function materialDariNama(
  materials: MaterialMasterApi[],
  nama: string,
): { material?: MaterialMasterApi; ambigu: boolean } {
  const cocok = materials.filter((material) => normal(material.nama) === normal(nama));
  if (cocok.length === 1) return { material: cocok[0], ambigu: false };
  return { ambigu: cocok.length > 1 };
}

function bahanDariSnapshot(
  kartu: KartuPdff,
  materials: MaterialMasterApi[],
): BahanBom[] {
  const rows: BahanBom[] = [];
  const semuaVarian = barisVarian(kartu);
  const masalahSnapshot = (
    nama: string,
    satuan: string,
    jenisLabel: string,
  ): { materialId: number | null; material?: MaterialMasterApi; masalah: string[] } => {
    const { material, ambigu } = materialDariNama(materials, nama);
    if (ambigu) {
      return {
        materialId: null,
        masalah: [
          `${jenisLabel} "${nama}" cocok ke lebih dari satu material master — ambigu, belum terhubung.`,
        ],
      };
    }
    if (!material) {
      return {
        materialId: null,
        masalah: [`${jenisLabel} "${nama}" belum terhubung ke material master/FIFO.`],
      };
    }
    if (satuan && normal(material.satuan) !== normal(satuan)) {
      return {
        materialId: null,
        material,
        masalah: [
          `Satuan ${jenisLabel.toLowerCase()} "${nama}" (${satuan}) tidak sebanding dengan satuan master (${material.satuan}).`,
        ],
      };
    }
    return { materialId: material.id, material, masalah: [] };
  };

  for (const kain of kartu.detail.kain) {
    const perQty = new Map<number, typeof semuaVarian>();
    for (const warna of kartu.detail.warna) {
      const spec = kain.perWarna[warna.kode];
      if (!spec || spec.perPcs <= 0) continue;
      const varian = semuaVarian.filter((v) => v.kode === warna.kode);
      perQty.set(spec.perPcs, [...(perQty.get(spec.perPcs) ?? []), ...varian]);
    }
    for (const [qty, varian] of perQty) {
      const hubung = masalahSnapshot(kain.nama, kain.satuan, 'Kain');
      const scope = scopeDariVarian(kartu, varian);
      rows.push({
        materialId: hubung.materialId,
        kategori: kategoriMaterial(hubung.material?.tipe ?? 'kain'),
        kodeMaterial: teks(hubung.material?.kode_bahan),
        jenisMaterial: teks(hubung.material?.jenis),
        namaMaterial: kain.nama,
        variasiMaterial: '',
        qtyPerUnit: qty,
        unit: kain.satuan || teks(hubung.material?.satuan),
        scope: scope.scope,
        appliesTo: scope.appliesTo,
        jumlahVarian: varian.length,
        usage: varian.reduce((total, item) => total + qty * item.qty, 0),
        masalah: hubung.masalah,
      });
    }
  }

  for (const aksesori of kartu.detail.aksesori) {
    if (!teks(aksesori.nama) || normal(aksesori.nama) === 'no need' || aksesori.perPcs <= 0) continue;
    const hubung = masalahSnapshot(aksesori.nama, aksesori.satuan, 'Aksesori');
    const berlaku = teks(aksesori.berlaku);
    const warnaCocok = semuaVarian.filter(
      (v) => normal(v.warna) === normal(berlaku) || normal(v.kode) === normal(berlaku),
    );
    const ukuranCocok = semuaVarian.filter((v) => normal(v.ukuran) === normal(berlaku));
    const varian =
      warnaCocok.length > 0 ? warnaCocok : ukuranCocok.length > 0 ? ukuranCocok : semuaVarian;
    const scope =
      varian.length === semuaVarian.length
        ? { scope: 'all', appliesTo: 'All Variants' }
        : scopeDariVarian(kartu, varian);
    rows.push({
      materialId: hubung.materialId,
      kategori: kategoriMaterial(hubung.material?.tipe ?? 'aksesoris'),
      kodeMaterial: teks(hubung.material?.kode_bahan),
      jenisMaterial: teks(hubung.material?.jenis) || teks(aksesori.jenis),
      namaMaterial: aksesori.nama,
      variasiMaterial: teks(aksesori.varian) === '—' ? '' : teks(aksesori.varian),
      qtyPerUnit: aksesori.perPcs,
      unit: aksesori.satuan || teks(hubung.material?.satuan),
      scope: scope.scope,
      appliesTo: scope.appliesTo,
      jumlahVarian: varian.length,
      usage: varian.reduce((total, item) => total + aksesori.perPcs * item.qty, 0),
      masalah: hubung.masalah,
    });
  }

  return rows;
}

/**
 * Alasan BOM Register belum lengkap, per warna kartu: jenis dari 14 jenis
 * wajib yang belum diputuskan (tidak ada barisnya, atau barisnya tanpa
 * material dan bukan no-need), qty kosong, dan varian kartu yang belum ada
 * di Register sama sekali.
 */
function alasanBomRegister(kartu: KartuPdff, produk: ProdukApi): string[] {
  const alasan: string[] = [];
  const bom = produk.bom ?? [];
  const perWarna = new Map<string, Map<string, string[]>>();

  for (const varian of barisVarian(kartu)) {
    const adaDiRegister = produk.varian.some(
      (v) =>
        v.size === varian.ukuran &&
        ((v.warna_kode && v.warna_kode === varian.kode) || normal(v.warna) === normal(varian.warna)),
    );
    if (!adaDiRegister) {
      alasan.push(
        `Warna ${varian.warna} ukuran ${varian.ukuran} belum ada di Register produk ini.`,
      );
      continue;
    }
    const keputusan = bom.filter(
      (b) =>
        b.size === varian.ukuran &&
        ((b.warna_kode && b.warna_kode === varian.kode) || normal(b.warna) === normal(varian.warna)),
    );
    for (const jenis of JENIS_BOM_WAJIB) {
      const baris = keputusan.filter((b) => normal(b.jenis) === jenis);
      const diputuskan = baris.some(
        (b) => b.no_need || (b.raw_material_id !== null && angkaAtauNol(b.qty_per_pcs) > 0),
      );
      if (diputuskan) continue;
      const adaMaterialQtyKosong = baris.some(
        (b) => !b.no_need && b.raw_material_id !== null && angkaAtauNol(b.qty_per_pcs) <= 0,
      );
      const adaTanpaMaterial = baris.some((b) => !b.no_need && b.raw_material_id === null);
      const label = adaMaterialQtyKosong
        ? `${jenis} (qty kosong)`
        : adaTanpaMaterial
          ? `${jenis} (belum terhubung ke material)`
          : jenis;
      const warnaMap = perWarna.get(varian.warna) ?? new Map<string, string[]>();
      warnaMap.set(label, [...(warnaMap.get(label) ?? []), varian.ukuran]);
      perWarna.set(varian.warna, warnaMap);
    }
  }

  for (const [warna, jenisMap] of perWarna) {
    const rincian = [...jenisMap.entries()]
      .map(([jenis, ukuran]) => `${jenis} (${unikTeks(ukuran).join(', ')})`)
      .join(', ');
    alasan.push(`BOM warna ${warna} belum lengkap: ${rincian} belum diputuskan.`);
  }
  return alasan;
}

interface HasilHppProductionKartu {
  hpp: number | null;
  alasan: string[];
  detail: DetailHpp | null;
}

function petakanBomDanHppProduction(sumber: SumberMasterData): {
  rows: BarisBom[];
  perKartu: Map<string, HasilHppProductionKartu>;
} {
  const materialPerId = new Map(sumber.master.materials.map((m) => [m.id, m]));
  const lapisan = new Map<number, LapisanFifo[]>();
  for (const batch of [...sumber.master.batches].sort(
    (a, b) => tanggal(a.tgl_masuk).localeCompare(tanggal(b.tgl_masuk)) || a.id - b.id,
  )) {
    const qty = angkaAtauNol(batch.qty_sisa);
    const hargaMentah = angka(batch.harga_satuan);
    if (qty <= 0) continue;
    // Harga 0/kosong tetap lapisan (qty-nya nyata), tetapi belum berharga.
    const harga = hargaMentah !== null && hargaMentah > 0 ? hargaMentah : null;
    lapisan.set(batch.raw_material_id, [
      ...(lapisan.get(batch.raw_material_id) ?? []),
      { qty, harga },
    ]);
  }

  const kartuUrut = [...sumber.production].sort(
    (a, b) =>
      a.kartu.dateRequest.localeCompare(b.kartu.dateRequest) ||
      a.kartu.workcode.localeCompare(b.kartu.workcode) ||
      a.kartu.id.localeCompare(b.kartu.id),
  );
  const rows: BarisBom[] = [];
  const perKartu = new Map<string, HasilHppProductionKartu>();

  for (const { kartu } of kartuUrut) {
    const produk = produkRegisterUntukKartu(sumber.register, kartu);
    const bahan = produk
      ? bahanDariRegister(kartu, produk, materialPerId)
      : bahanDariSnapshot(kartu, sumber.master.materials);
    const pcsKartu = totalPcs(kartu);
    const alasan: string[] = [];
    const barisAwal = rows.length;

    if (pcsKartu <= 0) alasan.push('Pcs kartu kosong (0) — HPP tidak bisa dibagi.');
    if (!produk) {
      const design = teks(kartu.detail.designCode);
      const cocokDesign = sumber.register.filter(
        (p) => design !== '' && normalDesign(p.design_code) === normalDesign(design),
      );
      if (cocokDesign.length > 1) {
        alasan.push(
          `Ada lebih dari satu produk Register untuk design code ${design} — ambigu, HPP dikosongkan.`,
        );
      } else {
        alasan.push(
          `Produk belum terdaftar di Register (design code ${design || 'kosong'}) — resep BOM resmi belum ada.`,
        );
      }
      if (bahan.length === 0) {
        alasan.push('Snapshot kartu belum punya bahan/BOM yang bisa dihargai.');
      }
    } else {
      alasan.push(...alasanBomRegister(kartu, produk));
    }

    let totalBiaya = 0;
    const detailBaris: BarisDetailHpp[] = [];
    // Simulasi lapisan kartu ini: hanya di-commit ke `lapisan` bersama
    // bila kartu terhitung. Kartu tertahan tidak mengonsumsi apa pun.
    const lapisanSimulasi = new Map(
      [...lapisan.entries()].map(([id, layers]) => [
        id,
        layers.map((layer) => ({ ...layer })),
      ]),
    );

    bahan.forEach((item, index) => {
      const fifo = alokasiFifo(lapisanSimulasi, item.materialId, item.usage);
      const benang = normal(item.jenisMaterial).startsWith('benang');
      const masalah = [...item.masalah];
      if (item.materialId !== null && fifo.biaya === null && item.usage > 0 && !benang) {
        masalah.push(
          fifo.hargaBelumAda
            ? `Harga FIFO "${item.namaMaterial}" belum ada: lapisan tertua yang dibutuhkan harganya 0/kosong (butuh ${fmtAngka(item.usage)} ${item.unit}, tersedia ${fmtAngka(fifo.tersedia)} ${item.unit}).`
            : `FIFO "${item.namaMaterial}" kurang: butuh ${fmtAngka(item.usage)} ${item.unit}, tersedia ${fmtAngka(fifo.tersedia)} ${item.unit}.`,
        );
      }
      const totalCost = benang ? null : item.usage <= 0 ? 0 : fifo.biaya;
      if (!benang) {
        if (totalCost === null) alasan.push(...masalah);
        else totalBiaya += totalCost;
      }
      detailBaris.push({
        komponen: item.namaMaterial,
        keterangan: `${item.jenisMaterial || item.kategori} · ${item.appliesTo}${benang ? ' · benang tidak dihitung di HPP' : ''}`,
        kebutuhan: item.usage,
        satuan: item.unit,
        harga: fifo.harga,
        biaya: totalCost,
      });
      rows.push({
        id: `bom-${kartu.id}-${index}-${item.materialId ?? normal(item.namaMaterial)}`,
        workcodePdff: kartu.workcode,
        namaProduct: kartu.productName,
        kategori: item.kategori,
        kodeMaterial: item.kodeMaterial,
        jenisMaterial: item.jenisMaterial,
        namaMaterial: item.namaMaterial,
        variasiMaterial: item.variasiMaterial,
        qtyPerUnit: item.qtyPerUnit,
        unit: item.unit,
        scope: item.scope,
        appliesTo: item.appliesTo,
        jumlahVarian: item.jumlahVarian,
        jumlahPcs: pcsKartu,
        fifoPricePerUnit: fifo.harga,
        totalUsage: item.usage,
        totalCost,
        hppAlasan: masalah,
        fifoTersedia: item.materialId === null ? null : fifo.tersedia,
      });
    });

    const cmt = angka(kartu.detail.ongkosJahit?.perPcs);
    if (cmt !== null && cmt > 0) {
      totalBiaya += cmt * pcsKartu;
      detailBaris.push({
        komponen: 'Ongkos Jahit',
        keterangan: `CMT ${fmtAngka(cmt)}/pcs × ${fmtAngka(pcsKartu)} pcs`,
        kebutuhan: pcsKartu,
        satuan: 'pcs',
        harga: cmt,
        biaya: cmt * pcsKartu,
      });
      rows.push({
        id: `bom-${kartu.id}-cmt`,
        workcodePdff: kartu.workcode,
        namaProduct: kartu.productName,
        kategori: 'cmt_cost',
        kodeMaterial: '',
        jenisMaterial: 'real',
        namaMaterial: 'Ongkos Jahit',
        variasiMaterial: '',
        qtyPerUnit: 1,
        unit: 'pcs',
        scope: 'all',
        appliesTo: 'All Variants',
        jumlahVarian: barisVarian(kartu).length,
        jumlahPcs: pcsKartu,
        fifoPricePerUnit: cmt,
        totalUsage: pcsKartu,
        totalCost: cmt * pcsKartu,
        hppAlasan: [],
        fifoTersedia: null,
      });
    } else {
      alasan.push('Ongkos jahit (CMT) belum diisi — kartu macet di HPP & Price.');
    }

    const alasanUnik = unikTeks(alasan);
    if (alasanUnik.length === 0) {
      // Kartu terhitung: konsumsi lapisan simulasi menjadi nyata untuk
      // kartu berikutnya. Kartu tertahan membuang simulasinya.
      for (const [id, layers] of lapisanSimulasi) lapisan.set(id, layers);
    }
    // Baris BOM membawa alasan kartu penuh supaya tabel BOM+HPP bisa menjawab
    // "kenapa HPP kartu ini kosong" tanpa membuka tabel lain.
    for (const row of rows.slice(barisAwal)) {
      row.hppAlasan = unikTeks([...row.hppAlasan, ...alasanUnik]);
    }
    const hpp = alasanUnik.length === 0 && pcsKartu > 0 ? totalBiaya / pcsKartu : null;
    perKartu.set(kartu.id, {
      hpp,
      alasan: alasanUnik,
      detail: {
        baris: detailBaris,
        totalBiaya: hpp === null ? null : totalBiaya,
        pcs: pcsKartu,
      },
    });
  }

  return { rows, perKartu };
}


// ===== Barang Datang + Production Fulfillment =====

function kedatanganFinal(simpanan: SimpananKartu): Kedatangan[] {
  return [...simpanan.kedatangan]
    .filter((item) => item.status === 'final')
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.urut - b.urut);
}

function totalDatang(kedatangan: Kedatangan): number {
  return Object.values(kedatangan.datang).reduce(
    (total, qty) => total + Math.max(0, angkaAtauNol(qty)),
    0,
  );
}

function petakanBarangDatang(sumber: SumberMasterData): BarisBarangDatang[] {
  const berkas = indeksBerkas(sumber.master.files);
  const rows: BarisBarangDatang[] = [];

  const tambah = (
    items: KartuMasterData[],
    sourceProduction: 'production' | 'white_label',
  ) => {
    for (const { kartu, simpanan } of items) {
      const varian = barisVarian(kartu);
      const kumulatif = new Map<string, number>();
      const final = kedatanganFinal(simpanan);
      for (const kedatangan of final) {
        const varianDatang = varian
          .map((item) => ({ item, qty: Math.max(0, angkaAtauNol(kedatangan.datang[item.kunci])) }))
          .filter((item) => item.qty > 0);
        const total = totalDatang(kedatangan);

        for (const { item, qty } of varianDatang) {
          const sebelum = kumulatif.get(item.kunci) ?? 0;
          const sesudah = sebelum + qty;
          kumulatif.set(item.kunci, sesudah);

          let kondisi = '';
          if (sourceProduction === 'white_label') {
            const suratQty = angka(kedatangan.suratJalanQty);
            if (suratQty !== null) kondisi = total === suratQty ? 'Sesuai' : 'Tidak Sesuai';
          } else {
            const cutting = angka(simpanan.cuttingPcs[item.kunci]);
            if (cutting !== null && cutting > 0) {
              if (sesudah === cutting) kondisi = 'Sesuai';
              else if (sesudah > cutting) kondisi = 'Tidak Sesuai';
              else if (kartu.stage !== 'receive' || teks(kartu.tahapAkhir?.solution)) {
                kondisi = 'Tidak Sesuai';
              }
            }
          }

          rows.push({
            id: `datang-${sourceProduction}-${kartu.id}-${kedatangan.urut}-${item.kunci}`,
            workcodePdff: kartu.workcode,
            namaProduct: kartu.productName,
            warnaProduct: item.warna,
            sizeProduct: item.ukuran,
            brand: kartu.brand,
            sourceProduction,
            kategoriVendor: kategoriVendorSlug(sourceProduction, kartu.kategoriVendor),
            supplier: kartu.namaVendor,
            tanggalTerima: tanggal(kedatangan.tanggal),
            buktiTerima: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.buktiTerima], {
              kedatanganId: [kedatangan.id, kedatangan.urut],
              bolehTanpaKedatangan: final.length === 1,
            }),
            suratJalan: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.suratJalan], {
              kedatanganId: [kedatangan.id, kedatangan.urut],
              bolehTanpaKedatangan: final.length === 1,
            }),
            // suratJalanQty adalah total satu kedatangan. Hanya aman
            // ditampilkan pada grain varian bila kedatangan itu satu varian.
            suratJalanQty:
              varianDatang.length === 1 ? angka(kedatangan.suratJalanQty) : null,
            realTerimaQty: qty,
            kondisiTerakhir: kondisi,
            registerStockToPdff: berkas.cari(
              'fulfillment',
              kartu.id,
              [...ALIAS_BUKTI.registerStockToPdff],
            ),
            uploadPos: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.uploadPos]),
          });
        }
      }
    }
  };

  tambah(sumber.production, 'production');
  tambah(sumber.whitelabel, 'white_label');
  return rows.sort(
    (a, b) =>
      b.tanggalTerima.localeCompare(a.tanggalTerima) ||
      a.workcodePdff.localeCompare(b.workcodePdff) ||
      a.warnaProduct.localeCompare(b.warnaProduct, 'id') ||
      a.sizeProduct.localeCompare(b.sizeProduct, 'id'),
  );
}

function petakanProductionFulfillment(
  sumber: SumberMasterData,
  hppProduction: Map<string, HasilHppProductionKartu>,
  hppWhiteLabel: Map<string, HasilHppWhiteLabelKartu>,
): BarisPdff[] {
  const berkas = indeksBerkas(sumber.master.files);
  const rows: BarisPdff[] = [];

  const tambah = (
    items: KartuMasterData[],
    sourceProduction: 'production' | 'white_label',
  ) => {
    for (const { kartu, simpanan } of items) {
      const final = kedatanganFinal(simpanan);
      const totalRealPcs = final.reduce((total, item) => total + totalDatang(item), 0);
      const cuttingValues = Object.values(simpanan.cuttingPcs)
        .map((qty) => angka(qty))
        .filter((qty): qty is number => qty !== null);
      const cuttingTotalPcs =
        cuttingValues.length > 0 ? cuttingValues.reduce((total, qty) => total + qty, 0) : null;

      let kesesuaian = '';
      if (sourceProduction === 'production') {
        if (cuttingTotalPcs !== null && cuttingTotalPcs > 0 && final.length > 0) {
          if (totalRealPcs === cuttingTotalPcs) kesesuaian = 'Sesuai';
          else if (
            totalRealPcs > cuttingTotalPcs ||
            kartu.stage !== 'receive' ||
            teks(kartu.tahapAkhir?.solution)
          ) {
            kesesuaian = 'Tidak Sesuai';
          }
        }
      } else if (
        final.length > 0 &&
        final.every((item) => angka(item.suratJalanQty) !== null)
      ) {
        const suratTotal = final.reduce(
          (total, item) => total + angkaAtauNol(item.suratJalanQty),
          0,
        );
        if (totalRealPcs === suratTotal) kesesuaian = 'Sesuai';
        else if (
          totalRealPcs > suratTotal ||
          kartu.stage !== 'receive' ||
          teks(kartu.tahapAkhir?.solution)
        ) {
          kesesuaian = 'Tidak Sesuai';
        }
      }

      const register = produkRegisterUntukKartu(sumber.register, kartu);
      const hasilHpp =
        sourceProduction === 'production'
          ? hppProduction.get(kartu.id)
          : hppWhiteLabel.get(kartu.id);
      const hpp = hasilHpp?.hpp ?? null;

      rows.push({
        id: kartu.id,
        workcodePdff: kartu.workcode,
        productName: kartu.productName,
        fotoProduct: register ? fotoUrl(register.foto_path) : null,
        batch: kartu.batch,
        dateRequest: kartu.dateRequest,
        brand: kartu.brand,
        sourceProduction,
        kategoriVendor: kategoriVendorSlug(sourceProduction, kartu.kategoriVendor),
        namaVendor: kartu.namaVendor,
        skuDesign: kartu.detail.designCode,
        pic: kartu.pic,
        proofRegisterPlanPdff: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofRegisterPlanPdff]),
        suratJalan: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.suratJalan]),
        buktiCuttingVendor: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.buktiCuttingVendor]),
        cuttingTotalPcs,
        registerCuttingPdff: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.registerCuttingPdff]),
        kodeShipmentLivou: teks(kartu.tahapAkhir?.kodeShipmentLivou),
        dateInvoiceLogistic: tanggal(kartu.tahapAkhir?.dateInvoiceLogistic),
        invoiceLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.invoiceLogistic]),
        proofPaymentLogistic: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofPaymentLogistic]),
        tanggalTerima: final.length > 0 ? tanggal(final[final.length - 1].tanggal) : '',
        jumlahDatang: final.length,
        totalRealPcs,
        kesesuaianRealStock: kesesuaian,
        solution: teks(kartu.tahapAkhir?.solution),
        logSolution: teks(kartu.tahapAkhir?.logSolution),
        dateInvoiceProduct: tanggal(kartu.tahapAkhir?.dateInvoiceProduct),
        invoiceProduct: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.invoiceProduct]),
        flowTransaction: flowSlug(kartu.tahapAkhir?.flowTransaction),
        proofPaymentProduct: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofPaymentProduct]),
        proofReimburse: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofReimburse]),
        proofKalkulasiHpp: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofKalkulasiHpp]),
        proofKalkulasiSellingPrice: berkas.cari('fulfillment', kartu.id, [
          ...ALIAS_BUKTI.proofKalkulasiSellingPrice,
        ]),
        proofUploadEcommerce: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.proofUploadEcommerce]),
        jumlahUploadPos: angka(kartu.tahapAkhir?.jumlahUploadPos),
        uploadPos: berkas.cari('fulfillment', kartu.id, [...ALIAS_BUKTI.uploadPos]),
        buktiMutasiRekening: berkas.cari(
          'fulfillment',
          kartu.id,
          [...ALIAS_BUKTI.buktiMutasiRekening],
        ),
        // Stage Finance Validate tidak menyimpan tanggal validasi terpisah.
        financeValidateProducts: '',
        financeValidateLogistics: '',
        hpp,
        sellingPrice: hitungPricingHargaJual(hpp, kartu.detail.pricingHargaJual).hargaJualFinal,
        hppAlasan: hasilHpp?.alasan ?? [],
        hppDetail: hasilHpp?.detail ?? null,
      });
    }
  };

  tambah(sumber.production, 'production');
  tambah(sumber.whitelabel, 'white_label');
  return rows.sort(
    (a, b) =>
      b.dateRequest.localeCompare(a.dateRequest) ||
      a.workcodePdff.localeCompare(b.workcodePdff) ||
      a.id.localeCompare(b.id),
  );
}

// ===== Snapshot HPP (riwayat) =====

/**
 * Normalisasi `detail` snapshot apa pun bentuk simpanannya menjadi
 * DetailHpp. Bentuk yang ditulis frontend sendiri: { baris, totalBiaya, pcs }.
 * Bentuk lama/array komponen tetap dibaca supaya riwayat tidak hilang hanya
 * karena format detail berubah.
 */
export function normalisasiDetailHpp(detail: unknown, pcsCadangan = 0): DetailHpp | null {
  const barisMentah: unknown[] = Array.isArray(detail)
    ? detail
    : detail && typeof detail === 'object' && Array.isArray((detail as { baris?: unknown }).baris)
      ? ((detail as { baris: unknown[] }).baris)
      : detail && typeof detail === 'object' && Array.isArray((detail as { perhitungan?: unknown }).perhitungan)
        ? ((detail as { perhitungan: unknown[] }).perhitungan)
        : [];
  if (barisMentah.length === 0) return null;
  const baris: BarisDetailHpp[] = barisMentah
    .filter((b): b is Record<string, unknown> => !!b && typeof b === 'object')
    .map((b) => ({
      komponen: teks(ambil(b, ['komponen', 'material', 'nama'])) || 'Komponen',
      keterangan: teks(ambil(b, ['keterangan', 'berlaku', 'varian'])),
      kebutuhan: angka(ambil(b, ['kebutuhan', 'totalUsage', 'qty'])),
      satuan: teks(ambil(b, ['satuan', 'unit'])),
      harga: angka(ambil(b, ['harga', 'hargaFifo', 'fifoPricePerUnit'])),
      biaya: angka(ambil(b, ['biaya', 'totalCost', 'cost'])),
    }));
  if (baris.length === 0) return null;
  const obj = detail && typeof detail === 'object' && !Array.isArray(detail)
    ? (detail as Record<string, unknown>)
    : {};
  const totalTersimpan = angka(ambil(obj, ['totalBiaya', 'total_biaya', 'total']));
  const semuaBerbiaya = baris.every((b) => b.biaya !== null);
  const pricingMentah = obj.pricingHargaJual;
  return {
    baris,
    totalBiaya:
      totalTersimpan ?? (semuaBerbiaya ? baris.reduce((t, b) => t + (b.biaya ?? 0), 0) : null),
    pcs: angka(ambil(obj, ['pcs'])) ?? pcsCadangan,
    ...(pricingMentah && typeof pricingMentah === 'object'
      ? {
          pricingHargaJual: normalisasiPricingPersen(
            pricingMentah as Partial<KomponenPricingPersen>,
          ),
        }
      : {}),
  };
}

function petakanSnapshot(snapshots: HppSnapshotApi[] | undefined): SnapshotHpp[] {
  return (snapshots ?? [])
    .map((snap) => {
      const pcs = angkaAtauNol(snap.pcs);
      return {
        id: String(snap.id),
        cardId: teks(snap.card_id),
        sumber: teks(snap.sumber),
        workcode: teks(snap.workcode),
        designCode: teks(snap.design_code),
        batch: teks(snap.batch),
        pcs,
        hpp: angkaAtauNol(snap.hpp),
        hargaJual: angka(snap.harga_jual),
        detail: normalisasiDetailHpp(snap.detail, pcs),
        createdAt: teks(snap.created_at),
      };
    })
    .filter((snap) => snap.hpp > 0 || snap.cardId !== '')
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );
}

/** Satu-satunya pintu mapper Master Data. */
export function petakanMasterData(sumber: SumberMasterData): HasilMasterData {
  const konteks = konteksShipment(sumber);
  const hpp = petakanHpp(sumber, konteks);
  const bom = petakanBomDanHppProduction(sumber);

  const kartuHpp: BarisHppKartu[] = [
    ...sumber.production.map(({ kartu }) => {
      const hasil = bom.perKartu.get(kartu.id);
      const nilai = hasil?.hpp ?? null;
      return {
        id: kartu.id,
        sumber: 'production' as const,
        kartu,
        workcode: kartu.workcode,
        designCode: teks(kartu.detail.designCode),
        produk: kartu.productName,
        batch: kartu.batch,
        pcs: totalPcs(kartu),
        hpp: nilai,
        hargaJual: hitungPricingHargaJual(nilai, kartu.detail.pricingHargaJual).hargaJualFinal,
        pricingHargaJual: normalisasiPricingPersen(kartu.detail.pricingHargaJual),
        hppAlasan: hasil?.alasan ?? [],
        detail: hasil?.detail
          ? {
              ...hasil.detail,
              pricingHargaJual: normalisasiPricingPersen(kartu.detail.pricingHargaJual),
            }
          : null,
      };
    }),
    ...sumber.whitelabel.map(({ kartu }) => {
      const hasil = hpp.perKartu.get(kartu.id);
      const nilai = hasil?.hpp ?? null;
      return {
        id: kartu.id,
        sumber: 'white_label' as const,
        kartu,
        workcode: kartu.workcode,
        designCode: teks(kartu.detail.designCode),
        produk: kartu.productName,
        batch: kartu.batch,
        pcs: totalPcs(kartu),
        hpp: nilai,
        hargaJual: hitungPricingHargaJual(nilai, kartu.detail.pricingHargaJual).hargaJualFinal,
        pricingHargaJual: normalisasiPricingPersen(kartu.detail.pricingHargaJual),
        hppAlasan: hasil?.alasan ?? [],
        detail: hasil?.detail
          ? {
              ...hasil.detail,
              pricingHargaJual: normalisasiPricingPersen(kartu.detail.pricingHargaJual),
            }
          : null,
      };
    }),
  ];

  return {
    material: petakanMaterial(sumber.master),
    product: petakanProduct(sumber),
    whitelabel: petakanWhitelabel(sumber, konteks),
    productionFulfillment: petakanProductionFulfillment(sumber, bom.perKartu, hpp.perKartu),
    hpp: hpp.rows,
    barangDatang: petakanBarangDatang(sumber),
    bomHpp: bom.rows,
    kartuHpp,
    hppSnapshots: petakanSnapshot(sumber.master.hppSnapshots),
    ddlBelumJalan: sumber.master.ddlBelumJalan === true,
  };
}
