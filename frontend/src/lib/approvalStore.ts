import { useSyncExternalStore } from 'react';

export type StageApprovalId =
  | 'review-approval'
  | 'awaiting-payment'
  | 'receive-confirmation'
  | 'data-verification-validation';

export interface StageApprovalMeta {
  id: StageApprovalId;
  label: string;
  warna: string;
  progress: number;
  aksiLabel: string;
}

export const STAGE_APPROVAL: readonly StageApprovalMeta[] = [
  {
    id: 'review-approval',
    label: 'Review Approval',
    warna: 'bg-amber-500',
    progress: 25,
    aksiLabel: 'Approve → Awaiting Payment',
  },
  {
    id: 'awaiting-payment',
    label: 'Awaiting Payment',
    warna: 'bg-violet-500',
    progress: 50,
    aksiLabel: 'Konfirmasi Bayar → Receive Confirmation',
  },
  {
    id: 'receive-confirmation',
    label: 'Receive Confirmation',
    warna: 'bg-teal-500',
    progress: 75,
    aksiLabel: 'Konfirmasi Terima → Data Verification & Validation',
  },
  {
    id: 'data-verification-validation',
    label: 'Data Verification & Validation',
    warna: 'bg-emerald-500',
    progress: 100,
    aksiLabel: 'Validasi & Selesaikan',
  },
] as const;

export const OPSI_TYPE = ['Procurement', 'Operational', 'Reimbursement', 'Logistics'] as const;
export const OPSI_DIVISION = ['PRODUCT', 'OPERATIONAL', 'MARKETING', 'FINANCE'] as const;
export const OPSI_MAIN_CATEGORY = [
  'PRODUCTION',
  'WHITE LABEL',
  'MATERIAL',
  'OPERATIONAL',
  'MARKETING',
] as const;
export const OPSI_SUB_CATEGORY = [
  'INHOUSE',
  'KONVEKSI',
  'GARMENT',
  'CHINA',
  'KAIN',
  'AKSESORIS',
  'PRODUCT FULFILLMENT',
  'ADS',
  'OPERATIONAL',
] as const;
export const OPSI_PAYMENT_TYPE = [
  'Transfer',
  'Reimbursement',
  'Virtual Account',
  'Cash',
] as const;

export type SumberApproval = 'production' | 'whitelabel' | 'material' | 'umum';

export interface ItemMaterialApproval {
  kode: string;
  nama: string;
  varian: string;
  satuan: string;
  qty: number;
  harga: number;
  /** True bila item material sudah diterima/datang. */
  datang?: boolean;
}

export interface KartuApproval {
  id: string;
  stage: StageApprovalId;
  judul: string;
  tanggal: string; // YYYY-MM-DD
  type: string;
  division: string;
  mainCategory: string;
  subCategory: string;
  /** Jenis material spesifik (mis. Roll, Karet, Resleting, Kancing, Hak Kait). */
  jenisMaterial?: string;
  item: string;
  vendor: string;
  qty?: number;
  pricePerQty?: number;
  amount: number;
  paymentType: string;
  notes: string;
  pic: string;
  invoiceName: string | null;
  invoiceUrl: string | null;
  buktiBayarName: string | null;
  buktiBayarUrl: string | null;
  mutasiName: string | null;
  mutasiUrl: string | null;
  /** Tautan ke kartu Production Fulfillment (baik Production maupun White Label). */
  kartuId?: string;
  workcode?: string;
  /** Daftar workcode terkait (bisa lebih dari satu). */
  workcodes?: string[];
  /** Nomor PO otomatis & tanggal PO. */
  noPo?: string;
  tglPo?: string;
  /** Detail item & variasi material 1 nota (terisi saat Main category = MATERIAL). */
  materialItems?: ItemMaterialApproval[];
  sumber?: SumberApproval;
  /** True setelah Finance menekan "Validasi & Selesaikan" di kolom ke-4. */
  tervalidasi: boolean;
  validatedAt?: string;
  validatedBy?: string;
  createdAt: string;
}

