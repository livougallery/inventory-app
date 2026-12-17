import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import { SUMBER_PRODUKSI, labelDari } from '@/lib/opsi';
import type { BarisProduct } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisProduct } from '@/lib/masterData';

// Register adalah sumber utama. Varian dari kartu Progress yang belum ada di
// Register ikut ditambahkan, tanpa menduplikasi varian yang sama.
export default function Product() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    register: true,
    production: true,
    whitelabel: true,
  });
  const rows = useMemo(() => data?.product ?? [], [data]);

  const kolom: KolomPratinjau<BarisProduct>[] = useMemo(
    () => [
      {
        key: 'sourceProduction',
        label: 'Source Production',
        value: (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(SUMBER_PRODUKSI, r.sourceProduction)),
      },
      { key: 'kode', label: 'Kode (SKU)', value: (r) => r.kode },
      { key: 'nama', label: 'Nama', value: (r) => r.nama, lebar: 'max-w-52' },
      { key: 'foto', label: 'Foto', value: (r) => r.foto, jenis: 'foto' },
      {
        key: 'brand',
        label: 'Brand',
        value: (r) => r.brand,
        filterOptions: opsiDariBaris(rows, (r) => r.brand),
      },
      { key: 'registerDate', label: 'Register Date', value: (r) => r.registerDate },
      {
        key: 'warna',
        label: 'Warna',
        value: (r) => r.warna,
        filterOptions: opsiDariBaris(rows, (r) => r.warna),
      },
      {
        key: 'size',
        label: 'Size',
        value: (r) => r.size,
        filterOptions: opsiDariBaris(rows, (r) => r.size),
      },
    ],
    [rows],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Nama', get: (r: BarisProduct) => r.nama },
      { label: 'Kode', get: (r: BarisProduct) => r.kode },
      { label: 'Brand', get: (r: BarisProduct) => r.brand },
      { label: 'Warna', get: (r: BarisProduct) => r.warna },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari produk…"
        itemLabel="produk"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada produk di Register atau Progress."
      />
    </MasterDataState>
  );
}
