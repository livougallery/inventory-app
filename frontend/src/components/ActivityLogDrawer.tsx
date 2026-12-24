import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  ACTION_TYPE_OPTIONS,
  filterActivityLogs,
  getActorInitials,
  getAvatarToneClass,
  groupActivityByDate,
  paginateActivityLogs,
  useActivityLogStore,
  type ActivityActionType,
  type ActivityStageTone,
} from '@/lib/activityLogStore';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';

interface ActivityLogDrawerProps {
  open: boolean;
  onClose: () => void;
  pageKey: string;
  pageLabel: string;
}

const BADGE_TONE_CLASSES: Record<ActivityStageTone, string> = {
  rose: 'bg-rose-50 text-rose-600 border-rose-100',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  amber: 'bg-amber-50 text-amber-700 border-amber-100',
  blue: 'bg-sky-50 text-sky-700 border-sky-100',
  slate: 'bg-slate-100 text-slate-600 border-slate-200',
};

const PAGE_SIZE = 12;

export function ActivityLogDrawer({
  open,
  onClose,
  pageKey,
  pageLabel,
}: ActivityLogDrawerProps) {
  const { logs, syncStatus, muatUlangAktivitas } = useActivityLogStore();
  const [search, setSearch] = useState('');
  const [actionType, setActionType] = useState<ActivityActionType | 'all'>('all');
  const [page, setPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Reset pagination dan filter saat berpindah halaman
  useEffect(() => {
    setPage(1);
    setExpandedIds({});
  }, [pageKey]);

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(
    () =>
      filterActivityLogs(logs, {
        pageKey,
        search,
        actionType,
      }),
    [logs, pageKey, search, actionType]
  );

  const paged = useMemo(
    () => paginateActivityLogs(filtered, page, PAGE_SIZE),
    [filtered, page]
  );

  const groups = useMemo(
    () => groupActivityByDate(paged.items),
    [paged.items]
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    muatUlangAktivitas();
    window.setTimeout(() => setIsRefreshing(false), 350);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Activity Log ${pageLabel}`}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Tutup panel activity log"
        className="fixed inset-0 bg-black/20 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Right drawer panel */}
      <aside className="relative z-10 flex h-full w-full max-w-[400px] flex-col border-l border-border bg-white shadow-2xl">
        {/* Header */}
        <div className="shrink-0 border-b border-border/80 px-5 pt-4 pb-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-[17px] font-bold leading-tight tracking-tight text-slate-900">
                Activity Log
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <p className="truncate text-[13px] font-medium text-slate-500">
                  {pageLabel}
                </p>
                <SyncStatusBadge status={syncStatus} compact />
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="Muat ulang activity log"
                title="Muat ulang"
                className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
              >
                <RefreshCw className={cn('size-4', isRefreshing && 'animate-spin')} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup activity log"
                title="Tutup"
                className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Search & action filter */}
          <div className="mt-3 flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama, kode..."
                aria-label="Cari aktivitas"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-[13px] text-slate-800 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:ring-2 focus:ring-slate-100"
              />
            </div>

            <Select
              value={actionType}
              onValueChange={(v) => {
                setActionType((v as ActivityActionType | 'all') || 'all');
                setPage(1);
              }}
            >
              <SelectTrigger
                aria-label="Filter jenis aksi"
                className="h-9 w-[132px] shrink-0 rounded-lg border-slate-200 bg-white text-[13px] text-slate-700"
              >
                <SelectValue>
                  {(v: string) =>
                    ACTION_TYPE_OPTIONS.find((o) => o.value === v)?.label ?? 'Semua aksi'
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {ACTION_TYPE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Timeline body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">Belum ada aktivitas</p>
              <p className="mt-1 text-xs text-slate-500">
                {search || actionType !== 'all'
                  ? 'Coba ubah kata kunci pencarian atau filter aksi.'
                  : `Perubahan di halaman ${pageLabel} akan muncul di sini.`}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groups.map((group) => (
                <section key={group.dateKey}>
                  <h3 className="mb-3.5 text-[12px] font-medium text-slate-500">
                    {group.label}
                  </h3>

                  <div className="space-y-0">
                    {group.items.map((item, idx) => {
                      const isLast = idx === group.items.length - 1;
                      const isExpanded = Boolean(expandedIds[item.id]);
                      const fieldCount = item.fields?.length ?? 0;

                      return (
                        <div key={item.id} className="relative flex gap-3 pb-5 last:pb-1">
                          {/* Vertical timeline hairline */}
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className="absolute top-9 bottom-0 left-[17px] w-px bg-slate-200"
                            />
                          )}

                          {/* Circular pastel initials avatar */}
                          <div
                            className={cn(
                              'relative z-10 flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tracking-wide',
                              getAvatarToneClass(item.actor)
                            )}
                          >
                            {getActorInitials(item.actor)}
                          </div>

                          {/* Content */}
                          <div className="min-w-0 flex-1 pt-0.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-[13.5px] font-semibold text-slate-900">
                                {item.actor}
                              </span>
                              <span className="shrink-0 text-[12px] text-slate-400 tabular-nums">
                                {item.timeText}
                              </span>
                            </div>

                            <p className="mt-0.5 text-[13px] font-medium leading-snug text-slate-800">
                              {item.actionTitle}
                            </p>

                            <p className="mt-0.5 break-all text-[12px] leading-snug text-slate-500">
                              {item.actorRole} · {item.entityLabel} · {item.entityCode}
                            </p>

                            {/* Bottom row: Tahap badge + field count + expand chevron */}
                            {(item.stageBadge || fieldCount > 0) && (
                              <div className="mt-2 flex items-center justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                  {item.stageBadge && (
                                    <span className="inline-flex items-center gap-1.5 text-[12px] text-slate-500">
                                      <span>Tahap:</span>
                                      <span
                                        className={cn(
                                          'rounded border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide',
                                          BADGE_TONE_CLASSES[item.stageBadge.tone]
                                        )}
                                      >
                                        {item.stageBadge.label}
                                      </span>
                                    </span>
                                  )}
                                  {fieldCount > 0 && (
                                    <span className="text-[12px] text-slate-500 tabular-nums">
                                      +{fieldCount} bidang
                                    </span>
                                  )}
                                </div>

                                {fieldCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(item.id)}
                                    aria-expanded={isExpanded}
                                    aria-label={
                                      isExpanded
                                        ? `Sembunyikan detail ${item.actionTitle}`
                                        : `Lihat detail ${item.actionTitle}`
                                    }
                                    className="inline-flex size-6 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                                  >
                                    <ChevronRight
                                      className={cn(
                                        'size-3.5 transition-transform duration-150',
                                        isExpanded && 'rotate-90'
                                      )}
                                    />
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Expanded field-level changes */}
                            {isExpanded && item.fields && item.fields.length > 0 && (
                              <div className="mt-2.5 space-y-1.5 rounded-lg border border-slate-200/80 bg-slate-50/80 p-2.5">
                                {item.fields.map((field, fIdx) => (
                                  <div
                                    key={`${item.id}-f-${fIdx}`}
                                    className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11.5px]"
                                  >
                                    <span className="font-medium text-slate-600">
                                      {field.label}
                                    </span>
                                    <span className="text-right text-slate-800">
                                      {field.before !== undefined ? (
                                        <>
                                          <span className="text-slate-400 line-through">
                                            {field.before}
                                          </span>
                                          <span className="mx-1 text-slate-400">→</span>
                                        </>
                                      ) : null}
                                      <span className="font-medium">{field.after ?? '—'}</span>
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border/80 bg-white px-5 py-3">
          <p className="text-[12px] text-slate-500 tabular-nums">
            {paged.total} aktivitas · Terbaru di atas
          </p>
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-medium text-slate-600 tabular-nums">
              {paged.page}/{paged.totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={paged.page <= 1}
              aria-label="Halaman sebelumnya"
              className="inline-flex size-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
              disabled={paged.page >= paged.totalPages}
              aria-label="Halaman berikutnya"
              className="inline-flex size-7 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
