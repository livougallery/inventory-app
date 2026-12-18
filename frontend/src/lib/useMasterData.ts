import { useCallback, useEffect, useState } from 'react';
import type { HasilMasterData } from './masterData';

export interface OpsiUseMasterData {
  register?: boolean;
  production?: boolean;
  whitelabel?: boolean;
  master?: boolean;
}

const HASIL_KOSONG: HasilMasterData = {
  material: [],
  product: [],
  whitelabel: [],
  barangDatang: [],
  bomHpp: [],
  hpp: [],
  pdff: [],
  productionFulfillment: [],
  kartuHpp: [],
  hppSnapshots: [],
  ddlBelumJalan: false,
};

export function useMasterData(_opsi: OpsiUseMasterData = {}) {
  const [data, setData] = useState<HasilMasterData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const muat = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/master-data', { credentials: 'same-origin' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error || `HTTP ${res.status}`);
      }
      setData({ ...HASIL_KOSONG, ...(json?.data ?? json ?? {}) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat master data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void muat(false);
  }, [muat]);

  const refresh = useCallback(() => {
    void muat(true);
  }, [muat]);

  return { data, loading, refreshing, error, refresh };
}
