import { Cloud, CloudOff, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { StatusSinkronisasi } from '@/lib/supabaseSync';

export function SyncStatusBadge({
  status,
  onRefresh,
  compact = false,
  className,
}: {
  status: StatusSinkronisasi;
  onRefresh?: () => void;
  compact?: boolean;
  className?: string;
}) {
  const isSupabase = status === 'supabase';
  const isChecking = status === 'checking';

  const label = isChecking
    ? 'Cek…'
    : isSupabase
      ? 'Supabase'
      : 'Mode Lokal';

  const title = isSupabase
    ? 'Terhubung ke Supabase — perubahan tersimpan ke database.'
    : isChecking
      ? 'Memeriksa koneksi Supabase…'
      : 'DATABASE_URL belum aktif di server — data disimpan sementara di browser (localStorage).';

  return (
    <span
      title={title}
      data-sync-status={status}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap',
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'h-9 px-2.5 text-xs',
        isSupabase
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-border bg-muted/40 text-muted-foreground',
        className
      )}
    >
      {isSupabase ? (
        <Cloud className={cn(compact ? 'size-3' : 'size-3.5', 'text-emerald-600 shrink-0')} />
      ) : (
        <CloudOff className={cn(compact ? 'size-3' : 'size-3.5', 'text-muted-foreground shrink-0')} />
      )}
      <span>{label}</span>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Sinkronkan ulang dari Supabase"
          title="Sinkronkan ulang"
          className="ml-0.5 inline-flex items-center justify-center rounded p-0.5 text-current opacity-70 hover:opacity-100 transition-opacity"
        >
          <RefreshCw className={cn(compact ? 'size-2.5' : 'size-3')} />
        </button>
      )}
    </span>
  );
}
