import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import type { BarisHpp } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisHpp } from '@/lib/masterData';
export const barisContoh: BarisHpp[] = [];

// Nama berkas tetap HppPratinjau.tsx karena HPP.tsx adalah halaman lain dan
// filesystem Windows tidak membedakan huruf besar-kecil.
//
// HPP dihitung mapper dari total pembayaran kartu White Label. Shipment lama
// hanya memperkaya kurs/supplier/gram bila kode shipmentnya cocok persis.
// Bukti dari metadata files; HPP kosong membawa alasan spesifik.
export default function HppPratinjau() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    whitelabel: true,
    master: true,
  });
  const rows = useMemo(() => data?.hpp ?? [], [data]);

  const kolom: KolomPratinjau<BarisHpp>[] = useMemo(
    () => [
      { key: 'codeShipment', label: 'Code Shipment', value: (r) => r.codeShipment },
      {
        key: 'currency',
        label: 'Currency',
        value: (r) => r.currency,
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => r.currency),
      },
      { key: 'pricePerKg', label: 'Price/kg', value: (r) => r.pricePerKg, jenis: 'uang' },
      { key: 'totalKg', label: 'Total kg', value: (r) => r.totalKg, jenis: 'angka' },
      {
        key: 'totalPaymentLogistic',
        label: 'Total Payment Logistic',
        value: (r) => r.totalPaymentLogistic,
        jenis: 'uang',
      },
      {
        key: 'actualIdrPaidLogistic',
        label: 'Actual IDR Paid (Logistic)',
        value: (r) => r.actualIdrPaidLogistic,
        jenis: 'uang',
      },
      { key: 'proofNotaLogistic', label: 'Proof Nota Logistic', value: (r) => r.proofNotaLogistic, jenis: 'foto' },
      {
        key: 'proofPaymentLogistic',
        label: 'Proof Payment Logistic',
        value: (r) => r.proofPaymentLogistic,
        jenis: 'foto',
      },
      {
        key: 'namaSupplier',
        label: 'Nama Supplier',
        value: (r) => r.namaSupplier,
        lebar: 'max-w-44',
        filterOptions: opsiDariBaris(rows, (r) => r.namaSupplier),
      },
      { key: 'skuSupplier', label: 'SKU Supplier', value: (r) => r.skuSupplier },
      { key: 'totalPcs', label: 'Total Pcs', value: (r) => r.totalPcs, jenis: 'angka' },
      { key: 'totalPrice', label: 'Total Price', value: (r) => r.totalPrice, jenis: 'angka' },
      {
        key: 'actualIdrPaidProduct',
        label: 'Actual IDR Paid (Product)',
        value: (r) => r.actualIdrPaidProduct,
        jenis: 'uang',
      },
      { key: 'proofNotaProduct', label: 'Proof Nota Product', value: (r) => r.proofNotaProduct, jenis: 'foto' },
      {
        key: 'proofPaymentProduct',
        label: 'Proof Payment Product',
        value: (r) => r.proofPaymentProduct,
        jenis: 'foto',
      },
      { key: 'workcodePdff', label: 'Workcode PDFF', value: (r) => r.workcodePdff },
      { key: 'namaProduct', label: 'Nama Product', value: (r) => r.namaProduct, lebar: 'max-w-40' },
      { key: 'pcs', label: 'Pcs', value: (r) => r.pcs, jenis: 'angka' },
      { key: 'pricePerPcs', label: 'Price/pcs', value: (r) => r.pricePerPcs, jenis: 'angka' },
      { key: 'kurs', label: 'Kurs', value: (r) => r.kurs, jenis: 'angka' },
      { key: 'gramPerPcs', label: 'Gram/pcs', value: (r) => r.gramPerPcs, jenis: 'angka' },
      { key: 'hppFinalPerPcs', label: 'HPP Final/pcs', value: (r) => r.hpp, jenis: 'uang' },
      {
        key: 'hppAlasan',
        label: 'Alasan HPP Kosong',
        value: (r) => r.hppAlasan.join(' '),
        lebar: 'max-w-72',
      },
    ],
    [rows],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Code Shipment', get: (r: BarisHpp) => r.codeShipment },
      { label: 'Workcode PDFF', get: (r: BarisHpp) => r.workcodePdff },
      { label: 'Nama Product', get: (r: BarisHpp) => r.namaProduct },
      { label: 'Nama Supplier', get: (r: BarisHpp) => r.namaSupplier },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari shipment atau SKU…"
        itemLabel="baris HPP"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada kartu White Label atau shipment di database."
      />
    </MasterDataState>
  );
}
