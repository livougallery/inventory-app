import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { rupiah, rupiahPresisi } from '@/lib/format';
import { apiJson, withCsrf } from '@/lib/api';
import { useMasterData } from '@/lib/useMasterData';
import type {
  BarisHppKartu,
  DetailHpp,
  HasilMasterData,
  SnapshotHpp,
} from '@/lib/masterData';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  ListFilter,
  RefreshCw,
  Search,
  TriangleAlert,
} from 'lucide-react';
import {
  type KartuPdff,
  type KomponenPricingPersen,
} from './production-fulfillment/data-kanban';
import { hitungPricingHargaJual } from './production-fulfillment/hpp';

// ===== Halaman "HPP & Harga Jual" (live, section Report) =====
//
// HPP hari ini tersebar di empat permukaan dengan butir yang berbeda-beda:
// papan (popup per kartu, harus diklik satu per satu), tabel 40 kolom (kolom
// `hpp`/`sellingPrice` tenggelam di antara 40 kolom), `/modul/hpp-baru` (per
// SHIPMENT, dan cuma White Label), dan Register Produk (harga jualnya literal,
// bukan dari `hpp.ts`). Tidak ada satu tempat pun yang menjawab "semua produk,
// HPP-nya berapa".
//
// Halaman ini menutup itu: SATU BARIS PER KARTU live (Production + White
// Label dari database) dengan angka dari mapper Master Data — mesin yang
// sama dengan BOM+HPP, tabel PDFF, dan seksi HPP popup. Register, lapisan
// FIFO, dan snapshot riwayat datang dari /api/master-data; tidak ada kartu,
// shipment, riwayat, atau harga contoh di halaman ini.
//
// Halaman ini TIDAK menghitung ulang apa pun. Kalau rumusnya perlu berubah,
// yang diubah `production-fulfillment/hpp.ts` — bukan berkas ini. Menyalin
// rumusnya ke sini akan membuat dua tempat bisa berbeda pendapat tanpa ada
// yang salah di layar.
//
// Nama berkas sengaja HppHargaJual.tsx, BUKAN Hpp.tsx/HPP.tsx: di sistem
// berkas yang tidak membedakan huruf besar-kecil (Windows), "Hpp.tsx" dan
// "HPP.tsx" adalah berkas yang SAMA — menulis ke Hpp.tsx pernah menimpa
// halaman HPP lama (255 baris) yang masih di-import App.tsx.
//
// Keputusan pemilik yang mengikat halaman ini:
//   - Kartu yang HPP-nya belum bisa dihitung tetap DITAMPILKAN berstatus
//     "Tertahan" beserta alasannya — justru itu yang perlu ditindak.
//   - Kolom angkanya `—`, BUKAN 0. 0 terbaca sebagai "produk ini gratis" dan
//     akan ikut disetujui tanpa ada yang merasa salah.
//   - Baris = KARTU, bukan workcode unik: dua kartu boleh ber-workcode sama,
//     dan menggabungkannya akan menyembunyikan salah satunya.
//
// Revisi pemilik 2026-10-08 (tiket `.scratch/hpp-harga-jual/issues/02`):
//   - Halaman pindah ke section REPORT (sidebar paling bawah, setelah
//     Progress) — bukan lagi Master Data.
//   - Kolom "Workcode" → "SKU Produk" (LVU-TOP-17), supaya riwayat HPP
//     lintas batch bisa dibaca per SKU.
//   - Klik baris → popup: tab "Perhitungan HPP" + tab "Riwayat HPP".
//
// Revisi pemilik 2026-12-10: tampilan "ringkasan + tabel fokus". Jumlah
// kartu tertahan menjadi fokus ringkasan, Produk + SKU + Batch digabung
// dalam satu kolom, kolom Keterangan dihilangkan dari tabel, perubahan HPP
// ditampilkan bila riwayatnya ada, dan detail dibuka sebagai panel kanan.
// Revisi 2026-12-17: tab filter di atas tabel dihilangkan atas pilihan
// pemilik — ringkasan dipertahankan. Toolbar tabel pindah ke kiri mengikuti
// pola tabel lain: pencarian, tombol Filter (submenu Sumber/Status),
// tombol Kolom (tampil/sembunyi kolom), lalu Export. Tombol "Lihat
// tertahan" di ringkasan tetap menyaring status Tertahan (klik lagi untuk
// kembali melihat semua).
//
// KONTRAK RIWAYAT: HPP tersimpan sebagai SNAPSHOT (hppSnapshots dari
// backend). Begitu HPP current satu kartu terhitung, halaman ini mengirim
// snapshot-nya ke POST /api/live-semua/hpp-snapshots — server idempotent
// per fingerprint, dan halaman menjaga fingerprint yang sudah dicoba
// supaya tidak loop. Riwayat dibaca per design code; batch lama membuka
// detail snapshot tersimpan, bukan hitung ulang. Bila DDL snapshot belum
// jalan (ddlBelumJalan), halaman jujur menampilkan current saja.

/**
 * SKU produk dari design code: `CSC-TOP-17` / `LVU-TOP-17` → `LVU-TOP-17`.
 * Prefix brand dibuang dulu supaya design code Register (LVU-) dan kartu
 * (CSC-) menunjuk SKU yang sama.
 */
export function skuDariDesign(designCode: string): string {
  const bersih = designCode.trim().toUpperCase().replace(/^(CSC|LVU|JCR)-/, '');
  return bersih ? `LVU-${bersih}` : '';
}

export function skuProduk(kartu: KartuPdff): string {
  return skuDariDesign(kartu.detail.designCode);
}

const kunciDesign = (designCode: string): string =>
  designCode.trim().toUpperCase().replace(/^(CSC|LVU|JCR)-/, '');

