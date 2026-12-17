import { useMemo, useState } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FLOW_TRANSAKSI, KATEGORI_VENDOR, SOLUSI, SUMBER_PRODUKSI, labelDari } from '@/lib/opsi';
import type { BarisPdff } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisPdff } from '@/lib/masterData';

// Tabel Production Fulfillment membaca kartu Production + White Label yang
// sama dengan papan Progress. Stage hanya memilih kolom; datanya tidak
// dipecah per stage. Bukti berkas dari metadata files (owner_type +
// owner_id persis); tanggal Finance Validate belum persisten sebagai
// field tersendiri, SS mutasi rekeningnya tampil sebagai bukti. Kolom
// Proof Register Plan PDFF hanya tampil bila ada metadata berkasnya —
// belum ada upload UI untuk jenis itu, jadi kolom kosong permanen hanya
// menyesatkan. HPP kosong membawa alasan spesifik per kartu.

export function hppBaris(r: BarisPdff): number | null {
  return r.hpp;
}

export function sellingBaris(r: BarisPdff): number | null {
  return r.sellingPrice;
}

function buatKolom(rows: BarisPdff[]): Record<string, KolomPratinjau<BarisPdff>> {
  return {
    workcodePdff: { key: 'workcodePdff', label: 'Workcode PDFF', value: (r) => r.workcodePdff },
    productName: { key: 'productName', label: 'Product Name', value: (r) => r.productName, lebar: 'max-w-44' },
    fotoProduct: { key: 'fotoProduct', label: 'Photo Product', value: (r) => r.fotoProduct, jenis: 'foto' },
    batch: { key: 'batch', label: 'Batch', value: (r) => r.batch, filterOptions: opsiDariBaris(rows, (r) => r.batch) },
    dateRequest: { key: 'dateRequest', label: 'Date Request', value: (r) => r.dateRequest },
    brand: { key: 'brand', label: 'Brand', value: (r) => r.brand, filterOptions: opsiDariBaris(rows, (r) => r.brand) },
    sourceProduction: {
      key: 'sourceProduction',
      label: 'Source Production',
      value: (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction),
      jenis: 'badge',
      filterOptions: opsiDariBaris(rows, (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction)),
    },
    kategoriVendor: {
      key: 'kategoriVendor',
      label: 'Kategori Vendor',
      value: (r) => labelDari(KATEGORI_VENDOR[r.sourceProduction] ?? [], r.kategoriVendor),
      filterOptions: opsiDariBaris(rows, (r) =>
        labelDari(KATEGORI_VENDOR[r.sourceProduction] ?? [], r.kategoriVendor),
      ),
    },
    namaVendor: {
      key: 'namaVendor',
      label: 'Nama Vendor',
      value: (r) => r.namaVendor,
      lebar: 'max-w-40',
      filterOptions: opsiDariBaris(rows, (r) => r.namaVendor),
    },
    skuDesign: { key: 'skuDesign', label: 'SKU Design', value: (r) => r.skuDesign },
    pic: { key: 'pic', label: 'PIC', value: (r) => r.pic, filterOptions: opsiDariBaris(rows, (r) => r.pic) },
    proofRegisterPlanPdff: { key: 'proofRegisterPlanPdff', label: 'Proof Register Plan PDFF', value: (r) => r.proofRegisterPlanPdff, jenis: 'foto' },
    suratJalan: { key: 'suratJalan', label: 'Surat Jalan', value: (r) => r.suratJalan, jenis: 'foto' },
    buktiCuttingVendor: { key: 'buktiCuttingVendor', label: 'Bukti Cutting Vendor', value: (r) => r.buktiCuttingVendor, jenis: 'foto' },
    cuttingTotalPcs: { key: 'cuttingTotalPcs', label: 'Cutting Total Pcs', value: (r) => r.cuttingTotalPcs, jenis: 'angka' },
    registerCuttingPdff: { key: 'registerCuttingPdff', label: 'Register Cutting PDFF', value: (r) => r.registerCuttingPdff, jenis: 'foto' },
    kodeShipmentLivou: { key: 'kodeShipmentLivou', label: 'Kode Shipment Livou', value: (r) => r.kodeShipmentLivou },
    dateInvoiceLogistic: { key: 'dateInvoiceLogistic', label: 'Date Invoice Logistic', value: (r) => r.dateInvoiceLogistic },
    invoiceLogistic: { key: 'invoiceLogistic', label: 'Invoice Logistic', value: (r) => r.invoiceLogistic, jenis: 'foto' },
    proofPaymentLogistic: { key: 'proofPaymentLogistic', label: 'Proof Payment Logistic', value: (r) => r.proofPaymentLogistic, jenis: 'foto' },
    tanggalTerima: { key: 'tanggalTerima', label: 'Tanggal Terima', value: (r) => r.tanggalTerima },
    jumlahDatang: { key: 'jumlahDatang', label: 'Jumlah Datang', value: (r) => r.jumlahDatang, jenis: 'angka' },
    totalRealPcs: { key: 'totalRealPcs', label: 'Total Real Pcs', value: (r) => r.totalRealPcs, jenis: 'angka' },
    kesesuaianRealStock: {
      key: 'kesesuaianRealStock',
      label: 'Kesesuaian Real Stock',
      value: (r) => r.kesesuaianRealStock,
      jenis: 'badge',
      warna: (r) => (r.kesesuaianRealStock === 'Sesuai' ? 'hijau' : 'merah'),
      filterOptions: opsiDariBaris(rows, (r) => r.kesesuaianRealStock),
    },
    solution: {
      key: 'solution',
      label: 'Solution',
      value: (r) => labelDari(SOLUSI, r.solution),
      filterOptions: opsiDariBaris(rows, (r) => labelDari(SOLUSI, r.solution)),
    },
    logSolution: { key: 'logSolution', label: 'Log Solution', value: (r) => r.logSolution, lebar: 'max-w-56' },
    dateInvoiceProduct: { key: 'dateInvoiceProduct', label: 'Date Invoice Product', value: (r) => r.dateInvoiceProduct },
    invoiceProduct: { key: 'invoiceProduct', label: 'Invoice Product', value: (r) => r.invoiceProduct, jenis: 'foto' },
    flowTransaction: {
      key: 'flowTransaction',
      label: 'Flow Transaction',
      value: (r) => labelDari(FLOW_TRANSAKSI, r.flowTransaction),
      jenis: 'badge',
      filterOptions: opsiDariBaris(rows, (r) => labelDari(FLOW_TRANSAKSI, r.flowTransaction)),
    },
    proofPaymentProduct: { key: 'proofPaymentProduct', label: 'Proof Payment Product', value: (r) => r.proofPaymentProduct, jenis: 'foto' },
    proofReimburse: { key: 'proofReimburse', label: 'Proof Reimburse / Adjustment', value: (r) => r.proofReimburse, jenis: 'foto' },
    proofKalkulasiHpp: { key: 'proofKalkulasiHpp', label: 'Proof Kalkulasi HPP', value: (r) => r.proofKalkulasiHpp, jenis: 'foto' },
    hpp: { key: 'hpp', label: 'HPP', value: (r) => r.hpp, jenis: 'uang' },
    hppAlasan: {
      key: 'hppAlasan',
      label: 'Alasan HPP Kosong',
      value: (r) => r.hppAlasan.join(' '),
      lebar: 'max-w-72',
    },
    proofKalkulasiSellingPrice: { key: 'proofKalkulasiSellingPrice', label: 'Proof Kalkulasi Selling Price', value: (r) => r.proofKalkulasiSellingPrice, jenis: 'foto' },
    sellingPrice: { key: 'sellingPrice', label: 'Selling Price', value: (r) => r.sellingPrice, jenis: 'uang' },
    proofUploadEcommerce: { key: 'proofUploadEcommerce', label: 'Proof Upload E-commerce', value: (r) => r.proofUploadEcommerce, jenis: 'foto' },
    jumlahUploadPos: { key: 'jumlahUploadPos', label: 'Jumlah Upload POS', value: (r) => r.jumlahUploadPos, jenis: 'angka' },
    uploadPos: { key: 'uploadPos', label: 'Upload POS', value: (r) => r.uploadPos, jenis: 'foto' },
    buktiMutasiRekening: { key: 'buktiMutasiRekening', label: 'Bukti Mutasi Rekening', value: (r) => r.buktiMutasiRekening, jenis: 'foto' },
    financeValidateProducts: { key: 'financeValidateProducts', label: 'Finance Validate Products', value: (r) => r.financeValidateProducts, jenis: 'tanggal' },
    financeValidateLogistics: { key: 'financeValidateLogistics', label: 'Finance Validate Logistics', value: (r) => r.financeValidateLogistics, jenis: 'tanggal' },
  };
}

