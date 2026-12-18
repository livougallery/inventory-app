import type { KartuPdff, KomponenPricingPersen } from '@/pages/production-fulfillment/data-kanban';

export interface BarisMaterial {
  id: number;
  tanggal: string;
  kategori: string;
  workcode: string;
  jenis: string;
  nama: string;
  foto: string | null;
  variasi: string;
  hargaPerUnit: number;
  qty: number;
  unit: string;
  supplier: string;
  pic: string;
  flowTransaction: string;
  lokasi: string;
  proofOfInvoice: string | null;
  mutasiSs: string | null;
  financeValidation: string;
}

export interface BarisProduct {
  id: string | number;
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
  id: string | number;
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

export interface BarisBarangDatang {
  id: string | number;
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
  suratJalanQty: number;
  realTerimaQty: number;
  kondisiTerakhir: string;
  registerStockToPdff: string | null;
  uploadPos: string | null;
}

export interface BarisBom {
  id: string | number;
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
  jumlahPcs: number;
  fifoPricePerUnit: number | null;
  totalUsage: number;
  totalCost: number | null;
  hppAlasan: string[];
}

export interface BarisHpp {
  id: string | number;
  codeShipment: string;
  currency: string;
  pricePerKg: number;
  totalKg: number;
  totalPaymentLogistic: number;
  actualIdrPaidLogistic: number;
  proofNotaLogistic: string | null;
  proofPaymentLogistic: string | null;
  namaSupplier: string;
  skuSupplier: string;
  totalPcs: number;
  totalPrice: number;
  actualIdrPaidProduct: number;
  proofNotaProduct: string | null;
  proofPaymentProduct: string | null;
  workcodePdff: string;
  namaProduct: string;
  pcs: number;
  pricePerPcs: number;
  kurs: number;
  gramPerPcs: number;
  hpp: number | null;
  hppAlasan: string[];
}

export interface BarisPdff {
  id: string | number;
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
  jumlahDatang: number | null;
  totalRealPcs: number | null;
  kesesuaianRealStock: string;
  solution: string;
  logSolution: string;
  dateInvoiceProduct: string;
  invoiceProduct: string | null;
  flowTransaction: string;
  proofPaymentProduct: string | null;
  proofReimburse: string | null;
  proofKalkulasiHpp: string | null;
  hpp: number | null;
  hppAlasan: string[];
  proofKalkulasiSellingPrice: string | null;
  sellingPrice: number | null;
  proofUploadEcommerce: string | null;
  jumlahUploadPos: number | null;
  uploadPos: string | null;
  buktiMutasiRekening: string | null;
  financeValidateProducts: string;
  financeValidateLogistics: string;
}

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
  totalBiaya?: number | null;
  pricingHargaJual?: Partial<KomponenPricingPersen>;
}

export interface BarisHppKartu {
  id: string;
  produk: string;
  designCode: string;
  workcode: string;
  batch: string;
  kartu: KartuPdff;
  sumber: 'production' | 'white_label';
  pcs: number;
  hpp: number | null;
  hargaJual: number | null;
  pricingHargaJual: KomponenPricingPersen;
  hppAlasan: string[];
  detail: DetailHpp | null;
}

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
  barangDatang: BarisBarangDatang[];
  bomHpp: BarisBom[];
  hpp: BarisHpp[];
  pdff: BarisPdff[];
  productionFulfillment: BarisPdff[];
  kartuHpp: BarisHppKartu[];
  hppSnapshots: SnapshotHpp[];
  ddlBelumJalan?: boolean;
}
