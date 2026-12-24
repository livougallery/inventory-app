import { useSyncExternalStore } from 'react';
import { catatAktivitas, type ActivityFieldChange } from './activityLogStore';
import {
  fetchOperasionalGet,
  fetchOperasionalMutate,
  getStatusSinkronisasiGlobal,
  subscribeStatusSinkronisasi,
  type StatusSinkronisasi,
} from './supabaseSync';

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
  'Saldo Shopee',
  'Reimbursement',
  'Deposit Cash',
  'Saldo Lalamove',
  'Virtual Account',
  'Cash',
] as const;

export type FlowTransaksiId =
  | 'livou_transfer'
  | 'saldo_shopee'
  | 'reimbursement'
  | 'deposit_cash'
  | 'saldo_lalamove';

export interface FlowTransaksiMeta {
  id: FlowTransaksiId;
  label: string;
  shortLabel: string;
  defaultPaymentType: string;
  steps: readonly StageApprovalId[];
  skippedLabels: readonly string[];
  shortDesc: string;
  badgeClass: string;
}

export const FLOW_TRANSAKSI_APPROVAL: readonly FlowTransaksiMeta[] = [
  {
    id: 'livou_transfer',
    label: 'Livou Transfer',
    shortLabel: 'Transfer',
    defaultPaymentType: 'Transfer',
    steps: [
      'review-approval',
      'awaiting-payment',
      'receive-confirmation',
      'data-verification-validation',
    ],
    skippedLabels: [],
    shortDesc: 'Alur lengkap 4 tahap: Review → Bayar → Terima → Validasi.',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    id: 'saldo_shopee',
    label: 'Saldo Shopee (CO Shopee)',
    shortLabel: 'Saldo Shopee',
    defaultPaymentType: 'Saldo Shopee',
    steps: [
      'review-approval',
      'receive-confirmation',
      'data-verification-validation',
    ],
    skippedLabels: ['Awaiting Payment'],
    shortDesc: 'Sudah dibayar saat CO Shopee — melewati Awaiting Payment.',
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  {
    id: 'reimbursement',
    label: 'Reimbursement',
    shortLabel: 'Reimburse',
    defaultPaymentType: 'Reimbursement',
    steps: [
      'review-approval',
      'awaiting-payment',
      'data-verification-validation',
    ],
    skippedLabels: ['Receive Confirmation'],
    shortDesc: 'Penggantian dana — langsung dari Bayar ke Validasi Finance.',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    id: 'deposit_cash',
    label: 'Deposit Cash / Kas Kecil',
    shortLabel: 'Deposit Cash',
    defaultPaymentType: 'Deposit Cash',
    steps: [
      'review-approval',
      'receive-confirmation',
      'data-verification-validation',
    ],
    skippedLabels: ['Awaiting Payment'],
    shortDesc: 'Potong deposit / kas kecil — melewati Awaiting Payment.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'saldo_lalamove',
    label: 'Saldo Lalamove / Kurir',
    shortLabel: 'Lalamove',
    defaultPaymentType: 'Saldo Lalamove',
    steps: ['review-approval', 'data-verification-validation'],
    skippedLabels: ['Awaiting Payment', 'Receive Confirmation'],
    shortDesc: 'Top-up/ongkir saldo kurir — langsung Review ke Validasi.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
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
  /** Alur transaksi yang menentukan tahapan approval yang dilewati. */
  flowTransaksi?: FlowTransaksiId;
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
  flowTransaksi?: FlowTransaksiId;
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

export function inferFlowDariPaymentType(
  paymentType?: string,
  existing?: FlowTransaksiId
): FlowTransaksiId {
  if (existing && FLOW_TRANSAKSI_APPROVAL.some((f) => f.id === existing)) {
    return existing;
  }
  const p = (paymentType ?? '').trim().toLowerCase();
  if (p.includes('shopee')) return 'saldo_shopee';
  if (p.includes('lalamove')) return 'saldo_lalamove';
  if (p.includes('reimburse')) return 'reimbursement';
  if (p.includes('deposit') || p === 'cash' || p.includes('kas kecil')) return 'deposit_cash';
  return 'livou_transfer';
}

export function flowMetaApproval(flow?: FlowTransaksiId): FlowTransaksiMeta {
  return (
    FLOW_TRANSAKSI_APPROVAL.find((f) => f.id === (flow ?? 'livou_transfer')) ??
    FLOW_TRANSAKSI_APPROVAL[0]
  );
}

export function stagesUntukFlow(flow?: FlowTransaksiId): readonly StageApprovalId[] {
  return flowMetaApproval(flow).steps;
}

export function stageBerikutnyaUntukKartu(
  stage: StageApprovalId,
  flow?: FlowTransaksiId
): StageApprovalId | null {
  const steps = stagesUntukFlow(flow);
  const idx = steps.indexOf(stage);
  if (idx >= 0) {
    return idx < steps.length - 1 ? steps[idx + 1] : null;
  }
  // Fallback bila kartu lama berada di tahap yang dilewati flow barunya
  const allOrder = STAGE_APPROVAL.map((s) => s.id);
  const curGlobalIdx = allOrder.indexOf(stage);
  return steps.find((s) => allOrder.indexOf(s) > curGlobalIdx) ?? null;
}

export function aksiLabelUntukKartu(
  stage: StageApprovalId,
  flow?: FlowTransaksiId
): string {
  const next = stageBerikutnyaUntukKartu(stage, flow);
  if (!next) return 'Validasi & Selesaikan';
  const nextLabel = stageMetaApproval(next).label;
  switch (stage) {
    case 'review-approval':
      return `Approve → ${nextLabel}`;
    case 'awaiting-payment':
      return `Konfirmasi Bayar → ${nextLabel}`;
    case 'receive-confirmation':
      return `Konfirmasi Terima → ${nextLabel}`;
    default:
      return 'Validasi & Selesaikan';
  }
}

export function progressUntukKartu(
  stage: StageApprovalId,
  flow?: FlowTransaksiId
): number {
  const steps = stagesUntukFlow(flow);
  const idx = steps.indexOf(stage);
  if (idx < 0) return progressStageApproval(stage);
  return Math.round(((idx + 1) / steps.length) * 100);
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
  if (f.includes('shopee')) return 'Saldo Shopee';
  if (f.includes('lalamove')) return 'Saldo Lalamove';
  if (f.includes('reimburse')) return 'Reimbursement';
  if (f.includes('deposit') || f.includes('cash')) return 'Deposit Cash';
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
    flowTransaksi: inferFlowDariPaymentType(tahap.flowTransaction),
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
    flowTransaksi: inferFlowDariPaymentType(input.paymentType, input.flowTransaksi),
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
    paymentType: 'Saldo Shopee',
    flowTransaksi: 'saldo_shopee',
    notes: 'CO aksesoris via Saldo Shopee — langsung lanjut ke Receive Confirmation.',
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
    paymentType: 'Deposit Cash',
    flowTransaksi: 'deposit_cash',
    notes: 'Jasa cetak label brand size S/M/L/XL (Deposit Cash / Kas Kecil).',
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
    paymentType: 'Reimbursement',
    flowTransaksi: 'reimbursement',
    notes: 'Reimbursement pembelian hak kait darurat produksi.',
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

function fmtRpLog(n: number | undefined): string {
  return `Rp ${Math.round(n ?? 0).toLocaleString('id-ID')}`;
}

function stageBadgeLabelApproval(stage: StageApprovalId): string {
  switch (stage) {
    case 'review-approval':
      return 'REVIEW';
    case 'awaiting-payment':
      return 'PAYMENT';
    case 'receive-confirmation':
      return 'RECEIVE';
    case 'data-verification-validation':
      return 'VALIDASI';
  }
}

let sudahCobaSyncApproval = false;
let sedangSyncApproval = false;

export async function syncApprovalsFromSupabase(): Promise<boolean> {
  if (typeof window === 'undefined' || sedangSyncApproval) return false;
  sedangSyncApproval = true;
  try {
    const res = await fetchOperasionalGet<KartuApproval[]>('/approvals');
    if (!res.ok) return false;
    if (Array.isArray(res.data) && res.data.length > 0) {
      persistAndNotify(res.data);
    }
    return true;
  } finally {
    sedangSyncApproval = false;
  }
}

export function tambahApproval(input: InputApprovalBaru): KartuApproval {
  const baru = buatKartuApproval(input);
  persistAndNotify([baru, ...stateSnapshot]);

  if (typeof window !== 'undefined') {
    void fetchOperasionalMutate('POST', '/approvals', baru);
  }

  const flowMeta = flowMetaApproval(baru.flowTransaksi);
  const fields: ActivityFieldChange[] = [];
  if (baru.noPo) fields.push({ label: 'No. PO', after: baru.noPo });
  if (baru.tglPo) fields.push({ label: 'Tgl PO', after: baru.tglPo });
  fields.push({ label: 'Flow Transaksi', after: flowMeta.label });
  if (flowMeta.skippedLabels.length > 0) {
    fields.push({ label: 'Lewati Tahap', after: flowMeta.skippedLabels.join(', ') });
  }
  fields.push({ label: 'Item', after: baru.item || baru.judul });
  fields.push({ label: 'Vendor', after: baru.vendor || '—' });
  if (baru.qty !== undefined) fields.push({ label: 'Qty', after: `${baru.qty} pcs` });
  if (baru.pricePerQty !== undefined) {
    fields.push({ label: 'Price / Qty', after: fmtRpLog(baru.pricePerQty) });
  }
  fields.push({ label: 'Amount', after: fmtRpLog(baru.amount) });

  catatAktivitas({
    pageKey: '/modul/approval-transactions',
    pageLabel: 'Approval Transactions',
    actor: baru.pic || 'Admin Lokal',
    actorRole: 'Requester',
    actionType: 'create',
    actionTitle: `Membuat approval (${flowMeta.shortLabel})`,
    entityLabel: 'Persetujuan pengeluaran',
    entityCode: baru.noPo ? `${baru.noPo}${baru.workcode ? ` · ${baru.workcode}` : ''}` : baru.id,
    stageBadge: { label: stageBadgeLabelApproval(baru.stage), tone: 'emerald' },
    fields,
  });

  return baru;
}

export function updateApproval(id: string, patch: Partial<KartuApproval>): void {
  const target = stateSnapshot.find((k) => k.id === id);
  const next = stateSnapshot.map((k) => (k.id === id ? { ...k, ...patch } : k));
  persistAndNotify(next);

  if (typeof window !== 'undefined') {
    void fetchOperasionalMutate('PATCH', `/approvals/${encodeURIComponent(id)}`, patch);
  }

  if (!target) return;
  const fields: ActivityFieldChange[] = [];
  if (patch.flowTransaksi && patch.flowTransaksi !== target.flowTransaksi) {
    fields.push({
      label: 'Flow Transaksi',
      before: flowMetaApproval(target.flowTransaksi).shortLabel,
      after: flowMetaApproval(patch.flowTransaksi).shortLabel,
    });
  }
  if (patch.stage && patch.stage !== target.stage) {
    fields.push({
      label: 'Tahap',
      before: stageMetaApproval(target.stage).label,
      after: stageMetaApproval(patch.stage).label,
    });
  }
  if (patch.amount !== undefined && patch.amount !== target.amount) {
    fields.push({
      label: 'Amount',
      before: fmtRpLog(target.amount),
      after: fmtRpLog(patch.amount),
    });
  }
  if (patch.noPo !== undefined && patch.noPo !== target.noPo) {
    fields.push({ label: 'No. PO', before: target.noPo ?? '—', after: patch.noPo || '—' });
  }
  if (patch.buktiBayarName && patch.buktiBayarName !== target.buktiBayarName) {
    fields.push({ label: 'Bukti Bayar', before: target.buktiBayarName ?? '—', after: patch.buktiBayarName });
  }
  if (patch.invoiceName && patch.invoiceName !== target.invoiceName) {
    fields.push({ label: 'Invoice', before: target.invoiceName ?? '—', after: patch.invoiceName });
  }
  if (patch.mutasiName && patch.mutasiName !== target.mutasiName) {
    fields.push({ label: 'Mutasi', before: target.mutasiName ?? '—', after: patch.mutasiName });
  }

  const nextStage = patch.stage ?? target.stage;
  const isStageMove = Boolean(patch.stage && patch.stage !== target.stage);

  catatAktivitas({
    pageKey: '/modul/approval-transactions',
    pageLabel: 'Approval Transactions',
    actor: target.pic || 'Admin Lokal',
    actorRole: 'Owner',
    actionType: isStageMove ? 'stage' : 'update',
    actionTitle: isStageMove
      ? `Memindahkan approval ke ${stageMetaApproval(nextStage).label}`
      : 'Memperbarui data persetujuan pengeluaran',
    entityLabel: target.item || target.judul,
    entityCode: target.noPo || target.workcode || target.id,
    stageBadge: {
      label: stageBadgeLabelApproval(nextStage),
      tone: isStageMove ? 'blue' : 'amber',
    },
    fields: fields.length > 0 ? fields : [{ label: 'Status', after: 'Diperbarui' }],
  });
}

export function toggleMaterialDatangApproval(
  id: string,
  itemIdx: number,
  sudah: boolean
): void {
  const target = stateSnapshot.find((k) => k.id === id);
  const item = target?.materialItems?.[itemIdx];
  const updatedItems = target?.materialItems
    ? target.materialItems.map((m, i) => (i === itemIdx ? { ...m, datang: sudah } : m))
    : undefined;
  const next = stateSnapshot.map((k) => {
    if (k.id !== id || !updatedItems) return k;
    return {
      ...k,
      materialItems: updatedItems,
    };
  });
  persistAndNotify(next);

  if (typeof window !== 'undefined' && updatedItems) {
    void fetchOperasionalMutate('PATCH', `/approvals/${encodeURIComponent(id)}`, {
      materialItems: updatedItems,
    });
  }

  if (target && item) {
    catatAktivitas({
      pageKey: '/modul/approval-transactions',
      pageLabel: 'Approval Transactions',
      actor: target.pic || 'Admin Lokal',
      actorRole: 'Gudang',
      actionType: 'update',
      actionTitle: sudah
        ? 'Menandai item material sudah datang'
        : 'Membatalkan status kedatangan material',
      entityLabel: item.nama,
      entityCode: target.noPo || item.kode || target.id,
      stageBadge: { label: sudah ? 'DATANG' : 'MENUNGGU', tone: sudah ? 'emerald' : 'amber' },
      fields: [
        { label: 'Material', after: `${item.nama} (${item.varian})` },
        { label: 'Status', before: sudah ? 'Belum datang' : 'Sudah datang', after: sudah ? 'Sudah datang' : 'Belum datang' },
      ],
    });
  }
}

export function lanjutStageApproval(id: string): void {
  const target = stateSnapshot.find((k) => k.id === id);
  if (!target) return;
  const flow = inferFlowDariPaymentType(target.paymentType, target.flowTransaksi);
  const berikut = stageBerikutnyaUntukKartu(target.stage, flow);
  if (berikut) {
    updateApproval(id, { stage: berikut });
  } else {
    selesaikanValidasiApproval(id);
  }
}

export function selesaikanValidasiApproval(
  id: string,
  opsi?: { validatedBy?: string; mutasiName?: string | null; mutasiUrl?: string | null }
): void {
  const target = stateSnapshot.find((k) => k.id === id);
  const validatedKartu = target ? selesaikanValidasiKartu(target, opsi) : null;
  persistAndNotify(
    stateSnapshot.map((k) => (k.id === id && validatedKartu ? validatedKartu : k))
  );
  if (typeof window !== 'undefined' && validatedKartu) {
    void fetchOperasionalMutate('PATCH', `/approvals/${encodeURIComponent(id)}`, {
      stage: validatedKartu.stage,
      tervalidasi: validatedKartu.tervalidasi,
      validatedAt: validatedKartu.validatedAt,
      validatedBy: validatedKartu.validatedBy,
      mutasiName: validatedKartu.mutasiName,
      materialItems: validatedKartu.materialItems,
    });
  }
  if (target) {
    catatAktivitas({
      pageKey: '/modul/approval-transactions',
      pageLabel: 'Approval Transactions',
      actor: opsi?.validatedBy || 'Finance Livou',
      actorRole: 'Finance',
      actionType: 'stage',
      actionTitle: 'Menyelesaikan validasi pembayaran',
      entityLabel: target.item || target.judul,
      entityCode: target.noPo || target.workcode || target.id,
      stageBadge: { label: 'SELESAI', tone: 'emerald' },
      fields: [
        { label: 'Validasi', before: 'Menunggu', after: 'Tervalidasi' },
        { label: 'Amount', after: fmtRpLog(target.amount) },
        ...(opsi?.mutasiName ? [{ label: 'Mutasi Bank', after: opsi.mutasiName }] : []),
      ],
    });
  }
}

export function resetApprovalDemo(): void {
  persistAndNotify([...KARTU_APPROVAL_CONTOH]);
}

function getSyncSnapshot(): StatusSinkronisasi {
  return getStatusSinkronisasiGlobal();
}

export function useApprovalStore() {
  const approvals = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const syncStatus = useSyncExternalStore(
    subscribeStatusSinkronisasi,
    getSyncSnapshot,
    getSyncSnapshot
  );

  if (typeof window !== 'undefined' && !sudahCobaSyncApproval) {
    sudahCobaSyncApproval = true;
    void syncApprovalsFromSupabase();
  }

  return {
    approvals,
    syncStatus,
    tambahApproval,
    updateApproval,
    toggleMaterialDatangApproval,
    lanjutStageApproval,
    selesaikanValidasiApproval,
    syncApprovalsFromSupabase,
    resetApprovalDemo,
  };
}
