import { badgeVariants } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type {
  BahanTerkunci,
  BuktiCutting,
  BuktiTahapAkhir,
  CuttingPcs,
  KartuPdff,
  KedatanganKartu,
  RingkasanBahan,
} from './data-kanban';
import {
  JENIS_BUKTI_FINANCE_VALIDATE,
  JENIS_BUKTI_HPP,
  jumlahVarian,
  ringkasBahan,
  ringkasCutting,
  ringkasTahapBukti,
  ringkasTerima,
  totalPcs,
} from './data-kanban';
import {
  gerbangHpp,
  hasilHppLiveUntukKartu,
  type BarisShipmentRingkas,
  type KeadaanHppLive,
  type SumberPapan,
} from './hpp';
import type { BuktiHppPrice } from './SeksiHppPrice';

// ===== Kartu papan =====
//
// Kartu ini sengaja TIDAK bisa di-drag. Pindahnya kartu bukan hasil menggeser,
// tapi akibat pekerjaan yang selesai — dan itu keputusan owner, bukan
// keterbatasan: menggeser kartu berarti menulis sesuatu ke database, sedangkan
// di pratinjau ini tidak ada yang bisa ditulis. `KanbanItem` karena itu tidak
// dipakai sama sekali; alasannya lengkap di `PapanFulfillment.tsx`.
//
// Badge di kartu TIDAK disimpan di data — ia dihitung dari pekerjaan stage
// tempat kartu itu sedang berada, memakai helper gerbang yang sama dengan
// tombol Lanjut di popup (`badgeStage` di bawah). Dulu badge-nya status stok
// BOM untuk semua stage kecuali Prepare, jadi kartu di Cutting/Receive dst.
// tetap merah "Not Enough" soal bahan yang urusannya sudah selesai di
// Prepare. Keputusan pemilik 2026-10-27: badge harus sesuai stagenya.

/**
 * Bentuk badge per stage. Warnanya mengikuti `badgeVariants` dari shadcn
 * supaya senada dengan badge lain di aplikasi, tapi elemennya `<span>`,
 * bukan `<Badge>` bawaan.
 *
 * Alasannya bukan selera: `Badge` bawaan merender `<div>`, dan badge ini
 * hidup di dalam kartu yang seluruhnya satu elemen `<button>` — `<div>` di
 * dalam `<button>` bukan HTML yang sah.
 *
 * Hijau = gerbang stage itu terbuka (tombol Lanjut di popup bisa diklik),
 * amber = masih ada yang kurang. Merah tidak dipakai di sini: belum
 * lengkap adalah keadaan kerja yang normal, bukan kesalahan.
 */
export function BadgeStage({ teks, lengkap }: { teks: string; lengkap: boolean }) {
  return (
    <span
      className={cn(
        badgeVariants({ variant: 'secondary' }),
        'w-fit border-transparent px-2 py-0.5 text-[11px]',
        // Warna hover ditulis ulang supaya override warnanya tidak hilang
        // saat kursor melintas (lihat catatan di BadgeSiap).
        lengkap
          ? 'bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-950 dark:text-green-300 dark:hover:bg-green-950'
          : 'bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950'
      )}
    >
      {teks}
    </span>
  );
}

/** State papan yang dibaca badge — store yang sama dengan yang dibaca popup. */
export interface KonteksBadge {
  sumber: SumberPapan;
  cuttingPcs: CuttingPcs;
  /** Baris bahan yang sudah dikunci di Prepare, seluruh kartu. */
  bahanTerkunci: BahanTerkunci;
  buktiCutting: BuktiCutting;
  buktiHpp: BuktiHppPrice;
  buktiTahap: BuktiTahapAkhir;
  kedatangan: KedatanganKartu;
  temuanTertutup: Record<string, string[]>;
  /**
   * Hasil HPP live bersama dari Papan (peta cardId -> hasil mapper).
   * Badge Production membaca ini — hasil yang sama dengan seksi HPP dan
   * tombol Lanjut popup. Kosong/memuat/error = badge jujur belum bisa
   * dinilai, bukan hijau.
   */
  hppLive?: KeadaanHppLive;
  /** @deprecated Shipment contoh tidak lagi dipakai gerbang/badge. */
  barisHpp?: readonly BarisShipmentRingkas[];
}

