import type { ReactNode } from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

interface MasterDataStateProps {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: ReactNode;
}

export default function MasterDataState({
  loading,
  error,
  onRetry,
  children,
}: MasterDataStateProps) {
  if (loading) {
    return (
      <div className="space-y-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="rounded-xl border border-border bg-card p-4 space-y-2.5">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3">
        <TriangleAlert className="mx-auto h-6 w-6 text-destructive" />
        <div>
          <p className="text-sm font-semibold text-foreground">Gagal memuat data</p>
          <p className="mt-1 text-xs text-muted-foreground">{error}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Coba lagi
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
