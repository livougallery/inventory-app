import { useState, type KeyboardEvent } from 'react';
import { AlertTriangle, ChevronRight, RotateCcw } from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { rupiah } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { useKartuHppLive } from '@/lib/useMasterData';
import type { BarisShipmentContoh } from './data-shipment-contoh';
import type { BerkasBukti, KartuPdff, KomponenPricingPersen, StagePapan } from './data-kanban';
import { JENIS_BUKTI_HPP } from './data-kanban';
import { DetailPayment } from './DetailPayment';
import {
  DEFAULT_PRICING_PERSEN,
  KATEGORI_CMT,
  gerbangHpp,
  hasilHppLiveUntukKartu,
  hitungPricingHargaJual,
  hppWhiteLabelKartu,
  presisiFix,
  type HasilHppLiveKartu,
  type HasilPricingHargaJual,
  type KeadaanHppLive,
  type KunciKomponenPricing,
  type SumberPapan,
} from './hpp';
import { KotakBukti, type AksiStage } from './PopupKartu';

// ===== Stage HPP & Price: satu komponen, dua mode =====
//
// Mode TIDAK ditentukan workcode, tapi PAPAN. Alasannya tercatat di `hpp.ts`:
// dulu akhiran workcode ditulis di dalam `kartuBaru()`, dan usulan yang dibuat
// dari papan White Label mendapat workcode produksi tanpa error apa pun. Jadi
// workcode pernah salah, dan sistemnya sudah tahu itu. Workcode tetap diperiksa
// — tapi hasilnya PERINGATAN, bukan perpindahan mode.
//
// Dua mode, karena dua sumber biaya yang sama sekali berbeda:
//
//   Production   = Σ (kebutuhan × harga FIFO live) ÷ pcs jadi. Register +
//                  lapisan FIFO dimuat SEKALI di Papan (useKartuHppLive) dan
//                  diteruskan ke sini sebagai peta cardId -> hasil mapper —
//                  peta yang sama dengan badge papan dan tombol Lanjut
//                  popup. Render mandiri tanpa prop itu memuat sendiri lewat
//                  hook/cache yang sama. Tidak ada harga contoh: kain
//                  generik tanpa master/FIFO menahan HPP.
//   White Label  = (totalPaymentProduct + totalPaymentLogistic tahap akhir)
//                  ÷ pcs kartu. Bukan baris shipment contoh.
//
// HPP Produksi tanpa ongkos jahit tidak dihitung sama sekali — kartu tertahan,
// bukan HPP nol. Keputusan pemilik: "tidak mungkin hpp produksi tidak punya ongkos
// jahit, pasti punya. Kalau masih kosong biarin stuck di hpp." Lihat
// `gerbangHpp()` di `hpp.ts`.
//
// Bukti untuk stage ini hanya hidup di prop `bukti` di bawah, yang disimpan
// caller di bawah kuncinya sendiri. Sengaja BUKAN bagian dari `buktiCutting`:
// `SEMUA_ID_BUKTI` diturunkan dari `JENIS_BUKTI_CUTTING` lalu dipakai
// `ringkasCutting`, jadi menambah id baru di sana akan membuat setiap kartu
// Cutting menuntut bukti yang tidak pernah ada. Lihat `PapanFulfillment.tsx`.

/** Bukti per kartu, per jenis — bentuk yang sama dengan `BuktiCutting`. */
export type BuktiHppPrice = Record<string, Record<string, BerkasBukti[]>>;

/** Isi `BuktiHppPrice` untuk SATU kartu: jenis → daftar berkasnya. */
export type BuktiSatuKartu = Record<string, BerkasBukti[]>;