/**
 * Badge satu kartu, sesuai stage tempatnya SEDANG berada.
 *
 * Prinsipnya (keputusan pemilik 2026-10-27): badge memakai helper dan
 * masukan yang SAMA dengan gerbang tombol Lanjut di `IsiPopup`
 * (`bolehLanjutChat` di `PopupKartu.tsx`) — jadi badge hijau tidak pernah
 * bertentangan dengan tombol yang masih terkunci, dan sebaliknya. Kalau
 * gerbang sebuah stage berubah, fungsi ini harus ikut berubah.
 *
 * `null` = stage ini tidak punya badge: Propose (pill Draft yang sudah ada
 * yang bicara) dan stage yang tidak dikenal. Prepare ditangani pemanggil
 * dengan `BadgeSiap`, bukan di sini, karena teksnya beda bentuk.
 *
 * Pengecualian HPP & Price (keputusan pemilik 2026-10-27): gerbang stage
 * itu HANYA memeriksa HPP bisa dihitung (ongkos jahit ada), sedangkan dua
 * bukti kalkulasinya sengaja TIDAK menahan kartu. Badge yang memakai
 * gerbangnya akan selalu hijau begitu rumusnya jalan, jadi badge HPP
 * menghitung buktinya, bukan gerbangnya: badge hijau di sini berarti
 * buktinya lengkap, dan badge amber tidak berarti tombol Lanjut terkunci.
 */
function badgeStage(
  kartu: KartuPdff,
  stageId: string,
  konteks: KonteksBadge
): { teks: string; lengkap: boolean } | null {
  const tahapAkhir = kartu.tahapAkhir ?? {};
  if (stageId === 'cutting') {
    const ringkas = ringkasCutting(kartu, konteks.cuttingPcs, konteks.buktiCutting);
    return ringkas.lengkap
      ? { teks: 'Cutting selesai', lengkap: true }
      : {
          teks: `Cutting ${ringkas.terisi}/${ringkas.total} • Bukti ${ringkas.bukti}/${ringkas.totalBukti}`,
          lengkap: false,
        };
  }
  if (stageId === 'receive') {
    const daftar = konteks.kedatangan[kartu.id] ?? [];
    const ringkas = ringkasTerima(kartu, daftar);
    const adaSolusi =
      (tahapAkhir.solution ?? '') !== '' && (tahapAkhir.logSolution ?? '').trim() !== '';
    // Badge hanya menghitung receipt yang sudah TERSIMPAN (fany 2026-11-06):
    // `barisPenerimaan` ikut menghitung draft supaya Sisa di tabel bergerak
    // saat diketik, tapi badge harus ikut angka yang sudah masuk stok — sama
    // seperti kartu ringkasan di popup. Draft tidak boleh membuat badge
    // berbunyi "Penerimaan lengkap".
    const sisa = ringkas.sisa;
    const masuk = ringkas.masukStok;
    const lengkap = ringkas.sisa === 0 || adaSolusi;
    if (lengkap && sisa === 0) return { teks: 'Penerimaan lengkap', lengkap: true };
    if (lengkap) return { teks: `Sisa ${sisa} pcs • Ada solusi`, lengkap: true };
    return { teks: `Masuk ${masuk} pcs • Sisa ${sisa} pcs`, lengkap: false };
  }
  if (
    stageId === 'invoice-logistic' ||
    stageId === 'invoice-product' ||
    stageId === 'upload'
  ) {
    // Isian wajib + bukti, persis seperti gerbang section-nya di popup:
    // Invoice Logistic = kode shipment + tanggal + total payment; Invoice
    // Product = tanggal + flow transaksi + total payment + tanggal payment
    // (kode shipment TIDAK ada di Invoice Product — fany 2026-11-10,
    // kodenya milik Invoice Logistic); Upload = jumlah upload POS. Bukti
    // dihitung `ringkasTahapBukti` supaya jalur transaksi Invoice Product
    // yang belum dipilih tidak menuntut bukti yang belum diketahui.
    const flow = tahapAkhir.flowTransaction ?? '';
    const wajib: { terisi: boolean }[] =
      stageId === 'invoice-logistic'
        ? [
            { terisi: (tahapAkhir.kodeShipmentLivou ?? '').trim() !== '' },
            { terisi: (tahapAkhir.dateInvoiceLogistic ?? '') !== '' },
            { terisi: tahapAkhir.totalPaymentLogistic !== undefined },
          ]
        : stageId === 'invoice-product'
          ? [
              { terisi: (tahapAkhir.dateInvoiceProduct ?? '') !== '' },
              { terisi: flow !== '' },
              { terisi: tahapAkhir.totalPaymentProduct !== undefined },
              { terisi: (tahapAkhir.datePaymentProduct ?? '') !== '' },
            ]
          : [{ terisi: tahapAkhir.jumlahUploadPos !== undefined }];
    const bukti = ringkasTahapBukti(
      konteks.buktiTahap[kartu.id] ?? {},
      stageId,
      stageId === 'invoice-product' ? flow : undefined
    );
    const isianKurang = wajib.filter((w) => !w.terisi).length;
    const lengkap = isianKurang === 0 && bukti.lengkap;
    const label =
      stageId === 'invoice-logistic'
        ? 'Invoice logistic'
        : stageId === 'invoice-product'
          ? 'Invoice product'
          : 'Upload';
    if (lengkap) return { teks: `${label} lengkap`, lengkap: true };
    const ekor = isianKurang > 0 ? ` • ${isianKurang} isian kurang` : '';
    return { teks: `Bukti ${bukti.terisi}/${bukti.total}${ekor}`, lengkap: false };
  }
  if (stageId === 'hpp-price') {
    // Production: hasil mapper live yang sama dengan Seksi/tombol Lanjut.
    // White Label: payment tahap akhir kartu live. Shipment contoh dan
    // ambiguitas nama produk tidak lagi menahan/membuka badge.
    if (konteks.sumber === 'production') {
      if (!konteks.hppLive || konteks.hppLive.status === 'memuat') {
        return { teks: 'Memuat Register/FIFO…', lengkap: false };
      }
      if (konteks.hppLive.status !== 'siap') {
        return { teks: 'Register/FIFO gagal dimuat', lengkap: false };
      }
    }
    const gerbang =
      konteks.sumber === 'production'
        ? gerbangHpp(kartu, konteks.sumber, kartu.detail.ongkosJahit, undefined, {
            hasilLive: hasilHppLiveUntukKartu(
              kartu,
              konteks.hppLive?.perKartu.get(kartu.id),
            ),
            keadaanLive: konteks.hppLive,
          })
        : gerbangHpp(kartu, konteks.sumber, kartu.detail.ongkosJahit);
    if (!gerbang.bolehLanjut) {
      return {
        teks:
          konteks.sumber === 'production'
            ? kartu.detail.ongkosJahit?.perPcs
              ? 'HPP belum bisa dihitung'
              : 'Ongkos jahit belum diisi'
            : 'Payment belum lengkap',
        lengkap: false,
      };
    }
    // HPP-nya sudah bisa dihitung, tapi pekerjaan stage ini belum selesai
    // sampai dua bukti kalkulasinya diunggah (lihat pengecualian di atas).
    const buktiHppKartu = konteks.buktiHpp[kartu.id] ?? {};
    const terisi = JENIS_BUKTI_HPP.filter(
      (j) => (buktiHppKartu[j.id]?.length ?? 0) > 0
    ).length;
    return terisi === JENIS_BUKTI_HPP.length
      ? { teks: 'Bukti HPP lengkap', lengkap: true }
      : { teks: `Bukti HPP ${terisi}/${JENIS_BUKTI_HPP.length}`, lengkap: false };
  }
  if (stageId === 'finance-validate') {
    // (fany 2026-11-10): tidak ada lagi hitungan temuan — stage ini cuma
    // upload SS mutasi rekening, dan badge-nya mengikuti gerbang yang sama:
    // SS belum diunggah = amber, sudah = hijau.
    const sudahAda =
      (konteks.buktiTahap[kartu.id]?.[JENIS_BUKTI_FINANCE_VALIDATE[0].id]?.length ?? 0) > 0;
    return sudahAda
      ? { teks: 'Validasi lengkap', lengkap: true }
      : { teks: 'Bukti mutasi 0/1', lengkap: false };
  }
  return null;
}

