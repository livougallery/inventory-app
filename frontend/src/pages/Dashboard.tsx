import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Factory, Package, Shirt } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { apiJson } from '@/lib/api';
import { rupiah, toNum } from '@/lib/format';
import { muatKartu } from '@/lib/fulfillmentApi';
import type { Material } from './StokMaterial';
import {
  PAPAN_PRODUCTION,
  PAPAN_WHITELABEL,
  type KartuPdff,
  type StagePapan,
} from './production-fulfillment/data-kanban';
import { cn } from '@/lib/utils';

// ===== Dashboard (halaman "/") =====
//
// MENGGANTIKAN placeholder lama yang isinya angka karangan (statistik
// hardcoded berbahasa Inggris + progress bar `Math.random()`). Angka palsu
// di halaman pertama yang dibuka semua orang lebih berbahaya daripada
// halaman kosong — apalagi menjelang live. Sekarang semua angka di sini
// dihitung dari endpoint yang sama dengan halaman asalnya:
//
//   - Produksi berjalan  ← GET /api/fulfillment/cards (lewat `muatKartu`,
//                          pemetaan yang sama dengan papan Production
//                          Fulfillment — bukan salinan pemetaan baru).
//   - Stok material      ← GET /api/materials (tipe `Material` dari halaman
//                          Stok Material).
//
// Yang SENGAJA tidak ditampilkan: PO Material Fulfillment. Datanya masih
// contoh dan hidup di memori browser (`data-po.ts`), bukan database —
// mencampurnya ke dashboard akan membuat angka karangan lagi, cuma lebih
// halus. Begitu PO itu punya endpoint sendiri, bagiannya tinggal ditambah.
//
// "Stok habis" = stok 0. Kolom `stok_minimum` ada di database tapi isinya
// masih kosong semua, jadi ambang "menipis" belum bisa dipakai; begitu
// minimum diisi, daftar di panel stok bisa disaring dengannya.
//
// "Paling lama berjalan" dihitung dari `dateRequest` kartu (tanggal kartu
// dibuat), BUKAN lama diam di stage sekarang: waktu masuk stage tidak
// disimpan di kartu, dan mengarangnya dari tanggal lain akan bohong. Label
// di layarnya pun berkata apa adanya — "sejak <tanggal request>".

interface DataDashboard {
  produksi: KartuPdff[];
  whitelabel: KartuPdff[];
  bahan: Material[];
}

const labelStage = (stages: StagePapan[], id: string) =>
  stages.find((s) => s.id === id)?.label ?? id;