export interface StagePdff {
  id: string;
  label: string;
  ikon: string;
  kunciKolom: string[];
}

const STAGE: StagePdff[] = [
  {
    id: 'propose',
    label: 'Propose Fulfillment',
    ikon: '📜',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'dateRequest', 'pic', 'brand',
      'sourceProduction', 'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
    ],
  },
  {
    id: 'prepare',
    label: 'Prepare Production',
    ikon: '🗃️',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'proofRegisterPlanPdff', 'suratJalan',
    ],
  },
  {
    id: 'cutting',
    label: 'Cutting',
    ikon: '✂️',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'proofRegisterPlanPdff', 'buktiCuttingVendor', 'cuttingTotalPcs', 'registerCuttingPdff',
    ],
  },
  {
    id: 'invoice-logistic',
    label: 'Invoice - Logistic',
    ikon: '✈️',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'kodeShipmentLivou', 'dateInvoiceLogistic', 'invoiceLogistic', 'proofPaymentLogistic',
    ],
  },
  {
    // `receive`, bukan `terima-stock`: id-nya milik domain yang sama dengan
    // kolom 'Receive' di papan. Labelnya tetap kata owner untuk halaman ini.
    id: 'receive',
    label: 'Laporan Terima Stock',
    ikon: '📦',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'proofRegisterPlanPdff', 'cuttingTotalPcs', 'registerCuttingPdff', 'kodeShipmentLivou',
      'tanggalTerima', 'jumlahDatang', 'totalRealPcs', 'kesesuaianRealStock',
      'logSolution', 'solution',
    ],
  },
  {
    id: 'invoice-product',
    label: 'Invoice - Product',
    ikon: '👚',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'kodeShipmentLivou', 'solution',
      'dateInvoiceProduct', 'invoiceProduct', 'proofPaymentProduct',
      'flowTransaction', 'proofReimburse',
    ],
  },
  {
    // `hpp-price`, bukan `calculate-hpp` — id kolom 'HPP & Price' di papan.
    id: 'hpp-price',
    label: 'Calculate HPP & Price',
    ikon: '🧮',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'invoiceLogistic', 'proofPaymentLogistic', 'kodeShipmentLivou', 'solution',
      'invoiceProduct', 'proofPaymentProduct',
      'proofKalkulasiHpp', 'hpp', 'hppAlasan', 'proofKalkulasiSellingPrice', 'sellingPrice',
    ],
  },
  {
    // `upload`, bukan `upload-system` — id kolom 'Upload' di papan.
    id: 'upload',
    label: 'Upload System',
    ikon: '💻',
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'kodeShipmentLivou', 'solution',
      'proofKalkulasiHpp', 'hpp', 'hppAlasan', 'proofKalkulasiSellingPrice', 'sellingPrice',
      'proofUploadEcommerce', 'jumlahUploadPos', 'uploadPos',
    ],
  },
  {
    id: 'finance-validate',
    label: 'Finance Validate',
    ikon: '✅',
    // Sengaja diletakkan terakhir, meski pemeriksaan finance atas invoice
    // sebenarnya terjadi saat stage 4 dan 6 berjalan. Ini tampilan untuk
    // meninjau yang SUDAH diperiksa, bukan tahap yang dikerjakan belakangan.
    //
    // Sembilan kolom pertamanya blok identitas yang sama dengan stage lain —
    // sengaja diulang, karena tanpa workcode dan nama vendor, dua tanggal
    // validasi di sini tidak bisa diketahui milik baris yang mana.
    kunciKolom: [
      'productName', 'fotoProduct', 'batch', 'pic', 'dateRequest',
      'kategoriVendor', 'namaVendor', 'skuDesign', 'workcodePdff',
      'buktiMutasiRekening', 'financeValidateProducts', 'financeValidateLogistics',
    ],
  },
];