/**
 * Badge kesiapan bahan untuk kartu yang sedang di stage Prepare.
 *
 * Tetap komponen sendiri, bukan `BadgeStage`: teksnya menjawab "barangnya
 * sudah dibeli atau belum" (bukan hitungan pekerjaan stage), dan di stage
 * Prepare yang menentukan kartu boleh jalan adalah yang itu. Warnanya sama
 * dengan `BadgeStage`: hijau kalau lengkap, amber kalau belum.
 */
export function BadgeSiap({ ringkas }: { ringkas: RingkasanBahan }) {
  return (
    <span
      className={cn(
        badgeVariants({ variant: 'secondary' }),
        'w-fit border-transparent px-2 py-0.5 text-[11px]',
        // Warna hover ditulis ulang supaya override warnanya tidak hilang
        // saat kursor melintas.
        ringkas.lengkap
          ? 'bg-green-100 text-green-800 hover:bg-green-100 dark:bg-green-950 dark:text-green-300 dark:hover:bg-green-950'
          : 'bg-amber-100 text-amber-900 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-200 dark:hover:bg-amber-950'
      )}
    >
      {ringkas.lengkap ? 'Bahan siap semua' : `Bahan ${ringkas.siap}/${ringkas.total} siap`}
    </span>
  );
}

/**
 * Badge warna untuk label brand di pojok kanan atas kartu kanban.
 * Menggunakan `<span>` (bukan `<div>`) karena kartu adalah elemen `<button>`.
 */
