import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import { FLOW_TRANSAKSI, JENIS_MATERIAL, KATEGORI_MATERIAL, labelDari } from '@/lib/opsi';
import type { BarisMaterial } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisMaterial } from '@/lib/masterData';

// Tabel Material membaca material master + PO lama + item papan PO
// (poTransactions). Item papan tampil walau belum datang, dengan status
// stage-nya; dedupe per id penuh po-board:card:item di mapper, dan
// item belum datang tidak menutupi baris stok master. Nota/mutasi dari
// metadata files. Material baru yang belum punya transaksi tetap tampil
// sebagai baris master.
export default function Material() {
  const { data, loading, refreshing, error, refresh } = useMasterData({ master: true });
  const rows = useMemo(() => data?.material ?? [], [data]);

  const kolom: KolomPratinjau<BarisMaterial>[] = useMemo(
    () => [
      { key: 'tanggal', label: 'Date Transaction', value: (r) => r.tanggal },
      {
        key: 'status',
        label: 'Stage PO',
        value: (r) => r.status,
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => r.status),
      },
      {
        key: 'sumber',
        label: 'Sumber',
        value: (r) => r.sumber,
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => r.sumber),
      },
      { key: 'workcode', label: 'Workcode', value: (r) => r.workcode },
      {
        key: 'kategori',
        label: 'Category',
        value: (r) => labelDari(KATEGORI_MATERIAL, r.kategori),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(KATEGORI_MATERIAL, r.kategori)),
      },
      {
        key: 'jenis',
        label: 'Jenis',
        value: (r) => labelDari(JENIS_MATERIAL[r.kategori] ?? [], r.jenis),
        filterOptions: opsiDariBaris(rows, (r) =>
          labelDari(JENIS_MATERIAL[r.kategori] ?? [], r.jenis),
        ),
      },
      { key: 'nama', label: 'Nama', value: (r) => r.nama, lebar: 'max-w-56' },
      { key: 'foto', label: 'Foto', value: (r) => r.foto, jenis: 'foto' },
      { key: 'variasi', label: 'Variasi', value: (r) => r.variasi },
      { key: 'qty', label: 'Qty', value: (r) => r.qty, jenis: 'angka' },
      {
        key: 'unit',
        label: 'Unit',
        value: (r) => r.unit,
        filterOptions: opsiDariBaris(rows, (r) => r.unit),
      },
      { key: 'hargaPerUnit', label: 'Price/Unit', value: (r) => r.hargaPerUnit, jenis: 'uang' },
      {
        key: 'supplier',
        label: 'Supplier',
        value: (r) => r.supplier,
        lebar: 'max-w-44',
        filterOptions: opsiDariBaris(rows, (r) => r.supplier),
      },
      {
        key: 'pic',
        label: 'PIC',
        value: (r) => r.pic,
        filterOptions: opsiDariBaris(rows, (r) => r.pic),
      },
      {
        key: 'flowTransaction',
        label: 'Flow Transaction',
        value: (r) => labelDari(FLOW_TRANSAKSI, r.flowTransaction),
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => labelDari(FLOW_TRANSAKSI, r.flowTransaction)),
      },
      {
        key: 'lokasi',
        label: 'Lokasi Barang',
        value: (r) => r.lokasi,
        filterOptions: opsiDariBaris(rows, (r) => r.lokasi),
      },
      { key: 'proofOfInvoice', label: 'Proof of Invoice', value: (r) => r.proofOfInvoice, jenis: 'foto' },
      { key: 'mutasiSs', label: 'Mutasi SS', value: (r) => r.mutasiSs, jenis: 'foto' },
      {
        key: 'financeValidation',
        label: 'Finance Validation',
        value: (r) => r.financeValidation,
        jenis: 'tanggal',
      },
    ],
    [rows],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Nama', get: (r: BarisMaterial) => r.nama },
      { label: 'Workcode', get: (r: BarisMaterial) => r.workcode },
      { label: 'Supplier', get: (r: BarisMaterial) => r.supplier },
      { label: 'Stage PO', get: (r: BarisMaterial) => r.status },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari material…"
        itemLabel="material"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada material di database."
      />
    </MasterDataState>
  );
}
