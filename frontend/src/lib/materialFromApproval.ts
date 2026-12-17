import type { KartuApproval } from './approvalStore';

export interface BarisMaterialMaster {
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

function mapSubCategoryKeKategoriMaster(subCategory: string): string {
  const s = subCategory.trim().toUpperCase();
  if (s === 'KAIN') return 'fabric';
  if (s === 'PRODUCT FULFILLMENT' || s === 'CMT COST') return 'cmt_cost';
  return 'accessories';
}

function mapJenisKeKodeMaster(jenisMaterial?: string): string {
  const j = (jenisMaterial ?? '').trim().toLowerCase();
  if (!j) return '';
  if (j === 'roll') return 'roll';
  if (j === 'ecer') return 'ecer';
  if (j === 'kancing') return 'kancing';
  if (j === 'resleting') return 'resleting';
  return jenisMaterial?.trim() ?? '';
}

function mapUnitMaster(satuan: string): string {
  const s = satuan.trim().toLowerCase();
  if (s === 'm') return 'meter';
  return satuan.trim() || 'pcs';
}

function mapPaymentKeFlowMaster(paymentType: string): string {
  const p = paymentType.trim().toLowerCase();
  if (p.includes('reimburse')) return 'reimbursement';
  if (p.includes('transfer') || p.includes('virtual')) return 'livou_transfer';
  return '';
}

/**
 * Menurunkan baris Master Data > Material secara langsung dari transaksi
 * Approval Transactions berkategori MATERIAL.
 * Setiap baris variasi pada 1 nota menjadi satu baris material terhubung
 * lengkap dengan status Invoice, Mutasi SS, dan Finance Validation.
 */
export function turunkanBarisMaterialDariApproval(
  approvals: readonly KartuApproval[],
  idOffset: number = 1000
): BarisMaterialMaster[] {
  const hasil: BarisMaterialMaster[] = [];
  let seq = idOffset;

  for (const kartu of approvals) {
    if (kartu.mainCategory.toUpperCase() !== 'MATERIAL') continue;
    const items = kartu.materialItems ?? [];
    if (items.length === 0) continue;

    const kategori = mapSubCategoryKeKategoriMaster(kartu.subCategory);
    const jenis = mapJenisKeKodeMaster(kartu.jenisMaterial);
    const workcode =
      (kartu.workcodes && kartu.workcodes.length > 0
        ? kartu.workcodes.join(', ')
        : kartu.workcode) ||
      kartu.noPo ||
      kartu.id;
    const flowTransaction = mapPaymentKeFlowMaster(kartu.paymentType);
    const financeValidation = kartu.tervalidasi ? (kartu.validatedAt || kartu.tanggal) : '';

    for (const item of items) {
      if (!item.nama.trim()) continue;
      hasil.push({
        id: seq++,
        tanggal: kartu.tglPo || kartu.tanggal,
        kategori,
        workcode,
        jenis,
        nama: item.nama,
        foto: null,
        variasi: item.varian || '—',
        hargaPerUnit: item.harga,
        qty: item.qty,
        unit: mapUnitMaster(item.satuan),
        supplier: kartu.vendor,
        pic: kartu.pic,
        flowTransaction,
        lokasi: item.datang ? 'Livou HQ Office' : 'Konveksi',
        proofOfInvoice: kartu.invoiceName,
        mutasiSs: kartu.mutasiName,
        financeValidation,
      });
    }
  }

  return hasil;
}