/**
 * Dua jenis bukti yang wajib ada sebelum kartu boleh keluar dari HPP & Price.
 *
 * Definisinya PINDAH ke `data-kanban.ts` saat tiket 3, dan di sini hanya
 * diteruskan. Bukan kerapian: `temuan.ts` (Finance Validate) juga membaca
 * daftar ini untuk mencari "bukti belum diunggah", dan `temuan.ts` dipanggil
 * dari `PopupKartu.tsx` — berkas yang mengimpor `KotakBukti` dari sini. Kalau
 * daftarnya tetap di sini, `temuan.ts` harus mengimpor berkas component dan
 * terbentuk lingkaran modul yang sudah pernah membuat urutan modul tidak bisa
 * ditentukan.
 *
 * Diekspor ulang dari sini supaya pemanggil lama (smoke test) tidak perlu
 * berubah — satu daftar, satu sumber, dua pintu masuk.
 */
export { JENIS_BUKTI_HPP } from './data-kanban';

export interface SeksiHppPriceProps {
  kartu: KartuPdff;
  /** Papan tempat kartu ini dibuka — penentu mode. */
  sumber: SumberPapan;
  /**
   * @deprecated Baris shipment contoh dari Papan. Tidak lagi dibaca untuk
   * angka live; dipertahankan opsional agar pemanggil lama tidak pecah.
   */
  barisHpp?: readonly BarisShipmentContoh[];
  /**
   * Bukti kalkulasi KARTU INI saja — sudah diambil pemanggil dari `BuktiHppPrice`
   * dengan `bukti[kartu.id]`.
   *
   * Kalau yang dioper di sini peta seluruh kartu, setiap kartu akan menampilkan
   * bukti milik kartu lain.
   */
  bukti: BuktiSatuKartu;
  /**
   * Bukti tahap akhir KARTU INI saja — untuk kotak bukti di tampilan detail
   * payment (`DetailPayment`). Store-nya beda dari `bukti` di atas: detail
   * menampilkan bukti invoice, bukan bukti kalkulasi HPP.
   */
  buktiTahap?: BuktiSatuKartu;
  /** Data stage ini sudah terkunci: bukti tidak bisa ditambah/dihapus. */
  terkunci?: boolean;
  /** Stage berikutnya di papan ini — menentukan label tombol lanjut. */
  tujuan?: StagePapan;
  /**
   * Hasil HPP live bersama dari Papan (peta cardId -> hasil mapper).
   * Kosong = seksi memuat sendiri lewat hook/cache yang sama.
   */
  hppLive?: KeadaanHppLive;
  /**
   * Aksi untuk stage ini: `lanjutStage` sama dengan milik papan, tapi
   * tambah/hapus bukti harus menunjuk store HPP — lihat `AksiBuktiHpp`.
   */
  aksi?: AksiBuktiHpp;
}

/**
 * `KotakBukti` membaca `aksi.tambahBukti` / `aksi.hapusBukti`, bukan milik
 * stage ini.
 *
 * Jadi `KotakBukti` diberi objek yang namanya sama tapi menunjuk handler HPP.
 * Mengoper `AksiStage` langsung di sini akan membuat bukti kalkulasi ikut
 * tersimpan di `buktiCutting` — dan `ringkasCutting` membacanya sebagai syarat
 * keluar dari Cutting, jadi sebuah kartu bisa terlihat sudah lengkap Cutting
 * karena ada bukti HPP. Object itu sengaja dibuat di sini, per pemanggilan,
 * bukan di `AksiStage`: `AksiStage` lalu tetap punya satu jalur untuk Cutting.
 */
type AksiBuktiHpp = Pick<AksiStage, 'ubahOngkosJahit' | 'ubahPricingHargaJual'> & {
  tambahBukti: (kartu: KartuPdff, jenis: string, berkas: File) => void;
  hapusBukti: (kartu: KartuPdff, jenis: string, nama: string) => void;
};

