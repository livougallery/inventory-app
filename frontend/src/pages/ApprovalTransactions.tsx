import { useMemo, useState } from 'react';
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
} from '@/components/reui/kanban';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FLOW_TRANSAKSI_APPROVAL,
  STAGE_APPROVAL,
  flowMetaApproval,
  inferFlowDariPaymentType,
  inisialApproval,
  ringkasDatangApproval,
  stageMetaApproval,
  useApprovalStore,
  type FlowTransaksiId,
  type KartuApproval,
} from '@/lib/approvalStore';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';
import { formatTanggalPo } from '@/lib/materialPoHelpers';
import { cn } from '@/lib/utils';
import { Plus } from 'lucide-react';
import FormApprovalBaru from './approval-transactions/FormApprovalBaru';
import PopupApproval from './approval-transactions/PopupApproval';

function formatTitleCase(teks: string): string {
  if (!teks) return '';
  return teks
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

interface BarisApprovalTabel extends KartuApproval {
  kode_atau_judul: string;
  kategori_label: string;
  sub_jenis_label: string;
  material_ringkas: string;
  workcode_ringkas: string;
  flow_label: string;
  stage_label: string;
  datang_sudah: number;
  datang_total: number;
  tgl_tampil: string;
  status_validasi: string;
}

function BadgeStatusApproval({ kartu }: { kartu: KartuApproval }) {
  const datang = ringkasDatangApproval(kartu);

  return (
    <>
      {datang.totalBaris > 0 && (
        <span
          className={cn(
            'inline-flex w-fit items-center border-transparent px-2 py-0.5 text-[11px] font-medium tabular-nums',
            datang.lengkap
              ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
              : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
          )}
        >
          {datang.lengkap
            ? `Material lengkap ${datang.sudah}/${datang.totalBaris}`
            : `Material datang ${datang.sudah}/${datang.totalBaris}`}
        </span>
      )}

      {kartu.tervalidasi ? (
        <span className="inline-flex w-fit items-center border-transparent bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
          Tervalidasi Finance
        </span>
      ) : !kartu.invoiceName ? (
        <span className="inline-flex w-fit items-center border-transparent bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Invoice belum dilampirkan
        </span>
      ) : (
        <span className="inline-flex w-fit items-center border-transparent bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
          Invoice terlampir
        </span>
      )}
    </>
  );
}

function KartuApprovalItem({
  kartu,
  onBuka,
}: {
  kartu: KartuApproval;
  onBuka: (k: KartuApproval) => void;
}) {
  const jumlahMaterial = kartu.materialItems?.length ?? 0;
  const jumlahWorkcode =
    kartu.workcodes?.length ?? (kartu.workcode ? 1 : 0);

  const subParts = [
    formatTitleCase(kartu.mainCategory),
    kartu.subCategory && kartu.subCategory.toUpperCase() !== kartu.mainCategory.toUpperCase()
      ? formatTitleCase(kartu.subCategory)
      : '',
    kartu.jenisMaterial ? kartu.jenisMaterial : '',
  ].filter(Boolean);
  const subLabel = subParts.join(' • ');

  const tanggalTampil = formatTanggalPo(kartu.tglPo || kartu.tanggal);
  const inisial = inisialApproval(kartu.pic);
  const flowMeta = flowMetaApproval(
    inferFlowDariPaymentType(kartu.paymentType, kartu.flowTransaksi)
  );

  return (
    <button
      type="button"
      data-slot="kartu-approval"
      data-kartu={kartu.id}
      onClick={() => onBuka(kartu)}
      aria-label={`Buka approval ${kartu.noPo || kartu.judul}`}
      className="flex w-full cursor-pointer flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left transition-all hover:-translate-y-0.5 hover:border-foreground/20 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            'text-sm leading-tight font-semibold break-all text-foreground',
            kartu.noPo && 'font-mono'
          )}
        >
          {kartu.noPo || kartu.judul}
        </span>
        {kartu.sumber && kartu.sumber !== 'umum' && kartu.sumber !== 'material' && (
          <span className="shrink-0 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
            {kartu.sumber === 'whitelabel' ? 'WL' : 'PRDN'}
          </span>
        )}
      </div>

      <div className="text-sm leading-tight font-medium text-foreground">{kartu.vendor}</div>

      <div className="text-[11px] text-muted-foreground">{subLabel}</div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        {jumlahMaterial > 0 ? (
          <div>
            <div className="text-[10px] tracking-wide text-muted-foreground uppercase">
              Material
            </div>
            <div className="text-sm font-semibold tabular-nums">{jumlahMaterial} item</div>
          </div>
        ) : (
          <div>
            <div className="text-[10px] tracking-wide text-muted-foreground uppercase">
              Payment
            </div>
            <div className="truncate text-sm font-semibold">{kartu.paymentType}</div>
          </div>
        )}
        <div>
          <div className="text-[10px] tracking-wide text-muted-foreground uppercase">
            Workcode
          </div>
          <div className="text-sm font-semibold tabular-nums">{jumlahWorkcode}</div>
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2 border-t pt-2">
        <span className="text-[10px] tracking-wide text-muted-foreground uppercase">Total</span>
        <span className="text-sm font-semibold tabular-nums">
          Rp {kartu.amount.toLocaleString('id-ID')}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-0.5">
        <span
          className={cn(
            'inline-flex w-fit items-center rounded border px-1.5 py-0.5 text-[10px] font-medium',
            flowMeta.badgeClass
          )}
        >
          {flowMeta.shortLabel}
          {flowMeta.skippedLabels.length > 0 && (
            <span className="ml-1 opacity-75">· {flowMeta.steps.length} tahap</span>
          )}
        </span>
        <BadgeStatusApproval kartu={kartu} />
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] tabular-nums text-muted-foreground">{tanggalTampil}</span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
            {inisial}
          </span>
          <span className="text-[11px] text-muted-foreground">{kartu.pic}</span>
        </span>
      </div>
    </button>
  );
}

