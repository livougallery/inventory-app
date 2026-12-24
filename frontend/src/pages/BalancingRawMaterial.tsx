import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  History,
  RotateCcw,
  Save,
  Scale,
  Search,
  User,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { PIC } from '@/lib/materialCatalog';
import { useApprovalStore } from '@/lib/approvalStore';
import {
  ALASAN_BALANCING,
  buatCatatanBalancing,
  filterBarisBalancing,
  filterRiwayatBalancing,
  hitungHariSejakOpname,
  hitungJumlahStatusBalancing,
  hitungPosisiRawMaterial,
  terapkanBatchBalancing,
  useRawMaterialBalanceStore,
  type DraftBalancingBaris,
  type FilterStatusOpname,
  type FilterStatusRiwayat,
  type FilterStatusStok,
  type KategoriRawMaterial,
  type PosisiRawMaterial,
} from '@/lib/rawMaterialBalanceStore';
import { SyncStatusBadge } from '@/components/SyncStatusBadge';

type TabBalancing = 'form' | 'riwayat';
type FilterKategori = 'semua' | KategoriRawMaterial;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatTanggalPendek(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatRupiah(nominal: number): string {
  const abs = Math.abs(Math.round(nominal));
  const formatted = abs.toLocaleString('id-ID');
  return nominal < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function formatQty(qty: number): string {
  return Number.isInteger(qty)
    ? qty.toLocaleString('id-ID')
    : qty.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

function formatSelisih(selisih: number, satuan: string): string {
  if (selisih === 0) return 'Seimbang';
  const tanda = selisih > 0 ? '+' : '';
  return `${tanda}${formatQty(selisih)} ${satuan}`;
}

export default function BalancingRawMaterial() {
  const [searchParams, setSearchParams] = useSearchParams();
  const targetItemKey = searchParams.get('item') || '';

  const { approvals } = useApprovalStore();
  const { riwayat, syncStatus, simpanCatatanBalancing, syncBalancingFromSupabase } =
    useRawMaterialBalanceStore();

  const [tabAktif, setTabAktif] = useState<TabBalancing>('form');
  const [filterKategori, setFilterKategori] = useState<FilterKategori>('semua');
  const [filterStatus, setFilterStatus] = useState<FilterStatusOpname>('semua');
  const [filterStok, setFilterStok] = useState<FilterStatusStok>('semua');
  const [filterStatusRiwayat, setFilterStatusRiwayat] =
    useState<FilterStatusRiwayat>('semua');
  const [search, setSearch] = useState('');
  const [tanggalOpname, setTanggalOpname] = useState<string>(() => todayIso());
  const [picAktif, setPicAktif] = useState<string>(PIC[0] ?? 'Jan Chun Siong');
  const [drafts, setDrafts] = useState<Record<string, DraftBalancingBaris>>({});
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);
  const [riwayatItemKey, setRiwayatItemKey] = useState<string | null>(null);

  const posisi = useMemo(
    () => hitungPosisiRawMaterial(approvals, riwayat),
    [approvals, riwayat]
  );

  // Jika dibuka dari tombol "Balance" di Dashboard dengan ?item=..., tampilkan tab form & reset filter
  useEffect(() => {
    if (!targetItemKey) return;
    setTabAktif('form');
    setFilterKategori('semua');
    setFilterStatus('semua');
    setFilterStok('semua');
    setSearch('');
  }, [targetItemKey]);

  const jumlahPerKategori = useMemo(() => {
    let fabric = 0;
    let accessories = 0;
    for (const p of posisi) {
      if (p.kategori === 'fabric') fabric += 1;
      else accessories += 1;
    }
    return { semua: posisi.length, fabric, accessories };
  }, [posisi]);

  const jumlahRiwayatPerKategori = useMemo(() => {
    let fabric = 0;
    let accessories = 0;
    for (const r of riwayat) {
      if (r.kategori === 'fabric') fabric += 1;
      else accessories += 1;
    }
    return { semua: riwayat.length, fabric, accessories };
  }, [riwayat]);

  const hitungFilterAktif = tabAktif === 'form' ? jumlahPerKategori : jumlahRiwayatPerKategori;

  // Pratinjau perubahan batch draft secara real-time
  const pratinjauBatch = useMemo(() => {
    const daftarValid = terapkanBatchBalancing(posisi, drafts, picAktif, new Date(), tanggalOpname);
    let totalPlus = 0;
    let totalMinus = 0;
    let totalNilaiSelisih = 0;
    for (const c of daftarValid) {
      if (c.selisih > 0) totalPlus += c.selisih;
      else if (c.selisih < 0) totalMinus += c.selisih;
      totalNilaiSelisih += c.nilaiSelisih;
    }
    return {
      daftarValid,
      jumlahDiubah: daftarValid.length,
      totalPlus: Math.round(totalPlus * 100) / 100,
      totalMinus: Math.round(totalMinus * 100) / 100,
      totalNilaiSelisih,
    };
  }, [posisi, drafts, picAktif, tanggalOpname]);

  const hariIni = todayIso();

  const posisiSesuaiKategori = useMemo(
    () =>
      filterKategori === 'semua'
        ? posisi
        : posisi.filter((p) => p.kategori === filterKategori),
    [posisi, filterKategori]
  );

  const jumlahStatusOpname = useMemo(
    () => hitungJumlahStatusBalancing(posisiSesuaiKategori, drafts, hariIni),
    [posisiSesuaiKategori, drafts, hariIni]
  );

  const jumlahStatusRiwayat = useMemo(() => {
    const subset =
      filterKategori === 'semua'
        ? riwayat
        : riwayat.filter((r) => r.kategori === filterKategori);
    let surplus = 0;
    let kurang = 0;
    let seimbang = 0;
    for (const r of subset) {
      if (r.selisih > 0) surplus += 1;
      else if (r.selisih < 0) kurang += 1;
      else seimbang += 1;
    }
    return { semua: subset.length, surplus, kurang, seimbang };
  }, [riwayat, filterKategori]);

  const barisForm = useMemo<PosisiRawMaterial[]>(
    () =>
      filterBarisBalancing(posisi, {
        kategori: filterKategori,
        statusOpname: filterStatus,
        statusStok: filterStok,
        search,
        drafts,
        todayIso: hariIni,
      }),
    [posisi, filterKategori, filterStatus, filterStok, search, drafts, hariIni]
  );

  const riwayatTampil = useMemo(
    () =>
      filterRiwayatBalancing(riwayat, {
        kategori: filterKategori,
        statusRiwayat: filterStatusRiwayat,
        search,
      }),
    [riwayat, filterKategori, filterStatusRiwayat, search]
  );

  const ringkasanRiwayat = useMemo(() => {
    let totalSurplus = 0;
    let totalKurang = 0;
    let totalSeimbang = 0;
    let totalNilai = 0;
    for (const r of riwayatTampil) {
      if (r.selisih > 0) totalSurplus += 1;
      else if (r.selisih < 0) totalKurang += 1;
      else totalSeimbang += 1;
      totalNilai += r.nilaiSelisih;
    }
    return { totalSurplus, totalKurang, totalSeimbang, totalNilai };
  }, [riwayatTampil]);

  const itemRiwayatAktif = useMemo(
    () => (riwayatItemKey ? posisi.find((p) => p.materialKey === riwayatItemKey) ?? null : null),
    [posisi, riwayatItemKey]
  );

  const logItemAktif = useMemo(
    () => (riwayatItemKey ? riwayat.filter((r) => r.materialKey === riwayatItemKey) : []),
    [riwayat, riwayatItemKey]
  );

  function ubahDraft(materialKey: string, patch: Partial<DraftBalancingBaris>) {
    setPesanSukses(null);
    setDrafts((prev) => {
      const current = prev[materialKey] ?? {
        stokFisikStr: '',
        alasan: ALASAN_BALANCING[0],
        catatan: '',
      };
      return {
        ...prev,
        [materialKey]: { ...current, ...patch },
      };
    });
  }

  function simpanSatuBaris(item: PosisiRawMaterial) {
    const draft = drafts[item.materialKey];
    if (!draft || draft.stokFisikStr.trim() === '') return;
    const nilai = Number(draft.stokFisikStr);
    const catatanBaru = buatCatatanBalancing(
      item,
      nilai,
      draft.alasan || ALASAN_BALANCING[0],
      picAktif,
      draft.catatan || '',
      new Date(),
      undefined,
      tanggalOpname
    );
    if (!catatanBaru) return;

    simpanCatatanBalancing([catatanBaru]);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[item.materialKey];
      return next;
    });
    if (targetItemKey === item.materialKey) {
      setSearchParams({});
    }
    setPesanSukses(
      `Opname ${item.nama} (${item.variasi}) tersimpan · ${formatTanggalPendek(catatanBaru.tanggal)} oleh ${catatanBaru.pic} (${formatQty(catatanBaru.stokSistem)} → ${formatQty(catatanBaru.stokFisik)} ${item.satuan}).`
    );
  }

  function simpanSemuaDraft() {
    const daftar = terapkanBatchBalancing(posisi, drafts, picAktif, new Date(), tanggalOpname);
    if (daftar.length === 0) return;

    simpanCatatanBalancing(daftar);
    setDrafts({});
    if (targetItemKey) setSearchParams({});
    setPesanSukses(
      `${daftar.length} item berhasil di-opname · ${formatTanggalPendek(daftar[0].tanggal)} oleh ${picAktif}.`
    );
  }

  function resetDraft() {
    setDrafts({});
    setPesanSukses(null);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground whitespace-nowrap">
            Balancing Raw Material
          </h1>
          <SyncStatusBadge
            status={syncStatus}
            compact
            onRefresh={() => void syncBalancingFromSupabase()}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 h-9">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <label htmlFor="tgl-opname" className="text-xs text-muted-foreground whitespace-nowrap">
              Tgl Opname:
            </label>
            <input
              id="tgl-opname"
              type="date"
              value={tanggalOpname}
              onChange={(e) => setTanggalOpname(e.target.value)}
              className="bg-transparent text-xs font-medium tabular-nums text-foreground focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 h-9">
            <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <label htmlFor="pic-balancing" className="text-xs text-muted-foreground whitespace-nowrap">
              PIC:
            </label>
            <select
              id="pic-balancing"
              value={picAktif}
              onChange={(e) => setPicAktif(e.target.value)}
              className="bg-transparent text-xs font-medium text-foreground focus:outline-none"
            >
              {PIC.map((nama) => (
                <option key={nama} value={nama}>
                  {nama}
                </option>
              ))}
            </select>
          </div>

          <Link
            to="/modul/raw-material-dashboard"
            className={cn(buttonVariants({ variant: 'outline' }), 'whitespace-nowrap shrink-0')}
          >
            <BarChart3 className="mr-2 h-4 w-4" />
            Monitoring Stok
          </Link>

          <Button
            type="button"
            onClick={simpanSemuaDraft}
            disabled={pratinjauBatch.jumlahDiubah === 0}
            className="whitespace-nowrap shrink-0"
          >
            <Save className="mr-2 h-4 w-4" />
            {pratinjauBatch.jumlahDiubah > 0
              ? `Simpan Opname (${pratinjauBatch.jumlahDiubah})`
              : 'Simpan Opname'}
          </Button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {pesanSukses && (
        <div
          role="status"
          className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{pesanSukses}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTabAktif('riwayat')}
              className="text-xs font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950 whitespace-nowrap"
            >
              Lihat Riwayat
            </button>
            <span className="text-emerald-300">·</span>
            <Link
              to="/modul/raw-material-dashboard"
              className="text-xs font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950 whitespace-nowrap"
            >
              Monitoring Stok
            </Link>
          </div>
        </div>
      )}

      {/* Top Tabs + Live Draft Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg bg-muted p-1 self-start" role="tablist" aria-label="Mode balancing raw material">
          <button
            type="button"
            role="tab"
            aria-selected={tabAktif === 'form'}
            onClick={() => setTabAktif('form')}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap',
              tabAktif === 'form'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Scale className="h-4 w-4" />
            Stock Opname
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tabAktif === 'riwayat'}
            onClick={() => setTabAktif('riwayat')}
            className={cn(
              'inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap',
              tabAktif === 'riwayat'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <History className="h-4 w-4" />
            Riwayat Opname ({riwayat.length})
          </button>
        </div>

        {tabAktif === 'form' && pratinjauBatch.jumlahDiubah > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-xs">
            <span className="text-muted-foreground">
              Draft:{' '}
              <strong className="text-foreground tabular-nums">
                {pratinjauBatch.jumlahDiubah} item
              </strong>
            </span>
            <span className="text-border">|</span>
            <span className="tabular-nums">
              Selisih nilai:{' '}
              <strong
                className={cn(
                  pratinjauBatch.totalNilaiSelisih > 0
                    ? 'text-emerald-700'
                    : pratinjauBatch.totalNilaiSelisih < 0
                      ? 'text-rose-700'
                      : 'text-foreground'
                )}
              >
                {formatRupiah(pratinjauBatch.totalNilaiSelisih)}
              </strong>
            </span>
            <button
              type="button"
              onClick={resetDraft}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground font-medium whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace Card */}
      <section className="rounded-xl border border-border bg-card">
        {/* Filter Toolbar */}
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Filter kategori">
                {(
                  [
                    { id: 'semua', label: `Semua (${hitungFilterAktif.semua})` },
                    { id: 'fabric', label: `Fabric (${hitungFilterAktif.fabric})` },
                    { id: 'accessories', label: `Accessories (${hitungFilterAktif.accessories})` },
                  ] as const
                ).map((kat) => (
                  <button
                    key={kat.id}
                    type="button"
                    onClick={() => setFilterKategori(kat.id)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                      filterKategori === kat.id
                        ? 'bg-background text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {kat.label}
                  </button>
                ))}
              </div>

              {tabAktif === 'form' && (
                <select
                  aria-label="Filter kondisi stok"
                  value={filterStok}
                  onChange={(e) => setFilterStok(e.target.value as FilterStatusStok)}
                  className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="semua">Semua Stok</option>
                  <option value="aman">Stok Aman</option>
                  <option value="menipis">Stok Menipis</option>
                  <option value="habis">Stok Habis</option>
                </select>
              )}
            </div>

            <div className="relative w-full lg:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  tabAktif === 'form'
                    ? 'Cari kode, material, variasi, PIC...'
                    : 'Cari riwayat, alasan, PIC...'
                }
                aria-label="Cari data balancing"
                className="h-9 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Status Filter Strip */}
          {tabAktif === 'form' ? (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter status stock opname"
            >
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'belum-opname', label: 'Belum Opname' },
                  { id: 'sudah-opname', label: 'Sudah Opname' },
                  { id: 'ada-selisih', label: 'Ada Selisih' },
                  { id: 'seimbang', label: 'Seimbang' },
                  { id: 'kadaluarsa-30', label: '> 30 Hari' },
                  { id: 'perhatian', label: 'Stok Kritis' },
                  { id: 'diubah', label: 'Draft Diisi' },
                ] as const
              ).map((st) => {
                const aktif = filterStatus === st.id;
                const count = jumlahStatusOpname[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={aktif}
                    onClick={() => setFilterStatus(st.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                      aktif
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    )}
                  >
                    <span>{st.label}</span>
                    <span
                      className={cn(
                        'tabular-nums text-[11px]',
                        aktif ? 'text-background/80' : 'text-muted-foreground'
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              {(filterStatus !== 'semua' || filterStok !== 'semua' || filterKategori !== 'semua' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterKategori('semua');
                    setFilterStatus('semua');
                    setFilterStok('semua');
                    setSearch('');
                  }}
                  className="ml-1 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter status hasil riwayat opname"
            >
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'surplus', label: 'Surplus (+)' },
                  { id: 'kurang', label: 'Kurang (-)' },
                  { id: 'seimbang', label: 'Seimbang (0)' },
                ] as const
              ).map((st) => {
                const aktif = filterStatusRiwayat === st.id;
                const count = jumlahStatusRiwayat[st.id];
                return (
                  <button
                    key={st.id}
                    type="button"
                    aria-pressed={aktif}
                    onClick={() => setFilterStatusRiwayat(st.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap',
                      aktif
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                    )}
                  >
                    <span>{st.label}</span>
                    <span
                      className={cn(
                        'tabular-nums text-[11px]',
                        aktif ? 'text-background/80' : 'text-muted-foreground'
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}

              {(filterStatusRiwayat !== 'semua' || filterKategori !== 'semua' || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterKategori('semua');
                    setFilterStatusRiwayat('semua');
                    setSearch('');
                  }}
                  className="ml-1 text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tab 1: Form Stock Opname */}
        {tabAktif === 'form' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                  <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Material &amp; Variasi</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Stok Sistem</th>
                  <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Opname Terakhir</th>
                  <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Stok Fisik</th>
                  <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Selisih</th>
                  <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Alasan</th>
                  <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Catatan</th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {barisForm.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-foreground">
                        Tidak ada item raw material ditemukan
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setFilterKategori('semua');
                          setFilterStatus('semua');
                          setFilterStok('semua');
                          setSearch('');
                        }}
                      >
                        Reset Filter
                      </Button>
                    </td>
                  </tr>
                ) : (
                  barisForm.map((item) => {
                    const draft = drafts[item.materialKey];
                    const fisikStr = draft?.stokFisikStr ?? '';
                    const alasan = draft?.alasan ?? ALASAN_BALANCING[0];
                    const catatan = draft?.catatan ?? '';

                    const adaInput = fisikStr.trim() !== '';
                    const fisikAngka = adaInput ? Number(fisikStr) : NaN;
                    const inputValid = adaInput && Number.isFinite(fisikAngka) && fisikAngka >= 0;
                    const selisih = inputValid
                      ? Math.round((fisikAngka - item.stokTersedia) * 100) / 100
                      : 0;
                    const nilaiSelisih = inputValid ? Math.round(selisih * item.hargaSatuan) : 0;
                    const bisaTerapkan = inputValid;
                    const isDisorot = targetItemKey === item.materialKey;

                    return (
                      <tr
                        key={item.materialKey}
                        className={cn(
                          'transition-colors',
                          isDisorot
                            ? 'bg-amber-50/70'
                            : bisaTerapkan
                              ? 'bg-muted/25'
                              : 'hover:bg-muted/20'
                        )}
                      >
                        <td className="px-3.5 py-2.5 min-w-[210px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-foreground leading-tight">
                              {item.nama}
                            </span>
                            <span className="text-xs text-muted-foreground">· {item.variasi}</span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span className="rounded border border-border bg-muted/50 px-1.5 py-0 text-[10px] font-medium text-foreground">
                              {item.kategori === 'fabric' ? 'Fabric' : 'Accessories'}
                            </span>
                            <span className="font-mono">{item.kode}</span>
                            <span>· {item.lokasi}</span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-foreground">
                            {formatQty(item.stokTersedia)}
                          </span>{' '}
                          <span className="text-xs text-muted-foreground">{item.satuan}</span>
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          {item.jumlahOpname > 0 && item.lastBalancedDate ? (
                            <button
                              type="button"
                              onClick={() => setRiwayatItemKey(item.materialKey)}
                              aria-label={`Lihat riwayat opname ${item.nama} ${item.variasi}`}
                              className="group text-left focus:outline-none"
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium tabular-nums text-foreground group-hover:underline">
                                  {formatTanggalPendek(item.lastBalancedDate)}
                                  {item.lastBalancedTime ? ` · ${item.lastBalancedTime}` : ''}
                                </span>
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-muted-foreground group-hover:bg-foreground group-hover:text-background transition-colors">
                                  {item.jumlahOpname}x
                                </span>
                                {(() => {
                                  const hari = hitungHariSejakOpname(item.lastBalancedDate, hariIni);
                                  if (hari === null || hari <= 30) return null;
                                  return (
                                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 tabular-nums">
                                      {hari}h lalu
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="text-muted-foreground">
                                  {item.lastBalancedBy || '—'}
                                </span>
                                {item.lastBalancedSelisih !== null && (
                                  <span
                                    className={cn(
                                      'rounded px-1.5 py-0 text-[10px] font-semibold tabular-nums',
                                      item.lastBalancedSelisih === 0
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : item.lastBalancedSelisih > 0
                                          ? 'bg-emerald-50 text-emerald-700'
                                          : 'bg-rose-50 text-rose-700'
                                    )}
                                  >
                                    {formatSelisih(item.lastBalancedSelisih, item.satuan)}
                                  </span>
                                )}
                              </div>
                            </button>
                          ) : (
                            <span className="text-xs text-muted-foreground">Belum pernah</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={fisikStr}
                              onChange={(e) =>
                                ubahDraft(item.materialKey, { stokFisikStr: e.target.value })
                              }
                              placeholder={String(item.stokTersedia)}
                              aria-label={`Stok fisik ${item.nama} ${item.variasi}`}
                              className={cn(
                                'h-8 w-20 text-right tabular-nums text-xs px-2',
                                adaInput && !inputValid && 'border-rose-500 focus-visible:ring-rose-500'
                              )}
                            />
                            <span className="text-xs text-muted-foreground">{item.satuan}</span>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right tabular-nums whitespace-nowrap text-xs">
                          {!inputValid ? (
                            <span className="text-muted-foreground">—</span>
                          ) : selisih === 0 ? (
                            <span className="font-medium text-emerald-700">Seimbang</span>
                          ) : (
                            <div>
                              <p
                                className={cn(
                                  'font-semibold',
                                  selisih > 0 ? 'text-emerald-700' : 'text-rose-700'
                                )}
                              >
                                {formatSelisih(selisih, item.satuan)}
                              </p>
                              <p
                                className={cn(
                                  'text-[11px] mt-0.5',
                                  nilaiSelisih > 0 ? 'text-emerald-700/80' : 'text-rose-700/80'
                                )}
                              >
                                {formatRupiah(nilaiSelisih)}
                              </p>
                            </div>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5">
                          <select
                            aria-label={`Alasan balancing ${item.nama} ${item.variasi}`}
                            value={alasan}
                            onChange={(e) =>
                              ubahDraft(item.materialKey, { alasan: e.target.value })
                            }
                            className="h-8 w-36 rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            {ALASAN_BALANCING.map((opsi) => (
                              <option key={opsi} value={opsi}>
                                {opsi}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2.5 py-2.5">
                          <Input
                            type="text"
                            value={catatan}
                            onChange={(e) =>
                              ubahDraft(item.materialKey, { catatan: e.target.value })
                            }
                            placeholder="Catatan..."
                            aria-label={`Catatan balancing ${item.nama} ${item.variasi}`}
                            className="h-8 w-32 text-xs"
                          />
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          <Button
                            type="button"
                            size="sm"
                            variant={bisaTerapkan ? 'default' : 'outline'}
                            disabled={!bisaTerapkan}
                            onClick={() => simpanSatuBaris(item)}
                            aria-label={`Simpan opname ${item.nama} ${item.variasi}`}
                            className="h-8 px-2.5 text-xs whitespace-nowrap"
                          >
                            Simpan
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Tab 2: Riwayat Opname */
          <div>
            <div className="px-4 py-3 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-4 tabular-nums text-muted-foreground">
                <span>
                  Total:{' '}
                  <strong className="text-foreground">{riwayatTampil.length}</strong>
                </span>
                <span>
                  Surplus:{' '}
                  <strong className="text-emerald-700">{ringkasanRiwayat.totalSurplus}</strong>
                </span>
                <span>
                  Kurang:{' '}
                  <strong className="text-rose-700">{ringkasanRiwayat.totalKurang}</strong>
                </span>
                <span>
                  Seimbang:{' '}
                  <strong className="text-foreground">{ringkasanRiwayat.totalSeimbang}</strong>
                </span>
              </div>
              <span className="tabular-nums text-muted-foreground">
                Akumulasi nilai selisih:{' '}
                <strong
                  className={cn(
                    ringkasanRiwayat.totalNilai > 0
                      ? 'text-emerald-700'
                      : ringkasanRiwayat.totalNilai < 0
                        ? 'text-rose-700'
                        : 'text-foreground'
                  )}
                >
                  {formatRupiah(ringkasanRiwayat.totalNilai)}
                </strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                    <th className="px-4 py-3 text-left whitespace-nowrap">Tanggal &amp; Jam</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Kode &amp; Material</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Kategori</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Variasi</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Sistem → Fisik</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Selisih</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Nilai Selisih</th>
                    <th className="px-3 py-3 text-left whitespace-nowrap">Alasan &amp; Catatan</th>
                    <th className="px-4 py-3 text-left whitespace-nowrap">PIC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {riwayatTampil.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center">
                        <p className="text-sm font-medium text-foreground">
                          Tidak ada riwayat opname sesuai filter.
                        </p>
                        {(filterStatusRiwayat !== 'semua' || filterKategori !== 'semua' || search) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-3"
                            onClick={() => {
                              setFilterKategori('semua');
                              setFilterStatusRiwayat('semua');
                              setSearch('');
                            }}
                          >
                            Reset Filter
                          </Button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    riwayatTampil.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <p className="text-xs font-medium text-foreground">
                            {formatTanggalPendek(log.tanggal)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{log.waktu}</p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-foreground leading-tight">{log.nama}</p>
                          <p className="text-xs font-mono text-muted-foreground mt-0.5">
                            {log.kode}
                          </p>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center rounded border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                            {log.kategori === 'fabric' ? 'Fabric' : 'Accessories'}
                          </span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-foreground">
                          {log.variasi}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs">
                          <span className="text-muted-foreground">{formatQty(log.stokSistem)}</span>
                          <span className="mx-1.5 text-muted-foreground">→</span>
                          <span className="font-semibold text-foreground">
                            {formatQty(log.stokFisik)} {log.satuan}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs font-semibold">
                          <span
                            className={cn(
                              log.selisih > 0
                                ? 'text-emerald-700'
                                : log.selisih < 0
                                  ? 'text-rose-700'
                                  : 'font-medium text-muted-foreground'
                            )}
                          >
                            {formatSelisih(log.selisih, log.satuan)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs font-medium">
                          <span
                            className={cn(
                              log.nilaiSelisih > 0
                                ? 'text-emerald-700'
                                : log.nilaiSelisih < 0
                                  ? 'text-rose-700'
                                  : 'text-muted-foreground'
                            )}
                          >
                            {formatRupiah(log.nilaiSelisih)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <p className="text-xs font-medium text-foreground">{log.alasan}</p>
                          {log.catatan && (
                            <p className="text-xs text-muted-foreground mt-0.5">{log.catatan}</p>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs font-medium text-foreground">
                          {log.pic}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Dialog Riwayat Opname Per Material (melacak stock opname berkali-kali) */}
      <Dialog
        open={Boolean(itemRiwayatAktif)}
        onOpenChange={(open) => {
          if (!open) setRiwayatItemKey(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          {itemRiwayatAktif && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base font-semibold">
                  Riwayat Stock Opname · {itemRiwayatAktif.nama} ({itemRiwayatAktif.variasi})
                </DialogTitle>
                <DialogDescription className="flex flex-wrap items-center gap-3 text-xs tabular-nums pt-0.5">
                  <span className="font-mono">{itemRiwayatAktif.kode}</span>
                  <span>·</span>
                  <span>
                    Stok saat ini:{' '}
                    <strong className="text-foreground">
                      {formatQty(itemRiwayatAktif.stokTersedia)} {itemRiwayatAktif.satuan}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    Total opname:{' '}
                    <strong className="text-foreground">{logItemAktif.length}x</strong>
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="mt-2 overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 font-medium text-muted-foreground">
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">#</th>
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">Tanggal &amp; Jam</th>
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">PIC</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Sistem → Fisik</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Selisih</th>
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">Alasan &amp; Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {logItemAktif.map((log, idx) => (
                      <tr key={log.id} className="hover:bg-muted/20">
                        <td className="px-3 py-2.5 font-mono text-muted-foreground tabular-nums">
                          #{logItemAktif.length - idx}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">
                          <span className="font-medium text-foreground">
                            {formatTanggalPendek(log.tanggal)}
                          </span>
                          <span className="ml-1.5 text-muted-foreground">{log.waktu}</span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap font-medium text-foreground">
                          {log.pic}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">
                          <span className="text-muted-foreground">{formatQty(log.stokSistem)}</span>
                          <span className="mx-1 text-muted-foreground">→</span>
                          <span className="font-semibold text-foreground">
                            {formatQty(log.stokFisik)} {log.satuan}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap font-semibold">
                          <span
                            className={cn(
                              log.selisih > 0
                                ? 'text-emerald-700'
                                : log.selisih < 0
                                  ? 'text-rose-700'
                                  : 'font-medium text-muted-foreground'
                            )}
                          >
                            {formatSelisih(log.selisih, log.satuan)}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-foreground">{log.alasan}</p>
                          {log.catatan && (
                            <p className="text-muted-foreground mt-0.5">{log.catatan}</p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
