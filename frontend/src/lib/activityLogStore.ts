import { useSyncExternalStore } from 'react';
import {
  fetchOperasionalGet,
  fetchOperasionalMutate,
  getStatusSinkronisasiGlobal,
  subscribeStatusSinkronisasi,
  type StatusSinkronisasi,
} from './supabaseSync';

export type ActivityActionType =
  | 'create'
  | 'update'
  | 'delete'
  | 'stage'
  | 'scan_qr'
  | 'opname';

export type ActivityStageTone = 'emerald' | 'rose' | 'amber' | 'blue' | 'slate';

export interface ActivityFieldChange {
  label: string;
  before?: string;
  after?: string;
}

export interface ActivityStageBadge {
  label: string;
  tone: ActivityStageTone;
}

export interface ActivityLogEntry {
  id: string;
  pageKey: string;
  pageLabel: string;
  actor: string;
  actorRole: string;
  actionType: ActivityActionType;
  actionTitle: string;
  entityLabel: string;
  entityCode: string;
  stageBadge?: ActivityStageBadge;
  fields?: ActivityFieldChange[];
  timestampIso: string;
  dateKey: string;
  timeText: string;
}

export interface InputCatatAktivitas {
  pageKey: string;
  pageLabel: string;
  actor?: string;
  actorRole?: string;
  actionType: ActivityActionType;
  actionTitle: string;
  entityLabel: string;
  entityCode: string;
  stageBadge?: ActivityStageBadge;
  fields?: ActivityFieldChange[];
  now?: Date;
}

export interface FilterActivityOptions {
  pageKey?: string;
  search?: string;
  actionType?: ActivityActionType | 'all';
}

export interface ActivityDateGroup {
  dateKey: string;
  label: string;
  items: ActivityLogEntry[];
}

export interface ActivityPageResult {
  items: ActivityLogEntry[];
  total: number;
  page: number;
  totalPages: number;
}

export const ACTION_TYPE_OPTIONS: { value: ActivityActionType | 'all'; label: string }[] = [
  { value: 'all', label: 'Semua aksi' },
  { value: 'create', label: 'Buat baru' },
  { value: 'update', label: 'Ubah data' },
  { value: 'stage', label: 'Pindah tahap' },
  { value: 'scan_qr', label: 'Scan QR' },
  { value: 'opname', label: 'Stock opname' },
  { value: 'delete', label: 'Hapus' },
];

const BULAN_PENDEK_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateKeyLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatTimeDot(date: Date): string {
  return `${pad2(date.getHours())}.${pad2(date.getMinutes())}`;
}