export function BadgeBrand({ brand }: { brand: string }) {
  if (!brand) return null;
  const kunci = brand.trim().toUpperCase();
  const warna =
    kunci === 'LIVOU'
      ? 'border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/70 dark:text-rose-200'
      : kunci === 'CASSCA'
        ? 'border-indigo-200 bg-indigo-100/80 text-indigo-900 dark:border-indigo-800/60 dark:bg-indigo-950/70 dark:text-indigo-200'
        : 'border-border bg-secondary text-secondary-foreground';

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] leading-tight font-semibold tracking-wide uppercase',
        warna
      )}
    >
      {brand}
    </span>
  );
}

function IsiKartu({
  kartu,
  stageId,
  konteks,
}: {
  kartu: KartuPdff;
  /** Stage tempat kartu ini SEDANG berada, bukan stage bawaannya. */
  stageId: string;
  konteks: KonteksBadge;
}) {
  const pcs = totalPcs(kartu);
  const varian = jumlahVarian(kartu);
  // Prepare memakai BadgeSiap; stage lain memakai badgeStage — dan Propose
  // tidak punya badge (lihat badgeStage). Dihitung di sini, bukan di
  // pemanggil, supaya kartu tetap satu-satunya yang tahu badge-nya.
  const badge = stageId === 'prepare' ? null : badgeStage(kartu, stageId, konteks);

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-sm leading-tight font-semibold">{kartu.productName}</span>
        </span>
        <BadgeBrand brand={kartu.brand} />
      </div>

      <div className="font-mono text-[11px] leading-tight break-all text-muted-foreground">
        {kartu.workcode}
      </div>

      <div className="text-[11px] text-muted-foreground">
        Batch {[kartu.batch, kartu.kategoriVendor, kartu.namaVendor].filter(Boolean).join(' • ')}
      </div>

      <div className="grid grid-cols-2 gap-2 pt-1">
        <div>
          <div className="text-[10px] tracking-wide text-muted-foreground uppercase">Plan Qty</div>
          <div className="text-sm font-semibold tabular-nums">{pcs} PCS</div>
        </div>
        <div>
          <div className="text-[10px] tracking-wide text-muted-foreground uppercase">Variations</div>
          <div className="text-sm font-semibold tabular-nums">{varian} rows</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        {/*
          Label Draft di kartu (permintaan pemilik 2026-10-26) duduk DI SINI,
          di baris yang sama dengan pill stage lain — bukan lagi di samping
          nama produk. Sebelumnya Draft di samping nama sementara pill stage
          lain di baris bawah, jadi posisinya kelihatan beda (laporan pemilik
          2026-10-27). Kuning-amber, senada dengan badge yang juga berarti
          belum beres. Di Propose yang tidak punya badge stage, pill inilah
          yang bicara.
        */}
        {kartu.draft === true && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Draft
          </span>
        )}
        {stageId === 'prepare' ? (
          // Di Prepare yang perlu terlihat dari papan adalah progres membeli
          // bahannya. Rinciannya ada di popup, per baris.
          //
          // Yang dipakai `stageId` — stage tempat kartu SEDANG berada — bukan
          // `kartu.stage`. Kartu yang baru di-approve masih membawa stage
          // bawaan `propose`, jadi memakai field itu akan menampilkan badge
          // yang salah di kolom Prepare, dan progres bahannya tidak pernah
          // terlihat.
          <BadgeSiap ringkas={ringkasBahan(kartu, konteks.bahanTerkunci[kartu.id])} />
        ) : badge ? (
          <BadgeStage teks={badge.teks} lengkap={badge.lengkap} />
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="text-[11px] text-muted-foreground">Request {kartu.dateRequest}</span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
            {kartu.inisial}
          </span>
          <span className="text-[11px] text-muted-foreground">{kartu.pic}</span>
        </span>
      </div>
    </>
  );
}

export default function KartuFulfillment({
  kartu,
  stageId,
  onBuka,
  konteks,
}: {
  kartu: KartuPdff;
  stageId: string;
  onBuka: (kartu: KartuPdff) => void;
  /** State papan untuk badge per stage — lihat `KonteksBadge`. */
  konteks: KonteksBadge;
}) {
  return (
    <button
      type="button"
      data-slot="kartu-fulfillment"
      data-kartu={kartu.id}
      onClick={() => onBuka(kartu)}
      aria-label={`Buka detail ${kartu.productName}`}
      // TANPA `hover:-translate-y-*`: daftar kartu di tiap kolom adalah
      // scroll container (`overflow-y-auto`, tanpa padding atas) — kartu
      // yang naik 2px saat hover kehilangan garis atasnya karena terpotong
      // tepi container (bug laporan pemilik 2026-10-27). Umpan balik hover
      // cukup dari bayangan + perubahan warna border.
      className="flex w-full cursor-pointer flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left transition-all hover:border-foreground/20 hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <IsiKartu kartu={kartu} stageId={stageId} konteks={konteks} />
    </button>
  );
}