export default function ApprovalTransactions() {
  const {
    approvals,
    syncStatus,
    tambahApproval,
    updateApproval,
    toggleMaterialDatangApproval,
    lanjutStageApproval,
    selesaikanValidasiApproval,
    syncApprovalsFromSupabase,
  } = useApprovalStore();

  const [formTerbuka, setFormTerbuka] = useState(false);
  const [terbukaId, setTerbukaId] = useState<string | null>(null);
  const [filterFlow, setFilterFlow] = useState<'semua' | FlowTransaksiId>('semua');

  const kartuTerbuka = useMemo(
    () => approvals.find((a) => a.id === terbukaId) ?? null,
    [approvals, terbukaId]
  );

  const jumlahPerFlow = useMemo(() => {
    const counts: Record<string, number> = { semua: approvals.length };
    for (const f of FLOW_TRANSAKSI_APPROVAL) counts[f.id] = 0;
    for (const k of approvals) {
      const f = inferFlowDariPaymentType(k.paymentType, k.flowTransaksi);
      counts[f] = (counts[f] ?? 0) + 1;
    }
    return counts;
  }, [approvals]);

  const approvalsTersaring = useMemo(() => {
    if (filterFlow === 'semua') return approvals;
    return approvals.filter(
      (k) => inferFlowDariPaymentType(k.paymentType, k.flowTransaksi) === filterFlow
    );
  }, [approvals, filterFlow]);

  const perStage = useMemo(() => {
    const grouped: Record<string, KartuApproval[]> = {};
    for (const s of STAGE_APPROVAL) {
      grouped[s.id] = [];
    }
    for (const item of approvalsTersaring) {
      if (grouped[item.stage]) {
        grouped[item.stage].push(item);
      }
    }
    return grouped;
  }, [approvalsTersaring]);

  const existingNoPos = useMemo(
    () => approvals.map((a) => a.noPo).filter((n): n is string => Boolean(n)),
    [approvals]
  );

  // Data baris untuk Tab Table List (gabungan seluruh PO Material & Transaksi Approval)
  const barisTabel = useMemo<BarisApprovalTabel[]>(
    () =>
      approvalsTersaring.map((k) => {
        const ringkas = ringkasDatangApproval(k);
        const materialRingkas =
          k.materialItems && k.materialItems.length > 0
            ? k.materialItems
                .filter((b) => b.nama.trim() !== '')
                .map((b) => (b.varian ? `${b.nama} ${b.varian}` : b.nama))
                .join(', ')
            : k.item || '—';
        const wcList = k.workcodes?.length ? k.workcodes : k.workcode ? [k.workcode] : [];
        const subJenis = [
          k.subCategory && k.subCategory.toUpperCase() !== k.mainCategory.toUpperCase()
            ? formatTitleCase(k.subCategory)
            : '',
          k.jenisMaterial || '',
        ]
          .filter(Boolean)
          .join(' • ');
        const flowMeta = flowMetaApproval(
          inferFlowDariPaymentType(k.paymentType, k.flowTransaksi)
        );

        return {
          ...k,
          kode_atau_judul: k.noPo || k.judul,
          kategori_label: formatTitleCase(k.mainCategory),
          sub_jenis_label: subJenis || '—',
          material_ringkas: materialRingkas,
          workcode_ringkas: wcList.join(', ') || '—',
          flow_label: flowMeta.shortLabel,
          stage_label: stageMetaApproval(k.stage).label,
          datang_sudah: ringkas.sudah,
          datang_total: ringkas.totalBaris,
          tgl_tampil: formatTanggalPo(k.tglPo || k.tanggal),
          status_validasi: k.tervalidasi ? 'Tervalidasi' : 'Menunggu',
        };
      }),
    [approvalsTersaring]
  );

  const columns = useMemo<KolomPratinjau<BarisApprovalTabel>[]>(
    () => [
      { key: 'kode_atau_judul', label: 'No. PO / Judul', value: (r) => r.kode_atau_judul },
      {
        key: 'vendor',
        label: 'Vendor',
        value: (r) => r.vendor,
        filterOptions: [...new Set(barisTabel.map((r) => r.vendor))].sort((a, b) =>
          a.localeCompare(b, 'id')
        ),
      },
      {
        key: 'kategori',
        label: 'Kategori',
        value: (r) => r.kategori_label,
        jenis: 'badge',
        filterOptions: [...new Set(barisTabel.map((r) => r.kategori_label))].sort((a, b) =>
          a.localeCompare(b, 'id')
        ),
      },
      { key: 'sub_jenis', label: 'Sub / Jenis', value: (r) => r.sub_jenis_label },
      {
        key: 'material',
        label: 'Item / Material',
        value: (r) => r.material_ringkas,
        lebar: 'max-w-72',
      },
      {
        key: 'workcode',
        label: 'Workcode',
        value: (r) => r.workcode_ringkas,
        lebar: 'max-w-64',
      },
      {
        key: 'flow',
        label: 'Flow Transaksi',
        value: (r) => r.flow_label,
        jenis: 'badge',
        filterOptions: FLOW_TRANSAKSI_APPROVAL.map((f) => f.shortLabel),
      },
      {
        key: 'stage',
        label: 'Tahap',
        value: (r) => r.stage_label,
        jenis: 'badge',
        filterOptions: STAGE_APPROVAL.map((s) => s.label),
      },
      {
        key: 'datang',
        label: 'Material Datang',
        value: (r) => (r.datang_total > 0 ? r.datang_sudah : -1),
        render: (r) =>
          r.datang_total > 0 ? (
            <span className="whitespace-nowrap tabular-nums">
              <span className="font-medium">{r.datang_sudah}</span>
              <span className="text-muted-foreground">/{r.datang_total}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      { key: 'tgl_po', label: 'Tgl PO / Transaksi', value: (r) => r.tgl_tampil },
      { key: 'total', label: 'Total', value: (r) => r.amount, jenis: 'uang' },
      {
        key: 'status_validasi',
        label: 'Validasi Finance',
        value: (r) => r.status_validasi,
        jenis: 'badge',
        filterOptions: ['Tervalidasi', 'Menunggu'],
      },
      { key: 'pic', label: 'PIC', value: (r) => r.pic },
    ],
    [barisTabel]
  );

  const searchFields = useMemo(
    () => [
      { label: 'No. PO / Judul', get: (r: BarisApprovalTabel) => r.kode_atau_judul },
      { label: 'Vendor', get: (r: BarisApprovalTabel) => r.vendor },
      { label: 'Item / Material', get: (r: BarisApprovalTabel) => r.material_ringkas },
      { label: 'Workcode', get: (r: BarisApprovalTabel) => r.workcode_ringkas },
    ],
    []
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Approval Transactions</h1>
          <p className="text-sm text-muted-foreground">
            Pelacakan pembelian material, approval pembayaran &amp; validasi finance otomatis ({STAGE_APPROVAL.length} tahap • {approvals.length} transaksi)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SyncStatusBadge
            status={syncStatus}
            onRefresh={() => void syncApprovalsFromSupabase()}
          />
          <Button
            type="button"
            className="rounded-full px-5"
            onClick={() => setFormTerbuka(true)}
          >
            <Plus className="mr-1.5 size-4" />
            Create Approval
          </Button>
        </div>
      </div>

      {/* Flow Transaksi Filter Strip */}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Filter flow transaksi"
      >
        <button
          type="button"
          aria-pressed={filterFlow === 'semua'}
          onClick={() => setFilterFlow('semua')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
            filterFlow === 'semua'
              ? 'border-foreground bg-foreground text-background'
              : 'border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground'
          )}
        >
          <span>Semua Flow</span>
          <span
            className={cn(
              'tabular-nums text-[11px]',
              filterFlow === 'semua' ? 'text-background/80' : 'text-muted-foreground'
            )}
          >
            {jumlahPerFlow.semua ?? 0}
          </span>
        </button>
        {FLOW_TRANSAKSI_APPROVAL.map((f) => {
          const aktif = filterFlow === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={aktif}
              onClick={() => setFilterFlow(f.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                aktif
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground'
              )}
            >
              <span>{f.shortLabel}</span>
              <span
                className={cn(
                  'tabular-nums text-[11px]',
                  aktif ? 'text-background/80' : 'text-muted-foreground'
                )}
              >
                {jumlahPerFlow[f.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <Tabs defaultValue="papan">
        <TabsList>
          <TabsTrigger value="papan">Papan</TabsTrigger>
          <TabsTrigger value="daftar">Daftar Transaksi &amp; PO</TabsTrigger>
        </TabsList>

        <TabsContent value="papan" className="mt-4">
          <Kanban value={perStage} onValueChange={() => {}} getItemValue={(k) => k.id}>
            <KanbanBoard className="grid grid-cols-1 items-start gap-3 pb-4 lg:grid-cols-4">
              {STAGE_APPROVAL.map((stage) => {
                const items = perStage[stage.id] ?? [];
                return (
                  <KanbanColumn
                    key={stage.id}
                    value={stage.id}
                    className="min-w-0 gap-0 rounded-xl border bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className={cn('h-2 w-2 shrink-0 rounded-full', stage.warna)}
                          aria-hidden="true"
                        />
                        <span className="text-xs leading-tight font-semibold text-foreground">
                          {stage.label}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-background px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                        {items.length}
                      </span>
                    </div>

                    <KanbanColumnContent value={stage.id} className="min-h-[160px] gap-2 px-2 pb-2">
                      {items.map((kartu) => (
                        <KartuApprovalItem
                          key={kartu.id}
                          kartu={kartu}
                          onBuka={(k) => setTerbukaId(k.id)}
                        />
                      ))}

                      {items.length === 0 && (
                        <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">
                          Tidak ada kartu.
                        </p>
                      )}
                    </KanbanColumnContent>
                  </KanbanColumn>
                );
              })}
            </KanbanBoard>
          </Kanban>
        </TabsContent>

        <TabsContent value="daftar" className="mt-4">
          <TabelPratinjau
            rows={barisTabel}
            columns={columns}
            searchFields={searchFields}
            searchPlaceholder="Cari no. PO, judul, vendor, material, atau workcode…"
            itemLabel="transaksi"
            rowKey={(r) => r.id}
            onRowClick={(r) => setTerbukaId(r.id)}
            emptyMessage="Belum ada transaksi approval."
          />
        </TabsContent>
      </Tabs>

      {/* Create Approval Modal */}
      <Dialog open={formTerbuka} onOpenChange={setFormTerbuka}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader className="sr-only">
            <DialogTitle>New transaction request</DialogTitle>
          </DialogHeader>
          {formTerbuka && (
            <FormApprovalBaru
              existingNoPos={existingNoPos}
              existingApprovals={approvals}
              onBatal={() => setFormTerbuka(false)}
              onSimpan={(data) => {
                tambahApproval(data);
                setFormTerbuka(false);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Approval Detail & Progression Modal */}
      <PopupApproval
        kartu={kartuTerbuka}
        onTutup={() => setTerbukaId(null)}
        onLanjutStage={(id) => lanjutStageApproval(id)}
        onSelesaikanValidasi={(id, mutasiName, mutasiUrl) =>
          selesaikanValidasiApproval(id, { mutasiName, mutasiUrl })
        }
        onToggleDatang={(id, itemIdx, sudah) => toggleMaterialDatangApproval(id, itemIdx, sudah)}
        onUpdate={(id, patch) => updateApproval(id, patch)}
      />
    </div>
  );
}
