import { useMemo } from 'react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { opsiDariBaris } from '@/lib/filterTabel';
import MasterDataState from '@/components/MasterDataState';
import type { BarisWhitelabel } from '@/lib/masterData';
import { useMasterData } from '@/lib/useMasterData';

export type { BarisWhitelabel } from '@/lib/masterData';

// Satu baris per kartu White Label, diperkaya shipment lama hanya bila kode
// shipmentnya sama persis. City-Country belum tersimpan; bukti invoice/
// pembayaran dari metadata files.
export default function Whitelabel() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    whitelabel: true,
    master: true,
  });
  const rows = useMemo(() => data?.whitelabel ?? [], [data]);

  const kolom: KolomPratinjau<BarisWhitelabel>[] = useMemo(
    () => [
      { key: 'codeShipment', label: 'Code Shipment', value: (r) => r.codeShipment },
      {
        key: 'cityCountry',
        label: 'City-Country',
        value: (r) => r.cityCountry,
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => r.cityCountry),
      },
      {
        key: 'currency',
        label: 'Currency',
        value: (r) => r.currency,
        jenis: 'badge',
        filterOptions: opsiDariBaris(rows, (r) => r.currency),
      },
      {
        key: 'logisticName',
        label: 'Logistic Name',
        value: (r) => r.logisticName,
        filterOptions: opsiDariBaris(rows, (r) => r.logisticName),
      },
      { key: 'noInvoiceLogistic', label: 'No Invoice Logistic', value: (r) => r.noInvoiceLogistic },
      {
        key: 'dateInvoiceLogistic',
        label: 'Date Invoice Logistic',
        value: (r) => r.dateInvoiceLogistic,
      },
      { key: 'invoiceLogistic', label: 'Invoice Logistic', value: (r) => r.invoiceLogistic, jenis: 'foto' },
      {
        key: 'proofPaymentLogistic',
        label: 'Proof Payment Logistic',
        value: (r) => r.proofPaymentLogistic,
        jenis: 'foto',
      },
      { key: 'workcodePdff', label: 'Workcode PDFF', value: (r) => r.workcodePdff },
    ],
    [rows],
  );

  const searchFields = useMemo(
    () => [
      { label: 'Code Shipment', get: (r: BarisWhitelabel) => r.codeShipment },
      { label: 'No Invoice', get: (r: BarisWhitelabel) => r.noInvoiceLogistic },
      { label: 'Logistic', get: (r: BarisWhitelabel) => r.logisticName },
      { label: 'Workcode PDFF', get: (r: BarisWhitelabel) => r.workcodePdff },
    ],
    [],
  );

  return (
    <MasterDataState loading={loading} error={error} onRetry={refresh}>
      <TabelPratinjau
        rows={rows}
        columns={kolom}
        searchFields={searchFields}
        searchPlaceholder="Cari shipment…"
        itemLabel="shipment"
        rowKey={(r) => r.id}
        onRefresh={refresh}
        refreshing={refreshing}
        emptyMessage="Belum ada kartu White Label atau shipment di database."
      />
    </MasterDataState>
  );
}
