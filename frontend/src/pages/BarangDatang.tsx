import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import { KATEGORI_VENDOR, SUMBER_PRODUKSI, labelDari } from '@/lib/opsi';
import type { BarisBarangDatang } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisBarangDatang } from '@/lib/masterData';

// Hanya kedatangan final dari kartu Progress yang menjadi baris. Draft belum
// merupakan barang masuk. Bukti terima/surat jalan per kedatangan dari
// metadata files (master-data).
export default function BarangDatang() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    production: true,
    whitelabel: true,
    master: true,
  });
  const rows = useMemo(() => data?.barangDatang ?? [], [data]);

  const kolom: KolomPratinjau<BarisBarangDatang>[] = useMemo(
    () => [
      { key: 'workcodePdff', label: 'Workcode PDFF', value: (r) => r.workcodePdff },
      { key: 'namaProduct', label: 'Nama Product', value: (r) => r.namaProduct, lebar: 'max-w-40' },
      {
        key: 'warnaProduct',
        label: 'Warna Product',
        value: (r) => r.warnaProduct,
        filterOptions: opsiDariBaris(rows, (r) => r.warnaProduct),
      },
      {
        key: 'sizeProduct',
        label: 'Size Product',
        value: (r) => r.sizeProduct,
        filterOptions: opsiDariBaris(rows, (r) => r.sizeProduct),
      },
      {
        key: 'brand',
        label: 'Brand',
        value: (r) => r.brand,
        filterOptions: opsiDariBaris(rows, (r) => r.brand),
      },
      {
        key: 'sourceProduction',
        label: 'Source Production',
        value: (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction)),
      },
      {
        key: 'kategoriVendor',
        label: 'Kategori Vendor',
        value: (r) => labelDari(KATEGORI_VENDOR[r.sourceProduction] ?? [], r.kategoriVendor),
        filterOptions: opsiDariBaris(rows, (r) =>
          labelDari(KATEGORI_VENDOR[r.sourceProduction] ?? [], r.kategoriVendor),
        ),
      },
      {
        key: 'supplier',
        label: 'Supplier',
        value: (r) => r.supplier,
        lebar: 'max-w-40',
        filterOptions: opsiDariBaris(rows, (r) => r.supplier),
      },
      { key: 'tanggalTerima', label: 'Tanggal Terima', value: (r) => r.tanggalTerima },
      { key: 'buktiTerima', label: 'Bukti Terima', value: (r) => r.buktiTerima, jenis: 'foto' },
      { key: 'suratJalan', label: 'Surat Jalan', value: (r) => r.suratJalan, jenis: 'foto' },
      { key: 'suratJalanQty', label: 'Surat Jalan Qty', value: (r) => r.suratJalanQty, jenis: 'angka' },
      { key: 'realTerimaQty', label: 'Real Terima Qty', value: (r) => r.realTerimaQty, jenis: 'angka' },
      {
        key: 'kondisiTerakhir',
        label: 'Kondisi Terakhir',
        value: (r) => r.kondisiTerakhir,
        jenis: 'badge',
        warna: (r) => (r.kondisiTerakhir === 'Sesuai' ? 'hijau' : 'merah'),
        filterOptions: opsiDariBaris(rows, (r) => r.kondisiTerakhir),
      },
      {
        key: 'registerStockToPdff',
        label: 'Register Stock to PDFF',
        value: (r) => r.registerStockToPdff,
        jenis: 'foto',
      },
      { key: 'uploadPos', label: 'Upload POS', value: (r) => r.uploadPos, jenis: 'foto' },
    ],
    [rows],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Workcode PDFF', get: (r: BarisBarangDatang) => r.workcodePdff },
      { label: 'Nama Product', get: (r: BarisBarangDatang) => r.namaProduct },
      { label: 'Supplier', get: (r: BarisBarangDatang) => r.supplier },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari workcode atau produk…"
        itemLabel="penerimaan"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada kedatangan final di Progress."
      />
    </MasterDataState>
  );
}