export default function ProductionFulfillment() {
  const [stageAktif, setStageAktif] = useState(STAGE[0].id);
  const { data, loading, refreshing, error, refresh } = useMasterData({
    register: true,
    production: true,
    whitelabel: true,
    master: true,
  });
  const rows = useMemo(() => data?.productionFulfillment ?? [], [data]);
  const adaProofRegisterPlan = useMemo(
    () => rows.some((r) => r.proofRegisterPlanPdff !== null),
    [rows],
  );
  const kolom = useMemo(
    () =>
      Object.values(buatKolom(rows)).filter(
        (k) => adaProofRegisterPlan || k.key !== 'proofRegisterPlanPdff',
      ),
    [rows, adaProofRegisterPlan],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Workcode PDFF', get: (r: BarisPdff) => r.workcodePdff },
      { label: 'Product Name', get: (r: BarisPdff) => r.productName },
      { label: 'SKU Design', get: (r: BarisPdff) => r.skuDesign },
      { label: 'Nama Vendor', get: (r: BarisPdff) => r.namaVendor },
    ],
    [],
  );

  return (
    <Tabs value={stageAktif} onValueChange={setStageAktif}>
      <TabsList className="h-auto max-w-full justify-start overflow-x-auto">
        {STAGE.map((s) => (
          <TabsTrigger key={s.id} value={s.id} className="shrink-0 gap-1.5">
            <span aria-hidden="true">{s.ikon}</span>
            {s.label}
          </TabsTrigger>
        ))}
      </TabsList>

      {STAGE.map((s) => (
        <TabsContent key={s.id} value={s.id}>
          <MasterDataState loading={loading} error={error} onRetry={refresh}>
            <TabelPratinjau
              key={s.id}
              rows={rows}
              columns={kolom}
              searchFields={searchFields}
              kunciKolomAktif={s.kunciKolom.filter(
                (k) => adaProofRegisterPlan || k !== 'proofRegisterPlanPdff',
              )}
              searchPlaceholder="Cari workcode PDFF…"
              itemLabel={`PDFF-${s.id}`}
              rowKey={(r) => r.id}
              onRefresh={refresh}
              refreshing={refreshing}
              emptyMessage="Belum ada kartu Production atau White Label di database."
            />
          </MasterDataState>
        </TabsContent>
      ))}
    </Tabs>
  );
}