export interface InputApprovalBaru {
  judul?: string;
  tanggal: string;
  type: string;
  division: string;
  mainCategory: string;
  subCategory: string;
  jenisMaterial?: string;
  item: string;
  vendor: string;
  qty?: number;
  pricePerQty?: number;
  amount: number;
  paymentType: string;
  notes: string;
  pic?: string;
  invoiceName?: string | null;
  invoiceUrl?: string | null;
  kartuId?: string;
  workcode?: string;
  workcodes?: string[];
  noPo?: string;
  tglPo?: string;
  materialItems?: ItemMaterialApproval[];
  sumber?: SumberApproval;
}

export interface KartuSumberPrefill {
  id: string;
  productName: string;
  workcode: string;
  kategoriVendor: string;
  namaVendor: string;
  pic: string;
  detail?: {
    warna?: readonly { pcs: readonly { qty: number }[] }[];
    ongkosJahit?: number | { perPcs: number };
  };
  tahapAkhir?: {
    dateInvoiceProduct?: string;
    flowTransaction?: string;
    totalPaymentProduct?: number;
    datePaymentProduct?: string;
  };
}

export function hitungAmountApproval(qty: number, pricePerQty: number): number {
  if (!Number.isFinite(qty) || !Number.isFinite(pricePerQty)) return 0;
  if (qty <= 0 || pricePerQty <= 0) return 0;
  return Math.round(qty * pricePerQty);
}

export interface RingkasanDatangApproval {
  sudah: number;
  totalBaris: number;
  lengkap: boolean;
}

export function ringkasDatangApproval(kartu: Pick<KartuApproval, 'materialItems'>): RingkasanDatangApproval {
  const items = (kartu.materialItems ?? []).filter((b) => b.nama.trim() !== '');
  const sudah = items.filter((b) => Boolean(b.datang)).length;
  return {
    sudah,
    totalBaris: items.length,
    lengkap: items.length > 0 && sudah === items.length,
  };
}