export function getActorInitials(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'SY';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0]}${cleaned[1][0]}`.toUpperCase();
}

export function formatTanggalPendekId(dateKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!m) return dateKey;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const bulan = BULAN_PENDEK_ID[monthIdx] ?? m[2];
  return `${day} ${bulan} ${year}`;
}

export function formatDateGroupLabel(dateKey: string, todayKey?: string): string {
  const baseToday = todayKey ?? formatDateKeyLocal(new Date());
  const tanggalTeks = formatTanggalPendekId(dateKey);
  if (dateKey === baseToday) {
    return `Hari ini · ${tanggalTeks}`;
  }
  const tMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseToday);
  if (tMatch) {
    const tDate = new Date(Number(tMatch[1]), Number(tMatch[2]) - 1, Number(tMatch[3]));
    tDate.setDate(tDate.getDate() - 1);
    const yesterdayKey = formatDateKeyLocal(tDate);
    if (dateKey === yesterdayKey) {
      return `Kemarin · ${tanggalTeks}`;
    }
  }
  return tanggalTeks;
}

export function filterActivityLogs(
  logs: readonly ActivityLogEntry[],
  options: FilterActivityOptions = {}
): ActivityLogEntry[] {
  const { pageKey, search = '', actionType = 'all' } = options;
  const q = search.trim().toLowerCase();

  return logs.filter((item) => {
    if (pageKey && item.pageKey !== pageKey) return false;
    if (actionType !== 'all' && item.actionType !== actionType) return false;
    if (!q) return true;

    const hay = [
      item.actor,
      item.actorRole,
      item.actionTitle,
      item.entityLabel,
      item.entityCode,
      item.stageBadge?.label ?? '',
      ...(item.fields?.map((f) => `${f.label} ${f.before ?? ''} ${f.after ?? ''}`) ?? []),
    ]
      .join(' ')
      .toLowerCase();

    return hay.includes(q);
  });
}

export function groupActivityByDate(
  logs: readonly ActivityLogEntry[],
  todayKey?: string
): ActivityDateGroup[] {
  const map = new Map<string, ActivityLogEntry[]>();
  for (const item of logs) {
    const bucket = map.get(item.dateKey);
    if (bucket) {
      bucket.push(item);
    } else {
      map.set(item.dateKey, [item]);
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([dateKey, items]) => ({
      dateKey,
      label: formatDateGroupLabel(dateKey, todayKey),
      items: [...items].sort((a, b) => b.timestampIso.localeCompare(a.timestampIso)),
    }));
}

export function paginateActivityLogs(
  logs: readonly ActivityLogEntry[],
  page: number,
  pageSize = 10
): ActivityPageResult {
  const safeSize = Math.max(1, pageSize);
  const total = logs.length;
  const totalPages = Math.max(1, Math.ceil(total / safeSize));
  const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
  const start = (safePage - 1) * safeSize;
  const items = logs.slice(start, start + safeSize);

  return {
    items,
    total,
    page: safePage,
    totalPages,
  };
}

export function getAvatarToneClass(actor: string): string {
  const tones = [
    'bg-violet-100 text-violet-700',
    'bg-emerald-100 text-emerald-700',
    'bg-sky-100 text-sky-700',
    'bg-amber-100 text-amber-700',
    'bg-rose-100 text-rose-700',
    'bg-indigo-100 text-indigo-700',
  ];
  let hash = 0;
  for (let i = 0; i < actor.length; i += 1) {
    hash = (hash * 31 + actor.charCodeAt(i)) >>> 0;
  }
  return tones[hash % tones.length];
}

// ===== Seed data (realistic Indonesian entries per page) =====

function buatSeed(
  id: string,
  pageKey: string,
  pageLabel: string,
  actor: string,
  actorRole: string,
  actionType: ActivityActionType,
  actionTitle: string,
  entityLabel: string,
  entityCode: string,
  stageBadge: ActivityStageBadge,
  fields: ActivityFieldChange[],
  daysAgo: number,
  hour: number,
  minute: number
): ActivityLogEntry {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return {
    id,
    pageKey,
    pageLabel,
    actor,
    actorRole,
    actionType,
    actionTitle,
    entityLabel,
    entityCode,
    stageBadge,
    fields,
    timestampIso: d.toISOString(),
    dateKey: formatDateKeyLocal(d),
    timeText: formatTimeDot(d),
  };
}

export const SEED_ACTIVITY_LOGS: ActivityLogEntry[] = [
  // Approval Transactions
  buatSeed(
    'act-apr-1',
    '/modul/approval-transactions',
    'Approval Transactions',
    'Sistem / tanpa sesi',
    'Sistem',
    'delete',
    'Menghapus persetujuan pengeluaran',
    'Persetujuan pengeluaran',
    '2ca2e472-53d2-4c01-8288-cd5263395a67',
    { label: 'REVIEW', tone: 'rose' },
    [
      { label: 'No. PO', before: 'PO-2026-0008', after: '—' },
      { label: 'Item', before: 'Kancing Mutiara 12mm', after: '—' },
      { label: 'Qty', before: '500 pcs', after: '—' },
      { label: 'Price / Qty', before: 'Rp 1.200', after: '—' },
      { label: 'Amount', before: 'Rp 600.000', after: '—' },
      { label: 'Status', before: 'REVIEW', after: 'DIHAPUS' },
    ],
    0,
    16,
    20
  ),
  buatSeed(
    'act-apr-2',
    '/modul/approval-transactions',
    'Approval Transactions',
    'Admin Lokal',
    'Owner',
    'create',
    'Membuat persetujuan pengeluaran',
    'Persetujuan pengeluaran',
    'PO-2026-0009 · PDFF_CSC-BLS-05_B-01_PRDN',
    { label: 'REVIEW', tone: 'emerald' },
    [
      { label: 'No. PO', after: 'PO-2026-0009' },
      { label: 'Tgl PO', after: '22 Des 2026' },
      { label: 'Vendor', after: 'Livou Inhouse' },
      { label: 'Qty', after: '96 pcs' },
      { label: 'Price / Qty', after: 'Rp 85.000' },
      { label: 'Amount', after: 'Rp 8.160.000' },
    ],
    0,
    16,
    16
  ),
  buatSeed(
    'act-apr-3',
    '/modul/approval-transactions',
    'Approval Transactions',
    'Jan Chun Siong',
    'Finance',
    'stage',
    'Memajukan tahap validasi pembayaran',
    'Approval transaksi',
    'PDFF_CSC-TEE-11_B-00_PRDN',
    { label: 'VALIDASI', tone: 'blue' },
    [
      { label: 'Tahap', before: 'Payment Check', after: 'Data Verification' },
      { label: 'Mutasi Bank', before: '—', after: 'MUTASI-ROWE-20260918.png' },
      { label: 'Amount', before: 'Rp 20.000.000', after: 'Rp 20.000.000' },
    ],
    1,
    14,
    5
  ),

  // Production Fulfillment (Kanban)
  buatSeed(
    'act-pf-1',
    '/modul/production-fulfillment',
    'Production Fulfillment',
    'Lia Wulandari',
    'Gudang',
    'scan_qr',
    'Mencatat penerimaan via scan QR',
    'Receive Production',
    'PDFF_CSC-TOP-17_B-00_PRDN',
    { label: 'RECEIVE', tone: 'emerald' },
    [
      { label: 'Varian', after: 'Black / M' },
      { label: 'Jumlah Scan', after: '+12 pcs' },
      { label: 'Masuk Stok', before: '20 pcs', after: '32 pcs' },
    ],
    0,
    15,
    42
  ),
  buatSeed(
    'act-pf-2',
    '/modul/production-fulfillment',
    'Production Fulfillment',
    'Jan Chun Siong',
    'Production',
    'stage',
    'Memindahkan kartu ke tahap Receive',
    'Aluna Top',
    'PDFF_CSC-TOP-17_B-00_PRDN',
    { label: 'CUTTING', tone: 'blue' },
    [
      { label: 'Tahap', before: 'Cutting', after: 'Receive' },
      { label: 'Total Cut Qty', after: '80 pcs' },
      { label: 'Catatan', after: 'Batch 1 siap diterima gudang HQ' },
    ],
    0,
    13,
    18
  ),
  buatSeed(
    'act-pf-3',
    '/modul/production-fulfillment',
    'Production Fulfillment',
    'Admin Lokal',
    'Owner',
    'update',
    'Memperbarui surat jalan penerimaan',
    'Zara Dress',
    'PDFF_CSC-DRS-28_B-00_WHLB',
    { label: 'RECEIVE', tone: 'amber' },
    [
      { label: 'Surat Jalan', before: '—', after: 'SJ-ZARA-20261221.pdf' },
      { label: 'Lokasi Terima', after: 'Gudang (Livou HQ Office)' },
    ],
    1,
    10,
    30
  ),

  // Balancing Raw Material
  buatSeed(
    'act-bal-1',
    '/modul/balancing-raw-material',
    'Balancing Raw Material',
    'Jan Chun Siong',
    'Warehouse',
    'opname',
    'Mencatat hasil stock opname berkala',
    'Cotton Poplin White',
    'MAT-FAB-001',
    { label: 'OPNAME', tone: 'amber' },
    [
      { label: 'Stok Sistem', before: '125,5 yard', after: '125,5 yard' },
      { label: 'Stok Fisik', before: '125,5 yard', after: '124 yard' },
      { label: 'Selisih', after: '-1,5 yard' },
      { label: 'PIC', after: 'Jan Chun Siong' },
    ],
    0,
    14,
    55
  ),
  buatSeed(
    'act-bal-2',
    '/modul/balancing-raw-material',
    'Balancing Raw Material',
    'Lia Wulandari',
    'Warehouse',
    'opname',
    'Verifikasi stok opname seimbang',
    'Linen Blend Cream',
    'MAT-FAB-003',
    { label: 'SEIMBANG', tone: 'emerald' },
    [
      { label: 'Stok Sistem', after: '82 yard' },
      { label: 'Stok Fisik', after: '82 yard' },
      { label: 'Selisih', after: '0 yard' },
    ],
    1,
    11,
    12
  ),

  // Dashboard
  buatSeed(
    'act-dash-1',
    '/',
    'Dashboard',
    'Admin Lokal',
    'Owner',
    'update',
    'Meninjau ringkasan stok & produksi',
    'Dashboard Operasional',
    'SUMMARY-2026-12',
    { label: 'AKTIF', tone: 'blue' },
    [
      { label: 'Total Modul', after: '12 modul aktif' },
      { label: 'Filter Periode', after: 'Desember 2026' },
    ],
    0,
    9,
    40
  ),

  // Material
  buatSeed(
    'act-mat-1',
    '/modul/material',
    'Material',
    'Lia Wulandari',
    'Purchasing',
    'create',
    'Menambahkan master bahan baku baru',
    'Silk Satin Ivory',
    'MAT-FAB-019',
    { label: 'BARU', tone: 'emerald' },
    [
      { label: 'Kategori', after: 'Fabric' },
      { label: 'Satuan', after: 'yard' },
      { label: 'Harga / yard', after: 'Rp 68.000' },
    ],
    0,
    11,
    25
  ),

  // Product
  buatSeed(
    'act-prd-1',
    '/modul/product',
    'Product',
    'Admin Lokal',
    'Owner',
    'update',
    'Memperbarui varian ukuran produk',
    'Livia Blouse',
    'LVU-BLS-05',
    { label: 'UBAH', tone: 'amber' },
    [
      { label: 'Varian', before: 'S, M, L', after: 'S, M, L, XL' },
      { label: 'Brand', after: 'CASSCA' },
    ],
    0,
    10,
    15
  ),

  // White Label
  buatSeed(
    'act-wl-1',
    '/modul/whitelabel',
    'White Label',
    'Jan Chun Siong',
    'Purchasing',
    'update',
    'Memperbarui harga supplier white label',
    'Kira Knit Cardigan',
    'WL-KNT-04',
    { label: 'UBAH', tone: 'amber' },
    [
      { label: 'Vendor', after: 'Bandung Knit Co.' },
      { label: 'HPP / pcs', before: 'Rp 92.000', after: 'Rp 95.000' },
    ],
    1,
    15,
    10
  ),

  // Production Fulfillment Table
  buatSeed(
    'act-pft-1',
    '/modul/production-fulfillment-table',
    'Production Fulfillment',
    'Admin Lokal',
    'Owner',
    'update',
    'Memperbarui kolom rencana pengiriman',
    'Tabel Fulfillment',
    'PDFF_CSC-BLS-05_B-01_PRDN',
    { label: 'TABEL', tone: 'blue' },
    [
      { label: 'Target Kirim', before: '28 Des 2026', after: '26 Des 2026' },
      { label: 'Plan Qty', after: '96 pcs' },
    ],
    0,
    12,
    48
  ),

  // HPP
  buatSeed(
    'act-hpp-1',
    '/modul/hpp-baru',
    'HPP',
    'Jan Chun Siong',
    'Finance',
    'update',
    'Menyesuaikan kalkulasi biaya jahit',
    'Kalkulator HPP',
    'LVU-BLS-05',
    { label: 'HPP', tone: 'amber' },
    [
      { label: 'Biaya Jahit', before: 'Rp 28.000', after: 'Rp 30.000' },
      { label: 'Total HPP', before: 'Rp 82.000', after: 'Rp 84.000' },
    ],
    1,
    16,
    22
  ),

  // Barang Datang
  buatSeed(
    'act-bd-1',
    '/modul/barang-datang',
    'Barang Datang',
    'Lia Wulandari',
    'Gudang',
    'create',
    'Mencatat kedatangan fabric batch baru',
    'Penerimaan Material',
    'GRN-2026-0142',
    { label: 'MASUK', tone: 'emerald' },
    [
      { label: 'Material', after: 'Cotton Poplin White' },
      { label: 'Qty Masuk', after: '150 yard' },
      { label: 'Lokasi', after: 'Gudang (Livou HQ Office)' },
    ],
    0,
    13,
    5
  ),

  // BOM + HPP Production
  buatSeed(
    'act-bom-1',
    '/modul/bom-hpp',
    'BOM + HPP Production',
    'Admin Lokal',
    'Production',
    'update',
    'Memperbarui konsumsi bahan per pcs',
    'Resep BOM',
    'LVU-BLS-05',
    { label: 'BOM', tone: 'blue' },
    [
      { label: 'Cotton Poplin', before: '1,35 yard', after: '1,40 yard' },
      { label: 'Benang Jahit', after: '0,25 cone' },
    ],
    1,
    17,
    8
  ),

  // Register Produk
  buatSeed(
    'act-reg-1',
    '/modul/register-produk',
    'Register',
    'Lia Wulandari',
    'Admin Stok',
    'update',
    'Menyesuaikan stok SKU terdaftar',
    'Register Produk',
    'LVU-BLS-05-BLK-M',
    { label: 'STOK', tone: 'emerald' },
    [
      { label: 'Stok Tersedia', before: '24 pcs', after: '36 pcs' },
      { label: 'Harga Jual', after: 'Rp 219.000' },
    ],
    0,
    14,
    12
  ),

  // Report: HPP & Harga Jual
  buatSeed(
    'act-rep-1',
    '/modul/hpp-harga-jual',
    'HPP & Harga Jual',
    'Jan Chun Siong',
    'Finance',
    'update',
    'Meninjau margin kotor produk aktif',
    'Laporan Margin',
    'RPT-MARGIN-2026-12',
    { label: 'LAPORAN', tone: 'blue' },
    [
      { label: 'Rata-rata Margin', after: '58,4%' },
      { label: 'SKU Diperiksa', after: '18 SKU' },
    ],
    1,
    9,
    45
  ),

  // Report: Monitoring Raw Material
  buatSeed(
    'act-rmd-1',
    '/modul/raw-material-dashboard',
    'Monitoring Raw Material',
    'Lia Wulandari',
    'Warehouse',
    'update',
    'Menandai bahan baku mendekati batas minimum',
    'Peringatan Stok',
    'MAT-ACC-007',
    { label: 'RENDAH', tone: 'rose' },
    [
      { label: 'Sisa Stok', after: '45 pcs' },
      { label: 'Batas Minimum', after: '100 pcs' },
    ],
    0,
    8,
    50
  ),
];

// ===== Reactive localStorage store =====

const STORAGE_KEY = 'inventory_activity_log_v1';
const MAX_LOG_ITEMS = 300;

type Listener = () => void;
const listeners = new Set<Listener>();

function muatLogDariStorage(): ActivityLogEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...SEED_ACTIVITY_LOGS];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...SEED_ACTIVITY_LOGS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as ActivityLogEntry[];
    }
    return [...SEED_ACTIVITY_LOGS];
  } catch {
    return [...SEED_ACTIVITY_LOGS];
  }
}

let logSnapshot: ActivityLogEntry[] = muatLogDariStorage();

function persistAndNotify(next: ActivityLogEntry[]) {
  logSnapshot = next.slice(0, MAX_LOG_ITEMS);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(logSnapshot));
    } catch {
      // Abaikan kuota penuh; state in-memory tetap berjalan.
    }
  }
  listeners.forEach((fn) => fn());
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ActivityLogEntry[] {
  return logSnapshot;
}

let sudahCobaSyncLog = false;
let sedangSyncLog = false;

export async function syncActivityLogsFromSupabase(): Promise<boolean> {
  if (typeof window === 'undefined' || sedangSyncLog) return false;
  sedangSyncLog = true;
  try {
    const res = await fetchOperasionalGet<ActivityLogEntry[]>('/activity-logs?limit=300');
    if (!res.ok) return false;
    const remote = Array.isArray(res.data) ? res.data : [];
    if (remote.length > 0) {
      const mergedMap = new Map<string, ActivityLogEntry>();
      for (const item of logSnapshot) mergedMap.set(item.id, item);
      for (const item of remote) mergedMap.set(item.id, item);
      const merged = [...mergedMap.values()].sort((a, b) =>
        b.timestampIso.localeCompare(a.timestampIso)
      );
      persistAndNotify(merged);
    }
    return true;
  } finally {
    sedangSyncLog = false;
  }
}

export function catatAktivitas(input: InputCatatAktivitas): ActivityLogEntry {
  const now = input.now ?? new Date();
  const entry: ActivityLogEntry = {
    id: `act-${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    pageKey: input.pageKey,
    pageLabel: input.pageLabel,
    actor: input.actor?.trim() || 'Admin Lokal',
    actorRole: input.actorRole?.trim() || 'Owner',
    actionType: input.actionType,
    actionTitle: input.actionTitle,
    entityLabel: input.entityLabel,
    entityCode: input.entityCode,
    stageBadge: input.stageBadge,
    fields: input.fields && input.fields.length > 0 ? input.fields : undefined,
    timestampIso: now.toISOString(),
    dateKey: formatDateKeyLocal(now),
    timeText: formatTimeDot(now),
  };

  persistAndNotify([entry, ...logSnapshot]);
  if (typeof window !== 'undefined') {
    void fetchOperasionalMutate('POST', '/activity-logs', entry);
  }
  return entry;
}

export function muatUlangAktivitas(): void {
  logSnapshot = muatLogDariStorage();
  listeners.forEach((fn) => fn());
  if (typeof window !== 'undefined') {
    void syncActivityLogsFromSupabase();
  }
}

export function resetAktivitasDemo(): void {
  persistAndNotify([...SEED_ACTIVITY_LOGS]);
}

function getSyncSnapshot(): StatusSinkronisasi {
  return getStatusSinkronisasiGlobal();
}

export function useActivityLogStore() {
  const logs = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const syncStatus = useSyncExternalStore(
    subscribeStatusSinkronisasi,
    getSyncSnapshot,
    getSyncSnapshot
  );

  if (typeof window !== 'undefined' && !sudahCobaSyncLog) {
    sudahCobaSyncLog = true;
    void syncActivityLogsFromSupabase();
  }

  return {
    logs,
    syncStatus,
    catatAktivitas,
    muatUlangAktivitas,
    syncActivityLogsFromSupabase,
    resetAktivitasDemo,
  };
}
