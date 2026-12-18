import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  CheckCircle2,
  History,
  RotateCcw,
  Save,
  Scale,
  Search,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { PIC } from '@/lib/materialCatalog';
import { useApprovalStore } from '@/lib/approvalStore';
import {
  ALASAN_BALANCING,
  buatCatatanBalancing,
  hitungPosisiRawMaterial,
  terapkanBatchBalancing,
  useRawMaterialBalanceStore,
  type DraftBalancingBaris,
  type KategoriRawMaterial,
  type PosisiRawMaterial,
} from '@/lib/rawMaterialBalanceStore';

type TabBalancing = 'form' | 'riwayat';
type FilterKategori = 'semua' | KategoriRawMaterial;
type FilterStatusDraft = 'semua' | 'perhatian' | 'diubah';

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
  const { riwayat, simpanCatatanBalancing } = useRawMaterialBalanceStore();

  const [tabAktif, setTabAktif] = useState<TabBalancing>('form');
  const [filterKategori, setFilterKategori] = useState<FilterKategori>('semua');
  const [filterStatus, setFilterStatus] = useState<FilterStatusDraft>('semua');
  const [search, setSearch] = useState('');
  const [picAktif, setPicAktif] = useState<string>(PIC[0] ?? 'Jan Chun Siong');
  const [drafts, setDrafts] = useState<Record<string, DraftBalancingBaris>>({});
  const [pesanSukses, setPesanSukses] = useState<string | null>(null);

  const posisi = useMemo(
    () => hitungPosisiRawMaterial(approvals, riwayat),
    [approvals, riwayat]
  );

  // Jika dibuka dari tombol "Balance" di Dashboard dengan ?item=..., tampilkan tab form & pastikan kategori sesuai
  useEffect(() => {
    if (!targetItemKey) return;
    setTabAktif('form');
    setFilterKategori('semua');
    setFilterStatus('semua');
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
    const daftarValid = terapkanBatchBalancing(posisi, drafts, picAktif);
    let totalPlus = 0;
    let totalMinus = 0;
    let totalNilaiSelisih = 0;
    for (const c of daftarValid) {
      if (c.selisih > 0) totalPlus += c.selisih;
      else totalMinus += c.selisih;
      totalNilaiSelisih += c.nilaiSelisih;
    }
    return {
      daftarValid,
      jumlahDiubah: daftarValid.length,
      totalPlus: Math.round(totalPlus * 100) / 100,
      totalMinus: Math.round(totalMinus * 100) / 100,
      totalNilaiSelisih,
    };
  }, [posisi, drafts, picAktif]);

  const barisForm = useMemo<PosisiRawMaterial[]>(() => {
    const q = search.trim().toLowerCase();
    return posisi.filter((item) => {
      if (filterKategori !== 'semua' && item.kategori !== filterKategori) return false;
      if (filterStatus === 'perhatian' && item.status === 'aman') return false;
      if (filterStatus === 'diubah') {
        const d = drafts[item.materialKey];
        if (!d || d.stokFisikStr.trim() === '') return false;
        const angka = Number(d.stokFisikStr);
        if (!Number.isFinite(angka) || angka === item.stokTersedia) return false;
      }
      if (q) {
        const teks = `${item.kode} ${item.nama} ${item.variasi} ${item.jenis} ${item.supplier} ${item.lokasi}`.toLowerCase();
        if (!teks.includes(q)) return false;
      }
      return true;
    });
  }, [posisi, filterKategori, filterStatus, search, drafts]);

  const riwayatTampil = useMemo(() => {
    const q = search.trim().toLowerCase();
    return riwayat.filter((r) => {
      if (filterKategori !== 'semua' && r.kategori !== filterKategori) return false;
      if (q) {
        const teks = `${r.kode} ${r.nama} ${r.variasi} ${r.alasan} ${r.catatan} ${r.pic} ${r.tanggal}`.toLowerCase();
        if (!teks.includes(q)) return false;
      }
      return true;
    });
  }, [riwayat, filterKategori, search]);

  const ringkasanRiwayat = useMemo(() => {
    let totalSurplus = 0;
    let totalKurang = 0;
    let totalNilai = 0;
    for (const r of riwayatTampil) {
      if (r.selisih > 0) totalSurplus += 1;
      else if (r.selisih < 0) totalKurang += 1;
      totalNilai += r.nilaiSelisih;
    }
    return { totalSurplus, totalKurang, totalNilai };
  }, [riwayatTampil]);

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
      draft.catatan || ''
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
      `Balancing ${item.nama} (${item.variasi}) berhasil disimpan: ${formatQty(catatanBaru.stokSistem)} → ${formatQty(catatanBaru.stokFisik)} ${item.satuan} (${formatSelisih(catatanBaru.selisih, item.satuan)}).`
    );
  }

  function simpanSemuaDraft() {
    const daftar = terapkanBatchBalancing(posisi, drafts, picAktif);
    if (daftar.length === 0) return;

    simpanCatatanBalancing(daftar);
    setDrafts({});
    if (targetItemKey) setSearchParams({});
    setPesanSukses(
      `${daftar.length} item raw material berhasil di-balancing dan stok tersedia telah diperbarui otomatis.`
    );
  }

  function resetDraft() {
    setDrafts({});
    setPesanSukses(null);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Progress · Stock Opname &amp; Penyesuaian
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground">
            Balancing Raw Material
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sesuaikan stok fisik aktual untuk Fabric &amp; Accessories terhadap stok sistem dan catat selisih opname.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 rounded-md border border-input bg-background px-2.5 h-9">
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
              ? `Simpan Balancing (${pratinjauBatch.jumlahDiubah} item)`
              : 'Simpan Balancing'}
          </Button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {pesanSukses && (
        <div
          role="status"
          className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div className="flex items-center gap-2.5">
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
              Cek Dashboard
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
            Form Balancing (Stock Opname)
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
            Riwayat Balancing ({riwayat.length})
          </button>
        </div>

        {tabAktif === 'form' && pratinjauBatch.jumlahDiubah > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-xs">
            <span className="text-muted-foreground">
              Draft aktif:{' '}
              <strong className="text-foreground tabular-nums">
                {pratinjauBatch.jumlahDiubah} item
              </strong>
            </span>
            <span className="text-border">|</span>
            <span className="tabular-nums">
              Estimasi selisih nilai:{' '}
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
              Reset Draft
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace Card */}
      <section className="rounded-xl border border-border bg-card">
        {/* Filter Toolbar */}
        <div className="p-4 border-b border-border flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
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
                aria-label="Filter status item balancing"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as FilterStatusDraft)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="semua">Semua Status</option>
                <option value="perhatian">Menipis &amp; Habis</option>
                <option value="diubah">Hanya Draft Diubah ({pratinjauBatch.jumlahDiubah})</option>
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
                  ? 'Cari kode, material, variasi...'
                  : 'Cari riwayat, alasan, PIC...'
              }
              aria-label="Cari data balancing"
              className="h-9 pl-8 text-xs"
            />
          </div>
        </div>

        {/* Tab 1: Form Balancing */}
        {tabAktif === 'form' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                  <th className="px-4 py-3 text-left whitespace-nowrap min-w-[190px]">Kode &amp; Material</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap">Kategori</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap">Variasi</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Stok Sistem</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap w-32">Stok Fisik</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Selisih</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Selisih Nilai</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap min-w-[185px]">Alasan</th>
                  <th className="px-3 py-3 text-left whitespace-nowrap min-w-[175px]">Catatan</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {barisForm.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-foreground">
                        Tidak ada item raw material ditemukan
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Coba reset filter kategori atau kata kunci pencarian.
                      </p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={() => {
                          setFilterKategori('semua');
                          setFilterStatus('semua');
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
                    const bisaTerapkan = inputValid && selisih !== 0;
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
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground leading-tight">{item.nama}</p>
                          <p className="text-xs text-muted-foreground font-mono mt-0.5">
                            {item.kode} · {item.lokasi}
                          </p>
                          {item.lastBalancedAt && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                              Opname terakhir: {item.lastBalancedAt}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center rounded border border-border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground">
                            {item.kategori === 'fabric' ? 'Fabric' : 'Accessories'}
                          </span>
                          <span className="ml-1.5 text-xs text-muted-foreground">{item.jenis}</span>
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap text-foreground">
                          {item.variasi}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-foreground">
                            {formatQty(item.stokTersedia)}
                          </span>{' '}
                          <span className="text-xs text-muted-foreground">{item.satuan}</span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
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
                                'h-8 w-24 text-right tabular-nums text-xs',
                                adaInput && !inputValid && 'border-rose-500 focus-visible:ring-rose-500'
                              )}
                            />
                            <span className="text-xs text-muted-foreground">{item.satuan}</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs font-semibold">
                          {!inputValid ? (
                            <span className="font-normal text-muted-foreground">—</span>
                          ) : selisih === 0 ? (
                            <span className="font-normal text-muted-foreground">Seimbang</span>
                          ) : selisih > 0 ? (
                            <span className="text-emerald-700">
                              {formatSelisih(selisih, item.satuan)}
                            </span>
                          ) : (
                            <span className="text-rose-700">
                              {formatSelisih(selisih, item.satuan)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs">
                          {!inputValid || selisih === 0 ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <span
                              className={cn(
                                'font-medium',
                                nilaiSelisih > 0 ? 'text-emerald-700' : 'text-rose-700'
                              )}
                            >
                              {formatRupiah(nilaiSelisih)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <select
                            aria-label={`Alasan balancing ${item.nama} ${item.variasi}`}
                            value={alasan}
                            onChange={(e) =>
                              ubahDraft(item.materialKey, { alasan: e.target.value })
                            }
                            className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            {ALASAN_BALANCING.map((opsi) => (
                              <option key={opsi} value={opsi}>
                                {opsi}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          <Input
                            type="text"
                            value={catatan}
                            onChange={(e) =>
                              ubahDraft(item.materialKey, { catatan: e.target.value })
                            }
                            placeholder="Catatan opsional..."
                            aria-label={`Catatan balancing ${item.nama} ${item.variasi}`}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Button
                            type="button"
                            size="sm"
                            variant={bisaTerapkan ? 'default' : 'outline'}
                            disabled={!bisaTerapkan}
                            onClick={() => simpanSatuBaris(item)}
                            aria-label={`Terapkan balancing ${item.nama} ${item.variasi}`}
                            className="h-8 px-3 text-xs whitespace-nowrap"
                          >
                            Terapkan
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
          /* Tab 2: Riwayat Balancing */
          <div>
            <div className="px-4 py-3 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4 tabular-nums text-muted-foreground">
                <span>
                  Total catatan:{' '}
                  <strong className="text-foreground">{riwayatTampil.length}</strong>
                </span>
                <span>
                  Surplus:{' '}
                  <strong className="text-emerald-700">{ringkasanRiwayat.totalSurplus}</strong>
                </span>
                <span>
                  Kurang / Susut:{' '}
                  <strong className="text-rose-700">{ringkasanRiwayat.totalKurang}</strong>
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
                          Belum ada riwayat balancing untuk filter ini
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Catat hasil stock opname di tab Form Balancing untuk menyimpan riwayat penyesuaian.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    riwayatTampil.map((log) => (
                      <tr key={log.id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                          <p className="text-xs font-medium text-foreground">{log.tanggal}</p>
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
                            className={
                              log.selisih > 0 ? 'text-emerald-700' : 'text-rose-700'
                            }
                          >
                            {formatSelisih(log.selisih, log.satuan)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap text-xs font-medium">
                          <span
                            className={
                              log.nilaiSelisih > 0 ? 'text-emerald-700' : 'text-rose-700'
                            }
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
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-foreground">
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
    </div>
  );
}
