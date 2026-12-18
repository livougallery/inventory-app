import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Layers,
  PackageCheck,
  Scale,
  Scissors,
  Search,
  Truck,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useApprovalStore } from '@/lib/approvalStore';
import {
  daftarInboundPoRawMaterial,
  hitungPosisiRawMaterial,
  hitungRingkasanDashboardRawMaterial,
  useRawMaterialBalanceStore,
  type KategoriRawMaterial,
  type PosisiRawMaterial,
  type StatusStokRawMaterial,
} from '@/lib/rawMaterialBalanceStore';

type FilterTab = 'semua' | 'fabric' | 'accessories' | 'perhatian';
type PanelKananTab = 'alert' | 'inbound';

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

function labelStatus(status: StatusStokRawMaterial): string {
  if (status === 'habis') return 'Habis';
  if (status === 'menipis') return 'Menipis';
  return 'Aman';
}

function badgeStatusClass(status: StatusStokRawMaterial): string {
  if (status === 'habis') {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (status === 'menipis') {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function badgeKategoriClass(kategori: KategoriRawMaterial): string {
  return kategori === 'fabric'
    ? 'bg-slate-100 text-slate-800 border-slate-200'
    : 'bg-stone-100 text-stone-800 border-stone-200';
}

function labelStagePo(stage: string): string {
  if (stage === 'review-approval') return 'Review Approval';
  if (stage === 'awaiting-payment') return 'Awaiting Payment';
  if (stage === 'receive-confirmation') return 'Receive Confirmation';
  return 'Verification';
}

export default function RawMaterialDashboard() {
  const { approvals } = useApprovalStore();
  const { riwayat } = useRawMaterialBalanceStore();

  const [filterTab, setFilterTab] = useState<FilterTab>('semua');
  const [filterLokasi, setFilterLokasi] = useState<string>('semua');
  const [search, setSearch] = useState('');
  const [panelKanan, setPanelKanan] = useState<PanelKananTab>('alert');

  const posisi = useMemo(
    () => hitungPosisiRawMaterial(approvals, riwayat),
    [approvals, riwayat]
  );

  const ringkasan = useMemo(
    () => hitungRingkasanDashboardRawMaterial(posisi),
    [posisi]
  );

  const inboundList = useMemo(
    () => daftarInboundPoRawMaterial(approvals),
    [approvals]
  );

  const daftarLokasi = useMemo(
    () => [...new Set(posisi.map((p) => p.lokasi).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id')),
    [posisi]
  );

  const barisTampil = useMemo<PosisiRawMaterial[]>(() => {
    const q = search.trim().toLowerCase();
    return posisi.filter((item) => {
      if (filterTab === 'fabric' && item.kategori !== 'fabric') return false;
      if (filterTab === 'accessories' && item.kategori !== 'accessories') return false;
      if (filterTab === 'perhatian' && item.status === 'aman') return false;
      if (filterLokasi !== 'semua' && item.lokasi !== filterLokasi) return false;
      if (q) {
        const teks = `${item.kode} ${item.nama} ${item.variasi} ${item.jenis} ${item.supplier} ${item.lokasi}`.toLowerCase();
        if (!teks.includes(q)) return false;
      }
      return true;
    });
  }, [posisi, filterTab, filterLokasi, search]);

  const totalNilaiFilter = useMemo(
    () => barisTampil.reduce((acc, item) => acc + item.nilaiStok, 0),
    [barisTampil]
  );

  const persenNilaiFabric =
    ringkasan.totalNilaiStok > 0
      ? Math.round((ringkasan.fabric.nilaiStok / ringkasan.totalNilaiStok) * 100)
      : 0;
  const persenNilaiAccessories =
    ringkasan.totalNilaiStok > 0 ? 100 - persenNilaiFabric : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Report · Raw Material Inventory
          </p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-foreground">
            Monitoring Raw Material
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pantau ketersediaan stok Fabric &amp; Accessories saat ini, PO dalam perjalanan, dan posisi hasil balancing.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/modul/approval-transactions"
            className={cn(buttonVariants({ variant: 'outline' }), 'whitespace-nowrap shrink-0')}
          >
            <Truck className="mr-2 h-4 w-4" />
            Lihat PO Material
          </Link>
          <Link
            to="/modul/balancing-raw-material"
            className={cn(buttonVariants({ variant: 'default' }), 'whitespace-nowrap shrink-0')}
          >
            <Scale className="mr-2 h-4 w-4" />
            Balancing Raw Material
          </Link>
        </div>
      </div>

      {/* 4-Card KPI Strip */}
      <section aria-label="Ringkasan stok raw material" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wide">
              Total Nilai Raw Material
            </span>
            <Boxes className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatRupiah(ringkasan.totalNilaiStok)}
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">{ringkasan.totalSku} SKU aktif</span>
            <span className="tabular-nums text-emerald-700 font-medium">
              {ringkasan.totalAman} aman
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wide">
              Fabric Tersedia
            </span>
            <Layers className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatQty(ringkasan.fabric.totalQty)}{' '}
            <span className="text-sm font-normal text-muted-foreground">m / yard</span>
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums font-medium text-foreground">
              {formatRupiah(ringkasan.fabric.nilaiStok)}
            </span>
            <span className="tabular-nums">{ringkasan.fabric.totalSku} SKU</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wide">
              Accessories Tersedia
            </span>
            <Scissors className="h-4 w-4" />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {formatQty(ringkasan.accessories.totalQty)}{' '}
            <span className="text-sm font-normal text-muted-foreground">pcs / m</span>
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums font-medium text-foreground">
              {formatRupiah(ringkasan.accessories.nilaiStok)}
            </span>
            <span className="tabular-nums">{ringkasan.accessories.totalSku} SKU</span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium uppercase tracking-wide">
              Perlu Perhatian &amp; Inbound
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
            {ringkasan.totalPerluPerhatian}{' '}
            <span className="text-sm font-normal text-muted-foreground">SKU</span>
          </p>
          <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
            <span className="tabular-nums">
              <span className="text-rose-700 font-medium">{ringkasan.totalHabis} habis</span>
              {' · '}
              <span className="text-amber-700 font-medium">{ringkasan.totalMenipis} menipis</span>
            </span>
            <span className="tabular-nums">{inboundList.length} item inbound</span>
          </div>
        </div>
      </section>

      {/* Analytics Row: Category Health + Alerts / Inbound */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Komposisi & Kesehatan Stok */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Komposisi &amp; Kesehatan Stok per Kategori
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Perbandingan nilai aset dan status ketersediaan Fabric vs Accessories
                </p>
              </div>
              <span className="text-xs text-muted-foreground tabular-nums">
                {riwayat.length} catatan balancing
              </span>
            </div>

            {/* Category Comparison Bars */}
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { data: ringkasan.fabric, persenNilai: persenNilaiFabric },
                { data: ringkasan.accessories, persenNilai: persenNilaiAccessories },
              ].map(({ data, persenNilai }) => {
                const total = Math.max(1, data.totalSku);
                const pAman = (data.aman / total) * 100;
                const pMenipis = (data.menipis / total) * 100;
                const pHabis = (data.habis / total) * 100;
                return (
                  <div
                    key={data.kategori}
                    className="rounded-lg border border-border/80 bg-muted/20 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-foreground">{data.label}</span>
                      <span className="text-xs font-medium text-muted-foreground tabular-nums">
                        {persenNilai}% nilai aset
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-lg font-semibold tabular-nums text-foreground">
                        {formatRupiah(data.nilaiStok)}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {data.totalSku} SKU
                      </span>
                    </div>

                    {/* Health Stacked Bar */}
                    <div className="space-y-1.5">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                        {pAman > 0 && (
                          <div
                            className="bg-emerald-600 transition-all"
                            style={{ width: `${pAman}%` }}
                            title={`Aman: ${data.aman}`}
                          />
                        )}
                        {pMenipis > 0 && (
                          <div
                            className="bg-amber-500 transition-all"
                            style={{ width: `${pMenipis}%` }}
                            title={`Menipis: ${data.menipis}`}
                          />
                        )}
                        {pHabis > 0 && (
                          <div
                            className="bg-rose-600 transition-all"
                            style={{ width: `${pHabis}%` }}
                            title={`Habis: ${data.habis}`}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
                        <span>Aman {data.aman}</span>
                        <span>Menipis {data.menipis}</span>
                        <span>Habis {data.habis}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
                      <span>PO Inbound berjalan</span>
                      <span className="font-medium text-foreground tabular-nums">
                        +{formatQty(data.inboundQty)} ({formatRupiah(data.inboundNilai)})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Breakdown Sub-Jenis & Lokasi */}
          <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                Stok per Jenis Material
              </h3>
              <div className="space-y-2">
                {ringkasan.perJenis.slice(0, 5).map((row) => {
                  const pct =
                    ringkasan.totalNilaiStok > 0
                      ? Math.max(4, Math.round((row.nilaiStok / ringkasan.totalNilaiStok) * 100))
                      : 0;
                  return (
                    <div key={`${row.kategori}-${row.jenis}`} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">
                          {row.jenis}{' '}
                          <span className="text-muted-foreground font-normal">
                            ({row.kategori === 'fabric' ? 'Fabric' : 'Accessories'})
                          </span>
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatQty(row.totalQty)} {row.satuanUtama} · {formatRupiah(row.nilaiStok)}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            row.kategori === 'fabric' ? 'bg-slate-700' : 'bg-amber-600'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2.5">
                Distribusi Lokasi Gudang
              </h3>
              <div className="space-y-2.5">
                {ringkasan.perLokasi.map((lok) => (
                  <div
                    key={lok.lokasi}
                    className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">{lok.lokasi}</p>
                      <p className="text-muted-foreground tabular-nums mt-0.5">
                        {lok.totalSku} SKU
                        {lok.perluPerhatian > 0 ? ` · ${lok.perluPerhatian} perlu restock` : ' · Semua aman'}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatRupiah(lok.nilaiStok)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Alert Stok & Inbound PO */}
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
            <div className="inline-flex rounded-lg bg-muted p-0.5" role="tablist" aria-label="Panel perhatian stok">
              <button
                type="button"
                role="tab"
                aria-selected={panelKanan === 'alert'}
                onClick={() => setPanelKanan('alert')}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                  panelKanan === 'alert'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Alert Stok ({ringkasan.daftarAlert.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={panelKanan === 'inbound'}
                onClick={() => setPanelKanan('inbound')}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                  panelKanan === 'inbound'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Inbound PO ({inboundList.length})
              </button>
            </div>
            <Link
              to={panelKanan === 'alert' ? '/modul/balancing-raw-material' : '/modul/approval-transactions'}
              className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline whitespace-nowrap"
            >
              {panelKanan === 'alert' ? 'Buka Balancing' : 'Buka Approval'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {panelKanan === 'alert' ? (
            ringkasan.daftarAlert.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                <PackageCheck className="h-8 w-8 text-emerald-600 mb-2" />
                <p className="text-sm font-medium text-foreground">Semua raw material dalam batas aman</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Tidak ada stok Fabric maupun Accessories yang habis atau menipis.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-border overflow-y-auto max-h-[340px] pr-1">
                {ringkasan.daftarAlert.map((item) => (
                  <div
                    key={item.materialKey}
                    className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground truncate">
                          {item.nama}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium shrink-0',
                            badgeStatusClass(item.status)
                          )}
                        >
                          {labelStatus(item.status)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {item.kode} · {item.variasi} · {item.kategori === 'fabric' ? 'Fabric' : 'Accessories'}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums mt-1">
                        Sisa{' '}
                        <span className="font-semibold text-foreground">
                          {formatQty(item.stokTersedia)} {item.satuan}
                        </span>{' '}
                        / min {formatQty(item.stokMinimum)} {item.satuan}
                        {item.inboundPoBelumDatang > 0 && (
                          <span className="text-emerald-700 font-medium">
                            {' '}· +{formatQty(item.inboundPoBelumDatang)} {item.satuan} inbound
                          </span>
                        )}
                      </p>
                    </div>
                    <Link
                      to={`/modul/balancing-raw-material?item=${encodeURIComponent(item.materialKey)}`}
                      aria-label={`Balance ${item.nama} ${item.variasi}`}
                      className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'shrink-0 whitespace-nowrap')}
                    >
                      Balance
                    </Link>
                  </div>
                ))}
              </div>
            )
          ) : inboundList.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <Truck className="h-8 w-8 text-muted-foreground mb-2" />
              <p className="text-sm font-medium text-foreground">Tidak ada PO inbound tertunda</p>
              <p className="text-xs text-muted-foreground mt-1">
                Seluruh material dari Approval Transactions sudah diterima di gudang.
              </p>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-border overflow-y-auto max-h-[340px] pr-1">
              {inboundList.map((po, idx) => (
                <div
                  key={`${po.poId}-${po.kode}-${po.variasi}-${idx}`}
                  className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground truncate">
                        {po.nama} · {po.variasi}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                        {po.noPo}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">
                      {po.vendor} · {labelStagePo(po.stage)}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-sm font-semibold text-foreground">
                      +{formatQty(po.qty)} {po.satuan}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatRupiah(po.nilai)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Main Live Raw Material Table */}
      <section className="rounded-xl border border-border bg-card">
        <div className="p-4 sm:p-5 border-b border-border space-y-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Daftar Stok Raw Material Tersedia Saat Ini
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Stok tersedia dihitung real-time dari Stok Awal + PO Datang − Terpakai Produksi ± Penyesuaian Balancing.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Segmented Filter */}
            <div className="inline-flex rounded-lg bg-muted p-0.5 self-start" role="group" aria-label="Filter kategori raw material">
              {(
                [
                  { id: 'semua', label: `Semua (${ringkasan.totalSku})` },
                  { id: 'fabric', label: `Fabric (${ringkasan.fabric.totalSku})` },
                  { id: 'accessories', label: `Accessories (${ringkasan.accessories.totalSku})` },
                  { id: 'perhatian', label: `Menipis / Habis (${ringkasan.totalPerluPerhatian})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                    filterTab === tab.id
                      ? 'bg-background text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter lokasi gudang"
                value={filterLokasi}
                onChange={(e) => setFilterLokasi(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="semua">Semua Lokasi</option>
                {daftarLokasi.map((lok) => (
                  <option key={lok} value={lok}>
                    {lok}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari kode, nama, variasi..."
                  aria-label="Cari raw material"
                  className="h-9 pl-8 text-xs"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs font-medium text-muted-foreground">
                <th className="px-4 py-3 text-left whitespace-nowrap">Kode &amp; Material</th>
                <th className="px-3 py-3 text-left whitespace-nowrap">Kategori</th>
                <th className="px-3 py-3 text-left whitespace-nowrap">Variasi</th>
                <th className="px-3 py-3 text-left whitespace-nowrap">Lokasi</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Stok Awal</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">PO Datang</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Terpakai</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Balancing</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Stok Tersedia</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Inbound PO</th>
                <th className="px-3 py-3 text-right whitespace-nowrap">Nilai Stok</th>
                <th className="px-3 py-3 text-left whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {barisTampil.length === 0 ? (
                <tr>
                  <td colSpan={13} className="px-4 py-12 text-center">
                    <p className="text-sm font-medium text-foreground">
                      Tidak ada raw material yang sesuai filter
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Ubah kata kunci pencarian atau pilih kategori lain untuk melihat stok tersedia.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => {
                        setFilterTab('semua');
                        setFilterLokasi('semua');
                        setSearch('');
                      }}
                    >
                      Reset Filter
                    </Button>
                  </td>
                </tr>
              ) : (
                barisTampil.map((item) => {
                  const rasioBar =
                    item.stokMinimum > 0
                      ? Math.min(100, Math.round((item.stokTersedia / (item.stokMinimum * 2)) * 100))
                      : 100;
                  return (
                    <tr
                      key={item.materialKey}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground leading-tight">{item.nama}</p>
                        <p className="text-xs text-muted-foreground font-mono mt-0.5">
                          {item.kode} · {item.supplier}
                        </p>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium',
                            badgeKategoriClass(item.kategori)
                          )}
                        >
                          {item.kategori === 'fabric' ? 'Fabric' : 'Accessories'}
                        </span>
                        <span className="ml-1.5 text-xs text-muted-foreground">{item.jenis}</span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-foreground">{item.variasi}</td>
                      <td className="px-3 py-3 whitespace-nowrap text-xs text-muted-foreground">
                        {item.lokasi}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatQty(item.stokAwal)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {item.masukPoDatang > 0 ? (
                          <span className="text-emerald-700 font-medium">
                            +{formatQty(item.masukPoDatang)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted-foreground whitespace-nowrap">
                        -{formatQty(item.terpakaiProduksi)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {item.penyesuaianBalancing === 0 ? (
                          <span className="text-muted-foreground">0</span>
                        ) : item.penyesuaianBalancing > 0 ? (
                          <span className="text-emerald-700 font-medium">
                            +{formatQty(item.penyesuaianBalancing)}
                          </span>
                        ) : (
                          <span className="text-rose-700 font-medium">
                            {formatQty(item.penyesuaianBalancing)}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex flex-col items-end">
                          <span className="font-semibold tabular-nums text-foreground">
                            {formatQty(item.stokTersedia)}{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              {item.satuan}
                            </span>
                          </span>
                          <div className="mt-1 h-1 w-16 rounded-full bg-muted overflow-hidden">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                item.status === 'habis'
                                  ? 'bg-rose-600'
                                  : item.status === 'menipis'
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                              )}
                              style={{ width: `${rasioBar}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                        {item.inboundPoBelumDatang > 0 ? (
                          <span className="text-xs font-medium text-foreground">
                            +{formatQty(item.inboundPoBelumDatang)} {item.satuan}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums font-medium text-foreground whitespace-nowrap">
                        {formatRupiah(item.nilaiStok)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium',
                            badgeStatusClass(item.status)
                          )}
                        >
                          {labelStatus(item.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={`/modul/balancing-raw-material?item=${encodeURIComponent(item.materialKey)}`}
                          aria-label={`Balance stok ${item.nama} ${item.variasi}`}
                          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-7 px-2.5 text-xs')}
                        >
                          Balance
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {barisTampil.length > 0 && (
              <tfoot>
                <tr className="border-t border-border bg-muted/30 text-xs font-medium">
                  <td colSpan={10} className="px-4 py-3 text-muted-foreground">
                    Menampilkan <span className="text-foreground tabular-nums">{barisTampil.length}</span> dari{' '}
                    <span className="text-foreground tabular-nums">{posisi.length}</span> SKU raw material
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums font-semibold text-foreground whitespace-nowrap">
                    {formatRupiah(totalNilaiFilter)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
}