export default function SeksiHppPrice({
  kartu,
  sumber,
  bukti,
  buktiTahap,
  terkunci = false,
  aksi,
  hppLive,
}: SeksiHppPriceProps) {
  const ongkosJahit = kartu.detail.ongkosJahit;

  // Hasil live bersama dari Papan bila diteruskan; render mandiri memuat
  // sendiri lewat hook/cache yang sama (aktif hanya bila prop kosong).
  const liveSendiri = useKartuHppLive(sumber, !hppLive);
  const live = hppLive ?? liveSendiri;
  const memuatLive = sumber === 'production' && live.status === 'memuat';
  const hasilProduction =
    sumber === 'production'
      ? hasilHppLiveUntukKartu(kartu, live.perKartu.get(kartu.id))
      : null;
  const gerbang =
    sumber === 'whitelabel'
      ? gerbangHpp(kartu, sumber, ongkosJahit)
      : gerbangHpp(kartu, sumber, ongkosJahit, undefined, {
          hasilLive: hasilProduction,
          keadaanLive: live,
        });

  const hasilPricing = hitungPricingHargaJual(
    memuatLive ? null : gerbang.hpp,
    kartu.detail.pricingHargaJual,
  );

  return (
    <section className="space-y-3">
      <JudulSeksi judul="HPP & Price" />

      {gerbang.peringatan && <Peringatan>{gerbang.peringatan}</Peringatan>}

      {sumber === 'production' && hasilProduction ? (
        <ModeProduction
          kartu={kartu}
          ongkosJahit={ongkosJahit}
          ubahOngkosJahit={aksi?.ubahOngkosJahit}
          terkunci={terkunci}
          hasil={hasilProduction}
          loading={memuatLive}
          error={live.status === 'error' ? (live.error ?? 'Data belum bisa dimuat.') : null}
          onRetry={live.refresh ?? (() => undefined)}
        />
      ) : (
        <ModeWhiteLabel kartu={kartu} buktiTahap={buktiTahap ?? {}} />
      )}

      <SeksiPricingHargaJual
        kartu={kartu}
        hasil={hasilPricing}
        ubahPricingHargaJual={aksi?.ubahPricingHargaJual}
        terkunci={terkunci}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        {JENIS_BUKTI_HPP.map((j) => (
          <KotakBukti
            key={j.id}
            jenis={j.id}
            judul={j.judul}
            terima={j.terima}
            sudahAda={(bukti[j.id]?.length ?? 0) > 0}
            berkas={bukti[j.id] ?? []}
            aksi={aksi}
            kartu={kartu}
            terkunci={terkunci}
          />
        ))}
      </div>

      <RingkasanHarga
        hpp={memuatLive ? null : gerbang.hpp}
        sellingPrice={memuatLive ? null : gerbang.sellingPrice}
        hasilPricing={hasilPricing}
        memuat={memuatLive}
      />
    </section>
  );
}

// ===== Production: tabel bahan + ongkos jahit =====