/** Umur kartu dalam hari sejak tanggal request; null bila tanggalnya tak terbaca. */
function umurHari(dateRequest: string): number | null {
  const t = Date.parse(dateRequest);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

/** Stok dari API bisa null/teks; untuk dashboard, yang tak terbaca = 0. */
const stokAngka = (b: Material) => toNum(b.stok) ?? 0;

function formatTanggal(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function Dashboard() {
  const [data, setData] = useState<DataDashboard | null>(null);
  const [galat, setGalat] = useState<string | null>(null);
  const [memuat, setMemuat] = useState(true);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalat(null);
    try {
      const [prod, wl, bahan] = await Promise.all([
        muatKartu('production'),
        muatKartu('whitelabel'),
        apiJson<{ data: Material[] }>('/api/materials'),
      ]);
      setData({ produksi: prod.kartu, whitelabel: wl.kartu, bahan: bahan.data });
    } catch {
      // Satu sumber gagal = seluruh dashboard tidak dipercaya setengah-
      // setengah. Lebih baik error terus terang + tombol coba lagi daripada
      // angka yang sebagian basi tanpa ada yang tahu bagian mana.
      setGalat('Data dashboard belum bisa dimuat. Cek koneksi ke server, lalu coba lagi.');
    } finally {
      setMemuat(false);
    }
  }, []);

  useEffect(() => {
    void muat();
  }, [muat]);

  const ringkas = useMemo(() => {
    if (!data) return null;
    const semua = [...data.produksi, ...data.whitelabel];
    const menungguValidasi = semua.filter((k) => k.stage === 'finance-validate');
    const stokHabis = data.bahan.filter((b) => stokAngka(b) <= 0);
    const totalProduct = semua.reduce((s, k) => s + (k.tahapAkhir?.totalPaymentProduct ?? 0), 0);
    const totalLogistic = semua.reduce((s, k) => s + (k.tahapAkhir?.totalPaymentLogistic ?? 0), 0);
    const kartuSudahBayar = semua.filter(
      (k) => (k.tahapAkhir?.totalPaymentProduct ?? 0) > 0 || (k.tahapAkhir?.totalPaymentLogistic ?? 0) > 0
    ).length;
    // Papan asal ikut dibawa: label stage dibaca dari papan kartu itu
    // sendiri (id stage yang sama bisa berarti lain di papan sebelah).
    const palingLama = [
      ...data.produksi.map((k) => ({ kartu: k, stages: PAPAN_PRODUCTION })),
      ...data.whitelabel.map((k) => ({ kartu: k, stages: PAPAN_WHITELABEL })),
    ]
      .map((x) => ({ ...x, umur: umurHari(x.kartu.dateRequest) }))
      .filter((x): x is { kartu: KartuPdff; stages: StagePapan[]; umur: number } => x.umur !== null)
      .sort((a, b) => b.umur - a.umur)
      .slice(0, 5);
    const stokTerendah = [...data.bahan]
      .sort((a, b) => stokAngka(a) - stokAngka(b) || a.nama.localeCompare(b.nama, 'id'))
      .slice(0, 8);
    return {
      menungguValidasi,
      stokHabis,
      totalProduct,
      totalLogistic,
      kartuSudahBayar,
      palingLama,
      stokTerendah,
    };
  }, [data]);

  const hariIni = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">{hariIni}</p>
      </div>

      {memuat && (
        <div className="space-y-4" aria-label="Memuat dashboard">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-xl border bg-muted/40" />
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="h-72 animate-pulse rounded-xl border bg-muted/40 lg:col-span-2" />
            <div className="h-72 animate-pulse rounded-xl border bg-muted/40" />
          </div>
        </div>
      )}

      {!memuat && galat && (
        <div role="status" className="rounded-xl border bg-muted/40 px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground">{galat}</p>
          <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void muat()}>
            Coba lagi
          </Button>
        </div>
      )}

      {!memuat && !galat && data && ringkas && (
        <>
          {/* Empat angka utama — satu titik fokus per kartu: angkanya dulu,
              labelnya kedua, keterangan ketiga. */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Produksi Berjalan</CardTitle>
                <Factory className="h-4 w-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{data.produksi.length} kartu</div>
                <p className="text-xs text-muted-foreground">
                  di {PAPAN_PRODUCTION.length} tahap Production Fulfillment
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">White Label Berjalan</CardTitle>
                <Shirt className="h-4 w-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{data.whitelabel.length} kartu</div>
                <p className="text-xs text-muted-foreground">
                  di {PAPAN_WHITELABEL.length} tahap White Label
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Stok Bahan Habis</CardTitle>
                <Package className="h-4 w-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{ringkas.stokHabis.length} bahan</div>
                <p className="text-xs text-muted-foreground">dari {data.bahan.length} bahan terdaftar</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Menunggu Validasi Finance</CardTitle>
                <BadgeCheck className="h-4 w-4 text-muted-foreground" aria-hidden />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tabular-nums">{ringkas.menungguValidasi.length} kartu</div>
                <p className="text-xs text-muted-foreground">sudah sampai tahap Finance Validate</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-3">
            {/* Produksi berjalan: sebaran per tahap + kartu paling lama. */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Produksi Berjalan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {[
                  { nama: 'Production', stages: PAPAN_PRODUCTION, kartu: data.produksi },
                  { nama: 'White Label', stages: PAPAN_WHITELABEL, kartu: data.whitelabel },
                ].map((grup) => (
                  <div key={grup.nama} className="space-y-2">
                    <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                      {grup.nama}
                    </p>
                    {grup.stages.map((s) => {
                      const n = grup.kartu.filter((k) => k.stage === s.id).length;
                      const persen = grup.kartu.length > 0 ? (n / grup.kartu.length) * 100 : 0;
                      return (
                        <div key={s.id} className="flex items-center gap-2">
                          <span className={cn('h-2 w-2 shrink-0 rounded-full', s.warna)} aria-hidden />
                          <span className="w-32 shrink-0 truncate text-sm">{s.label}</span>
                          <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                            <span
                              className={cn('block h-full rounded-full', s.warna)}
                              style={{ width: `${persen}%` }}
                            />
                          </span>
                          <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums">
                            {n}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}

                <div className="space-y-2 border-t pt-4">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Paling lama berjalan
                  </p>
                  {ringkas.palingLama.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada kartu produksi.</p>
                  ) : (
                    <ul className="divide-y">
                      {ringkas.palingLama.map(({ kartu, stages, umur }) => (
                        <li key={kartu.id}>
                          <Link
                            to="/modul/production-fulfillment"
                            className="flex items-center justify-between gap-3 py-2 hover:underline"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium">
                                {kartu.productName}
                              </span>
                              <span className="block truncate font-mono text-xs text-muted-foreground">
                                {kartu.workcode}
                              </span>
                            </span>
                            <span className="shrink-0 text-right">
                              <span className="block text-sm font-semibold tabular-nums">
                                {umur} hari
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {labelStage(stages, kartu.stage)} • sejak{' '}
                                {formatTanggal(kartu.dateRequest)}
                              </span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              {/* Stok material: yang paling sedikit dulu — itu yang dicari. */}
              <Card>
                <CardHeader>
                  <CardTitle>Stok Material Terendah</CardTitle>
                </CardHeader>
                <CardContent>
                  {ringkas.stokTerendah.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada bahan terdaftar.</p>
                  ) : (
                    <ul className="divide-y">
                      {ringkas.stokTerendah.map((b) => {
                        const stok = stokAngka(b);
                        return (
                          <li key={b.id} className="flex items-center justify-between gap-3 py-2">
                            <span className="min-w-0 truncate text-sm">{b.nama}</span>
                            {stok <= 0 ? (
                              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                                Habis
                              </span>
                            ) : (
                              <span className="shrink-0 text-sm font-semibold tabular-nums">
                                {stok.toLocaleString('id-ID')} {b.satuan}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <Link
                    to="/modul/material"
                    className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
                  >
                    Lihat semua stok material
                  </Link>
                </CardContent>
              </Card>

              {/* Pembayaran yang sudah tercatat di kartu-kartu berjalan. */}
              <Card>
                <CardHeader>
                  <CardTitle>Pembayaran Tercatat</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted-foreground">Payment Product</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {rupiah(ringkas.totalProduct)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-sm text-muted-foreground">Payment Logistic</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {rupiah(ringkas.totalLogistic)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 border-t pt-2">
                    <span className="text-sm font-medium">Total</span>
                    <span className="text-base font-bold tabular-nums">
                      {rupiah(ringkas.totalProduct + ringkas.totalLogistic)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    dari {ringkas.kartuSudahBayar} kartu yang sudah mencatat pembayaran
                  </p>
                  <Link
                    to="/modul/production-fulfillment"
                    className="inline-block text-sm font-medium text-primary hover:underline"
                  >
                    Buka papan Production Fulfillment
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
