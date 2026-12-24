import { Link } from 'react-router-dom';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/reui/stepper';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  aksiLabelUntukKartu,
  flowMetaApproval,
  inferFlowDariPaymentType,
  ringkasDatangApproval,
  stageBerikutnyaUntukKartu,
  stageMetaApproval,
  stagesUntukFlow,
  type KartuApproval,
} from '@/lib/approvalStore';
import { formatTanggalPo } from '@/lib/materialPoHelpers';
import { cn } from '@/lib/utils';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Upload,
} from 'lucide-react';
import type { ReactNode } from 'react';

function DetailField({
  label,
  value,
  mono,
  children,
  className,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="text-sm font-semibold text-foreground">{label}</div>
      <div
        className={cn(
          'flex min-h-9 items-center rounded-lg border border-input bg-muted/20 px-3 py-2 text-xs text-foreground',
          mono && 'font-mono',
          'tabular-nums'
        )}
      >
        {children ?? (value && value.trim() !== '' ? value : '—')}
      </div>
    </div>
  );
}

export default function PopupApproval({
  kartu,
  onTutup,
  onLanjutStage,
  onSelesaikanValidasi,
  onToggleDatang,
  onUpdate,
}: {
  kartu: KartuApproval | null;
  onTutup: () => void;
  onLanjutStage: (id: string) => void;
  onSelesaikanValidasi: (id: string, mutasiName?: string | null, mutasiUrl?: string | null) => void;
  onToggleDatang?: (id: string, itemIdx: number, sudah: boolean) => void;
  onUpdate: (id: string, patch: Partial<KartuApproval>) => void;
}) {
  if (!kartu) return null;

  const flow = inferFlowDariPaymentType(kartu.paymentType, kartu.flowTransaksi);
  const flowMeta = flowMetaApproval(flow);
  const activeStages = stagesUntukFlow(flow).map((id) => stageMetaApproval(id));
  const nextStage = stageBerikutnyaUntukKartu(kartu.stage, flow);
  const aksiLabel = aksiLabelUntukKartu(kartu.stage, flow);
  const currentIdx = Math.max(
    0,
    activeStages.findIndex((s) => s.id === kartu.stage)
  );
  const stepperValue = kartu.tervalidasi ? activeStages.length + 1 : currentIdx + 1;
  const workcodeList = kartu.workcodes?.length
    ? kartu.workcodes
    : kartu.workcode
      ? [kartu.workcode]
      : [];
  const ringkasDatang = ringkasDatangApproval(kartu);

  return (
    <Dialog
      open={Boolean(kartu)}
      onOpenChange={(open) => {
        if (!open) onTutup();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        {/* Horizontal Stepper matching Production Fulfillment TrailStage */}
        <div className="border-b pb-4 pr-10">
          <div className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Stepper
              value={stepperValue}
              className="w-full min-w-max"
              indicators={{ completed: <Check className="size-3" aria-hidden /> }}
            >
              <StepperNav className="flex gap-1">
                {activeStages.map((s, i) => (
                  <StepperItem key={s.id} step={i + 1} className="relative shrink-0">
                    <StepperTrigger
                      aria-label={s.label}
                      className="pointer-events-none gap-1.5"
                    >
                      <StepperIndicator className="size-7 text-xs">{i + 1}</StepperIndicator>
                      <StepperTitle className="whitespace-nowrap text-[13px]">
                        {s.label}
                      </StepperTitle>
                    </StepperTrigger>
                    {i < activeStages.length - 1 && (
                      <StepperSeparator className="mx-1.5 min-w-8 flex-1 data-[state=completed]:bg-primary" />
                    )}
                  </StepperItem>
                ))}
              </StepperNav>
            </Stepper>
          </div>
        </div>

        <DialogHeader className="pt-1">
          <DialogTitle className="text-lg font-semibold text-foreground">
            {kartu.noPo ? `${kartu.noPo} — ${kartu.vendor}` : kartu.judul}
          </DialogTitle>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span
              className={cn(
                'inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium',
                flowMeta.badgeClass
              )}
            >
              Flow: {flowMeta.shortLabel} ({activeStages.length} tahap)
            </span>
            {flowMeta.skippedLabels.length > 0 && (
              <span className="text-xs text-muted-foreground">
                Melewati: {flowMeta.skippedLabels.join(', ')}
              </span>
            )}
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {/* Detail Fields: label lebih besar dari isi, isi di dalam kotak field */}
          <div className="grid gap-3.5 rounded-xl border p-4 sm:grid-cols-2">
            {kartu.noPo && <DetailField label="No. PO" value={kartu.noPo} mono />}
            {kartu.tglPo && <DetailField label="Tgl PO" value={formatTanggalPo(kartu.tglPo)} />}

            {kartu.qty !== undefined && kartu.qty > 0 && (
              <DetailField label="Qty" value={kartu.qty.toLocaleString('id-ID')} />
            )}
            {kartu.pricePerQty !== undefined && kartu.pricePerQty > 0 && (
              <DetailField
                label="Price / Qty (IDR)"
                value={`Rp ${kartu.pricePerQty.toLocaleString('id-ID')}`}
              />
            )}

            <DetailField
              label="Amount (IDR)"
              value={`Rp ${kartu.amount.toLocaleString('id-ID')}`}
            />
            <DetailField label="Date" value={kartu.tanggal} />

            <DetailField
              label="Type & Division"
              value={`${kartu.type} · ${kartu.division}`}
            />
            <DetailField
              label="Payment Type & Flow"
              value={`${kartu.paymentType} · ${flowMeta.shortLabel}`}
            />

            <DetailField
              label="Category"
              value={[kartu.mainCategory, kartu.subCategory, kartu.jenisMaterial]
                .filter(Boolean)
                .join(' · ')}
            />
            <DetailField label="Requester / PIC" value={kartu.pic} />

            <DetailField label="Vendor" value={kartu.vendor} />
            <DetailField label="Item" value={kartu.item} />

            {workcodeList.length > 0 && (
              <DetailField label="Workcode" className="sm:col-span-2">
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {workcodeList.map((wc) => (
                      <span
                        key={wc}
                        className="rounded-md border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
                      >
                        {wc}
                      </span>
                    ))}
                  </div>
                  {(kartu.sumber === 'production' || kartu.sumber === 'whitelabel') && (
                    <Link
                      to="/modul/production-fulfillment"
                      onClick={onTutup}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      Buka Papan
                      <ExternalLink className="size-3" />
                    </Link>
                  )}
                </div>
              </DetailField>
            )}

            <DetailField label="Notes" value={kartu.notes || '—'} className="sm:col-span-2" />
          </div>

          {/* Detail Material & Variasi (1 Nota) + Checklist Material Datang */}
          {kartu.materialItems && kartu.materialItems.length > 0 && (
            <div className="space-y-2.5 rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-foreground">
                  Detail Material &amp; Variasi (1 Nota)
                </div>
                <span
                  className={cn(
                    'inline-flex items-center px-2 py-0.5 text-xs font-medium tabular-nums',
                    ringkasDatang.lengkap
                      ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                  )}
                >
                  Material datang {ringkasDatang.sudah}/{ringkasDatang.totalBaris}
                </span>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                      <th className="w-16 px-3 py-2 text-center">Datang</th>
                      <th className="px-3 py-2">Material</th>
                      <th className="px-3 py-2">Variasi</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Harga Satuan</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {kartu.materialItems.map((m, idx) => (
                      <tr key={`${m.kode}-${m.varian}-${idx}`}>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            aria-label={`Tandai datang ${m.nama} ${m.varian || ''}`.trim()}
                            checked={Boolean(m.datang)}
                            onChange={(e) => onToggleDatang?.(kartu.id, idx, e.target.checked)}
                            className="size-4 cursor-pointer accent-foreground"
                          />
                        </td>
                        <td className="px-3 py-2 font-medium text-foreground">
                          {m.nama}
                          {m.kode && (
                            <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">
                              ({m.kode})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-foreground">{m.varian || '—'}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {m.qty} {m.satuan}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          Rp {m.harga.toLocaleString('id-ID')}
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                          Rp {(m.qty * m.harga).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Attachments: Invoice & Bukti Mutasi */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">Invoice</span>
                {kartu.invoiceName ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <FileCheck2 className="size-3.5" />
                    Terlampir
                  </span>
                ) : (
                  <span className="text-xs font-medium text-rose-600">Belum dilampirkan</span>
                )}
              </div>
              <div className="rounded-lg border border-input bg-muted/20 px-3 py-2 text-xs text-foreground truncate">
                {kartu.invoiceName ?? 'Belum ada file invoice'}
              </div>
              {!kartu.tervalidasi && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted/60">
                  <Upload className="size-3" />
                  {kartu.invoiceName ? 'Ganti Invoice' : 'Upload Invoice'}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      onUpdate(kartu.id, {
                        invoiceName: f.name,
                        invoiceUrl: URL.createObjectURL(f),
                      });
                    }}
                  />
                </label>
              )}
            </div>

            <div className="space-y-2 rounded-xl border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Bukti Mutasi / Finance Validate
                </span>
                {kartu.mutasiName ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <FileCheck2 className="size-3.5" />
                    Terlampir
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">Opsional</span>
                )}
              </div>
              <div className="rounded-lg border border-input bg-muted/20 px-3 py-2 text-xs text-foreground truncate">
                {kartu.mutasiName ?? 'Belum ada bukti mutasi'}
              </div>
              {!kartu.tervalidasi && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted/60">
                  <Upload className="size-3" />
                  {kartu.mutasiName ? 'Ganti Mutasi' : 'Upload Mutasi'}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      onUpdate(kartu.id, {
                        mutasiName: f.name,
                        mutasiUrl: URL.createObjectURL(f),
                      });
                    }}
                  />
                </label>
              )}
            </div>
          </div>

          {/* Stage Actions (tidak ada banner hijau selesai validasi) */}
          {!kartu.tervalidasi && (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" className="rounded-full px-5" onClick={onTutup}>
                Tutup
              </Button>
              {nextStage ? (
                <Button
                  type="button"
                  className="rounded-full px-5"
                  onClick={() => onLanjutStage(kartu.id)}
                >
                  {aksiLabel}
                  <ArrowRight className="ml-1.5 size-4" />
                </Button>
              ) : (
                <Button
                  type="button"
                  className="rounded-full bg-emerald-600 px-5 text-white hover:bg-emerald-700"
                  onClick={() => onSelesaikanValidasi(kartu.id, kartu.mutasiName, kartu.mutasiUrl)}
                >
                  <CheckCircle2 className="mr-1.5 size-4" />
                  Validasi &amp; Selesaikan Finance
                </Button>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