export function todayIsoApproval(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function stageMetaApproval(stage: StageApprovalId): StageApprovalMeta {
  return STAGE_APPROVAL.find((s) => s.id === stage) ?? STAGE_APPROVAL[0];
}

export function progressStageApproval(stage: StageApprovalId): number {
  return stageMetaApproval(stage).progress;
}

export function stageBerikutnyaApproval(stage: StageApprovalId): StageApprovalId | null {
  const idx = STAGE_APPROVAL.findIndex((s) => s.id === stage);
  if (idx < 0 || idx >= STAGE_APPROVAL.length - 1) return null;
  return STAGE_APPROVAL[idx + 1].id;
}

export function labelKategoriRingkas(kartu: KartuApproval): string {
  const bagian = [
    kartu.vendor,
    formatTitleCase(kartu.mainCategory),
    kartu.subCategory && kartu.subCategory.toUpperCase() !== kartu.mainCategory.toUpperCase()
      ? formatTitleCase(kartu.subCategory)
      : '',
  ].filter(Boolean);
  return bagian.join(' · ');
}

function formatTitleCase(teks: string): string {
  if (!teks) return '';
  return teks
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

export function mapFlowKePaymentType(flow?: string): string {
  if (!flow) return 'Transfer';
  const f = flow.toLowerCase();
  if (f.includes('reimburse')) return 'Reimbursement';
  if (f.includes('cash')) return 'Cash';
  return 'Transfer';
}

export function prefillApprovalDariKartu(
  kartu: KartuSumberPrefill,
  sumber: 'production' | 'whitelabel',
  invoiceName?: string | null,
  invoiceUrl?: string | null,
  now?: Date
): InputApprovalBaru {
  const tahap = kartu.tahapAkhir ?? {};
  const subRaw = (kartu.kategoriVendor || '').trim().toUpperCase();
  const subCategory = (OPSI_SUB_CATEGORY as readonly string[]).includes(subRaw)
    ? subRaw
    : sumber === 'whitelabel'
      ? 'CHINA'
      : 'INHOUSE';

  const totalPcsKartu = (kartu.detail?.warna ?? []).reduce(
    (sum, w) => sum + w.pcs.reduce((s, u) => s + (Number.isFinite(u.qty) && u.qty > 0 ? u.qty : 0), 0),
    0
  );
  const qtyPrefill = totalPcsKartu > 0 ? totalPcsKartu : undefined;
  const totalPayment = tahap.totalPaymentProduct ?? 0;
  const rawOngkos = kartu.detail?.ongkosJahit;
  const ongkosPerPcs =
    typeof rawOngkos === 'number'
      ? rawOngkos
      : rawOngkos && typeof rawOngkos === 'object'
        ? rawOngkos.perPcs
        : 0;
  const pricePerQtyPrefill =
    totalPayment > 0 && qtyPrefill && qtyPrefill > 0
      ? Math.round(totalPayment / qtyPrefill)
      : ongkosPerPcs > 0
        ? Math.round(ongkosPerPcs)
        : undefined;
  const amountPrefill =
    totalPayment > 0
      ? Math.round(totalPayment)
      : qtyPrefill && pricePerQtyPrefill
        ? hitungAmountApproval(qtyPrefill, pricePerQtyPrefill)
        : 0;

  return {
    judul: kartu.productName,
    tanggal: tahap.dateInvoiceProduct || todayIsoApproval(now),
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: sumber === 'whitelabel' ? 'WHITE LABEL' : 'PRODUCTION',
    subCategory,
    item: kartu.productName,
    vendor: kartu.namaVendor,
    qty: qtyPrefill,
    pricePerQty: pricePerQtyPrefill,
    amount: amountPrefill,
    paymentType: mapFlowKePaymentType(tahap.flowTransaction),
    notes: `Pembayaran Invoice Product untuk ${kartu.productName} • Workcode ${kartu.workcode}`,
    pic: kartu.pic || 'Siong',
    invoiceName: invoiceName ?? null,
    invoiceUrl: invoiceUrl ?? null,
    kartuId: kartu.id,
    workcode: kartu.workcode,
    sumber,
  };
}

export function inisialApproval(nama: string): string {
  const parts = nama.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FN';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function buatKartuApproval(
  input: InputApprovalBaru,
  idBaru?: string,
  now: Date = new Date()
): KartuApproval {
  const judul =
    input.judul?.trim() ||
    (input.noPo?.trim() ? input.noPo.trim() : '') ||
    (input.item && input.item !== '-' ? input.item.trim() : '') ||
    `${input.vendor.trim()} - ${input.mainCategory}`;

  const workcodesBersih = [
    ...(input.workcodes ?? []),
    ...(input.workcode ? [input.workcode] : []),
  ]
    .map((w) => w.trim())
    .filter((w, i, arr) => w !== '' && arr.indexOf(w) === i);

  const sumberFinal: SumberApproval =
    input.sumber ?? (input.mainCategory.toUpperCase() === 'MATERIAL' ? 'material' : 'umum');

  const qtyBersih =
    typeof input.qty === 'number' && Number.isFinite(input.qty) && input.qty > 0
      ? Math.round(input.qty * 100) / 100
      : undefined;
  const pricePerQtyBersih =
    typeof input.pricePerQty === 'number' && Number.isFinite(input.pricePerQty) && input.pricePerQty > 0
      ? Math.round(input.pricePerQty)
      : undefined;
  const amountTerhitung =
    qtyBersih !== undefined && pricePerQtyBersih !== undefined
      ? hitungAmountApproval(qtyBersih, pricePerQtyBersih)
      : Number.isFinite(input.amount) && input.amount > 0
        ? Math.round(input.amount)
        : 0;

  return {
    id: idBaru ?? `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    stage: 'review-approval',
    judul,
    tanggal: input.tanggal || todayIsoApproval(now),
    type: input.type || 'Procurement',
    division: input.division || 'PRODUCT',
    mainCategory: input.mainCategory || 'PRODUCTION',
    subCategory: input.subCategory || 'INHOUSE',
    jenisMaterial: input.jenisMaterial?.trim() || undefined,
    item: input.item?.trim() || '-',
    vendor: input.vendor.trim(),
    qty: qtyBersih,
    pricePerQty: pricePerQtyBersih,
    amount: amountTerhitung,
    paymentType: input.paymentType || 'Transfer',
    notes: input.notes?.trim() ?? '',
    pic: input.pic?.trim() || 'Siong',
    invoiceName: input.invoiceName ?? null,
    invoiceUrl: input.invoiceUrl ?? null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    kartuId: input.kartuId,
    workcode: workcodesBersih[0],
    workcodes: workcodesBersih.length > 0 ? workcodesBersih : undefined,
    noPo: input.noPo?.trim() || undefined,
    tglPo: input.tglPo?.trim() || undefined,
    materialItems:
      input.materialItems && input.materialItems.length > 0
        ? input.materialItems.map((m) => ({ ...m, datang: Boolean(m.datang) }))
        : undefined,
    sumber: sumberFinal,
    tervalidasi: false,
    createdAt: todayIsoApproval(now),
  };
}

/**
 * Cari kartu approval yang terhubung ke kartu Production / White Label tertentu.
 * Hanya mencocokkan approval produk (bukan PO Material yang kebetulan memakai workcode sama).
 */
export function cariApprovalUntukKartu(
  daftar: readonly KartuApproval[],
  kartuId: string,
  workcode?: string
): KartuApproval | undefined {
  for (let i = daftar.length - 1; i >= 0; i--) {
    const a = daftar[i];
    if (a.sumber === 'material' || a.mainCategory.toUpperCase() === 'MATERIAL') continue;
    if (a.kartuId === kartuId) return a;
    if (workcode && a.workcode && a.workcode === workcode) return a;
  }
  return undefined;
}

export function selesaikanValidasiKartu(
  kartu: KartuApproval,
  opsi?: { validatedBy?: string; validatedAt?: string; mutasiName?: string | null; mutasiUrl?: string | null }
): KartuApproval {
  return {
    ...kartu,
    stage: 'data-verification-validation',
    tervalidasi: true,
    validatedBy: opsi?.validatedBy ?? kartu.validatedBy ?? 'Finance Livou',
    validatedAt: opsi?.validatedAt ?? kartu.validatedAt ?? todayIsoApproval(),
    mutasiName: opsi?.mutasiName !== undefined ? opsi.mutasiName : (kartu.mutasiName ?? 'mutasi-tervalidasi.png'),
    mutasiUrl: opsi?.mutasiUrl !== undefined ? opsi.mutasiUrl : kartu.mutasiUrl,
    materialItems: kartu.materialItems
      ? kartu.materialItems.map((m) => ({ ...m, datang: true }))
      : undefined,
  };
}

/**
 * Seluruh data transaksi Approval Transactions:
 * - 8 PO Material Fulfillment yang dipindahkan penuh (PO-2026-0001 s.d. PO-2026-0008)
 * - 3 transaksi Approval existing (Operational, White Label, Production)
 */
export const KARTU_APPROVAL_CONTOH: KartuApproval[] = [
  // ===== 8 PO Material (pindahan penuh dari Material Fulfillment) =====
  {
    id: 'po-01',
    stage: 'review-approval',
    judul: 'PO-2026-0001',
    noPo: 'PO-2026-0001',
    tglPo: '2026-09-26',
    tanggal: '2026-09-26',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'KAIN',
    jenisMaterial: 'Roll',
    item: 'Kain Rayon',
    vendor: 'Toko Kain Makmur',
    amount: 17000000,
    paymentType: 'Transfer',
    notes: 'Kain untuk Elodie Top, warna Black dan Ivory.',
    pic: 'Jan Chun Siong',
    invoiceName: null,
    invoiceUrl: null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
    workcodes: ['PDFF_CSC-TOP-17_B-00_PRDN'],
    materialItems: [
      { kode: 'MT-KN-001', nama: 'Kain Rayon', varian: 'Black', satuan: 'm', qty: 120, harga: 85000, datang: false },
      { kode: 'MT-KN-001', nama: 'Kain Rayon', varian: 'Ivory', satuan: 'm', qty: 80, harga: 85000, datang: false },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-26',
  },
  {
    id: 'po-02',
    stage: 'review-approval',
    judul: 'PO-2026-0002',
    noPo: 'PO-2026-0002',
    tglPo: '2026-09-26',
    tanggal: '2026-09-26',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'AKSESORIS',
    jenisMaterial: 'Karet',
    item: 'Karet Pinggang',
    vendor: 'Aksesoris Jaya Abadi',
    amount: 2880000,
    paymentType: 'Transfer',
    notes: 'Karet dibutuhkan dua batch sekaligus.',
    pic: 'Jan Chun Siong',
    invoiceName: null,
    invoiceUrl: null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
    workcodes: ['PDFF_CSC-TOP-17_B-00_PRDN', 'PDFF_CSC-TOP-09_B-00_PRDN'],
    materialItems: [
      { kode: 'MT-AK-004', nama: 'Karet Pinggang', varian: 'Hitam', satuan: 'm', qty: 240, harga: 12000, datang: false },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-26',
  },
  {
    id: 'po-03',
    stage: 'awaiting-payment',
    judul: 'PO-2026-0003',
    noPo: 'PO-2026-0003',
    tglPo: '2026-09-24',
    tanggal: '2026-09-24',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'AKSESORIS',
    jenisMaterial: 'Resleting',
    item: 'Resleting 20cm',
    vendor: 'Toko Resleting Sentosa',
    amount: 1170000,
    paymentType: 'Transfer',
    notes: '',
    pic: 'Lina Wijaya',
    invoiceName: 'INV-PO-2026-0003.pdf',
    invoiceUrl: null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-DRS-02_B-02_PRDN',
    workcodes: ['PDFF_CSC-DRS-02_B-02_PRDN'],
    materialItems: [
      { kode: 'MT-AK-007', nama: 'Resleting 20cm', varian: 'Hitam', satuan: 'pcs', qty: 130, harga: 4500, datang: false },
      { kode: 'MT-AK-007', nama: 'Resleting 20cm', varian: 'Cream', satuan: 'pcs', qty: 130, harga: 4500, datang: false },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-24',
  },
  {
    id: 'po-04',
    stage: 'receive-confirmation',
    judul: 'PO-2026-0004',
    noPo: 'PO-2026-0004',
    tglPo: '2026-09-22',
    tanggal: '2026-09-22',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'KAIN',
    jenisMaterial: 'Roll',
    item: 'Kain Linen',
    vendor: 'Konveksi Sejahtera Mandiri',
    amount: 27300000,
    paymentType: 'Transfer',
    notes: 'Kain drill untuk Noir Pants, dua warna.',
    pic: 'Jan Chun Siong',
    invoiceName: 'INV-PO-2026-0004.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-PO-2026-0004.png',
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-PNT-08_B-01_GRMT',
    workcodes: ['PDFF_CSC-PNT-08_B-01_GRMT'],
    materialItems: [
      { kode: 'MT-KN-002', nama: 'Kain Linen', varian: 'Black', satuan: 'm', qty: 200, harga: 78000, datang: false },
      { kode: 'MT-KN-002', nama: 'Kain Linen', varian: 'Ivory', satuan: 'm', qty: 150, harga: 78000, datang: false },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-22',
  },
  {
    id: 'po-05',
    stage: 'receive-confirmation',
    judul: 'PO-2026-0005',
    noPo: 'PO-2026-0005',
    tglPo: '2026-09-20',
    tanggal: '2026-09-20',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'PRODUCT FULFILLMENT',
    jenisMaterial: '',
    item: 'Jasa Jahit',
    vendor: 'Percetakan Grafika',
    amount: 240000,
    paymentType: 'Transfer',
    notes: 'Jasa cetak label brand size S/M/L/XL.',
    pic: 'Samuel Hartono',
    invoiceName: 'INV-PO-2026-0005.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-PO-2026-0005.png',
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-BLS-05_B-01_PRDN',
    workcodes: ['PDFF_CSC-BLS-05_B-01_PRDN'],
    materialItems: [
      { kode: 'MT-PF-003', nama: 'Jasa Jahit', varian: '', satuan: 'pcs', qty: 96, harga: 2500, datang: false },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-20',
  },
  {
    id: 'po-06',
    stage: 'receive-confirmation',
    judul: 'PO-2026-0006',
    noPo: 'PO-2026-0006',
    tglPo: '2026-09-18',
    tanggal: '2026-09-18',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'KAIN',
    jenisMaterial: 'Roll',
    item: 'Kain Crepe',
    vendor: 'Toko Kain Makmur Jaya',
    amount: 11040000,
    paymentType: 'Transfer',
    notes: 'Kain crepe, warna Black.',
    pic: 'Jan Chun Siong',
    invoiceName: 'INV-PO-2026-0006.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-PO-2026-0006.png',
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    workcode: 'PDFF_CSC-TOP-21_B-01_PRDN',
    workcodes: ['PDFF_CSC-TOP-21_B-01_PRDN'],
    materialItems: [
      { kode: 'MT-KN-014', nama: 'Kain Crepe', varian: 'Black', satuan: 'm', qty: 120, harga: 92000, datang: true },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-18',
  },
  {
    id: 'po-07',
    stage: 'data-verification-validation',
    judul: 'PO-2026-0007',
    noPo: 'PO-2026-0007',
    tglPo: '2026-09-15',
    tanggal: '2026-09-15',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'AKSESORIS',
    jenisMaterial: 'Kancing',
    item: 'Kancing Kaca',
    vendor: 'Toko Kancing Batik',
    amount: 208000,
    paymentType: 'Transfer',
    notes: '',
    pic: 'Lina Wijaya',
    invoiceName: 'INV-PO-2026-0007.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-PO-2026-0007.png',
    buktiBayarUrl: null,
    mutasiName: 'MUTASI-PO-2026-0007.png',
    mutasiUrl: null,
    workcode: 'PDFF_CSC-DRS-02_B-02_PRDN',
    workcodes: ['PDFF_CSC-DRS-02_B-02_PRDN'],
    materialItems: [
      { kode: 'MT-AK-011', nama: 'Kancing Kaca', varian: 'Merah', satuan: 'pcs', qty: 260, harga: 800, datang: true },
    ],
    sumber: 'material',
    tervalidasi: true,
    validatedAt: '2026-09-16',
    validatedBy: 'Finance Livou',
    createdAt: '2026-09-15',
  },
  {
    id: 'po-08',
    stage: 'data-verification-validation',
    judul: 'PO-2026-0008',
    noPo: 'PO-2026-0008',
    tglPo: '2026-09-12',
    tanggal: '2026-09-12',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'AKSESORIS',
    jenisMaterial: 'Hak Kait',
    item: 'Hak Kait YKK',
    vendor: 'Toko Hak Kait Nusantara',
    amount: 500000,
    paymentType: 'Transfer',
    notes: '',
    pic: 'Jan Chun Siong',
    invoiceName: 'INV-PO-2026-0008.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-PO-2026-0008.png',
    buktiBayarUrl: null,
    mutasiName: 'MUTASI-PO-2026-0008.png',
    mutasiUrl: null,
    workcode: 'PDFF_CSC-TEE-11_B-00_PRDN',
    workcodes: ['PDFF_CSC-TEE-11_B-00_PRDN'],
    materialItems: [
      { kode: 'MT-AK-015', nama: 'Hak Kait YKK', varian: 'Navy', satuan: 'pcs', qty: 200, harga: 2500, datang: true },
    ],
    sumber: 'material',
    tervalidasi: true,
    validatedAt: '2026-09-13',
    validatedBy: 'Finance Livou',
    createdAt: '2026-09-12',
  },

  // ===== Transaksi Approval Operasional, White Label & Production =====
  {
    id: 'apr-seed-01',
    stage: 'review-approval',
    judul: 'Salary 2026-12',
    tanggal: '2026-12-17',
    type: 'Operational',
    division: 'OPERATIONAL',
    mainCategory: 'OPERATIONAL',
    subCategory: 'OPERATIONAL',
    item: 'Payroll Bulanan',
    vendor: 'Livou',
    amount: 10713043,
    paymentType: 'Transfer',
    notes: 'Pengajuan payroll tim operasional bulan Desember 2026.',
    pic: 'Siong',
    invoiceName: null,
    invoiceUrl: null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    sumber: 'umum',
    tervalidasi: false,
    createdAt: '2026-12-17',
  },
  {
    id: 'apr-seed-02',
    stage: 'receive-confirmation',
    judul: 'Zara Dress',
    tanggal: '2026-09-21',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'WHITE LABEL',
    subCategory: 'CHINA',
    item: 'Zara Dress',
    vendor: 'Haining Silk Co',
    amount: 12000000,
    paymentType: 'Transfer',
    notes: 'Pembayaran Invoice Product White Label • Workcode PDFF_CSC-DRS-28_B-00_WHLB',
    pic: 'Siong',
    invoiceName: 'INV-ZARA-20260921.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-ZARA-20260921.png',
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    kartuId: 'w-08',
    workcode: 'PDFF_CSC-DRS-28_B-00_WHLB',
    workcodes: ['PDFF_CSC-DRS-28_B-00_WHLB'],
    sumber: 'whitelabel',
    tervalidasi: false,
    createdAt: '2026-09-21',
  },
  {
    id: 'apr-seed-03',
    stage: 'data-verification-validation',
    judul: 'Rowe Tee',
    tanggal: '2026-09-18',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'PRODUCTION',
    subCategory: 'KONVEKSI',
    item: 'Rowe Tee',
    vendor: 'Kouji',
    amount: 20000000,
    paymentType: 'Transfer',
    notes: 'Pembayaran Invoice Product Production • Workcode PDFF_CSC-TEE-11_B-00_PRDN',
    pic: 'Siong',
    invoiceName: 'INV-ROWE-20260918.pdf',
    invoiceUrl: null,
    buktiBayarName: 'TRF-ROWE-20260918.png',
    buktiBayarUrl: null,
    mutasiName: 'MUTASI-ROWE-20260918.png',
    mutasiUrl: null,
    kartuId: 'p-10',
    workcode: 'PDFF_CSC-TEE-11_B-00_PRDN',
    workcodes: ['PDFF_CSC-TEE-11_B-00_PRDN'],
    sumber: 'production',
    tervalidasi: true,
    validatedAt: '2026-09-18',
    validatedBy: 'Finance Livou',
    createdAt: '2026-09-18',
  },
];

// ===== Reactive localStorage store =====

const STORAGE_KEY = 'inventory_approval_transactions_v2';

type Listener = () => void;
const listeners = new Set<Listener>();

function muatDariStorage(): KartuApproval[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...KARTU_APPROVAL_CONTOH];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...KARTU_APPROVAL_CONTOH];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as KartuApproval[];
    }
    return [...KARTU_APPROVAL_CONTOH];
  } catch {
    return [...KARTU_APPROVAL_CONTOH];
  }
}

let stateSnapshot: KartuApproval[] = muatDariStorage();

function persistAndNotify(next: KartuApproval[]) {
  stateSnapshot = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan kuota penuh; state in-memory tetap jalan.
    }
  }
  listeners.forEach((fn) => fn());
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): KartuApproval[] {
  return stateSnapshot;
}

export function tambahApproval(input: InputApprovalBaru): KartuApproval {
  const baru = buatKartuApproval(input);
  persistAndNotify([baru, ...stateSnapshot]);
  return baru;
}

export function updateApproval(id: string, patch: Partial<KartuApproval>): void {
  const next = stateSnapshot.map((k) => (k.id === id ? { ...k, ...patch } : k));
  persistAndNotify(next);
}

export function toggleMaterialDatangApproval(
  id: string,
  itemIdx: number,
  sudah: boolean
): void {
  const next = stateSnapshot.map((k) => {
    if (k.id !== id || !k.materialItems) return k;
    return {
      ...k,
      materialItems: k.materialItems.map((m, i) => (i === itemIdx ? { ...m, datang: sudah } : m)),
    };
  });
  persistAndNotify(next);
}

export function lanjutStageApproval(id: string): void {
  const target = stateSnapshot.find((k) => k.id === id);
  if (!target) return;
  const berikut = stageBerikutnyaApproval(target.stage);
  if (berikut) {
    updateApproval(id, { stage: berikut });
  } else {
    persistAndNotify(
      stateSnapshot.map((k) => (k.id === id ? selesaikanValidasiKartu(k) : k))
    );
  }
}

export function selesaikanValidasiApproval(
  id: string,
  opsi?: { validatedBy?: string; mutasiName?: string | null; mutasiUrl?: string | null }
): void {
  persistAndNotify(
    stateSnapshot.map((k) => (k.id === id ? selesaikanValidasiKartu(k, opsi) : k))
  );
}

export function resetApprovalDemo(): void {
  persistAndNotify([...KARTU_APPROVAL_CONTOH]);
}

export function useApprovalStore() {
  const approvals = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    approvals,
    tambahApproval,
    updateApproval,
    toggleMaterialDatangApproval,
    lanjutStageApproval,
    selesaikanValidasiApproval,
    resetApprovalDemo,
  };
}
