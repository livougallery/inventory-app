import { useState, type KeyboardEvent } from 'react';
import { AlertTriangle, ChevronRight, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import type { BarisHpp } from '@/pages/HppPratinjau';
import type {
  BerkasBukti,
  KartuPdff,
  KomponenPricingPersen,
  ModeRoundingPricing,
  StagePapan,
} from './data-kanban';
import { JENIS_BUKTI_HPP } from './data-kanban';
import { DetailPayment } from './DetailPayment';
import {
  DAFTAR_MODE_ROUNDING,
  DEFAULT_PRICING_PERSEN,
  KATEGORI_CMT,
  MARGIN_HARGA_JUAL,
  barisShipmentUntuk,
  gerbangHpp,
  hitungPricingHargaJual,
  hppProduksi,
  hppWhiteLabel,
  presisiFix,
  type BarisShipmentRingkas,
  type HasilPricingHargaJual,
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
//   Production   = Σ (kebutuhan × harga FIFO) ÷ pcs jadi. Ongkos jahit ikut,
//                  sebagai baris `cmt_cost` yang dikeluarkan dari tabel bahan
//                  supaya kelihatan bahwa ia bukan kain.
//   White Label  = (beli + kirim) ÷ pcs shipment. Kurs ditampilkan menonjol
//                  karena di situlah kesalahan baca paling sering terjadi di
//                  presentasi: angkanya besar, kursnya kecil, dan mata uangnya
//                  berbeda dari yang tertulis di nota.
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
  /** Baris shipment. Hanya dibaca di mode White Label. */
  barisHpp: readonly BarisHpp[];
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
  barisHpp,
  bukti,
  buktiTahap,
  terkunci = false,
  aksi,
}: SeksiHppPriceProps) {
  const ongkosJahit = kartu.detail.ongkosJahit;

  // Baris shipment dicari di sini, sekali, lalu dipakai oleh gerbang DAN oleh isi
  // tabel — supaya angka yang ditampilkan dan angka yang menentukan boleh-lanjut
  // tidak mungkin berbeda.
  const { baris: shipment, produkAmbigu } =
    sumber === 'whitelabel'
      ? barisShipmentUntuk(kartu, barisHpp)
      : { baris: null, produkAmbigu: null };

  const gerbang = gerbangHpp(kartu, sumber, ongkosJahit, shipment ?? undefined);
  const hasilPricing = hitungPricingHargaJual(gerbang.hpp, kartu.detail.pricingHargaJual);

  return (
    <section className="space-y-3">
      <JudulSeksi judul="HPP & Price" />

      {gerbang.peringatan && <Peringatan>{gerbang.peringatan}</Peringatan>}

      {sumber === 'production' ? (
        <ModeProduction
          kartu={kartu}
          ongkosJahit={ongkosJahit}
          ubahOngkosJahit={aksi?.ubahOngkosJahit}
          terkunci={terkunci}
        />
      ) : (
        <ModeWhiteLabel
          kartu={kartu}
          shipment={shipment}
          produkAmbigu={produkAmbigu}
          buktiTahap={buktiTahap ?? {}}
        />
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
        hpp={gerbang.hpp}
        sellingPrice={gerbang.sellingPrice}
        hasilPricing={hasilPricing}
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
}: {
  kartu: KartuPdff;
  ongkosJahit: { perPcs: number } | undefined;
  /** Ubah ongkos jahit kartu ini — tidak ada = tampilan riwayat, baca saja. */
  ubahOngkosJahit?: AksiStage['ubahOngkosJahit'];
  terkunci?: boolean;
}) {
  const hasil = hppProduksi(kartu, ongkosJahit);

  // Ongkos jahit dikeluarkan dari tabel dan diberi blok sendiri. Membiarkannya
  // sebagai baris terakhir di antara kain membuat ia terbaca sebagai satu meter
  // kain lagi.
  const bahan = hasil.baris.filter((b) => b.kategori !== KATEGORI_CMT);
  const jahit = hasil.baris.filter((b) => b.kategori === KATEGORI_CMT);
  const biayaJahit = presisiFix(jahit.reduce((s, b) => s + (b.biaya ?? 0), 0));

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Material</TableHead>
            <TableHead>Varian</TableHead>
            <TableHead className="text-right">Kebutuhan/pcs</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Harga FIFO</TableHead>
            <TableHead className="text-right">Biaya</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bahan.map((b, i) => (
            <TableRow key={b.material + '|' + b.varian + '|' + i}>
              <TableCell>{b.material}</TableCell>
              <TableCell className="text-muted-foreground">{b.varian}</TableCell>
              <TableCell className="text-right tabular-nums">{b.perPcs}</TableCell>
              <TableCell className="text-right tabular-nums">{b.totalUsage}</TableCell>
              <TableCell className="text-right tabular-nums">
                {b.harga === null ? 'Belum dicatat' : rupiah(b.harga)}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {b.biaya === null ? '—' : rupiah(b.biaya)}
              </TableCell>
            </TableRow>
          ))}
          <TableRow className="border-t-2 font-medium">
            <TableCell colSpan={5} className="text-right text-muted-foreground">
              Subtotal bahan
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {rupiah(hasil.totalBiaya - biayaJahit)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>

      {/* Ongkos jahit sebagai blok sendiri, bukan baris tabel — itu ongkos, bukan
          bahan, dan pemisahnya harus terlihat sebelum angkanya dijumlahkan. */}
      <div className="rounded-lg border border-amber-300 bg-amber-50/50 p-3 dark:border-amber-800 dark:bg-amber-950/20">
        <div className="text-xs font-medium uppercase tracking-wide text-amber-800 dark:text-amber-300">
          Ongkos jahit ({KATEGORI_CMT})
        </div>
        {/*
          Ongkos jahit BISA DIEDIT di sini (fany 2026-11-10): biayanya beda
          per model, jadi angkanya milik kartu, bukan satu angka global.
          Inputnya cuma tampil saat handlernya ada — di tampilan riwayat
          (`aksi` undefined) yang tampil hanya angka yang tersimpan. Angka
          yang diketik langsung mengubah HPP, total biaya, dan gerbang
          Lanjut di bawah, karena semuanya dihitung dari `ongkosJahit` yang
          sama.
        */}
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
                // Kosong ATAU 0 berarti "belum diisi", bukan "gratis" — lihat
                // `AksiStage.ubahOngkosJahit`: CMT Rp0 membuat kartu macet
                // di HPP, jadi angka 0 tidak pernah disimpan.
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
        {jahit.length > 0 ? (
          <>
            <div className="mt-1 text-xs text-muted-foreground">
              {rupiah(ongkosJahit?.perPcs ?? 0)}/pcs × {hasil.jumlahPcsJadi} pcs jadi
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
          Total biaya · {hasil.jumlahPcsJadi} pcs jadi
        </span>
        <span className="tabular-nums font-semibold">{rupiah(hasil.totalBiaya)}</span>
      </div>

      {hasil.tanpaHarga.length > 0 && (
        <Peringatan>
          {hasil.tanpaHarga.length} material belum punya harga FIFO, jadi biayanya belum
          dihitung: {hasil.tanpaHarga.join(', ')}.
        </Peringatan>
      )}
    </div>
  );
}

// ===== White Label: beli + kirim + kurs =====
//
// Baris "Payment Product" dan "Payment Logistic" BISA DIKLIK (fany
// 2026-11-10): keduanya adalah pembayaran yang dicatat di stage invoice,
// jadi mengkliknya membuka tampilan stage itu — baca saja — dengan pola
// Ganti Layar yang sama seperti detail receipt di Receive (geser 280ms,
// transform saja). Ngeditnya tetap di stage-nya sendiri: detail ini tidak
// punya input, supaya data pembayaran tidak punya dua tempat edit.
function ModeWhiteLabel({
  kartu,
  shipment,
  produkAmbigu,
  buktiTahap,
}: {
  kartu: KartuPdff;
  /** Bentuk sempit dari `BarisHpp` — yang dikembalikan `barisShipmentUntuk()`. */
  shipment: BarisShipmentRingkas | null;
  produkAmbigu: string | null;
  /** Bukti tahap akhir kartu ini — untuk kotak bukti di tampilan detail. Store `buktiTahap`, bukan `bukti` (HPP) di atas. */
  buktiTahap: Record<string, BerkasBukti[]>;
}) {
  // Detail payment yang sedang dibuka: 'product' = Invoice Product,
  // 'logistic' = Invoice Logistic, `null` = tabel komponen.
  const [detail, setDetail] = useState<'product' | 'logistic' | null>(null);

  if (produkAmbigu) {
    return (
      <Peringatan>
        Ada lebih dari satu baris shipment untuk "{produkAmbigu}", jadi HPP tidak ditampilkan.
      </Peringatan>
    );
  }

  if (!shipment) {
    return (
      <Peringatan>
        Belum ada baris shipment untuk "{kartu.productName}". HPP White Label dihitung dari nota
        pembelian dan ongkos kirim, jadi tanpa baris itu tidak ada angka yang bisa ditampilkan.
      </Peringatan>
    );
  }

  const { biayaBeli, biayaKirim, hpp } = hppWhiteLabel(shipment);

  // Satu handler untuk kedua baris, supaya perilaku keyboardnya tidak bisa
  // berbeda diam-diam: Enter / Spasi membuka detail yang sama dengan klik.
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
          {shipment.codeShipment} · {shipment.namaSupplier}
        </div>

        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          <Angka label="Harga beli" nilai={rupiah(shipment.actualIdrPaidProduct)} />
          <Angka label="Ongkos kirim" nilai={rupiah(shipment.actualIdrPaidLogistic)} />
          <Angka label="Total pcs" nilai={String(shipment.totalPcs)} />
        </dl>

        {/* Kurs dapat blok sendiri, bukan sekadar satu baris lagi: itu angka
            yang membuat angka rupiah di atas berubah kalau salah baca, dan di
            presentasi justru kurs yang paling sering ditanya. */}
        <div className="mt-3 flex items-baseline justify-between rounded-md bg-muted px-3 py-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Kurs {shipment.currency}
          </span>
          <span className="tabular-nums text-lg font-semibold">
            1 {shipment.currency} = {rupiah(shipment.kurs)}
          </span>
        </div>
      </div>

      {/* Tabel komponen ⇄ detail payment: Ganti Layar, sama seperti detail
          receipt di Receive — geser 280ms, transform saja, tanpa perubahan
          opacity. Kotak ringkasan di atas tetap terlihat; yang diganti hanya
          tabelnya. */}
      <div className="overflow-hidden">
        <div
          className="flex w-[200%] transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: detail ? 'translateX(-50%)' : 'translateX(0)' }}
        >
          {/* Layar 1: tabel komponen. */}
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
                    {rupiah(shipment.actualIdrPaidProduct)} ÷ {shipment.totalPcs}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(biayaBeli)}</TableCell>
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
                    {rupiah(shipment.actualIdrPaidLogistic)} ÷ {shipment.totalPcs}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(biayaKirim)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    <ChevronRight className="size-4" />
                  </TableCell>
                </TableRow>
                <TableRow className="font-medium">
                  <TableCell>HPP</TableCell>
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {rupiah(biayaBeli)} + {rupiah(biayaKirim)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{rupiah(hpp)}</TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </div>

          {/* Layar 2: detail payment yang dipilih. */}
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

function formatSelisihRupiah(n: number | null): string {
  if (n === null) return '—';
  const bulat = Math.round(n);
  if (bulat > 0) return `+${rupiah(bulat)}`;
  if (bulat < 0) return `-${rupiah(Math.abs(bulat))}`;
  return rupiah(0);
}

function opsiModeRounding(mode: ModeRoundingPricing) {
  return DAFTAR_MODE_ROUNDING.find((o) => o.id === mode) ?? DAFTAR_MODE_ROUNDING[0];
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

  const kunciDraft = (id: KunciKomponenPricing | 'roundingManual') => `${kartu.id}:${id}`;
  const nilaiInput = (id: KunciKomponenPricing, nilai: number) => {
    const k = kunciDraft(id);
    return k in draft ? draft[k] : String(nilai);
  };
  const nilaiInputManual = () => {
    const k = kunciDraft('roundingManual');
    return k in draft ? draft[k] : String(hasil.roundingManual);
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

  const ubahModeRounding = (mode: ModeRoundingPricing) => {
    if (!ubahPricingHargaJual) return;
    ubahPricingHargaJual(kartu, { ...hasil.persen, roundingMode: mode });
  };

  const ubahManual = (mentah: string) => {
    const k = kunciDraft('roundingManual');
    setDraft((lama) => ({ ...lama, [k]: mentah }));
    if (!ubahPricingHargaJual) return;
    const bersih = mentah.trim();
    if (bersih === '' || bersih === '-') {
      ubahPricingHargaJual(kartu, { ...hasil.persen, roundingManual: 0 });
      return;
    }
    const n = Number(bersih.replace(',', '.'));
    if (Number.isFinite(n)) {
      ubahPricingHargaJual(kartu, { ...hasil.persen, roundingManual: presisiFix(n) });
    }
  };

  const bersihkanDraft = (id: KunciKomponenPricing | 'roundingManual') => {
    const k = kunciDraft(id);
    setDraft((lama) => {
      if (!(k in lama)) return lama;
      const salinan = { ...lama };
      delete salinan[k];
      return salinan;
    });
  };

  const bedaDariDefault =
    hasil.baris.some((b) => b.persen !== DEFAULT_PRICING_PERSEN[b.id]) ||
    hasil.roundingMode !== DEFAULT_PRICING_PERSEN.roundingMode ||
    (hasil.roundingMode === 'manual' &&
      hasil.roundingManual !== DEFAULT_PRICING_PERSEN.roundingManual);

  const resetDefault = () => {
    if (!ubahPricingHargaJual) return;
    setDraft((lama) => {
      const salinan = { ...lama };
      for (const b of hasil.baris) {
        delete salinan[kunciDraft(b.id)];
      }
      delete salinan[kunciDraft('roundingManual')];
      return salinan;
    });
    ubahPricingHargaJual(kartu, { ...DEFAULT_PRICING_PERSEN });
  };

  const opsiAktif = opsiModeRounding(hasil.roundingMode);

  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold">Pricing Harga Jual Final</h4>
          <p className="text-xs text-muted-foreground">
            Persentase komponen &amp; margin dapat disesuaikan; nominal terisi otomatis dari HPP product × persentase, lalu dibulatkan sesuai aturan rounding.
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
              <TableHead className="w-44 text-right text-xs">Persentase / Aturan</TableHead>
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
            <TableRow className="text-muted-foreground">
              <TableCell className="px-3 py-2">Harga Sebelum Rounding</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {formatPersen(presisiFix(100 + hasil.totalPersen))}%
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {hasil.hargaSebelumRounding === null ? '—' : rupiah(hasil.hargaSebelumRounding)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="px-3 py-2">Rounding</TableCell>
              <TableCell className="px-3 py-1.5 text-right">
                {bisaEdit ? (
                  <select
                    aria-label="Aturan rounding"
                    value={hasil.roundingMode}
                    onChange={(e) => ubahModeRounding(e.target.value as ModeRoundingPricing)}
                    className="ml-auto block h-8 w-40 rounded-md border border-input bg-background px-2 text-xs text-foreground shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {DAFTAR_MODE_ROUNDING.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs text-muted-foreground">{opsiAktif.label}</span>
                )}
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right tabular-nums">
                {bisaEdit && hasil.roundingMode === 'manual' ? (
                  <div className="ml-auto flex w-36 items-center justify-end gap-1.5">
                    <span className="shrink-0 text-xs text-muted-foreground">Rp</span>
                    <Input
                      type="number"
                      step="500"
                      inputMode="numeric"
                      aria-label="Nominal rounding manual"
                      value={nilaiInputManual()}
                      onChange={(e) => ubahManual(e.target.value)}
                      onBlur={() => bersihkanDraft('roundingManual')}
                      className="h-8 text-right tabular-nums"
                    />
                  </div>
                ) : (
                  <span className="text-muted-foreground">
                    {formatSelisihRupiah(hasil.nominalRounding)}
                  </span>
                )}
              </TableCell>
            </TableRow>
            <TableRow className="bg-muted/40 font-semibold hover:bg-muted/40">
              <TableCell className="px-3 py-2">Harga Jual Final</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                {formatPersen(hasil.persenEfektif)}%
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

function RingkasanHarga({
  hpp,
  sellingPrice,
  hasilPricing,
}: {
  hpp: number | null;
  sellingPrice: number | null;
  hasilPricing: HasilPricingHargaJual;
}) {
  const opsiAktif = opsiModeRounding(hasilPricing.roundingMode);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-lg border p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          HPP per pcs
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums">
          {hpp === null ? 'Belum bisa dihitung' : rupiah(hpp)}
        </div>
      </div>
      <div className="rounded-lg border p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Harga jual
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums">
          {sellingPrice === null ? '—' : rupiah(sellingPrice)}
        </div>
        {hpp !== null && (
          <div className="mt-0.5 text-xs text-muted-foreground">
            HPP × {String(MARGIN_HARGA_JUAL).replace('.', ',')} (margin global)
          </div>
        )}
      </div>
      <div className="rounded-lg border border-foreground/25 bg-muted/30 p-3">
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Harga jual final
        </div>
        <div className="mt-1 text-xl font-semibold tabular-nums">
          {hasilPricing.hargaJualFinal === null ? '—' : rupiah(hasilPricing.hargaJualFinal)}
        </div>
        {hpp !== null && (
          <div className="mt-0.5 text-xs text-muted-foreground tabular-nums">
            {hasilPricing.roundingMode === 'none'
              ? `HPP + ${formatPersen(hasilPricing.totalPersen)}% komponen`
              : `HPP + ${formatPersen(hasilPricing.totalPersen)}% · ${opsiAktif.labelRingkas}`}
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
    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/60 p-3 text-xs dark:border-amber-800 dark:bg-amber-950/20">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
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