function ModeProduction({
  kartu,
  ongkosJahit,
  ubahOngkosJahit,
  terkunci = false,
  hasil,
  loading,
  error,
  onRetry,
}: {
  kartu: KartuPdff;
  ongkosJahit: { perPcs: number } | undefined;
  ubahOngkosJahit?: AksiStage['ubahOngkosJahit'];
  terkunci?: boolean;
  hasil: HasilHppLiveKartu;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const biayaJahit =
    ongkosJahit && ongkosJahit.perPcs > 0 ? presisiFix(ongkosJahit.perPcs * hasil.pcs) : null;

  return (
    <div className="space-y-3">
      {loading && (
        <p role="status" className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          Memuat Register dan lapisan FIFO…
        </p>
      )}
      {!loading && error && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3 text-sm">
          <span className="min-w-0 flex-1">
            Register/FIFO belum bisa dimuat ({error}). Alasan di bawah dari data kartu saja.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Coba lagi
          </Button>
        </div>
      )}

      {hasil.baris.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Material</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead className="text-right">Total kebutuhan</TableHead>
              <TableHead className="text-right">Harga FIFO</TableHead>
              <TableHead className="text-right">Biaya</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {hasil.baris.map((b, i) => (
              <TableRow key={b.komponen + '|' + b.keterangan + '|' + i}>
                <TableCell>{b.komponen}</TableCell>
                <TableCell className="text-muted-foreground">{b.keterangan}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {b.kebutuhan === null
                    ? '—'
                    : `${b.kebutuhan.toLocaleString('id-ID', { maximumFractionDigits: 2 })} ${b.satuan}`}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {b.harga === null ? 'Belum ada' : rupiah(b.harga)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {b.biaya === null ? '—' : rupiah(b.biaya)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="rounded-lg border bg-muted/40 p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Ongkos jahit ({KATEGORI_CMT})
        </div>
        {ubahOngkosJahit && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label
              htmlFor="ongkos-jahit-per-pcs"
              className="shrink-0 text-xs text-muted-foreground"
            >
              Ongkos per pcs (Rp)
            </label>
            <Input
              id="ongkos-jahit-per-pcs"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              aria-label="Ongkos jahit per pcs"
              placeholder="—"
              disabled={terkunci}
              value={ongkosJahit ? String(ongkosJahit.perPcs) : ''}
              onChange={(e) => {
                const mentah = e.target.value.trim();
                if (mentah === '') {
                  ubahOngkosJahit(kartu, undefined);
                  return;
                }
                const n = Number(mentah);
                if (Number.isFinite(n) && n >= 0)
                  ubahOngkosJahit(kartu, n === 0 ? undefined : n);
              }}
              className="w-40"
            />
          </div>
        )}
        {biayaJahit !== null ? (
          <>
            <div className="mt-1 text-xs text-muted-foreground">
              {rupiah(ongkosJahit?.perPcs ?? 0)}/pcs × {hasil.pcs} pcs jadi
            </div>
            <div className="mt-1 flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">Biaya jahit</span>
              <span className="tabular-nums font-medium">{rupiah(biayaJahit)}</span>
            </div>
          </>
        ) : (
          <div className="mt-1 text-xs text-muted-foreground">
            Belum diisi. Tanpa ongkos jahit, HPP produksi sengaja tidak dihitung — bukan
            dianggap nol.
          </div>
        )}
      </div>

      <div className="flex items-center justify-between rounded-lg border p-3 text-sm">
        <span className="text-muted-foreground">
          Total biaya · {hasil.pcs} pcs jadi
        </span>
        <span className="tabular-nums font-semibold">
          {hasil.totalBiaya === null ? '—' : rupiah(hasil.totalBiaya)}
        </span>
      </div>

      {!loading && hasil.alasan.length > 0 && (
        <Peringatan>
          <span className="font-medium">HPP belum bisa dihitung:</span>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {hasil.alasan.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </Peringatan>
      )}
    </div>
  );
}

// ===== White Label: beli + kirim dari tahap akhir kartu =====
function ModeWhiteLabel({
  kartu,
  buktiTahap,
}: {
  kartu: KartuPdff;
  buktiTahap: Record<string, BerkasBukti[]>;
}) {
  const [detail, setDetail] = useState<'product' | 'logistic' | null>(null);
  const hasil = hppWhiteLabelKartu(kartu);

  if (hasil.hpp === null || hasil.biayaBeli === null || hasil.biayaKirim === null) {
    return (
      <Peringatan>
        <span className="font-medium">HPP White Label belum bisa dihitung:</span>
        <ul className="mt-1 list-disc space-y-0.5 pl-4">
          {hasil.alasan.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </Peringatan>
    );
  }

  const bukaDetail = (jenis: 'product' | 'logistic') => () => setDetail(jenis);
  const bukaDenganKeyboard =
    (jenis: 'product' | 'logistic') => (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setDetail(jenis);
      }
    };

  return (
    <div className="space-y-3">
      <div className="rounded-lg border p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {kartu.tahapAkhir?.kodeShipmentLivou || 'Shipment belum dicatat'}
          {kartu.namaVendor ? ` · ${kartu.namaVendor}` : ''}
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <Angka label="Harga beli" nilai={rupiah(hasil.totalPaymentProduct ?? 0)} />
          <Angka label="Ongkos kirim" nilai={rupiah(hasil.totalPaymentLogistic ?? 0)} />
          <Angka label="Total pcs" nilai={String(hasil.pcs)} />
        </dl>
      </div>

      <div className="overflow-hidden">
        <div
          className="flex w-[200%] transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: detail ? 'translateX(-50%)' : 'translateX(0)' }}
        >
          <div className="w-1/2 shrink-0 pr-px">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Komponen</TableHead>
                  <TableHead className="text-right">Perhitungan</TableHead>
                  <TableHead className="text-right">Per pcs</TableHead>
                  <TableHead className="w-8" aria-label="Buka detail" />
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow
                  tabIndex={0}
                  onClick={bukaDetail('product')}
                  onKeyDown={bukaDenganKeyboard('product')}
                  className="cursor-pointer hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <TableCell>Payment Product</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {rupiah(hasil.totalPaymentProduct ?? 0)} ÷ {hasil.pcs}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(hasil.biayaBeli)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    <ChevronRight className="size-4" />
                  </TableCell>
                </TableRow>
                <TableRow
                  tabIndex={0}
                  onClick={bukaDetail('logistic')}
                  onKeyDown={bukaDenganKeyboard('logistic')}
                  className="cursor-pointer hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <TableCell>Payment Logistic</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {rupiah(hasil.totalPaymentLogistic ?? 0)} ÷ {hasil.pcs}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(hasil.biayaKirim)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    <ChevronRight className="size-4" />
                  </TableCell>
                </TableRow>
                <TableRow className="font-medium">
                  <TableCell>HPP</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {rupiah(hasil.biayaBeli)} + {rupiah(hasil.biayaKirim)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(hasil.hpp)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div className="w-1/2 shrink-0 pl-px">
            {detail && (
              <DetailPayment
                kartu={kartu}
                bukti={buktiTahap}
                jenis={detail}
                judul={detail === 'product' ? 'Payment Product' : 'Payment Logistic'}
                kembaliLabel="Kembali ke HPP & Price"
                kembali={() => setDetail(null)}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ===== Pricing Harga Jual Final =====

function formatPersen(n: number): string {
  return String(presisiFix(n)).replace('.', ',');
}

function SeksiPricingHargaJual({
  kartu,
  hasil,
  ubahPricingHargaJual,
  terkunci = false,
}: {
  kartu: KartuPdff;
  hasil: HasilPricingHargaJual;
  ubahPricingHargaJual?: (kartu: KartuPdff, pricing: KomponenPricingPersen) => void;
  terkunci?: boolean;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const bisaEdit = Boolean(ubahPricingHargaJual) && !terkunci;

  const kunciDraft = (id: KunciKomponenPricing) => `${kartu.id}:${id}`;
  const nilaiInput = (id: KunciKomponenPricing, nilai: number) => {
    const k = kunciDraft(id);
    return k in draft ? draft[k] : String(nilai);
  };

  const ubahSatu = (id: KunciKomponenPricing, mentah: string) => {
    const k = kunciDraft(id);
    setDraft((lama) => ({ ...lama, [k]: mentah }));
    if (!ubahPricingHargaJual) return;
    const bersih = mentah.trim();
    if (bersih === '') {
      ubahPricingHargaJual(kartu, { ...hasil.persen, [id]: 0 });
      return;
    }
    const n = Number(bersih.replace(',', '.'));
    if (Number.isFinite(n) && n >= 0) {
      ubahPricingHargaJual(kartu, { ...hasil.persen, [id]: presisiFix(n) });
    }
  };

  const bersihkanDraft = (id: KunciKomponenPricing) => {
    const k = kunciDraft(id);
    setDraft((lama) => {
      if (!(k in lama)) return lama;
      const salinan = { ...lama };
      delete salinan[k];
      return salinan;
    });
  };

  const bedaDariDefault = hasil.baris.some(
    (b) => b.persen !== DEFAULT_PRICING_PERSEN[b.id]
  );

  const resetDefault = () => {
    if (!ubahPricingHargaJual) return;
    setDraft((lama) => {
      const salinan = { ...lama };
      for (const b of hasil.baris) {
        delete salinan[kunciDraft(b.id)];
      }
      return salinan;
    });
    ubahPricingHargaJual(kartu, { ...DEFAULT_PRICING_PERSEN });
  };

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">Pricing Harga Jual Final</h4>
          <p className="text-xs text-muted-foreground">
            Persentase tiap komponen dapat disesuaikan; nominal terisi otomatis dari HPP product × persentase.
          </p>
        </div>
        {bisaEdit && bedaDariDefault && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2 text-xs text-muted-foreground"
            onClick={resetDefault}
          >
            <RotateCcw className="size-3.5" />
            Reset default
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="text-xs">Komponen</TableHead>
              <TableHead className="w-36 text-right text-xs">Persentase (%)</TableHead>
              <TableHead className="w-40 text-right text-xs">Nominal</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="bg-muted/20 hover:bg-muted/20">
              <TableCell className="px-3 py-2 font-medium">HPP Product</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                100%
              </TableCell>
              <TableCell className="px-3 py-2 text-right font-medium tabular-nums">
                {hasil.hpp === null ? '—' : rupiah(hasil.hpp)}
              </TableCell>
            </TableRow>
            {hasil.baris.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="px-3 py-2">{b.label}</TableCell>
                <TableCell className="px-3 py-1.5 text-right tabular-nums">
                  {bisaEdit ? (
                    <div className="ml-auto flex w-28 items-center justify-end gap-1.5">
                      <Input
                        type="number"
                        min={0}
                        step="0.5"
                        inputMode="decimal"
                        aria-label={`Persentase ${b.label}`}
                        value={nilaiInput(b.id, b.persen)}
                        onChange={(e) => ubahSatu(b.id, e.target.value)}
                        onBlur={() => bersihkanDraft(b.id)}
                        className="h-8 text-right tabular-nums"
                      />
                      <span className="w-3 shrink-0 text-xs text-muted-foreground">%</span>
                    </div>
                  ) : (
                    <span>{formatPersen(b.persen)}%</span>
                  )}
                </TableCell>
                <TableCell className="px-3 py-2 text-right tabular-nums">
                  {b.nominal === null ? '—' : rupiah(b.nominal)}
                </TableCell>
              </TableRow>
            ))}
            <TableRow className="border-t-2 font-medium">
              <TableCell className="px-3 py-2 text-muted-foreground">Total Komponen</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                {formatPersen(hasil.totalPersen)}%
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {hasil.totalKomponen === null ? '—' : rupiah(hasil.totalKomponen)}
              </TableCell>
            </TableRow>
            <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
              <TableCell className="px-3 py-2">Harga Jual Final</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                {formatPersen(presisiFix(100 + hasil.totalPersen))}%
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {hasil.hargaJualFinal === null ? '—' : rupiah(hasil.hargaJualFinal)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      {hasil.hpp === null && (
        <p className="text-xs text-muted-foreground">
          Nominal komponen dan harga jual final akan terhitung otomatis setelah HPP per pcs tersedia.
        </p>
      )}
    </div>
  );
}

// ===== Hasil: HPP dan harga jual =====

function RingkasanHarga({ hpp, sellingPrice, hasilPricing, memuat = false }: { hpp: number | null; sellingPrice: number | null; hasilPricing: HasilPricingHargaJual; memuat?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          HPP per pcs
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums">
          {memuat ? 'Memuat…' : hpp === null ? 'Belum bisa dihitung' : rupiah(hpp)}
        </div>
      </div>
      <div className="rounded-lg border p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Harga jual final
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums">
          {sellingPrice === null ? '—' : rupiah(sellingPrice)}
        </div>
        {hpp !== null && (
          <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            HPP + {formatPersen(hasilPricing.totalPersen)}% komponen pricing
          </div>
        )}
      </div>
    </div>
  );
}

function Angka({ label, nilai }: { label: string; nilai: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums font-medium">{nilai}</dd>
    </div>
  );
}

function Peringatan({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function JudulSeksi({ judul }: { judul: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{judul}</h3>
    </div>
  );
}