/** Satu baris tabel = satu kartu live. Semua angka sudah jadi dari mapper. */
export interface BarisHarga {
  id: string;
  produk: string;
  sku: string;
  designCode: string;
  workcode: string;
  batch: string;
  kartu: KartuPdff;
  sumber: 'Production' | 'White Label';
  pcs: number;
  /** `null` kalau HPP belum bisa dihitung — JANGAN diubah jadi 0. */
  hpp: number | null;
  hargaJual: number | null;
  pricingHargaJual: KomponenPricingPersen;
  status: 'Terhitung' | 'Tertahan';
  /** Alasan gabungan saat tertahan, `null` saat terhitung. */
  keterangan: string | null;
  /** Alasan spesifik satu per satu dari mapper. */
  alasanList: string[];
  detail: DetailHpp | null;
  riwayat: EntriRiwayat[];
  /** Delta % terhadap snapshot sebelumnya se-design; null bila tak ada pembanding. */
  perubahan: number | null;
}

/**
 * Satu entri riwayat = satu snapshot HPP tersimpan, atau baris current yang
 * belum tersimpan (`belumSnapshot`) supaya tab Riwayat tetap jujur.
 */
export interface EntriRiwayat {
  id: string;
  cardId: string;
  batch: string;
  tanggal: string;
  pcs: number;
  hpp: number;
  hargaJual: number;
  ini: boolean;
  belumSnapshot: boolean;
  detail: DetailHpp | null;
  perhitungan?: { komponen: string; keterangan: string; biaya: number }[];
}

