// Helper sinkronisasi ringan ke backend Supabase (/api/operasional/*).
// Saat server belum tersambung DATABASE_URL (503) atau user belum login (401),
// helper mengembalikan null / false tanpa memutus UI lokal (localStorage).

export type StatusSinkronisasi = 'checking' | 'supabase' | 'local';

type StatusListener = () => void;

let statusGlobal: StatusSinkronisasi = 'checking';
const statusListeners = new Set<StatusListener>();

export function setStatusSinkronisasiGlobal(next: StatusSinkronisasi) {
  if (statusGlobal === next) return;
  statusGlobal = next;
  statusListeners.forEach((fn) => fn());
}

export function getStatusSinkronisasiGlobal(): StatusSinkronisasi {
  return statusGlobal;
}

export function subscribeStatusSinkronisasi(fn: StatusListener): () => void {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

let lastStatusCheckAt = 0;
let pendingStatusCheck: Promise<StatusSinkronisasi> | null = null;
const STATUS_TTL_MS = 30_000;

export async function cekStatusSupabaseOperasional(
  force = false
): Promise<StatusSinkronisasi> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return 'local';
  const now = Date.now();
  if (!force && statusGlobal !== 'checking' && now - lastStatusCheckAt < STATUS_TTL_MS) {
    return statusGlobal;
  }
  if (pendingStatusCheck) return pendingStatusCheck;

  pendingStatusCheck = (async () => {
    try {
      const res = await fetch('/api/operasional/status', { credentials: 'same-origin' });
      if (!res.ok) {
        setStatusSinkronisasiGlobal('local');
        lastStatusCheckAt = Date.now();
        return 'local';
      }
      const json = await res.json().catch(() => null);
      const mode: StatusSinkronisasi =
        json?.ok && json?.data?.connected && json?.data?.ddlReady ? 'supabase' : 'local';
      setStatusSinkronisasiGlobal(mode);
      lastStatusCheckAt = Date.now();
      return mode;
    } catch {
      setStatusSinkronisasiGlobal('local');
      lastStatusCheckAt = Date.now();
      return 'local';
    } finally {
      pendingStatusCheck = null;
    }
  })();

  return pendingStatusCheck;
}

export async function fetchOperasionalGet<T>(path: string): Promise<{
  ok: true;
  data: T;
} | {
  ok: false;
  reason: 'unauth' | 'offline';
}> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { ok: false, reason: 'offline' };
  }
  const mode = await cekStatusSupabaseOperasional();
  if (mode !== 'supabase') {
    return { ok: false, reason: 'offline' };
  }
  try {
    const res = await fetch(`/api/operasional${path}`, { credentials: 'same-origin' });
    if (res.status === 401 || res.status === 403) {
      setStatusSinkronisasiGlobal('local');
      return { ok: false, reason: 'unauth' };
    }
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.ok !== true) {
      setStatusSinkronisasiGlobal('local');
      return { ok: false, reason: 'offline' };
    }
    setStatusSinkronisasiGlobal('supabase');
    return { ok: true, data: json.data as T };
  } catch {
    setStatusSinkronisasiGlobal('local');
    return { ok: false, reason: 'offline' };
  }
}

async function fetchCsrfToken(): Promise<string | null> {
  try {
    const res = await fetch('/api/csrf', { credentials: 'same-origin' });
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    return typeof json?.csrfToken === 'string' ? json.csrfToken : null;
  } catch {
    return null;
  }
}

export async function fetchOperasionalMutate<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  const mode = await cekStatusSupabaseOperasional();
  if (mode !== 'supabase') return null;
  try {
    const token = await fetchCsrfToken();
    const headers: Record<string, string> = {};
    if (token) headers['x-csrf-token'] = token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(`/api/operasional${path}`, {
      method,
      credentials: 'same-origin',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      if (res.status === 503 || res.status === 401) {
        setStatusSinkronisasiGlobal('local');
      }
      return null;
    }
    const json = await res.json().catch(() => null);
    if (!json || json.ok !== true) return null;
    setStatusSinkronisasiGlobal('supabase');
    return json.data as T;
  } catch {
    return null;
  }
}
