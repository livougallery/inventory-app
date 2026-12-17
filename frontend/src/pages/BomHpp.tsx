import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import { JENIS_MATERIAL, KATEGORI_MATERIAL, SCOPE, labelDari } from '@/lib/opsi';
import type { BarisBom } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisBom } from '@/lib/masterData';

// Nama berkas tetap BomHpp.tsx karena BOM.tsx adalah halaman lama.
//
// Baris berasal dari kartu Production + resep Register (snapshot kartu hanya
// cadangan bila produk Register tidak ditemukan). Total Usage dihitung per
// varian yang benar-benar diproduksi; FIFO memakai lapisan batch tersisa dan
// benang tidak masuk Total Cost HPP.
export default function BomHpp() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    register: true,
    production: true,
    master: true,
  });
  const rows = useMemo(() => data?.bomHpp ?? [], [data]);

  const kolom: KolomPratinjau<BarisBom>[] = useMemo(
    () => [
      { key: 'workcodePdff', label: 'Workcode PDFF', value: (r) => r.workcodePdff },
      { key: 'namaProduct', label: 'Nama Product', value: (r) => r.namaProduct, lebar: 'max-w-40' },
      {
        key: 'kategori',
        label: 'Category',
        value: (r) => labelDari(KATEGORI_MATERIAL, r.kategori),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(KATEGORI_MATERIAL, r.kategori)),
      },
      { key: 'kodeMaterial', label: 'Kode Material', value: (r) => r.kodeMaterial },
      {
        key: 'jenisMaterial',
        label: 'Jenis Material',
        value: (r) => labelDari(JENIS_MATERIAL[r.kategori] ?? [], r.jenisMaterial),
        filterOptions: opsiDariBaris(rows, (r) =>
          labelDari(JENIS_MATERIAL[r.kategori] ?? [], r.jenisMaterial),
        ),
      },
      { key: 'namaMaterial', label: 'Nama Material', value: (r) => r.namaMaterial, lebar: 'max-w-48' },
      { key: 'variasiMaterial', label: 'Variasi Material', value: (r) => r.variasiMaterial },
      { key: 'qtyPerUnit', label: 'Qty/Unit', value: (r) => r.qtyPerUnit, jenis: 'angka' },
      {
        key: 'unit',
        label: 'Unit',
        value: (r) => r.unit,
        filterOptions: opsiDariBaris(rows, (r) => r.unit),
      },
      {
        key: 'scope',
        label: 'Scope',
        value: (r) => labelDari(SCOPE, r.scope),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(SCOPE, r.scope)),
      },
      { key: 'appliesTo', label: 'Applies To', value: (r) => r.appliesTo },
      { key: 'jumlahPcs', label: 'Jumlah Pcs', value: (r) => r.jumlahPcs, jenis: 'angka' },
      {
        key: 'fifoPricePerUnit',
        label: 'FIFO Price/Unit',
        value: (r) => r.fifoPricePerUnit,
        jenis: 'uang',
      },
      { key: 'totalUsage', label: 'Total Usage', value: (r) => r.totalUsage, jenis: 'angka' },
      { key: 'totalCost', label: 'Total Cost', value: (r) => r.totalCost, jenis: 'uang' },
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
      { label: 'Workcode PDFF', get: (r: BarisBom) => r.workcodePdff },
      { label: 'Nama Product', get: (r: BarisBom) => r.namaProduct },
      { label: 'Kode Material', get: (r: BarisBom) => r.kodeMaterial },
      { label: 'Nama Material', get: (r: BarisBom) => r.namaMaterial },
      { label: 'Alasan HPP', get: (r: BarisBom) => r.hppAlasan.join(' ') },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari workcode atau material…"
        itemLabel="baris BOM"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada kartu Production dengan BOM di database."
      />
    </MasterDataState>
  );
}