function tanggalSnapshot(iso: string): string {
  const t = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return iso;
  const [y, m, d] = t.split('-').map(Number);
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${String(d).padStart(2, '0')} ${bulan[m - 1]} ${y}`;
}

function entriDariSnapshot(snap: SnapshotHpp, kartuId: string): EntriRiwayat {
  return {
    id: snap.id,
    cardId: snap.cardId,
    batch: snap.batch || '—',
    tanggal: tanggalSnapshot(snap.createdAt),
    pcs: snap.pcs,
    hpp: snap.hpp,
    hargaJual:
      snap.hargaJual ??
      hitungPricingHargaJual(snap.hpp, snap.detail?.pricingHargaJual).hargaJualFinal ??
      snap.hpp,
    ini: snap.cardId === kartuId,
    belumSnapshot: false,
    detail: snap.detail,
    perhitungan: snap.detail?.baris
      .filter((b) => b.biaya !== null)
      .map((b) => ({ komponen: b.komponen, keterangan: b.keterangan, biaya: b.biaya as number })),
  };
}

// ===== Fingerprint snapshot =====
//
// Identitas satu nilai HPP tercatat mencakup card, sumber, workcode,
// design, batch, pcs, HPP, harga jual, DAN detail perhitungan. Batch beda
// dengan HPP sama adalah snapshot baru; detail beda dengan HPP sama juga.
// Fingerprint client ini yang menjaga POST otomatis anti-loop (server
// sendiri idempotent per fingerprint-nya).

function stringifyStabil(nilai: unknown): string {
  if (nilai === null || typeof nilai !== 'object') {
    return JSON.stringify(nilai) ?? 'null';
  }
  if (Array.isArray(nilai)) {
    return `[${nilai.map(stringifyStabil).join(',')}]`;
  }
  const entri = Object.entries(nilai as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return `{${entri.map(([k, v]) => `${JSON.stringify(k)}:${stringifyStabil(v)}`).join(',')}}`;
}

/** Fingerprint satu snapshot (bentuk payload POST). */
function fingerprintSatuSnapshot(snapshot: Record<string, unknown>): string {
  return stringifyStabil({
    card_id: snapshot.card_id ?? '',
    sumber: snapshot.sumber ?? '',
    workcode: snapshot.workcode ?? '',
    design_code: snapshot.design_code ?? '',
    batch: snapshot.batch ?? '',
    pcs: snapshot.pcs ?? null,
    hpp: snapshot.hpp ?? null,
    harga_jual: snapshot.harga_jual ?? null,
    detail: snapshot.detail ?? {},
  });
}

function payloadDariKartu(kartu: BarisHppKartu): Record<string, unknown> | null {
  if (kartu.hpp === null) return null;
  return {
    card_id: kartu.id,
    sumber: kartu.sumber,
    workcode: kartu.workcode,
    design_code: kartu.designCode,
    batch: kartu.batch,
    pcs: kartu.pcs,
    hpp: kartu.hpp,
    harga_jual: kartu.hargaJual,
    detail: { ...(kartu.detail ?? {}), pricingHargaJual: kartu.pricingHargaJual },
  };
}

function payloadDariSnapshot(snap: SnapshotHpp): Record<string, unknown> {
  return {
    card_id: snap.cardId,
    sumber: snap.sumber,
    workcode: snap.workcode,
    design_code: snap.designCode,
    batch: snap.batch,
    pcs: snap.pcs,
    hpp: snap.hpp,
    harga_jual: snap.hargaJual,
    detail: snap.detail ?? {},
  };
}

function snapshotsSeDesign(kartu: BarisHppKartu, snapshots: SnapshotHpp[]): SnapshotHpp[] {
  return snapshots.filter(
    (snap) =>
      snap.cardId === kartu.id ||
      (kartu.designCode !== '' &&
        kunciDesign(snap.designCode) === kunciDesign(kartu.designCode)),
  );
}

/**
 * Riwayat satu kartu: snapshot se-design (kronologis naik) + baris current
 * SELALU bila HPP current terhitung dan berbeda dari snapshot terakhir
 * se-design (batch/detail/harga beda pun tampil, ditandai belum
 * tersimpan). Current yang sama persis dengan snapshot terakhir tidak
 * diduplikasi.
 */
function riwayatUntukKartu(
  kartu: BarisHppKartu,
  snapshots: SnapshotHpp[],
): EntriRiwayat[] {
  const seDesign = snapshotsSeDesign(kartu, snapshots);
  const entri = seDesign.map((snap) => entriDariSnapshot(snap, kartu.id));
  const payloadCurrent = payloadDariKartu(kartu);
  if (payloadCurrent !== null && kartu.hpp !== null) {
    const terakhir = seDesign[seDesign.length - 1];
    const samaDenganTerakhir =
      terakhir !== undefined &&
      fingerprintSatuSnapshot(payloadDariSnapshot(terakhir)) ===
        fingerprintSatuSnapshot(payloadCurrent);
    if (!samaDenganTerakhir) {
      entri.push({
        id: `current-${kartu.id}`,
        cardId: kartu.id,
        batch: kartu.batch || '—',
        tanggal: 'Saat ini',
        pcs: kartu.pcs,
        hpp: kartu.hpp,
        hargaJual: kartu.hargaJual ?? kartu.hpp,
        ini: true,
        belumSnapshot: true,
        detail: kartu.detail,
        perhitungan: kartu.detail?.baris
          .filter((b) => b.biaya !== null)
          .map((b) => ({ komponen: b.komponen, keterangan: b.keterangan, biaya: b.biaya as number })),
      });
    }
  }
  return entri;
}

/**
 * Delta % HPP current terhadap snapshot terakhir se-design sebelum
 * current. Bila current sudah tercatat sebagai snapshot terakhir (sama
 * persis), pembandingnya snapshot sebelum yang tercatat itu — bukan
 * dirinya sendiri yang menghasilkan 0%.
 */
function perubahanDariSnapshot(
  kartu: BarisHppKartu,
  snapshots: SnapshotHpp[],
): number | null {
  if (kartu.hpp === null) return null;
  const seDesign = snapshotsSeDesign(kartu, snapshots);
  const payloadCurrent = payloadDariKartu(kartu);
  let indeks = seDesign.length - 1;
  if (payloadCurrent !== null) {
    const fpCurrent = fingerprintSatuSnapshot(payloadCurrent);
    while (
      indeks >= 0 &&
      fingerprintSatuSnapshot(payloadDariSnapshot(seDesign[indeks])) === fpCurrent
    ) {
      indeks -= 1;
    }
  }
  const sebelumnya = indeks >= 0 ? seDesign[indeks] : undefined;
  if (!sebelumnya || sebelumnya.hpp <= 0) return null;
  return ((kartu.hpp - sebelumnya.hpp) / sebelumnya.hpp) * 100;
}

/**
 * Susun baris Report dari hasil mapper Master Data. Production dulu, lalu
 * White Label — urutan kartuHpp mapper memang begitu.
 */
export function susunBaris(data: HasilMasterData): BarisHarga[] {
  return data.kartuHpp.map((kartu) => ({
    id: kartu.id,
    produk: kartu.produk,
    sku: skuDariDesign(kartu.designCode),
    designCode: kartu.designCode,
    workcode: kartu.workcode,
    batch: kartu.batch,
    kartu: kartu.kartu,
    sumber: kartu.sumber === 'production' ? 'Production' : 'White Label',
    pcs: kartu.pcs,
    hpp: kartu.hpp,
    hargaJual: kartu.hargaJual,
    pricingHargaJual: kartu.pricingHargaJual,
    status: kartu.hpp !== null ? 'Terhitung' : 'Tertahan',
    keterangan: kartu.hppAlasan.length > 0 ? kartu.hppAlasan.join(' ') : null,
    alasanList: kartu.hppAlasan,
    detail: kartu.detail,
    riwayat: riwayatUntukKartu(kartu, data.hppSnapshots),
    perubahan: perubahanDariSnapshot(kartu, data.hppSnapshots),
  }));
}

/** Payload POST snapshot untuk baris terhitung yang belum tersimpan sama persis. */
export function payloadSnapshot(
  baris: BarisHarga[],
  snapshots: SnapshotHpp[],
): { snapshots: Record<string, unknown>[] } {
  const sudahAda = new Set(
    snapshots.map((snap) => fingerprintSatuSnapshot(payloadDariSnapshot(snap))),
  );
  return {
    snapshots: baris
      .filter((b) => b.hpp !== null)
      .map((b) => ({
        card_id: b.id,
        sumber: b.sumber === 'Production' ? 'production' : 'white_label',
        workcode: b.workcode,
        design_code: b.designCode,
        batch: b.batch,
        pcs: b.pcs,
        hpp: b.hpp,
        harga_jual: b.hargaJual,
        detail: { ...(b.detail ?? {}), pricingHargaJual: b.pricingHargaJual },
      }))
      .filter((snapshot) => !sudahAda.has(fingerprintSatuSnapshot(snapshot))),
  };
}

/** Fingerprint client supaya satu snapshot hanya dicoba sekali per sesi halaman. */
export function fingerprintSnapshot(payload: { snapshots: Record<string, unknown>[] }): string {
  return payload.snapshots.map(fingerprintSatuSnapshot).sort().join(';');
}

/**
 * Delta % HPP terhadap entri sebelumnya (yang lebih lama).
 * Turun memakai U+2212 (minus sungguhan, bukan hyphen).
 */
export function formatDelta(sekarang: number, sebelumnya: number): string {
  const persen = ((sekarang - sebelumnya) / sebelumnya) * 100;
  const tanda = persen < 0 ? '−' : '+';
  return `${tanda}${Math.abs(persen).toFixed(1).replace('.', ',')}%`;
}

function deltaTerbaru(baris: BarisHarga): number | null {
  return baris.perubahan;
}

type KunciUrut = 'produk' | 'hpp' | 'hargaJual' | 'status';
type KolomHarga = 'sumber' | 'pcs' | 'hpp' | 'hargaJual' | 'perubahan' | 'status';

const KOLOM_HARGA: { kunci: KolomHarga; label: string }[] = [
  { kunci: 'sumber', label: 'Sumber' },
  { kunci: 'pcs', label: 'Pcs' },
  { kunci: 'hpp', label: 'HPP / pcs' },
  { kunci: 'hargaJual', label: 'Harga Jual' },
  { kunci: 'perubahan', label: 'Perubahan HPP' },
  { kunci: 'status', label: 'Status' },
];

// ===== Isi popup: perhitungan + riwayat =====

/** Kotak alasan spesifik untuk kartu tertahan — menggantikan tabel kosong. */
function AlasanTertahan({ baris }: { baris: BarisHarga }) {
  const alasan = baris.alasanList.length > 0 ? baris.alasanList : [baris.keterangan ?? 'HPP belum bisa dihitung.'];
  return (
    <div className="flex items-start gap-3 rounded-lg border bg-muted/40 p-3 text-sm text-foreground">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="font-medium">HPP belum bisa dihitung:</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          {alasan.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Garis bagi "total ÷ pcs" — 2 desimal, karena HPP-nya memang berdesimal. */
function GarisBagi({ kiri, kanan }: { kiri: string; kanan: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-3 text-sm">
      <span className="text-muted-foreground">{kiri}</span>
      <span className="font-medium tabular-nums">{kanan}</span>
    </div>
  );
}

/** Tabel rincian perhitungan dari detail mapper/snapshot — bukan hitung ulang. */
function PerhitunganDetail({
  detail,
  hpp,
  pcs,
}: {
  detail: DetailHpp | null;
  hpp: number;
  pcs: number;
}) {
  if (!detail || detail.baris.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-3 text-center text-sm text-muted-foreground">
        Rincian perhitungan belum tersimpan untuk batch ini.
      </p>
    );
  }
  const total = detail.totalBiaya ?? detail.baris.reduce((t, b) => t + (b.biaya ?? 0), 0);
  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Komponen</TableHead>
            <TableHead>Keterangan</TableHead>
            <TableHead className="text-right">Kebutuhan</TableHead>
            <TableHead className="text-right">Harga FIFO</TableHead>
            <TableHead className="text-right">Biaya</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {detail.baris.map((b, i) => (
            <TableRow key={`${b.komponen}-${i}`}>
              <TableCell>{b.komponen}</TableCell>
              <TableCell className="text-muted-foreground">{b.keterangan}</TableCell>
              <TableCell className="text-right tabular-nums">
                {b.kebutuhan === null
                  ? '—'
                  : `${b.kebutuhan.toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${b.satuan}`}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {b.harga === null ? '—' : rupiah(b.harga)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {b.biaya === null ? '—' : rupiah(b.biaya)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="bg-muted/50 font-medium">
            <TableCell colSpan={4}>Total biaya</TableCell>
            <TableCell className="text-right tabular-nums">{rupiah(total)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
      <GarisBagi
        kiri={`Total biaya ÷ ${pcs} pcs`}
        kanan={`${rupiah(total)} ÷ ${pcs} = ${rupiahPresisi(hpp)}`}
      />
      {(() => {
        const pricing = hitungPricingHargaJual(hpp, detail.pricingHargaJual);
        return (
          <div className="rounded-lg border p-3 text-sm">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pricing Harga Jual Final
            </div>
            <dl className="space-y-1">
              {pricing.baris.map((b) => (
                <div key={b.id} className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {b.label}{' '}
                    <span className="tabular-nums">
                      ({String(b.persen).replace('.', ',')}%)
                    </span>
                  </dt>
                  <dd className="tabular-nums">{b.nominal === null ? '—' : rupiah(b.nominal)}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 border-t pt-1 font-semibold">
                <dt>Harga Jual Final</dt>
                <dd className="tabular-nums">
                  {pricing.hargaJualFinal === null ? '—' : rupiah(pricing.hargaJualFinal)}
                </dd>
              </div>
            </dl>
          </div>
        );
      })()}
    </div>
  );
}

/**
 * Tab "Riwayat HPP": snapshot se-design, batch kartu ini ditandai "ini".
 * Setiap batch bisa diklik membuka detail snapshot tersimpannya; baris
 * current yang belum tersimpan ditandai apa adanya.
 */
function DaftarRiwayat({ baris }: { baris: BarisHarga }) {
  const riwayat = baris.riwayat;
  const [terbuka, setTerbuka] = useState<string | null>(null);

  if (riwayat.length === 0) {
    return (
      <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
        Belum ada snapshot HPP untuk design ini, dan HPP saat ini belum terhitung.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {riwayat.map((e, i) => {
        const dibuka = terbuka === e.id;
        const sebelumnya = i > 0 ? riwayat[i - 1].hpp : null;
        return (
          <div
            key={e.id}
            className={cn(
              'rounded-lg border text-sm',
              e.ini &&
                'border-primary/40 bg-primary/5'
            )}
          >
            <button
              type="button"
              onClick={() => setTerbuka(dibuka ? null : e.id)}
              aria-expanded={dibuka}
              aria-label={`Lihat perhitungan HPP batch ${e.batch}`}
              className="block w-full rounded-lg p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="flex items-center gap-2 font-semibold tabular-nums">
                  {e.batch}
                  {e.ini && (
                    <Badge className="px-1.5 text-[10px] uppercase">
                      ini
                    </Badge>
                  )}
                  {e.belumSnapshot && (
                    <Badge variant="outline" className="px-1.5 text-[10px] uppercase">
                      belum tersimpan
                    </Badge>
                  )}
                </div>
                <div className="text-muted-foreground">{e.tanggal}</div>
                <div className="tabular-nums">{e.pcs} pcs</div>
                <div className="ml-auto flex items-center gap-2">
                  {sebelumnya === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <Badge
                      variant={e.hpp > sebelumnya ? 'secondary' : 'default'}
                      className="tabular-nums"
                    >
                      {formatDelta(e.hpp, sebelumnya)}
                    </Badge>
                  )}
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 text-muted-foreground transition-transform duration-200',
                      dibuka && 'rotate-180'
                    )}
                    aria-hidden="true"
                  />
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] text-muted-foreground">HPP/pcs</div>
                  <div
                    className={cn(
                      'truncate font-medium tabular-nums',
                      e.ini && 'font-semibold text-foreground'
                    )}
                  >
                    {rupiah(e.hpp)}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-muted-foreground">Harga jual</div>
                  <div className="truncate font-medium tabular-nums">{rupiah(e.hargaJual)}</div>
                </div>
              </div>
            </button>

            {dibuka && (
              <div className="border-t px-3 py-3">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Perhitungan HPP {e.batch}
                </div>
                <PerhitunganDetail detail={e.detail} hpp={e.hpp} pcs={e.pcs} />
              </div>
            )}
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Klik batch untuk melihat perhitungannya. Snapshot tersimpan tidak berubah lagi;
        baris &quot;belum tersimpan&quot; adalah HPP saat ini.
      </p>
    </div>
  );
}

/**
 * Isi popup, dipisah dari pembungkus `Dialog` dan DIEKSPOR.
 *
 * Wajib dipisah: `DialogContent` memakai portal, dan portal tidak ter-render
 * di server — tanpa pemisahan ini satu-satunya cara memeriksa isinya adalah
 * membuka manual satu kartu demi satu kartu. Pola yang sama dipakai
 * `IsiPopup` di `PopupKartu.tsx`.
 *
 * `tabAwal` ada karena Radix Tabs hanya me-render tab yang AKTIF saat SSR:
 * tanpa prop ini, isi tab Riwayat tidak pernah muncul di markup dan check-nya
 * hijau tanpa memeriksa apa pun.
 */
export function IsiPopupHarga({
  baris,
  tabAwal = 'perhitungan',
}: {
  baris: BarisHarga;
  tabAwal?: 'perhitungan' | 'riwayat';
}) {
  const hpp = baris.hpp;
  const riwayat = baris.riwayat;
  const totalBiaya = baris.detail?.totalBiaya ?? null;
  const subTotal = totalBiaya === null ? null : `÷ ${baris.pcs} pcs`;

  return (
    <div className="flex flex-col">
      <div className="border-b px-6 py-4 pr-12">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-base font-medium">{baris.produk}</span>
          <Badge variant="outline" className="font-mono">
            {baris.sku}
          </Badge>
          <Badge variant="outline">{baris.sumber}</Badge>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            Batch <span className="font-medium text-foreground">{baris.batch}</span>
          </span>
          <span>·</span>
          <span>{baris.pcs} pcs</span>
          <span>·</span>
          <span className="flex items-center gap-1.5">
            Status
            <Badge variant={baris.status === 'Terhitung' ? 'default' : 'secondary'}>{baris.status}</Badge>
          </span>
        </div>
      </div>

      <div className="space-y-4 px-6 py-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div
            className={cn(
              'rounded-lg border bg-muted/30 p-3',
              hpp !== null &&
                'border-primary/40 bg-primary/5'
            )}
          >
            <div className="text-xs text-muted-foreground">HPP / pcs</div>
            <div
              className={cn(
                'mt-0.5 text-lg font-semibold tabular-nums',
                hpp !== null && 'text-foreground'
              )}
            >
              {hpp === null ? '—' : rupiah(hpp)}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {baris.sumber === 'Production' ? 'biaya bahan ÷ pcs jadi' : 'beli + kirim ÷ pcs'}
            </div>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <div className="text-xs text-muted-foreground">Harga Jual</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums">
              {baris.hargaJual === null ? '—' : rupiah(baris.hargaJual)}
            </div>
            <div className="text-[11px] text-muted-foreground tabular-nums">
              HPP +{' '}
              {String(
                hitungPricingHargaJual(baris.hpp, baris.pricingHargaJual).totalPersen,
              ).replace('.', ',')}
              % komponen pricing
            </div>
          </div>
          <div className="rounded-lg border bg-muted/30 p-3">
            <div className="text-xs text-muted-foreground">Total biaya batch ini</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums">
              {totalBiaya === null ? '—' : rupiah(totalBiaya)}
            </div>
            {subTotal && <div className="text-[11px] text-muted-foreground">{subTotal}</div>}
          </div>
        </div>

        <Tabs defaultValue={tabAwal}>
          <TabsList>
            <TabsTrigger value="perhitungan">Perhitungan HPP</TabsTrigger>
            <TabsTrigger value="riwayat">Riwayat HPP ({riwayat.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="perhitungan">
            {hpp === null ? (
              <AlasanTertahan baris={baris} />
            ) : (
              <PerhitunganDetail detail={baris.detail} hpp={hpp} pcs={baris.pcs} />
            )}
          </TabsContent>
          <TabsContent value="riwayat">
            <DaftarRiwayat baris={baris} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

/**
 * Pembungkus `Dialog` — dipakai halaman.
 *
 * `DialogTitle` WAJIB di dalam `DialogContent` (base-ui: di luar itu melempar
 * "DialogRootContext is missing" — sudah pernah kejadian). Judulnya sr-only
 * karena judul yang terlihat sudah ada di header `IsiPopupHarga`.
 */
export function PopupHarga({
  baris,
  onTutup,
}: {
  baris: BarisHarga | null;
  onTutup: () => void;
}) {
  if (!baris) return null;

  return (
    <Dialog open onOpenChange={(buka) => !buka && onTutup()}>
      <DialogContent className="inset-y-0 right-0 left-auto top-0 h-dvh max-h-none w-full max-w-[800px] translate-x-0 translate-y-0 gap-0 overflow-hidden rounded-none p-0 sm:max-w-[800px]">
        <DialogTitle className="sr-only">Detail HPP {baris.produk}</DialogTitle>
        <div className="overflow-y-auto">
          <IsiPopupHarga baris={baris} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function HppHargaJual() {
  const { data, loading, refreshing, error, refresh } = useMasterData({
    register: true,
    production: true,
    whitelabel: true,
    master: true,
  });
  const baris = useMemo(() => (data ? susunBaris(data) : []), [data]);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const snapshotDicoba = useRef<Set<string>>(new Set());

  // Snapshot HPP current yang terhitung dikirim sekali per fingerprint.
  // Server idempotent; refresh riwayat hanya bila ada yang benar-benar
  // inserted. DDL belum jalan = tidak POST sama sekali.
  useEffect(() => {
    if (!data || data.ddlBelumJalan) return;
    const payloadAwal = payloadSnapshot(baris, data.hppSnapshots);
    // Anti-loop per snapshot: yang sudah dicoba sesi ini tidak dikirim
    // lagi walau payload utuh berubah karena kartu lain.
    const belumDicoba = payloadAwal.snapshots.filter(
      (snapshot) => !snapshotDicoba.current.has(fingerprintSatuSnapshot(snapshot)),
    );
    if (belumDicoba.length === 0) return;
    for (const snapshot of belumDicoba) {
      snapshotDicoba.current.add(fingerprintSatuSnapshot(snapshot));
    }
    const payload = { snapshots: belumDicoba };
    let aktif = true;
    withCsrf({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((init) =>
        apiJson<{ ok: true; data?: { inserted?: number }; inserted?: number }>(
          '/api/live-semua/hpp-snapshots',
          init,
        ),
      )
      .then((hasil) => {
        if (!aktif) return;
        const inserted = hasil.data?.inserted ?? hasil.inserted ?? 0;
        if (inserted > 0) refresh();
      })
      .catch((err: unknown) => {
        if (!aktif) return;
        setSnapshotError(
          err instanceof Error ? err.message : 'Snapshot HPP belum bisa disimpan.',
        );
      });
    return () => {
      aktif = false;
    };
  }, [data, baris, refresh]);
  const [dipilih, setDipilih] = useState<BarisHarga | null>(null);
  // Popup mengikuti baris terbaru setelah refresh (mis. snapshot baru masuk).
  useEffect(() => {
    if (!dipilih) return;
    const terbaru = baris.find((b) => b.id === dipilih.id);
    if (terbaru && terbaru !== dipilih) setDipilih(terbaru);
  }, [baris, dipilih]);
  const [filterSumber, setFilterSumber] = useState<string[]>([]);
  const [filterStatus, setFilterStatus] = useState<string[]>([]);
  const [kolomTampil, setKolomTampil] = useState<Record<KolomHarga, boolean>>({
    sumber: true,
    pcs: true,
    hpp: true,
    hargaJual: true,
    perubahan: true,
    status: true,
  });
  const [cari, setCari] = useState('');
  const [urut, setUrut] = useState<{ kunci: KunciUrut; arah: 1 | -1 } | null>(null);

  const ringkasan = useMemo(() => {
    const terhitung = baris.filter((r) => r.status === 'Terhitung');
    const tertahan = baris.filter((r) => r.status === 'Tertahan');
    const production = baris.filter((r) => r.sumber === 'Production');
    const whiteLabel = baris.filter((r) => r.sumber === 'White Label');
    return {
      total: baris.length,
      terhitung: terhitung.length,
      tertahan: tertahan.length,
      production: production.length,
      productionTerhitung: production.filter((r) => r.status === 'Terhitung').length,
      whiteLabel: whiteLabel.length,
      whiteLabelTerhitung: whiteLabel.filter((r) => r.status === 'Terhitung').length,
      persenTerhitung: baris.length ? Math.round((terhitung.length / baris.length) * 100) : 0,
      sumberTertahan: [...new Set(tertahan.map((r) => r.sumber))],
    };
  }, [baris]);

  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    const hasil = baris.filter((r) => {
      const cocokFilter =
        (filterSumber.length === 0 || filterSumber.includes(r.sumber)) &&
        (filterStatus.length === 0 || filterStatus.includes(r.status));
      const cocokCari =
        !kata ||
        r.produk.toLowerCase().includes(kata) ||
        r.sku.toLowerCase().includes(kata) ||
        r.workcode.toLowerCase().includes(kata) ||
        r.designCode.toLowerCase().includes(kata);
      return cocokFilter && cocokCari;
    });

    if (!urut) return hasil;
    return [...hasil].sort((a, b) => {
      const nilaiA = a[urut.kunci];
      const nilaiB = b[urut.kunci];
      if (nilaiA === null && nilaiB === null) return 0;
      if (nilaiA === null) return 1;
      if (nilaiB === null) return -1;
      const banding =
        typeof nilaiA === 'number' && typeof nilaiB === 'number'
          ? nilaiA - nilaiB
          : String(nilaiA).localeCompare(String(nilaiB), 'id');
      return banding * urut.arah;
    });
  }, [baris, cari, filterSumber, filterStatus, urut]);

  const jumlahFilterAktif = filterSumber.length + filterStatus.length;
  const hanyaTertahan = filterStatus.length === 1 && filterStatus[0] === 'Tertahan';
  const jumlahKolomTampil = KOLOM_HARGA.filter((k) => kolomTampil[k.kunci]).length;

  const toggleFilter = (dimensi: 'sumber' | 'status', nilai: string) => {
    const ubah = (sebelumnya: string[]) =>
      sebelumnya.includes(nilai)
        ? sebelumnya.filter((v) => v !== nilai)
        : [...sebelumnya, nilai];
    if (dimensi === 'sumber') setFilterSumber(ubah);
    else setFilterStatus(ubah);
  };

  const ubahUrut = (kunci: KunciUrut) => {
    setUrut((sebelumnya) =>
      sebelumnya?.kunci === kunci
        ? { kunci, arah: sebelumnya.arah === 1 ? -1 : 1 }
        : { kunci, arah: 1 }
    );
  };

  const exportCsv = () => {
    // Export mengikuti kolom yang sedang tampil, sama seperti tabelnya.
    const kolomExport: { label: string; nilai: (r: BarisHarga) => string | number }[] = [
      { label: 'Produk', nilai: (r) => r.produk },
      { label: 'SKU Produk', nilai: (r) => r.sku },
      { label: 'Batch', nilai: (r) => r.batch },
      ...(kolomTampil.sumber ? [{ label: 'Sumber', nilai: (r: BarisHarga) => r.sumber }] : []),
      ...(kolomTampil.pcs ? [{ label: 'Pcs', nilai: (r: BarisHarga) => r.pcs }] : []),
      ...(kolomTampil.hpp ? [{ label: 'HPP / pcs', nilai: (r: BarisHarga) => r.hpp ?? '' }] : []),
      ...(kolomTampil.hargaJual
        ? [{ label: 'Harga Jual', nilai: (r: BarisHarga) => r.hargaJual ?? '' }]
        : []),
      ...(kolomTampil.perubahan
        ? [
            {
              label: 'Perubahan HPP',
              nilai: (r: BarisHarga) => {
                const delta = deltaTerbaru(r);
                return delta === null ? '' : `${delta.toFixed(1).replace('.', ',')}%`;
              },
            },
          ]
        : []),
      ...(kolomTampil.status ? [{ label: 'Status', nilai: (r: BarisHarga) => r.status }] : []),
    ];
    const kepala = kolomExport.map((k) => k.label);
    const isi = tampil.map((r) =>
      kolomExport
        .map((k) => `"${String(k.nilai(r)).replaceAll('"', '""')}"`)
        .join(',')
    );
    const blob = new Blob(['\ufeff' + [kepala.join(','), ...isi].join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const tautan = document.createElement('a');
    tautan.href = url;
    tautan.download = 'hpp-harga-jual.csv';
    tautan.click();
    URL.revokeObjectURL(url);
  };

  const tombolUrut = (label: string, kunci: KunciUrut) => (
    <button
      type="button"
      onClick={() => ubahUrut(kunci)}
      className="inline-flex items-center gap-1 font-medium hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={`Urutkan berdasarkan ${label}`}
    >
      {label}
      <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );

  if (loading) {
    return (
      <div role="status" aria-label="Memuat HPP" className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">HPP &amp; Harga Jual</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Memuat kartu Production, White Label, Register, dan FIFO…
          </p>
        </div>
        <Skeleton className="h-28 w-full" />
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div role="status" className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">HPP &amp; Harga Jual</h1>
        </div>
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted/40 px-4 py-6">
          <p className="text-sm text-muted-foreground">
            Data HPP belum bisa dimuat ({error}). Tidak ada data contoh yang ditampilkan
            sebagai pengganti.
          </p>
          <Button type="button" variant="outline" size="sm" onClick={refresh}>
            Coba lagi
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">HPP &amp; Harga Jual</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Pantau HPP per batch, harga jual, dan kartu yang masih tertahan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data?.ddlBelumJalan && (
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground">
              <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
              Tabel snapshot belum jalan (DDL belum dijalankan) — riwayat belum tersimpan
            </span>
          )}
          <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={refreshing}>
            <RefreshCw className={refreshing ? 'animate-spin' : undefined} aria-hidden="true" />
            {refreshing ? 'Memuat…' : 'Refresh'}
          </Button>
        </div>
      </div>
      {snapshotError && (
        <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-foreground">
          Snapshot HPP belum tersimpan: {snapshotError}
        </p>
      )}
      {error && data && (
        <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-foreground">
          Refresh gagal ({error}) — menampilkan data terakhir yang berhasil dimuat.
        </p>
      )}

      <section
        aria-label="Ringkasan HPP"
        className="grid gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-3 lg:grid-cols-[minmax(300px,1.35fr)_repeat(3,minmax(150px,0.65fr))]"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 bg-muted/40 p-4 md:col-span-3 lg:col-span-1">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Perlu ditindaklanjuti
            </div>
            <div className="mt-1 text-3xl font-bold tracking-tight">
              {ringkasan.tertahan}{' '}
              <span className="text-sm font-semibold text-muted-foreground">kartu tertahan</span>
            </div>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {ringkasan.tertahan === 0
                ? 'Semua kartu live sudah punya HPP.'
                : 'Klik barisnya untuk alasan spesifik per kartu — Register, BOM, FIFO, CMT, atau payment.'}
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setFilterStatus(hanyaTertahan ? [] : ['Tertahan'])}
            disabled={ringkasan.tertahan === 0}
          >
            {hanyaTertahan ? 'Lihat semua' : 'Lihat tertahan'}
          </Button>
        </div>

        <div className="bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">Sudah terhitung</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums">
            {ringkasan.terhitung} dari {ringkasan.total}
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${ringkasan.persenTerhitung}%` }} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">{ringkasan.persenTerhitung}% kartu punya HPP</div>
        </div>

        <div className="bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">Production</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums">{ringkasan.production} kartu</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {ringkasan.productionTerhitung === ringkasan.production
              ? 'Semuanya sudah terhitung'
              : `${ringkasan.productionTerhitung} sudah terhitung`}
          </div>
        </div>

        <div className="bg-card p-4">
          <div className="text-xs font-medium text-muted-foreground">White Label</div>
          <div className="mt-1 text-2xl font-bold tracking-tight tabular-nums">
            {ringkasan.whiteLabelTerhitung} dari {ringkasan.whiteLabel}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">Sudah terhitung</div>
        </div>
      </section>

      <section aria-label="Tabel HPP dan harga jual" className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari produk atau SKU…"
              aria-label="Cari produk atau SKU"
              className="h-9 pl-9"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button type="button" variant="outline" size="sm" className="h-9 gap-2">
                  <Filter className="h-4 w-4" aria-hidden="true" />
                  Filter
                  {jumlahFilterAktif > 0 && (
                    <Badge className="h-5 min-w-5 px-1 tabular-nums">{jumlahFilterAktif}</Badge>
                  )}
                </Button>
              }
            />
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Saring daftar
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              {(
                [
                  { dimensi: 'sumber', label: 'Sumber', pilihan: ['Production', 'White Label'], aktif: filterSumber },
                  { dimensi: 'status', label: 'Status', pilihan: ['Terhitung', 'Tertahan'], aktif: filterStatus },
                ] as const
              ).map((grup) => (
                <DropdownMenuSub key={grup.dimensi}>
                  <DropdownMenuSubTrigger>
                    {grup.label}
                    {grup.aktif.length > 0 && (
                      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                        {grup.aktif.length}
                      </span>
                    )}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {grup.pilihan.map((pilihan) => (
                      <DropdownMenuCheckboxItem
                        key={pilihan}
                        checked={grup.aktif.includes(pilihan)}
                        onCheckedChange={() => toggleFilter(grup.dimensi, pilihan)}
                      >
                        {pilihan}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ))}
              {jumlahFilterAktif > 0 && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      onClick={() => {
                        setFilterSumber([]);
                        setFilterStatus([]);
                      }}
                      className="justify-center font-medium"
                    >
                      <ListFilter className="h-4 w-4" aria-hidden="true" />
                      Bersihkan semua filter
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button type="button" variant="outline" size="sm" className="h-9">
                  Kolom
                </Button>
              }
            />
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="text-xs text-muted-foreground">
                  Kolom tampil
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              {KOLOM_HARGA.map((kolom) => (
                <DropdownMenuCheckboxItem
                  key={kolom.kunci}
                  checked={kolomTampil[kolom.kunci]}
                  onCheckedChange={(checked) =>
                    setKolomTampil((sebelumnya) => ({
                      ...sebelumnya,
                      [kolom.kunci]: checked === true,
                    }))
                  }
                >
                  {kolom.label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button type="button" variant="outline" size="sm" className="h-9" onClick={exportCsv}>
            <Download aria-hidden="true" />
            Export
          </Button>
        </div>

        <div className="max-h-[calc(100vh-360px)] min-h-80 overflow-auto">
          <Table style={{ minWidth: 360 + jumlahKolomTampil * 130 }}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="sticky top-0 z-10 bg-card px-4">{tombolUrut('Produk', 'produk')}</TableHead>
                {kolomTampil.sumber && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4">Sumber</TableHead>
                )}
                {kolomTampil.pcs && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4 text-right">Pcs</TableHead>
                )}
                {kolomTampil.hpp && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4 text-right">{tombolUrut('HPP / pcs', 'hpp')}</TableHead>
                )}
                {kolomTampil.hargaJual && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4 text-right">{tombolUrut('Harga Jual', 'hargaJual')}</TableHead>
                )}
                {kolomTampil.perubahan && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4 text-right">Perubahan HPP</TableHead>
                )}
                {kolomTampil.status && (
                  <TableHead className="sticky top-0 z-10 bg-card px-4">{tombolUrut('Status', 'status')}</TableHead>
                )}
                <TableHead className="sticky top-0 z-10 bg-card px-2" aria-label="Detail" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tampil.map((r) => {
              const delta = deltaTerbaru(r);
              return (
                <TableRow key={r.id} onClick={() => setDipilih(r)} className="cursor-pointer">
                  <TableCell className="px-4 py-3 whitespace-normal">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDipilih(r);
                      }}
                      aria-label={`Buka detail HPP ${r.produk}`}
                      className="block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="block font-medium text-foreground">{r.produk}</span>
                      <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                        {r.sku} · Batch {r.batch}
                      </span>
                    </button>
                    {r.status === 'Tertahan' && r.alasanList.length > 0 && (
                      <div className="mt-1 max-w-sm text-xs text-muted-foreground">
                        {r.alasanList[0]}
                        {r.alasanList.length > 1 && (
                          <span className="font-medium">
                            {' '}
                            (+{r.alasanList.length - 1} alasan lain — klik untuk detail)
                          </span>
                        )}
                      </div>
                    )}
                  </TableCell>
                  {kolomTampil.sumber && (
                    <TableCell className="px-4 py-3">
                      <Badge variant="outline">{r.sumber}</Badge>
                    </TableCell>
                  )}
                {kolomTampil.pcs && (
                      <TableCell className="px-4 py-3 text-right tabular-nums">{r.pcs.toLocaleString('id-ID')}</TableCell>
                    )}
                    {kolomTampil.hpp && (
                      <TableCell className={cn('px-4 py-3 text-right font-medium tabular-nums', r.hpp === null && 'text-muted-foreground')}>
                        {r.hpp === null ? '—' : rupiah(r.hpp)}
                      </TableCell>
                    )}
                    {kolomTampil.hargaJual && (
                      <TableCell className={cn('px-4 py-3 text-right font-medium tabular-nums', r.hargaJual === null && 'text-muted-foreground')}>
                        {r.hargaJual === null ? '—' : rupiah(r.hargaJual)}
                      </TableCell>
                    )}
                    {kolomTampil.perubahan && (
                      <TableCell className="px-4 py-3 text-right">
                        {delta === null ? (
                          <span className="text-muted-foreground" title="Belum ada riwayat pembanding">—</span>
                        ) : (
                          <Badge
                            variant="outline"
                            className={cn(
                              'tabular-nums',
                              delta >= 0
                                ? 'border-transparent bg-secondary text-secondary-foreground'
                                : 'border-primary/40 bg-primary/5 text-foreground'
                            )}
                          >
                            {delta >= 0 ? '+' : '−'}
                            {Math.abs(delta).toFixed(1).replace('.', ',')}%
                          </Badge>
                        )}
                      </TableCell>
                    )}
                    {kolomTampil.status && (
                      <TableCell className="px-4 py-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            r.status === 'Terhitung'
                              ? 'border-primary/40 bg-primary/5 text-foreground'
                              : 'border-transparent bg-secondary text-secondary-foreground'
                          )}
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                    )}
                  <TableCell className="px-2 py-3 text-muted-foreground">
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </TableCell>
                </TableRow>
                );
              })}
              {tampil.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={2 + jumlahKolomTampil} className="px-4 py-12 text-center whitespace-normal">
                    <div className="font-medium">
                      {baris.length === 0 ? 'Belum ada kartu live' : 'Tidak ada hasil'}
                    </div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {baris.length === 0
                        ? 'Belum ada kartu Production atau White Label di database.'
                        : 'Coba ubah kata pencariannya.'}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex flex-wrap justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
          <span>Menampilkan {tampil.length} dari {baris.length} kartu</span>
          <span>Klik baris untuk melihat perhitungan dan riwayat</span>
        </div>
      </section>

      <PopupHarga baris={dipilih} onTutup={() => setDipilih(null)} />
    </div>
  );
}
