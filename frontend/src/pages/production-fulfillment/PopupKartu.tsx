import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  inisialNama,
  sorotTeks,
  stageBreaker,
  teksCari,
  warnaBreaker,
  warnaPengirim,
} from '@/lib/diskusi';
import { ArrowLeft, ArrowUp, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ClipboardCheck, ExternalLink, FileText, Image as IkonGambar, MessageSquare, Paperclip, Plus, Search, X } from 'lucide-react';
import {
  cariApprovalUntukKartu,
  prefillApprovalDariKartu,
  progressStageApproval,
  stageMetaApproval,
  useApprovalStore,
} from '@/lib/approvalStore';
import FormApprovalBaru from '@/pages/approval-transactions/FormApprovalBaru';
import { ReceiveQrScanner } from './ReceiveQrScanner';
import { catatAktivitas } from '@/lib/activityLogStore';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type {
  BahanTerkunci,
  BarisBahan,
  BarisPenerimaan,
  BerkasBukti,
  BuktiCutting,
  BuktiReceive,
  BuktiTahapAkhir,
  CatatanKembalikan,
  CuttingPcs,
  DataTahapAkhir,
  KartuPdff,
  Kedatangan,
  KedatanganKartu,
  KembalikanCutting,
  KomponenPricingPersen,
  PesanDiskusi,
  RingkasanBahan,
  RingkasanCutting,
  RingkasanTerima,
  StagePapan,
} from './data-kanban';
import {
  JENIS_BUKTI_CUTTING,
  JENIS_BUKTI_FINANCE_VALIDATE,
  JENIS_BUKTI_INVOICE_LOGISTIC,
  JENIS_BUKTI_RECEIVE,
  JENIS_BUKTI_UPLOAD,
  PAPAN_PRODUCTION,
  PAPAN_WHITELABEL,
  angka,
  barisPenerimaan,
  barisVarian,
  bahanKartu,
  idKedatanganBaru,
  jenisBuktiTahap,
  jumlahVarian,
  masukStokKedatangan,
  ringkasBahan,
  ringkasCutting,
  ringkasTerima,
  skuVarian,
  totalPcs,
} from './data-kanban';
import {
  FLOW_TRANSAKSI,
  KATEGORI_VENDOR,
  LOKASI_TERIMA,
  SOLUSI,
  SUMBER_TERIMA,
  labelDari,
} from '@/lib/opsi';
import {
  Stepper,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/reui/stepper';
import { cn } from '@/lib/utils';
import { rupiah } from '@/lib/format';
import type { BarisShipmentRingkas, KeadaanHppLive, SumberPapan } from './hpp';
import { gerbangHpp, hasilHppLiveUntukKartu } from './hpp';
import type { BarisTerima } from './temuan';
import { DetailPayment, type JenisDetailPayment } from './DetailPayment';
import { jalankanBerurutan } from '@/lib/liveSemuaApi';

// ===== Popup detail kartu =====
//
// Isi popup BERGANTUNG STAGE-nya — satu stage, satu daftar pekerjaan. Kartu di
// Propose berisi peninjauan usulan, kartu di Prepare berisi kesiapan bahan.
// Stage yang alurnya belum dibahas dengan pemilik sengaja dikosongkan dengan
// keterangan, bukan diisi tampilan Propose: popup yang isinya sama untuk
// delapan stage membuat pemilik mengira kedelapannya memang sama, dan
// pertanyaan "stage ini harus ngapain" tidak pernah muncul saat presentasi.
//
// Yang tetap sama di semua stage cuma dua blok identitas — informasi produk dan
// rencana warna/ukuran. Tanpa keduanya, popup di stage mana pun tidak bisa
// diketahui milik pekerjaan yang mana.

/**
 * Seksi HPP & Price, ditulis di sini sebagai signature saja.
 *
 * Dipakai `import type` dari `hpp.ts` saja, TIDAK dari `SeksiHppPrice.tsx`:
 * berkas-component itu mengimpor `KotakBukti` dari sini, jadi mengimbalangi
 * di sini membuat modul saling membutuhkan dan urutannya tidak bisa ditentukan.
 * Yang dideklarasikan di bawah ini adalah PARAMETER yang dibutuhkan stage ini —
 * data dan aksi — bukan komponennya. `PapanFulfillment` yang mengikat keduanya,
 * karena hanya berkas itu yang sudah memegang `SeksiHppPrice`.
 *
 * Semua prop di sini opsional kecuali `kartu`: pemanggil yang belum punya
 * render function tetap boleh merender stage lain tanpa-error.
 */
export type RenderSeksiHpp = (props: {
  kartu: KartuPdff;
  sumber: SumberPapan;
  /** Sudah berupa isi satu kartu, bukan peta seluruh kartu. */
  bukti: Record<string, BerkasBukti[]>;
  /** Bukti tahap akhir satu kartu — untuk kotak bukti di detail payment HPP White Label. */
  buktiTahap?: Record<string, BerkasBukti[]>;
  terkunci: boolean;
  tujuan?: StagePapan;
  aksi?: AksiStage;
  /** Hasil HPP live bersama dari Papan — sama dengan gerbang tombol Lanjut. */
  hppLive?: KeadaanHppLive;
}) => React.ReactNode;

export interface AksiStage {
  /** Pindahkan kartu dari Propose ke Prepare. */
  approve: (kartu: KartuPdff) => void;
  /**
   * Tolak usulan di Propose — kartu kembali menjadi draft supaya bisa
   * diperbaiki, dengan breaker penanda di diskusi. Opsional seperti handler
   * baru lainnya: pemanggil tanpa handler ini (mis. render `IsiPopup`
   * langsung) hanya menampilkan Approve, tanpa pecah.
   */
  tolak?: (kartu: KartuPdff) => void;
  /** Pindahkan kartu dari Prepare ke kolom berikutnya di papan ini. */
  lanjutStage: (kartu: KartuPdff) => void;
  /** Isi pcs cutting satu varian (tahap Cutting). */
  isiCutting: (kartu: KartuPdff, kunci: string, pcs: number) => void;
  /**
   * Kunci / lepas kunci satu baris bahan di Prepare (tahap Prepare).
   *
   * Centang berarti stok baris itu DIAMANKAN buat kartu ini — dan checklist
   * ini JADI SYARAT Lanjut ke Cutting (fany 2026-11-10): semua baris harus
   * dikunci dulu baru tombolnya kebuka. `false` berarti centangnya dilepas,
   * dan kuncinya dihapus dari store (bukan diisi `false`).
   */
  ubahKunciBahan: (kartu: KartuPdff, kunci: string, terkunci: boolean) => Promise<void> | void;
  /**
   * Tambah satu berkas bukti cutting (tahap Cutting).
   *
   * Menerima `File`, bukan object yang sudah diurai: pembuatan object URL harus
   * terjadi di satu tempat saja, di dalam `setState`, supaya URL-nya ikut
   * tercatat di state dan bisa di-revoke saat berkasnya dihapus.
   */
  tambahBukti: (kartu: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => Promise<void> | void;
  /** Buang satu berkas bukti cutting. */
  hapusBukti: (kartu: KartuPdff, jenis: string, nama: string) => Promise<void> | void;
  /**
   * Tambah satu berkas bukti kalkulasi HPP (tahap HPP & Price).
   *
   * Terpisah dari `tambahBukti` dengan sengaja. Keduanya menulis ke state yang
   * berbeda: `tambahBukti` mengisi `buktiCutting`, yang dibaca `ringkasCutting`
   * sebagai syarat keluar dari stage Cutting. Kalau keduanya berbagi satu
   * handler, bukti kalkulasi HPP akan ikut menumpuk di store yang sama, dan
   * kartu Cutting bisa mendapat berkas yang bukan miliknya. Id-nya memang
   * berbeda — `ringkasCutting` tidak akan menghitungnya — tapi "tidak salah
   * hitung" bukan alasan yang cukup untuk menggabungkan dua store yang punya
   * syarat dan masa hidup berbeda.
   */
  tambahBuktiHpp: (kartu: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => Promise<void> | void;
  /** Buang satu berkas bukti kalkulasi HPP. */
  hapusBuktiHpp: (kartu: KartuPdff, jenis: string, nama: string) => Promise<void> | void;
  /**
   * Kembalikan kartu yang datanya sudah terkunci ke stage Cutting (Q11).
   *
   * `alasan` wajib: jejak yang dicatat setiap kali data dibuka kembali adalah
   * waktu, alasan, dan total pcs saat itu — tanpa alasan, jejaknya cuma
   * mencatat bahwa ada perubahan tanpa menjelaskan kenapa.
   */
  kembalikanCutting: (kartu: KartuPdff, alasan: string) => void;
  /**
   * Ubah satu kolom data tahap akhir (Invoice Logistic / Invoice Product /
   * Upload).
   *
   * Satu handler untuk semua kolom ketiga tahap itu, bukan tiga handler
   * terpisah: yang berbeda cuma nama kolomnya, dan tiga handler berarti tiga
   * tempat yang bisa lupa memakai bentuk penulisan yang sama. Yang menjaga
   * kolom mana yang boleh diubah adalah `terkunci` di layar, bukan jumlah
   * handler.
   *
   * `nilai` sengaja bertipe nilai kolom mana pun di `DataTahapAkhir` —
   * `undefined` berarti kolomnya DIKOSONGKAN, bukan diabaikan. Tanpa itu,
   * kotak angka yang dihapus isinya tidak bisa kembali kosong.
   */
  ubahTahap: (kartu: KartuPdff, kolom: keyof DataTahapAkhir, nilai: DataTahapAkhir[keyof DataTahapAkhir]) => void;
  /**
   * Tambah satu berkas bukti salah satu dari tiga tahap akhir.
   *
   * Store-nya terpisah dari `tambahBukti` (Cutting) dan `tambahBuktiHpp`, dan
   * alasannya sama dengan yang di HPP: id jenisnya berbeda-beda per tahap, dan
   * kalau semuanya menumpuk di satu store, berkas Invoice Logistic akan
   * terhitung sebagai bukti Upload — tanpa error apa pun.
   */
  tambahBuktiTahap: (kartu: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => Promise<void> | void;
  /** Buang satu berkas bukti tahap akhir. */
  hapusBuktiTahap: (kartu: KartuPdff, jenis: string, nama: string) => Promise<void> | void;
  /**
   * Tambah satu berkas bukti penerimaan (stage Receive).
   *
   * Store KEEMPAT, terpisah dari tiga yang di atas. Alasannya bukan kerapian:
   * `SeksiFinanceValidate` menggabungkan bukti Cutting + HPP + tiga tahap akhir
   * jadi satu peta untuk menghitung temuan, dan bukti penerimaan yang ikut ke
   * sana akan muncul sebagai "bukti" di tahap yang tidak pernah
   * mengunggahnya — tanpa satu pun pemeriksaan yang gagal.
   */
  tambahBuktiReceive: (kartu: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => Promise<void> | void;
  /** Buang satu berkas bukti penerimaan. */
  hapusBuktiReceive: (kartu: KartuPdff, jenis: string, nama: string) => Promise<void> | void;
  /**
   * Simpan satu kedatangan barang (stage Receive) — draft atau penerimaan.
   *
   * Yang dikirim adalah SATU baris kedatangan utuh, bukan angka yang tersebar:
   * tanggal, lokasi, sumber, pcs per varian, dan statusnya memang satu
   * peristiwa, dan memecahnya jadi lima handler berarti lima tempat yang bisa
   * lupa salah satunya.
   *
   * `status` menentukan apakah kedatangan ini ikut dihitung sebagai barang
   * masuk. Draft tidak — lihat catatan di `data-kanban.ts`.
   */
  simpanKedatangan: (kartu: KartuPdff, data: Kedatangan) => void;
  /** Buang satu kedatangan — draft yang batal, atau catatan yang salah entri. */
  hapusKedatangan: (kartu: KartuPdff, urut: number) => void;
  /**
   * Tutup satu temuan di Finance Validate.
   *
   * Yang disimpan adalah ID temuan, bukan objeknya. Temuannya DIHITUNG dari
   * data (lihat `temuan.ts`), jadi menyimpan salinannya berarti menyimpan
   * temuan yang bisa basi — dan temuan basi yang masih tersimpan akan terus
   * menahan kartu tanpa alasan yang bisa dilihat di layar.
   *
   * Menutup temuan BUKAN memperbaiki datanya: temuan yang masih berlaku tetap
   * muncul sebagai temuan, dan kalau id-nya sudah ditutup ia tampil berstatus
   * `tertutup` — riwayatnya terlihat, bukan hilang.
   */
  tutupTemuan: (kartu: KartuPdff, id: string) => void;
  /**
   * Lima handler baru untuk tampilan detail 3 panel — semuanya OPSIONAL
   * dengan sengaja: pemanggil lama yang merakit `AksiStage` tanpa mereka
   * (mis. render `IsiPopup` langsung) tidak boleh pecah hanya karena popup
   * punya tombol baru. Di tempat pemakaian, semuanya dipanggil lewat
   * `aksi?.x?.(...)`, dan tombol yang handlernya tidak ada tidak dirender.
   */
  /** Ganti vendor kartu draft beserta kategorinya (kategori ikut dari peta). */
  ubahVendor?: (kartu: KartuPdff, namaVendor: string, kategoriVendor: string) => void;
  /** Ganti plan qty satu baris variasi kartu draft (kunci dari `barisVarian`). */
  ubahPlanQty?: (kartu: KartuPdff, kunci: string, qty: number) => void;
  /** Tandai kartu draft (`true`) atau kunci kartu (`false`). */
  simpanDraft?: (kartu: KartuPdff, draft: boolean) => void;
  /** Tambah satu pesan ke diskusi kartu ini. */
  kirimDiskusi?: (kartu: KartuPdff, teks: string) => void;
  /**
   * Ubah ongkos jahit per pcs kartu ini (tahap HPP & Price, fany 2026-11-10).
   *
   * Ongkos jahit beda-beda per model, jadi tidak bisa satu angka global.
   * `undefined` berarti DIKOSONGKAN — dan `0` diperlakukan sama: CMT Rp0
   * berarti "belum diisi", bukan "gratis" (keputusan owner 2026-09-25:
   * "tidak mungkin hpp produksi tidak punya ongkos jahit"), jadi kartu
   * tetap macet di HPP sampai angkanya terisi. HPP-nya sendiri tetap
   * dihitung di dalam app, bukan diisi bebas.
   */
  ubahOngkosJahit?: (kartu: KartuPdff, perPcs: number | undefined) => void;
  /** Ubah persentase komponen pricing harga jual final kartu ini (tahap HPP & Price). */
  ubahPricingHargaJual?: (kartu: KartuPdff, pricing: KomponenPricingPersen) => void;
}

/**
 * Penanda "belum memilih" untuk `Select` di tahap akhir.
 *
 * Base UI memakai `null` untuk keadaan tidak terkendali, jadi nilai kosong
 * tidak bisa dioper apa adanya — ia akan terbaca sebagai "tak terkendali", dan
 * pilihan yang sudah tersimpan tidak muncul kembali di triggernya. Sentinel ini
 * yang berdiri di tempat "belum dipilih", dan pemetaannya kembali ke `undefined`
 * dilakukan di pemanggilnya. Pola yang sama sudah dipakai `CreatableSelect`.
 */
const NONE_TAHAP = 'none';

function JudulSeksi({ judul, kanan }: { judul: string; kanan?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-semibold">{judul}</h3>
      {kanan}
    </div>
  );
}

/**
 * Sebutan asal usul kartu, dipakai di bawah judul popup.
 *
 * Dipisah dan diekspor karena tempatnya tidak bisa diperiksa dari test: ia
 * hidup di `DialogHeader`, dan `DialogContent` memakai portal yang tidak
 * ikut ter-render di server — lihat catatan `IsiPopup`. Kalau teksnya ditulis
 * langsung di situ, satu-satunya cara memeriksanya adalah membuka popup di
 * browser dan membacanya sendiri, satu papan demi satu papan.
 *
 * Versi sebelumnya menulis "Production proposal" tanpa syarat, jadi kartu
 * White Label menampilkan "Production proposal • PDFF_..._WHLB" — label papan
 * yang salah di atas workcode yang benar, di popup yang paling banyak dibaca
 * saat presentasi.
 */
export function labelSumber(sumber: 'production' | 'whitelabel'): string {
  return sumber === 'whitelabel' ? 'White Label proposal' : 'Production proposal';
}

export default function PopupKartu({
  kartu,
  stage,
  stageBerikutnya,
  sumber,
  cuttingPcs,
  bahanTerkunci,
  buktiHpp,
  buktiTahap,
  buktiReceive,
  kedatangan,
  renderHpp,
  buktiCutting,
  kembalikan,
  disetujuiCutting,
  sudahLewat,
  temuanTertutup = {},
  terima = [],
  barisHpp = [],
  hppLive,
  aksi,
  onTutup,
  daftarVendor,
  petaVendor,
  namaPengirim,
  geserMasuk,
  persistNonaktif = null,
}: {
  kartu: KartuPdff | null;
  stage: StagePapan | undefined;
  /** Stage setelah yang sekarang — menentukan label tombol lanjut di Prepare. */
  stageBerikutnya: StagePapan | undefined;
  /**
   * Papan tempat kartu ini dibuka. Dipakai untuk menyebut asal usulnya di
   * bawah judul: kartu White Label yang popupnya berbunyi "Production
   * proposal" membuat pemilik mengira ia sedang melihat usulan produksi biasa
   * — dan popup inilah yang paling banyak dibaca saat presentasi.
   */
  sumber: 'production' | 'whitelabel';
  cuttingPcs: CuttingPcs;
  /** Baris bahan yang sudah dikunci di Prepare, seluruh kartu. */
  bahanTerkunci: BahanTerkunci;
  buktiCutting: BuktiCutting;
  /**
   * Bukti kalkulasi HPP, seluruh kartu.
   *
   * Bentuknya sama persis dengan `BuktiCutting`, dan sengaja ditulis memakai
   * tipe itu dan bukan `BuktiHppPrice` dari `SeksiHppPrice.tsx` — berkas ini
   * tidak boleh mengimpor apa pun dari sana. Yang harus terpisah adalah STATE-nya
   * (`buktiHpp` vs `buktiCutting`), bukan tipe datanya; memisahkan keduanya
   * hanya menghasilkan dua kamus yang harus dijaga tetap sama.
   */
  buktiHpp: BuktiCutting;
  /**
   * Bukti tiga tahap akhir (Invoice Logistic / Invoice Product / Upload),
   * seluruh kartu.
   *
   * Satu store untuk ketiganya, karena id jenis buktinya sudah berbeda per
   * tahap — lihat `JENIS_BUKTI_INVOICE_LOGISTIC` dkk. di `data-kanban.ts`.
   * Yang harus terpisah dari `buktiCutting` dan `buktiHpp` adalah STATE-nya:
   * `ringkasCutting` membaca `buktiCutting` sebagai syarat keluar dari Cutting,
   * jadi berkas dari tahap ini tidak boleh ikut ke sana.
   */
  buktiTahap: BuktiTahapAkhir;
  /**
   * Bukti penerimaan (stage Receive), seluruh kartu.
   *
   * Store keempat, terpisah dari `buktiTahap` — id jenisnya beda
   * (`bukti-terima`, `surat-jalan`). Bergabung di situ membuat foto barang
   * datang terlihat seperti bukti Invoice Logistic.
   */
  buktiReceive: BuktiReceive;
  /** Kedatangan barang per kartu — seluruh kartu, bukan satu kartu. */
  kedatangan: KedatanganKartu;
  /**
   * Seksi HPP & Price, diberikan dari luar sebagai fungsi render.
   *
   * Bukan import langsung ke `SeksiHppPrice`, dan itu bukan kerapian: berkas itu
   * mengimpor `KotakBukti` dari `PopupKartu`, jadi mengimbalangnya di sini
   * membentuk lingkaran modul yang tidak bisa diurai. Fungsi render membalik
   * arahnya — `PapanFulfillment` yang memegang keduanya, dan `PopupKartu` hanya
   * menyatakan apa yang dia butuhkan.
   */
  renderHpp: RenderSeksiHpp;
  /** Riwayat pengembalian per kartu, untuk dibaca `IsiPopup`. */
  kembalikan: KembalikanCutting;
  /** Kartu yang sudah pernah disetujui Cutting — sumber penentu terkunci. */
  disetujuiCutting: Record<string, boolean>;
  /** Stage yang sudah dilewati per kartu — penentu terkunci tiga tahap akhir. */
  sudahLewat: Record<string, string[]>;
  /** Id temuan Finance Validate yang sudah ditutup, per kartu. */
  temuanTertutup?: Record<string, string[]>;
  /** Baris penerimaan per varian — sumber temuan "barang belum lengkap datang". */
  terima?: BarisTerima[];
  /** @deprecated Shipment contoh tidak lagi dipakai gerbang HPP. */
  barisHpp?: readonly BarisShipmentRingkas[];
  /** Hasil HPP live bersama dari Papan untuk gerbang Lanjut Production. */
  hppLive?: KeadaanHppLive;
  aksi: AksiStage;
  onTutup: () => void;
  /**
   * Nama vendor yang sudah ada di kartu-kartu papan, ditambah "Livou" —
   * sumber opsi dropdown Vendor di panel kiri. Kosong = hanya vendor kartu
   * ini dan "Livou" yang ditawarkan.
   */
  daftarVendor?: string[];
  /** Pasangan vendor → kategori yang sudah ada di data kartu. */
  petaVendor?: Record<string, string>;
  /**
   * Nama akun yang login (dari GET /api/me di papan), untuk pengirim pesan
   * diskusi. Kosong = 'Kamu', seperti semula.
   */
  namaPengirim?: string;
  /**
   * Morph Geser: saat true, dialog ini masuk dari kanan (bukan fade+zoom
   * bawaan). Dipakai HANYA saat kartu dibuka lewat Create dari picker
   * "Tambah Produksi" — pembukaan normal (klik kartu) memakai animasi
   * bawaan. Animasinya dipasang lewat inline `style` supaya menang
   * deterministik atas class bawaan, lalu dilepas 300ms setelah masuk:
   * kalau dibiarkan menempel, animasi penutupan bawaan ikut tertimpa dan
   * dialog menutup mendadak tanpa fade.
   */
  geserMasuk?: boolean;
  /**
   * Alasan kartu ini tidak boleh menulis persisten (kartu contoh fallback
   * / belum tersimpan di database). Terisi = banner jujur di popup +
   * upload bukti & Kunci dinonaktifkan. Null = kartu server, normal.
   */
  persistNonaktif?: string | null;
}) {
  // Hook WAJIB di atas early return: komponen ini mengembalikan null saat
  // tidak ada kartu, dan hook yang ditaruh sesudahnya melanggar aturan hooks.
  const [chatOpen, setChatOpen] = useState(false);
  // Pola "state dari render sebelumnya": saat flag morph berubah, reset
  // penanda selesai SELAMA render (bukan di effect) — cara yang direstui
  // React untuk menyesuaikan state dari prop, dan tidak memicu lint
  // set-state-in-effect. Timer di bawah hanya menandai selesai.
  const [geserSelesai, setGeserSelesai] = useState(false);
  const [geserMasukLalu, setGeserMasukLalu] = useState(geserMasuk);
  if (geserMasuk !== geserMasukLalu) {
    setGeserMasukLalu(geserMasuk);
    setGeserSelesai(false);
  }
  useEffect(() => {
    if (!geserMasuk || geserSelesai) return;
    const t = setTimeout(() => setGeserSelesai(true), 300);
    return () => clearTimeout(t);
  }, [geserMasuk, geserSelesai]);
  if (!kartu) return null;

  return (
    <Dialog open onOpenChange={(buka) => !buka && onTutup()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[calc(100dvh-1rem)] max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none flex-col gap-0 overflow-hidden bg-transparent p-0 ring-0 sm:h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:max-w-none"
        style={
          geserMasuk && !geserSelesai
            ? { animation: 'geser-masuk 280ms cubic-bezier(0.22,1,0.36,1)' }
            : undefined
        }
      >
        {/*
          Header DIHAPUS (fany 2026-10-30): tombol Discussion pindah ke
          panel tengah (kanan judul "Color & Size Plan"), dan semua panel
          naik ke atas dialog — tidak ada lagi baris header, tidak ada
          ruang kosong di atas panel tengah. Panel kiri tetap di atas
          (tetap "naik" seperti sebelumnya, sekarang tanpa -mt karena tidak
          ada lagi header yang harus dilompati). Judul + deskripsi tetap ada
          tapi sr-only (syarat a11y Radix).
        */}
        <DialogTitle className="sr-only">{kartu.workcode}</DialogTitle>
        {/*
          Deskripsi hanya untuk pembaca layar: trail stage di bawah ini
          dirender sebagai Stepper (nav + tombol), dan menaruhnya di
          dalam <p> DialogDescription akan menghasilkan HTML tidak sah
          (div di dalam p). Teksnya tetap memuat info yang sama.
        */}
        <DialogDescription className="sr-only">
          {labelSumber(sumber)} • {kartu.workcode} • Stage {stage?.label ?? ''}
        </DialogDescription>
        <IsiPopup
          kartu={kartu}
          stage={stage}
          stageBerikutnya={stageBerikutnya}
          cuttingPcs={cuttingPcs}
          bahanTerkunci={bahanTerkunci}
          buktiCutting={buktiCutting}
          buktiHpp={buktiHpp}
          buktiTahap={buktiTahap}
          buktiReceive={buktiReceive}
          kedatangan={kedatangan}
          // WAJIB diteruskan, dan pernah lupa di sini: `IsiPopup` punya
          // default `sumber = 'production'`, jadi papan White Label yang lupa
          // mengoper prop ini TIDAK error — ia diam-diam memakai aturan
          // Production. Akibatnya kartu WL dituntut bukti Cutting dan ongkos
          // jahit yang tidak pernah dilaluinya. Tidak satu pun pemeriksaan SSR
          // bisa melihat ini: smoke test merender `IsiPopup` LANGSUNG, jadi
          // prop-nya selalu dioper; yang drop cuma jalur pembungkus Dialog.
          // Ketahuan dari verifikasi browser tiket 3, bukan dari unit test.
          sumber={sumber}
          renderHpp={renderHpp}
          kembalikan={kembalikan}
          sudahLewat={sudahLewat[kartu.id] ?? []}
          sudahDisetujui={disetujuiCutting[kartu.id] === true}
          temuanTertutup={temuanTertutup[kartu.id] ?? []}
          terima={terima}
          barisHpp={barisHpp}
          hppLive={hppLive}
          aksi={aksi}
          daftarVendor={daftarVendor}
          petaVendor={petaVendor}
          chatOpen={chatOpen}
          onToggleChat={() => setChatOpen((v) => !v)}
          namaPengirim={namaPengirim}
          onTutup={onTutup}
          persistNonaktif={persistNonaktif}
        />
        {/*
          X pojok kanan atas GANDA (fany 2026-10-30): tombol tutup bawaan
          dialog dimatikan (showCloseButton={false}) dan diganti tombol ini
          — kalau panel Discussion lagi dibuka, X menutup panel dulu
          (tombol Discussion-nya ketutup panel, jadi panel butuh X
          sendiri); kalau panel sudah ketutup, X menutup popup. z-20 supaya
          di atas stepper (sticky z-10) saat menimpa ujung kanan panel
          tengah. Posisi top-4 right-4 (16px, fany 2026-10-30): sejajar
          tengah baris stepper/judul dan lepas dari sudut membulat panel —
          di top-2 right-2 X-nya nempel sudut dan kelihatan mengambang.
        */}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-4 right-4 z-20"
          aria-label={chatOpen ? 'Tutup diskusi' : 'Tutup popup'}
          onClick={() => (chatOpen ? setChatOpen(false) : onTutup())}
        >
          <X className="size-4" />
          <span className="sr-only">{chatOpen ? 'Tutup diskusi' : 'Tutup popup'}</span>
        </Button>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Trail stage di header popup — seluruh stage papan ini, bukan cuma stage
 * sekarang. Satu-satunya yang dipakai dari ReUI di sini adalah nav trail-nya
 * (tanpa StepperPanel/Content): header tidak butuh panel isi per stage.
 *
 * Trail ini read-only: `value` dikendalikan dari stage kartu dan tidak ada
 * `onValueChange`, jadi klik/keyboard pada step tidak memindahkan apa pun —
 * pindah stage tetap lewat tombol Approve/Lanjut di isi popup.
 *
 * Ukuran DIBESARKAN (permintaan pemilik 2026-10-30): indikator size-7,
 * label 13px. Konsekuensinya 8 step tidak lagi muat satu baris — trail
 * dibungkus wadah geser horizontal (`overflow-x-auto`, bilah gulir
 * disembunyikan, step tetangga mengintip dari tepi sebagai petunjuk).
 * Step yang sedang jalan SELALU terlihat: efek di bawah menggeser wadah
 * supaya step aktif tepat di tengah saat kartu dibuka / stage berpindah.
 * Penggeserannya manual (`scrollLeft` dari rect), bukan `scrollIntoView`,
 * supaya tidak ikut menggeser panel/dialog di atasnya.
 *
 * Stage yang sudah dilewati tampil sebagai CHECKLIST (bukan angka), dan
 * garis penghubung dari stage yang sudah selesai tampil HITAM — sesuai
 * contoh stepper pemilik 2026-10-26. Garis menuju stage yang belum dilewati
 * tetap abu-abu. Keduanya memakai prop/state bawaan ReUI (indicators +
 * data-state separator), bukan komponen baru.
 */
function TrailStage({
  stageId,
  tahapDilihat,
  sumber,
  diskusiBuka,
  onPilih,
}: {
  /** Stage kartu saat ini — menentukan step aktif + mana yang bisa diklik. */
  stageId: string | undefined;
  /** Stage yang sedang dilihat di panel tengah (sama dengan stageId kalau tidak ada pilihan lain). */
  tahapDilihat?: string;
  sumber: 'production' | 'whitelabel';
  /**
   * Discussion sedang dibuka (fany 2026-10-30): panel tengah menyempit.
   * Dipakai untuk ruang X melayang (pr-10 saat tertutup) + menengahkan
   * ulang step saat panel dibuka/ditutup. Label step TIDAK pernah
   * disembunyikan — yang sembunyi adalah stage akhir (6, 7, 8) yang tidak
   * muat: mereka keluar layar dan bisa digeser masuk (koreksi fany
   * 2026-10-30 atas sembunyi-label yang salah baca).
   */
  diskusiBuka?: boolean;
  /** Klik step: pindah tampilan panel tengah ke stage itu. */
  onPilih?: (stageId: string) => void;
}) {
  const stages = sumber === 'whitelabel' ? PAPAN_WHITELABEL : PAPAN_PRODUCTION;
  const aktif = Math.max(1, stages.findIndex((s) => s.id === stageId) + 1);
  const refWadah = useRef<HTMLDivElement>(null);
  // Panah geser ‹ › (fany 2026-10-30): stepper HARUS bisa digeser tanpa
  // pencet stage dulu — dari Finance Validate mau lihat Propose tinggal
  // geser stripnya, bukan klik step (klik step = pindah tampilan stage).
  // Panah hanya muncul kalau strip memang meluber ke arah itu; roda mouse
  // di atas strip juga menggeser ke samping, dan swipe sentuhan sudah jalan
  // dari overflow-x-auto bawaan.
  const [bisaKiri, setBisaKiri] = useState(false);
  const [bisaKanan, setBisaKanan] = useState(false);
  useEffect(() => {
    const wadah = refWadah.current;
    if (!wadah) return;
    const perbarui = () => {
      setBisaKiri(wadah.scrollLeft > 4);
      setBisaKanan(wadah.scrollLeft + wadah.clientWidth < wadah.scrollWidth - 4);
    };
    perbarui();
    wadah.addEventListener('scroll', perbarui, { passive: true });
    const pengamat = new ResizeObserver(perbarui);
    pengamat.observe(wadah);
    return () => {
      wadah.removeEventListener('scroll', perbarui);
      pengamat.disconnect();
    };
    // Lebar wadah berubah saat Discussion dibuka/ditutup (panel tengah
    // menyempit/melebar) — panah harus dihitung ulang saat itu.
  }, [diskusiBuka]);
  useEffect(() => {
    const wadah = refWadah.current;
    if (!wadah) return;
    const onRoda = (e: WheelEvent) => {
      // Roda vertikal jadi geser horizontal — tapi hanya kalau strip memang
      // bisa bergeser ke arah itu; kalau sudah mentok, roda diteruskan ke
      // panel (jangan dibajak).
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const keKiri = e.deltaY < 0;
      const bisa = keKiri
        ? wadah.scrollLeft > 0
        : wadah.scrollLeft + wadah.clientWidth < wadah.scrollWidth - 1;
      if (!bisa) return;
      e.preventDefault();
      wadah.scrollLeft += e.deltaY;
    };
    // WAJIB non-passive: listener roda React tidak bisa preventDefault.
    wadah.addEventListener('wheel', onRoda, { passive: false });
    return () => wadah.removeEventListener('wheel', onRoda);
  }, []);
  const geser = (arah: 1 | -1) => {
    const wadah = refWadah.current;
    if (!wadah) return;
    wadah.scrollBy({ left: arah * wadah.clientWidth * 0.8, behavior: 'smooth' });
  };
  // Fade di tepi strip (fany 2026-10-30, "tampilan stepper pas stagenya
  // dipilih kepotong"): potongan di ujung dibuat memudar, bukan terpenggal
  // mendadak — hanya di sisi yang memang masih ada konten tersembunyi.
  const topeng =
    bisaKiri && bisaKanan
      ? 'linear-gradient(to right, transparent 0, black 32px, black calc(100% - 32px), transparent 100%)'
      : bisaKiri
        ? 'linear-gradient(to right, transparent 0, black 32px, black 100%)'
        : bisaKanan
          ? 'linear-gradient(to right, black 0, black calc(100% - 32px), transparent 100%)'
          : undefined;
  useEffect(() => {
    const wadah = refWadah.current;
    if (!wadah) return;
    // Tengah-kan step yang sedang DILIHAT (kalau ada), kalau tidak step aktif.
    const items = wadah.querySelectorAll('[data-slot="stepper-item"]');
    const idxDilihat = stages.findIndex((s) => s.id === tahapDilihat);
    const el =
      (idxDilihat >= 0 ? items[idxDilihat] : null) ??
      wadah.querySelector('[data-slot="stepper-item"][data-state="active"]');
    if (!(el instanceof HTMLElement)) return;
    const rWadah = wadah.getBoundingClientRect();
    const rEl = el.getBoundingClientRect();
    wadah.scrollLeft += rEl.left + rEl.width / 2 - (rWadah.left + rWadah.width / 2);
  }, [stageId, tahapDilihat, stages, diskusiBuka]);
  return (
    <div
      className={cn(
        // Panah ‹ › MELAYANG di atas strip (fany 2026-11-02, "stage 8
        // kepotong"): panah sebelumnya ikut layout (flex) — begitu panah
        // kiri muncul, wadah menyempit, batas geser membesar, dan posisi
        // tengah hasil centering jadi basi sehingga step terakhir
        // terpotong di tepi + panah kanan tetap muncul. Panah melayang
        // tidak mengubah lebar wadah, jadi centering tidak pernah basi.
        'relative',
        // X melayang di pojok kanan atas dialog (fany 2026-10-30): saat
        // Discussion tertutup, X itu menimpa ujung kanan panel tengah — beri
        // ruang 40px supaya step terakhir + panah kanan tidak ketutup X.
        // Saat Discussion dibuka X menimpa panel Discussion, jadi ruang ini
        // tidak perlu.
        !diskusiBuka && 'pr-10'
      )}
    >
      {bisaKiri && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute left-0 top-1/2 z-10 -translate-y-1/2 bg-background/90 shadow-sm"
          aria-label="Geser stepper ke kiri"
          onClick={() => geser(-1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
      )}
      <div
        ref={refWadah}
        style={topeng ? { maskImage: topeng, WebkitMaskImage: topeng } : undefined}
        className="min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
      <Stepper
        value={aktif}
        onValueChange={(v) => {
          // Stage SESUDAH stage kartu belum dilalui — tidak bisa dilihat.
          if (v > aktif) return;
          const s = stages[v - 1];
          if (s) onPilih?.(s.id);
        }}
        className="w-full min-w-max"
        indicators={{ completed: <Check className="size-3" aria-hidden /> }}
      >
        {/*
          Nav WAJIB `flex`, bukan `inline-flex` bawaan: inline-flex di dalam
          div blok menyisakan ruang strut di bawahnya, stepper ketarik naik
          ~2-3px dan tidak sejajar dengan tombol Discussion di baris header
          yang sama (ketahuan 2026-10-27 dari screenshot fany; baris
          headernya sudah dihapus 2026-10-30, tapi syarat flex-nya tetap).
          Stepper FULL selebar header (fany 2026-10-30: garis penghubung
          harus panjang sampai penuh, tanpa space kosong di atas): `w-full`
          bikin separator flex-1 meregang mengisi sisa lebar, jadi step
          menyebar dari ujung ke ujung. `min-w-max` menjaga fallback
          geser di layar sempit — tanpa ini step-step terjepit memenuhi
          wadah dan tidak bisa digeser. Separator `min-w-24 flex-1`: tidak
          boleh kurang dari 96px, supaya saat Discussion dibuka dan panel
          menyempit, garis yang masih terlihat tetap panjang — yang
          menghilang justru stage akhir (6, 7, 8) yang keluar layar dan
          bisa digeser masuk, bukan garisnya yang memendek (fany
          2026-10-30). Lantai sempat 80px, tapi stage 6 masih ngintip
          ("HPP" kepotong di tepi) — dinaikkan ke 96px supaya 6, 7, 8
          sembunyi penuh. Bawaan `flex-1` saja menciut jadi ~0 di wadah
          max-content (kontennya kosong), sehingga garis hilang.
        */}
        <StepperNav className="flex gap-1">
          {stages.map((s, i) => (
            <StepperItem
              key={s.id}
              step={i + 1}
              disabled={i + 1 > aktif}
              className="relative shrink-0"
            >
              <StepperTrigger
                aria-label={s.label}
                className={cn(
                  'gap-1.5',
                  // Step yang sedang dilihat (bukan stage kartu) — ALAS PIL
                  // (fany 2026-11-02, pilih usulan 2): latar abu muda di dalam
                  // tombol + label tebal, menggantikan cincin ring-2 yang
                  // ke-clip atas-bawah karena nempel di tepi tombol tanpa
                  // padding. Alasnya di DALAM tombol, jadi tidak mungkin
                  // ke-clip oleh wadah geser atau tertimpa garis penghubung.
                  s.id === tahapDilihat &&
                    tahapDilihat !== stageId &&
                    'bg-primary/10 px-2.5 py-1'
                )}
              >
                <StepperIndicator className="size-7 text-xs">{i + 1}</StepperIndicator>
                <StepperTitle
                  className={cn(
                    'whitespace-nowrap text-[13px]',
                    s.id === tahapDilihat &&
                      tahapDilihat !== stageId &&
                      'font-semibold'
                  )}
                >
                  {s.label}
                </StepperTitle>
              </StepperTrigger>
              {i < stages.length - 1 && (
                <StepperSeparator className="mx-1.5 min-w-24 flex-1 data-[state=completed]:bg-primary" />
              )}
            </StepperItem>
          ))}
        </StepperNav>
      </Stepper>
      </div>
      {bisaKanan && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute right-0 top-1/2 z-10 -translate-y-1/2 bg-background/90 shadow-sm"
          aria-label="Geser stepper ke kanan"
          onClick={() => geser(1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      )}
    </div>
  );
}

/**
 * Isi popup, dipisah dari pembungkus `Dialog`.
 *
 * Bukan sekadar kerapian: `DialogContent` memakai portal, dan portal tidak
 * ikut ter-render di server. Dengan isi dipisah begini, bagian yang paling
 * banyak angkanya — tabel rencana warna/ukuran dan tabel BOM — bisa dirender
 * dan diperiksa tanpa browser, untuk TIAP stage. Kalau menyatu, satu-satunya
 * cara memeriksa adalah membukanya manual, satu kartu demi satu kartu.
 */
export function IsiPopup({
  kartu,
  stage,
  stageBerikutnya,
  sumber = 'production',
  cuttingPcs = {},
  bahanTerkunci = {},
  buktiCutting = {},
  buktiHpp = {},
  buktiTahap = {},
  buktiReceive = {},
  kedatangan = {},
  renderHpp,
  kembalikan = {},
  sudahLewat = [],
  sudahDisetujui = false,
  hppLive,
  aksi,
  daftarVendor,
  petaVendor,
  chatOpen = false,
  namaPengirim,
  onTutup,
  onToggleChat,
  persistNonaktif = null,
}: {
  kartu: KartuPdff;
  stage?: StagePapan;
  stageBerikutnya?: StagePapan;
  /**
   * Papan tempat popup ini dibuka. forwarded ke seksi HPP & Price sebagai
   * penentu mode — lihat `SeksiHppPrice.tsx`, mode tidak dibaca dari workcode
   * karena workcode pernah salah tanpa error apa pun.
   */
  sumber?: SumberPapan;
  cuttingPcs?: CuttingPcs;
  /** Baris bahan yang sudah dikunci di Prepare, SELURUH kartu — `IsiPopup` yang mengambil milik kartu ini, sama seperti `cuttingPcs`. */
  bahanTerkunci?: BahanTerkunci;
  buktiCutting?: BuktiCutting;
  /** Bukti kalkulasi HPP kartu ini saja — sudah diambil `buktiHpp[kartu.id]`. */
  buktiHpp?: BuktiCutting;
  /** Bukti penerimaan, SELURUH kartu — `IsiPopup` yang mengambil milik kartu ini. */
  buktiReceive?: BuktiReceive;
  /**
   * Kedatangan barang, SELURUH kartu.
   *
   * Sama seperti `buktiTahap`: yang dioper pemanggil adalah peta lengkap, dan
   * pengambilan `kedatangan[kartu.id]` terjadi di SATU tempat di sini. Kalau
   * tiap pemanggil mengambil sendiri, ada dua tempat yang bisa lupa — dan
   * popup akan menampilkan riwayat milik kartu lain tanpa ada yang gagal.
   */
  kedatangan?: KedatanganKartu;
  /**
   * Bukti tiga tahap akhir, SELURUH kartu — bukan satu kartu.
   *
   * Sama seperti `buktiHpp` di atas: yang dioper pemanggil adalah peta lengkap,
   * dan `IsiPopup` sendiri yang mengambil `buktiTahap[kartu.id]` sebelum
   * meneruskannya ke seksinya. Itu yang membuat "bukti kartu ini" tidak bisa
   * tertukar dengan "bukti kartu lain" — pengambilannya terjadi di satu tempat.
   */
  buktiTahap?: BuktiTahapAkhir;
  /** Fungsi render dari `PapanFulfillment`; lihat catatan lingkaran modul. */
  renderHpp?: RenderSeksiHpp;
  /** Riwayat pengembalian kartu ini, untuk ditampilkan di stage Cutting. */
  kembalikan?: KembalikanCutting;
  /**
   * Stage yang sudah DILEWATI kartu ini, diurutkan dari yang paling awal.
   *
   * Dipakai aturan owner "terkunci total": begitu kartu pindah stage, isinya
   * tidak bisa diubah lagi — termasuk buktinya, tanpa pengecualian.
   *
   * Diberikan dari luar, BUKAN diturunkan dari `stage`. Alasannya sama persis
   * dengan `sudahDisetujui` di bawah, dan sudah pernah menyakitkan: kartu
   * contoh bawaan `data-kanban.ts` sudah duduk di 'upload' dan 'invoice-product'
   * tanpa pernah melewati apa pun. Kalau terkuncinya diturunkan dari stage,
   * kartu yang justru sedang didemokan ikut membeku — dan di sini lebih parah,
   * karena tiga tahap ini memang tidak punya tombol pembuka sama sekali.
   *
   * CATATAN JUJUR SOAL JANGKAUANNYA: hari ini penjaga yang benar-benar bekerja
   * adalah ROUTING, bukan prop ini. Seksi tiap tahap hanya dirender saat kartu
   * ADA di tahap itu (`bisaInvoiceLogistic` dst.), jadi begitu kartunya pindah,
   * seluruh isiannya ikut hilang dari layar — bentuk terkunci yang paling
   * kuat, karena tidak ada yang bisa diklik sama sekali. Prop ini adalah
   * penjaga KEDUA, dan ia baru akan terpakai begitu ada layar yang menampilkan
   * satu tahap sambil kartunya sudah lewat (mis. tab per tahap di
   * `.scratch/production-fulfillment-tahap/issues/01-view-per-stage.md`).
   * Menulisnya sekarang bukan berarti ia sudah diuji: yang diuji adalah
   * routing-nya.
   */
  sudahLewat?: string[];
  /**
   * Apakah data Cutting kartu ini sudah dikunci karena pernah disetujui (Q11).
   *
   * Diberikan dari luar, BUKAN diturunkan dari `stage`. Kartu contoh bawaan
   * `data-kanban.ts` sudah `stage: 'receive'` tanpa pernah ada approve Cutting
   * untuk mereka — menjadikannya terkunci akan membekukan data yang justru
   * sedang didemokan, dan tidak ada tombol untuk membukanya lagi.
   */
  sudahDisetujui?: boolean;
  /**
   * Id temuan yang sudah ditutup untuk kartu ini.
   *
   * TIDAK LAGI DIBACA di sini (fany 2026-11-10: daftar temuan di Finance
   * Validate dihapus) — dipertahankan di tipe supaya pemanggil lama tidak
   * pecah. Yang perlu bertahan saat popup ditutup dan dibuka lagi adalah
   * keputusan orangnya, dan itu hidup di papan.
   */
  temuanTertutup?: string[];
  /**
   * Baris penerimaan per varian.
   *
   * TIDAK LAGI DIBACA di sini (fany 2026-11-10: daftar temuan di Finance
   * Validate dihapus) — dipertahankan di tipe supaya pemanggil lama tidak
   * pecah. Kosong = belum ada datanya, bukan "semuanya lengkap".
   */
  terima?: BarisTerima[];
  /** @deprecated Shipment contoh tidak lagi dipakai gerbang HPP. */
  barisHpp?: readonly BarisShipmentRingkas[];
  /**
   * Hasil HPP live bersama dari Papan. Gerbang Lanjut Production membaca
   * peta ini (hasil mapper yang sama dengan badge + seksi); kosong/
   * memuat/error menahan kartu. White Label membaca payment kartu live.
   */
  hppLive?: KeadaanHppLive;
  aksi?: AksiStage;
  /**
   * Daftar vendor + peta vendor → kategori untuk dropdown panel kiri.
   * Diteruskan dari papan; kosong = hanya vendor kartu ini dan "Livou".
   */
  daftarVendor?: string[];
  petaVendor?: Record<string, string>;
  /** Panel diskusi kanan tampil — dikendalikan tombol Discussion di kanan judul "Color & Size Plan" di panel tengah. */
  chatOpen?: boolean;
  /** Buka/tutup panel diskusi — tombolnya hidup di judul seksi pertama panel tengah (bukan di header lagi). */
  onToggleChat?: () => void;
  /** Nama akun yang login — pengirim pesan diskusi + penanda "pesan saya". */
  namaPengirim?: string;
  /** Menutup dialog — dipakai tombol Draft di footer kartu draft. */
  onTutup?: () => void;
  /** Alasan upload bukti/Kunci dinonaktifkan (kartu contoh/belum tersimpan). */
  persistNonaktif?: string | null;
}) {
  const pcs = totalPcs(kartu);
  const varian = jumlahVarian(kartu);
  const ringkas = ringkasBahan(kartu, bahanTerkunci[kartu.id]);
  const ringkasCut = ringkasCutting(kartu, cuttingPcs, buktiCutting);

  const stageId = stage?.id;
  const bisaApprove = stageId === 'propose';
  const bisaPrepare = stageId === 'prepare';
  const bisaCutting = stageId === 'cutting';
  const bisaReceive = stageId === 'receive';
  const bisaHpp = stageId === 'hpp-price';
  const bisaInvoiceLogistic = stageId === 'invoice-logistic';
  const bisaInvoiceProduct = stageId === 'invoice-product';
  const bisaUpload = stageId === 'upload';
  const bisaFinanceValidate = stageId === 'finance-validate';
  const { approvals } = useApprovalStore();
  const approvalKartu = cariApprovalUntukKartu(approvals, kartu.id, kartu.workcode);

  // Stage yang sedang DILIHAT di panel tengah (fany 2026-10-30: stepper masuk
  // ke panel tengah dan bisa diklik — panel tengah menampilkan tampilan stage
  // itu "saat itu"). Default = stage kartu; kembali ke stage kartu setiap
  // kartu pindah stage. `bisaX` di atas tetap mengikuti stage KARTU (gerbang
  // tombol cepat Discussion + footer tidak boleh ikut pindah); `lihatX` di
  // bawah yang mengikuti stage DILIHAT (isi panel tengah).
  // Pilihan disimpan bersama stage kartu saat dipilih — kalau kartu sudah
  // pindah stage, pilihan lama hangus dan tampilan kembali ke stage kartu
  // (tanpa effect reset, supaya tidak ada setState-in-effect).
  const [pilihanLihat, setPilihanLihat] = useState<{
    dari: string | undefined;
    ke: string;
  } | null>(null);
  const idDilihat =
    pilihanLihat !== null && pilihanLihat.dari === stageId ? pilihanLihat.ke : stageId;
  const lihatLama = idDilihat !== stageId;
  const lihatApprove = idDilihat === 'propose';
  const lihatPrepare = idDilihat === 'prepare';
  const lihatCutting = idDilihat === 'cutting';
  const lihatReceive = idDilihat === 'receive';
  const lihatHpp = idDilihat === 'hpp-price';
  const lihatInvoiceLogistic = idDilihat === 'invoice-logistic';
  const lihatInvoiceProduct = idDilihat === 'invoice-product';
  const lihatUpload = idDilihat === 'upload';
  const lihatFinanceValidate = idDilihat === 'finance-validate';
  // Melihat stage LAMA = baca saja: semua aksi dimatikan di sumbernya (shim
  // di bawah ikut memakai ini) supaya tidak ada yang bisa memajukan kartu
  // dari tampilan stage lama — `lanjutStage` selalu maju dari stage kartu,
  // bukan dari stage yang sedang dilihat.
  const aksiLihat = lihatLama ? undefined : aksi;

  // `KotakBukti` membaca `aksi.tambahBukti` / `aksi.hapusBukti`. `AksiStage`
  // punya sepasang handler itu, tapi keduanya menunjuk store Cutting — kalau
  // diteruskan apa adanya, bukti kalkulasi HPP akan tersimpan di store yang
  // dibaca `ringkasCutting` sebagai syarat keluar dari Cutting. Shim ini
  // meneruskan `lanjutStage` apa adanya dan menukar sisanya ke store HPP.
  const aksiHpp: AksiStage | undefined = aksiLihat && {
    ...aksiLihat,
    tambahBukti: aksiLihat.tambahBuktiHpp,
    hapusBukti: aksiLihat.hapusBuktiHpp,
  };

  // Shim yang sama untuk tiga tahap akhir. Ketiganya berbagi SATU store
  // (`buktiTahap`), karena id jenis buktinya sudah berbeda per tahap — jadi
  // tidak ada risiko satu berkas terhitung dua kali, dan tiga store terpisah
  // hanya menambah tiga jalur yang harus dijaga bentuknya sama.
  const aksiTahap: AksiStage | undefined = aksiLihat && {
    ...aksiLihat,
    tambahBukti: aksiLihat.tambahBuktiTahap,
    hapusBukti: aksiLihat.hapusBuktiTahap,
  };

  // Shim ketiga untuk stage Receive. Store buktinya sendiri lagi, dan
  // `lanjutStage` tetap diteruskan apa adanya — yang menentukan ke mana kartu
  // pindah adalah urutan kolom papan, bukan stage yang sedang dirender.
  const aksiReceive: AksiStage | undefined = aksiLihat && {
    ...aksiLihat,
    tambahBukti: aksiLihat.tambahBuktiReceive,
    hapusBukti: aksiLihat.hapusBuktiReceive,
  };

  // Terkunci HANYA di stage Cutting, dan hanya kalau pernah disetujui. Di
  // stage lain input pcs memang tidak tampil sebagai input, jadi mengunci
  // semuanya tidak akan terlihat.
  const terkunci = lihatCutting && sudahDisetujui;

  /**
   * Apakah kartu sudah melewati salah satu dari tiga tahap akhir.
   *
   * Aturan owner untuk ketiganya "terkunci total, tanpa pengecualian": begitu
   * kartu pindah, isinya tidak bisa diubah — dan BEDA dengan Cutting, di sini
   * tidak ada tombol pembuka sama sekali. Karena itu yang diperiksa bukan
   * `stage` kartu sekarang, melainkan daftar stage yang benar-benar sudah
   * dilewatinya: kartu yang pindah dari Invoice Logistic ke Receive membawa
   * 'invoice-logistic' di daftar itu selamanya.
   */
  const tahapLewat = (id: string) => sudahLewat.includes(id);

  // Tiga tahap akhir menyembunyikan tombol Lanjutnya saat sudah lewat
  // (aturan yang sama dengan tombol di seksinya dulu): di tampilan sekarang
  // `tahapLewat` selalu false untuk stage kartu, tapi penjaga ini menjaga
  // perilaku footer kalau suatu saat seksi itu dirender sambil kartunya
  // sudah lewat.
  const footerTerkunci =
    (lihatInvoiceLogistic && tahapLewat('invoice-logistic')) ||
    (lihatInvoiceProduct && tahapLewat('invoice-product')) ||
    (lihatUpload && tahapLewat('upload'));

  // Gerbang tombol cepat di Discussion: SAMA dengan gerbang tombol Lanjut di
  // section tiap stage — helper yang sama, input yang sama — supaya tidak ada
  // dua aturan "boleh lanjut" yang bisa berbeda diam-diam. Di Propose tidak
  // dipakai (di sana tombol cepatnya Approve/Reject, bukan Lanjut).
  const tahapAkhir = kartu.tahapAkhir ?? {};
  const buktiTahapKartu = buktiTahap[kartu.id] ?? {};
  let bolehLanjutChat = false;
  let alasanLanjutChat: string | null = null;
  if (bisaPrepare) {
    bolehLanjutChat = ringkas.lengkap;
  } else if (bisaCutting) {
    bolehLanjutChat = ringkasCut.lengkap;
  } else if (bisaReceive) {
    // Sama seperti gerbang Lanjut di SeksiReceive: hanya receipt yang sudah
    // TERSIMPAN yang dihitung (fany 2026-11-06). `ringkasTerima` hanya
    // menghitung receipt final.
    const ringkasTerimaKartu = ringkasTerima(kartu, kedatangan[kartu.id] ?? []);
    const lengkapTerima = ringkasTerimaKartu.sisa === 0;
    const adaSolusiTerima =
      (tahapAkhir.solution ?? '') !== '' && (tahapAkhir.logSolution ?? '').trim() !== '';
    bolehLanjutChat = lengkapTerima || adaSolusiTerima;
  } else if (bisaInvoiceLogistic) {
    bolehLanjutChat =
      kurangTahap(JENIS_BUKTI_INVOICE_LOGISTIC, buktiTahapKartu, [
        { nama: 'Kode shipment', terisi: (tahapAkhir.kodeShipmentLivou ?? '').trim() !== '' },
        {
          nama: 'Tanggal invoice logistic',
          terisi: (tahapAkhir.dateInvoiceLogistic ?? '') !== '',
        },
        // Total payment logistic wajib buat Lanjut (fany 2026-11-10), sama
        // seperti total payment di Invoice Product.
        { nama: 'Total payment', terisi: tahapAkhir.totalPaymentLogistic !== undefined },
      ]).length === 0;
  } else if (bisaInvoiceProduct) {
    const flowChat = tahapAkhir.flowTransaction ?? '';
    bolehLanjutChat =
      kurangTahap(jenisBuktiTahap('invoice-product', flowChat), buktiTahapKartu, [
        {
          nama: 'Tanggal invoice product',
          terisi: (tahapAkhir.dateInvoiceProduct ?? '') !== '',
        },
        { nama: 'Flow transaksi', terisi: flowChat !== '' },
        { nama: 'Total payment', terisi: tahapAkhir.totalPaymentProduct !== undefined },
        {
          nama: 'Tanggal payment',
          terisi: (tahapAkhir.datePaymentProduct ?? '') !== '',
        },
      ]).length === 0;
  } else if (bisaUpload) {
    bolehLanjutChat =
      kurangTahap(JENIS_BUKTI_UPLOAD, buktiTahapKartu, [
        { nama: 'Jumlah upload POS', terisi: tahapAkhir.jumlahUploadPos !== undefined },
      ]).length === 0;
  } else if (bisaHpp) {
    const gerbangChat =
      sumber === 'production'
        ? gerbangHpp(kartu, sumber, kartu.detail.ongkosJahit, undefined, {
            hasilLive: hppLive
              ? hasilHppLiveUntukKartu(kartu, hppLive.perKartu.get(kartu.id))
              : null,
            keadaanLive: hppLive ?? {
              status: 'tidak-aktif',
              perKartu: new Map(),
              error: null,
            },
          })
        : gerbangHpp(kartu, sumber, kartu.detail.ongkosJahit);
    bolehLanjutChat = gerbangChat.bolehLanjut;
    alasanLanjutChat = gerbangChat.alasan;
  } else if (bisaFinanceValidate) {
    // Finance Validate otomatis terisi & terpenuhi saat Approval Pembayaran
    // sudah divalidasi di Approval Transactions Kanban (atau bila mutasi manual diunggah).
    const adaMutasiManual =
      (buktiTahapKartu[JENIS_BUKTI_FINANCE_VALIDATE[0].id]?.length ?? 0) > 0;
    bolehLanjutChat = Boolean(approvalKartu?.tervalidasi) || adaMutasiManual;
  }
  const labelLanjutChat =
    stageBerikutnya != null
      ? `Lanjut ke ${stageBerikutnya.label}`
      : stageId === 'finance-validate'
        ? 'Selesaikan validasi'
        : undefined;

  /**
   * Kartu draft HANYA bisa diedit di Propose. Di stage lain, atau setelah
   * disimpan, panel kiri dan plan qty-nya tampil sebagai teks biasa.
   */
  const bisaEdit = stageId === 'propose' && kartu.draft === true;

  return (
    // Tiga panel TERPISAH (permintaan pemilik 2026-10-30, meniru tiga kartu
    // Creator Space): TIDAK lagi resizable — tiap panel adalah kartu sendiri
    // dengan celah di antaranya, tanpa gagang seret. Lebarnya proporsi tetap
    // (kiri 17%, Discussion 25% saat dibuka, tengah mengisi sisanya); tiap
    // panel scroll sendiri. Panel Discussion hanya ada saat chatOpen.
    // Tanpa jarak atas (fany 2026-10-30): panel nempel langsung di bawah
    // header — `pt-0`, sisi + bawah tetap ada. Latar dialog TRANSPARAN
    // (fany 2026-10-30, revisi atas putih solid): papan di belakangnya
    // terlihat di celah antar panel; panel sendiri tetap putih solid.
    // Panel NAIK KE ATAS (fany 2026-10-30): baris header DIHAPUS — tombol
    // Discussion pindah ke panel tengah — jadi ketiga panel mulai di atas
    // dialog, sejajar satu sama lain, tanpa ruang kosong di atas panel
    // tengah. Panel kiri tetap di atas ("tetap naik"), sekarang tanpa -mt.
    // Panel TANPA BORDER (fany 2026-10-30, meniru Creator Space): ring
    // dihapus dari ketiga panel — pemisahnya celah antar panel + kontras
    // putih panel atas papan yang redup di belakangnya, bukan garis.
    <div className="flex min-h-0 flex-1 gap-3 px-3 pb-3 pt-0 sm:gap-4 sm:px-4 sm:pb-4 sm:pt-0">
      <section className="flex min-h-0 w-[23%] min-w-[290px] max-w-[410px] shrink-0 flex-col overflow-hidden rounded-xl bg-background p-4">
          <PanelProduk
            kartu={kartu}
            bisaEdit={bisaEdit}
            sumber={sumber}
            daftarVendor={daftarVendor}
            petaVendor={petaVendor}
            aksi={aksi}
          />
      </section>
      <section className="scroll-rapi flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto rounded-xl bg-background px-4 py-4 sm:px-6 sm:py-5">
          {/*
            Stepper PINDAH ke sini dari header (fany 2026-10-30): menempel di
            atas panel tengah (sticky) dan BISA DIKLIK — klik step menampilkan
            stage itu di panel ini. Step sesudah stage kartu dimatikan di
            TrailStage. Klik stage kartu sendiri kembali ke tampilan saat ini.
            `-top-4 sm:-top-5` (fany 2026-11-02, angka ngintip di atas strip):
            panel punya padding atas (py-4 / sm:py-5) dan sticky top-0 nempel
            di tepi kotak konten — jadi ada celah setinggi padding itu di atas
            strip yang dilewati konten pas di-scroll (angka ringkasan Receive
            kelihatan kepotong di CSC-BLS-05). Offset negatif menarik strip
            naik menutup celah sampai tepi atas panel; posisi stepper saat
            belum di-scroll tidak berubah.
          */}
          <div className="sticky -top-4 z-10 shrink-0 bg-background pb-4 sm:-top-5">
            <TrailStage
              stageId={stage?.id}
              tahapDilihat={idDilihat}
              sumber={sumber}
              diskusiBuka={chatOpen}
              onPilih={(id) =>
                setPilihanLihat(id === stageId ? null : { dari: stageId, ke: id })
              }
            />
          </div>
          <div
            className={cn(
              'shrink-0 space-y-6',
              // Melihat stage lama = baca saja: seluruh isi panel tengah tidak
              // menerima klik (aksi juga sudah dimatikan di `aksiLihat`).
              lihatLama && 'pointer-events-none'
            )}
            aria-disabled={lihatLama || undefined}
          >
      {persistNonaktif && (
        <p
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
        >
          {persistNonaktif}
        </p>
      )}
      <SeksiWarnaUkuran
        kartu={kartu}
        pcs={pcs}
        varian={varian}
        modeCutting={lihatCutting}
        cuttingPcs={cuttingPcs[kartu.id] ?? {}}
        terkunci={terkunci}
        bisaEditPlan={bisaEdit}
        kananJudul={
          // Tombol Discussion di kanan judul seksi pertama (fany
          // 2026-10-30) — hanya saat panel tertutup; saat terbuka tombolnya
          // hilang dan panel ditutup lewat X pojok kanan atas. `pointer-
          // events-auto`: tombol tetap bisa diklik saat melihat stage lama
          // (isi panel tengah pointer-events-none) — membuka diskusi bukan
          // aksi stage, dan tombol cepat di dalamnya sudah digerbang stage
          // kartu sendiri.
          !chatOpen && onToggleChat ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="pointer-events-auto shrink-0"
              aria-label="Buka diskusi kartu"
              onClick={onToggleChat}
            >
              <MessageSquare className="size-4" />
              Discussion
            </Button>
          ) : undefined
        }
        modeAktual={
          lihatReceive ||
          lihatInvoiceLogistic ||
          lihatInvoiceProduct ||
          lihatHpp ||
          lihatUpload ||
          lihatFinanceValidate
        }
        aksi={aksiLihat}
      />

      {/*
        Propose TIDAK punya seksi sendiri di kolom tengah: BOM tidak
        ditampilkan di Propose di papan mana pun (permintaan pemilik
        2026-10-26; BOM hanya hidup di Prepare, karena barang white label
        dibeli utuh dari vendor), dan tombol Draft/Simpan/Approve/Reject
        menempel di bawah panel tengah (FooterApproval di ujung kolom scroll,
        mt-auto) sejak 2026-10-27. Bagian vendor + plan di atas sudah cukup
        sebagai isi Propose.
      */}
      {lihatPrepare && (
        <SeksiPrepare
          kartu={kartu}
          ringkas={ringkas}
          kunciBaris={bahanTerkunci[kartu.id] ?? {}}
          tujuan={stageBerikutnya}
          // Kartu contoh/belum tersimpan: aksi dikosongkan supaya kotak
          // Kunci mati — centangnya tidak boleh menulis ke server.
          aksi={persistNonaktif ? undefined : aksiLihat}
        />
      )}
      {lihatCutting && (
        <SeksiCutting
          kartu={kartu}
          ringkas={ringkasCut}
          bukti={buktiCutting[kartu.id] ?? {}}
          terkunci={terkunci || persistNonaktif !== null}
          aksi={aksiLihat}
        />
      )}

      {/* Panel pengembalian TIDAK boleh ikut di dalam SeksiCutting, dan itu bukan
          sekadar kerapian. Kartu yang datanya terkunci ada di stage SESUDAH
          Cutting — Receive — karena mengunci justru yang memindahkannya ke
          sana. Ditaruh di dalam SeksiCutting, panel ini tidak akan pernah
          terlihat sama sekali: bagian itu hanya dirender pada stage 'cutting',
          sedangkan tepat ketika orang perlu membukanya, kartunya sudah tidak
          lagi di sana. Dan tidak ada jalan lain untuknya, karena
          `SeksiBelumAda` menutup stage yang belum punya alur.

          Karena itu ia dirender sendiri, dari approve — di stage manapun.

          Panel ini juga tetap muncul setelah pengembalian, meski datanya
          sudah bisa diedit lagi: justru di situlah jejaknya paling berguna,
          karena sekarang angka yang sedang disunting bisa dibandingkan
          langsung dengan angka yang tercatat. Kalau panelnya ikut hilang
          bersama kuncinya, jejaknya hanya muncul justru di saat tidak ada
          yang perlu membacanya. */}
      {(sudahDisetujui || (kembalikan[kartu.id]?.length ?? 0) > 0) && (
        <PanelKembalikan
          kartu={kartu}
          ringkas={ringkasCut}
          kembalikan={kembalikan[kartu.id] ?? []}
          aksi={aksiLihat}
        />
      )}

      {lihatReceive && (
        <SeksiReceive
          kartu={kartu}
          sumber={sumber}
          ringkas={ringkasTerima(kartu, kedatangan[kartu.id] ?? [])}
          kedatangan={kedatangan[kartu.id] ?? []}
          bukti={buktiReceive[kartu.id] ?? {}}
          tujuan={stageBerikutnya}
          tahap={kartu.tahapAkhir ?? {}}
          terkunci={persistNonaktif !== null}
          aksi={aksiReceive}
        />
      )}

      {lihatHpp &&
        renderHpp?.({
          kartu,
          sumber,
          bukti: buktiHpp[kartu.id] ?? {},
          buktiTahap: buktiTahapKartu,
          terkunci: sudahDisetujui || persistNonaktif !== null,
          tujuan: stageBerikutnya,
          aksi: aksiHpp,
          hppLive,
        })}

      {/* Tiga cabang tiket 5. Ditambahkan, bukan menggantikan cabang di atas —
          stage yang sudah punya alur tidak boleh berubah isinya karena ada
          stage baru yang menyusul. */}
      {lihatInvoiceLogistic && (
        <SeksiInvoiceLogistic
          kartu={kartu}
          bukti={buktiTahap[kartu.id] ?? {}}
          terkunci={tahapLewat('invoice-logistic') || persistNonaktif !== null}
          tujuan={stageBerikutnya}
          aksi={aksiTahap}
        />
      )}
      {lihatInvoiceProduct && (
        <SeksiInvoiceProduct
          kartu={kartu}
          sumber={sumber}
          bukti={buktiTahap[kartu.id] ?? {}}
          terkunci={tahapLewat('invoice-product') || persistNonaktif !== null}
          tujuan={stageBerikutnya}
          aksi={aksiTahap}
          onTutup={onTutup}
        />
      )}
      {lihatUpload && (
        <SeksiUpload
          kartu={kartu}
          bukti={buktiTahap[kartu.id] ?? {}}
          terkunci={tahapLewat('upload') || persistNonaktif !== null}
          tujuan={stageBerikutnya}
          aksi={aksiTahap}
        />
      )}
      {lihatFinanceValidate && (
        <SeksiFinanceValidate
          kartu={kartu}
          sumber={sumber}
          // SS mutasi disimpan di store tahap akhir (`buktiTahap`), sama
          // seperti bukti tiga tahap akhir — id jenisnya beda, jadi tidak
          // ada yang tertukar. `aksiTahap` menukar tambah/hapus bukti ke
          // store itu, bukan ke store Cutting.
          bukti={buktiTahap[kartu.id] ?? {}}
          terkunci={tahapLewat('finance-validate') || persistNonaktif !== null}
          aksi={aksiTahap}
          onTutup={onTutup}
        />
      )}

      {!lihatApprove &&
        !lihatPrepare &&
        !lihatCutting &&
        !lihatReceive &&
        !lihatInvoiceLogistic &&
        !lihatInvoiceProduct &&
        !lihatUpload &&
        !lihatFinanceValidate &&
        (!lihatHpp || !renderHpp) && <SeksiBelumAda />}
          </div>
          {bisaApprove && !lihatLama && (
            <div className="mt-auto shrink-0 pt-6">
              <FooterApproval kartu={kartu} tujuan={stageBerikutnya} aksi={aksi} onTutup={onTutup} />
            </div>
          )}
          {/*
            Footer Cutting: HANYA tombol Lanjut, menempel di bawah panel
            (mt-auto, seperti FooterApproval di Propose). Progresnya tetap
            di SeksiCutting. Saat terkunci, tombol DIHILANGKAN, bukan
            dimatikan — data sudah tercatat dan kartu sudah ada di stage
            berikutnya, jadi tombol yang masih ada hanya menjalankan
            perpindahan yang sama untuk kedua kalinya.
          */}
          {bisaCutting && !lihatLama && !terkunci && labelLanjutChat && (
            <div className="mt-auto shrink-0 pt-6">
              <div className="flex justify-end">
                <Button disabled={!ringkasCut.lengkap} onClick={() => aksi?.lanjutStage(kartu)}>
                  {labelLanjutChat}
                </Button>
              </div>
            </div>
          )}
          {/*
            Footer Lanjut: SATU tombol untuk semua stage selain Propose dan
            Cutting (fany 2026-11-10, "bikin di pojok kanan bawah jangan
            ngambang"): tombol menempel di bawah panel tengah (mt-auto,
            seperti FooterApproval di Propose dan footer Cutting di atas),
            bukan di ujung isi seksi — di seksi yang pendek (Invoice Product,
            Upload) tombolnya tidak lagi mengambang di tengah panel. Tombol
            cepat di Discussion memakai gerbang yang sama, jadi tidak ada dua
            aturan "boleh lanjut" yang bisa berbeda diam-diam. Di tampilan
            riwayat tombol DIHILANGKAN (fany 2026-11-04): `lihatLama`
            mematikan `aksiLihat`, dan footer ini ikut syarat yang sama.
          */}
          {!lihatLama &&
            labelLanjutChat &&
            !footerTerkunci &&
            (bisaPrepare ||
              bisaReceive ||
              (bisaHpp && renderHpp) ||
              bisaInvoiceLogistic ||
              bisaInvoiceProduct ||
              bisaUpload ||
              bisaFinanceValidate) && (
              <div className="mt-auto shrink-0 pt-6">
                <div className="flex justify-end">
                  <Button
                    disabled={!bolehLanjutChat}
                    title={alasanLanjutChat ?? undefined}
                    onClick={() => aksi?.lanjutStage(kartu)}
                  >
                    {labelLanjutChat}
                  </Button>
                </div>
              </div>
            )}
      </section>
      {chatOpen && (
        <section className="flex min-h-0 w-[25%] shrink-0 flex-col overflow-hidden rounded-xl bg-background px-4 py-4 duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] animate-in fade-in slide-in-from-right-2 sm:px-6 sm:py-5">
            <SeksiDiskusi
              kartu={kartu}
              aksi={aksi}
              namaPengirim={namaPengirim}
              bisaApprove={bisaApprove}
              bolehLanjut={bolehLanjutChat}
              alasanLanjut={alasanLanjutChat}
              // Tombol cepat Lanjut DIHILANGKAN saat melihat stage lama (fany
              // 2026-11-04): sama seperti tombol Lanjut di seksi tiap stage,
              // tampilan riwayat itu baca-saja.
              labelLanjut={lihatLama ? undefined : labelLanjutChat}
            />
      </section>
      )}
    </div>
  );
}

// `hpp-price` sengaja TIDAK dikecualikan dari `SeksiBelumAda` seperti tiga
// stage lain di atas. Bedanya: kalau `renderHpp` lupa dioper, seksi ini akan
// kosong total — dan popup kosong tidak pernah dilaporkan sebagai bug, karena
// yang terlihat cuma "kok tabelnya tidak ada?". `SeksiBelumAda` di sini
// menyatakan hal itu di layar: stage ini sudah punya alur, tapi pemanggilnya
// belum menyambungkannya.

// ===== Panel kiri: foto + detail produk + vendor =====
//
// Bar detail produk adalah OVERLAY di bawah foto (bukan bar terpisah di
// bawah foto): nama + chip SKU/brand/kategori menempel di atas foto dengan
// scrim gelap, sesuai permintaan pemilik 2026-10-26. Foto produk BELUM ADA
// di model kartu — yang tampil adalah gradasi netral sebagai foto dummy,
// supaya overlay-nya bisa dinilai dulu. Begitu ada field foto di
// `KartuPdff`, div gradasi inilah yang diganti <img>; dummy ini jelas-jelas
// bukan foto produk asli, jadi tidak ada foto karangan.
//
// Info yang hilang dari grid lama tidak dibuang: workcode naik ke judul
// dialog. Batch + design code TIDAK lagi ditulis di bawah chip (permintaan
// pemilik 2026-10-26). Yang berubah bentuk hanya Vendor (teks bebas →
// dropdown) dan kategorinya (teks → terisi otomatis dari vendor, atau
// dipilih sendiri kalau tidak dikenal).

function PanelProduk({
  kartu,
  bisaEdit,
  sumber,
  daftarVendor = [],
  petaVendor = {},
  aksi,
}: {
  kartu: KartuPdff;
  /** Kartu draft di Propose — hanya saat itu dropdown/input boleh diubah. */
  bisaEdit: boolean;
  sumber: SumberPapan;
  daftarVendor?: string[];
  petaVendor?: Record<string, string>;
  aksi?: AksiStage;
}) {
  const { detail } = kartu;
  /**
   * "SKU produk" — akar dari aturan `skuVarian` di `data-kanban.ts` (prefix
   * LVU + design code tanpa prefix CSC), tanpa warna/ukuran. Kartu tidak
   * punya field SKU level produk sendiri, jadi ini turunan dari design code
   * yang sama dengan yang dipakai variant SKU — bukan angka baru.
   */
  const skuProduk = detail.designCode ? `LVU-${detail.designCode.replace(/^CSC-/, '')}` : '';
  const opsiVendor = Array.from(new Set([...daftarVendor, kartu.namaVendor, 'Livou'].filter(Boolean)));
  const vendorDikenal = kartu.namaVendor in petaVendor;
  const opsiKategori =
    KATEGORI_VENDOR[sumber === 'whitelabel' ? 'white_label' : 'production'] ?? [];

  return (
    <aside className="flex h-full min-h-0 w-full flex-1 flex-col gap-3 [container-type:size]">
      <div className="relative mx-auto aspect-[9/16] w-[min(100cqw,calc((100cqh_-_120px)*9/16))] max-w-full shrink-0 overflow-hidden rounded-lg border bg-muted">
        {/* Foto dummy — lihat komentar panel di atas. */}
        <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-stone-300 via-stone-200 to-stone-400" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-3 pb-3 pt-12">
          <div className="text-base font-bold leading-tight text-white">{kartu.productName}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {skuProduk && (
              <span className="inline-flex items-center rounded-full border border-white/35 bg-white/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-medium text-white backdrop-blur-md">
                {skuProduk}
              </span>
            )}
            {kartu.brand && (
              <span className="inline-flex items-center rounded-full border border-white/35 bg-white/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-medium text-white backdrop-blur-md">
                {kartu.brand}
              </span>
            )}
            {kartu.workcode && (
              <span className="inline-flex max-w-full items-center break-all rounded-full border border-white/35 bg-white/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-medium text-white backdrop-blur-md">
                {kartu.workcode}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-x-2.5 gap-y-2.5">
        <div className="min-w-0 space-y-1">
          <div className="text-[11px] leading-none text-muted-foreground">Vendor</div>
          <Select
            value={kartu.namaVendor}
            onValueChange={(v) => {
              // Base UI bisa mengoper `null` (nilai dikosongkan) — tidak ada
              // item kosong di dropdown ini, jadi null diabaikan saja.
              if (v !== null) aksi?.ubahVendor?.(kartu, v, petaVendor[v] ?? '');
            }}
            disabled={!bisaEdit}
          >
            <SelectTrigger className="w-full" aria-label="Pilih vendor">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opsiVendor.map((v) => (
                <SelectItem key={v} value={v}>
                  {v}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-1">
          <div className="text-[11px] leading-none text-muted-foreground">Kategori Vendor</div>
          {vendorDikenal ? (
            <Input readOnly value={kartu.kategoriVendor} aria-label="Kategori vendor" />
          ) : (
            <Select
              value={kartu.kategoriVendor || undefined}
              onValueChange={(v) => {
                if (v !== null) aksi?.ubahVendor?.(kartu, kartu.namaVendor, v);
              }}
              disabled={!bisaEdit}
            >
              <SelectTrigger className="w-full" aria-label="Pilih kategori vendor">
                <SelectValue placeholder="Pilih kategori" />
              </SelectTrigger>
              <SelectContent>
                {opsiKategori.map((o) => (
                  <SelectItem key={o.value} value={o.label}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="min-w-0 space-y-1">
          <div className="text-[11px] leading-none text-muted-foreground">Tanggal</div>
          <Input readOnly value={kartu.dateRequest} aria-label="Tanggal" />
        </div>

        <div className="min-w-0 space-y-1">
          <div className="text-[11px] leading-none text-muted-foreground">Dibuat oleh</div>
          <Input readOnly value={detail.dibuatOleh} aria-label="Dibuat oleh" />
        </div>
      </div>
    </aside>
  );
}

// ===== Blok rencana warna & ukuran =====
//
// Dua mode, karena isi tabelnya memang berbeda maksudnya per stage:
//
//   * mode Cutting : kolom "Plan Qty" TETAP tampil sebagai acuan di sebelah
//                    kotak isi "Cutting Pcs" (permintaan pemilik 2026-10-27,
//                    membalik keputusan lama yang menyembunyikannya). Plan
//                    di sini hanya dibaca, tidak bisa diedit; yang diisi
//                    adalah hasil potongnya. Selisih rencana vs hasil tetap
//                    dinilai di stage berikutnya (Receive).
//   * mode plan    : kolom Plan Qty, seperti semula.
//
// Dan Share DIHAPUS untuk semua stage. Kolom itu menampilkan persentase porsi
// tiap varian terhadap total plan — angka turunan dari kolom Plan Qty itu
// sendiri. Setelah plan tidak tampil di Cutting, kolomnya tidak punya sumber
// angka lagi di sana.
//
// Lebar kolomnya dipatok, bukan dibiarkan meregang. Sebelumnya tabel ini
// `table-auto` selebar dialog: dengan tiga kolom tanpa lebar, "Variant SKU"
// berakhir di tengah dan "Plan Qty" terdorong ke ujung kanan, sehingga dua
// angka yang seharusnya dibaca berdampingan terpisah setengah layar.

function SeksiWarnaUkuran({
  kartu,
  pcs,
  varian,
  modeCutting = false,
  cuttingPcs = {},
  terkunci = false,
  bisaEditPlan = false,
  modeAktual = false,
  kananJudul,
  aksi,
}: {
  kartu: KartuPdff;
  pcs: number;
  varian: number;
  /** Stage Cutting: tampil Plan Qty (acuan, teks) + input Cutting Pcs. */
  modeCutting?: boolean;
  cuttingPcs?: Record<string, number>;
  /**
   * Stage Receive sampai Finance Validate: tabel bukan lagi rencana saja,
   * jadi judulnya "Color & Size" (bukan "Color & Size Plan") dan dua kolom
   * ditambahkan — Cut Qty dan Real Qty.
   *
   * Kedua kolom itu MENAMPILKAN Plan Qty, bukan angka tercatat (keputusan
   * pemilik 2026-10-27, membalik keputusan 2026-10-07 yang memakai Cutting
   * Qty asli + Real Qty dari barang datang): logikanya tidak boleh ada
   * selisih — selisih membuat kartu stuck di Receive sampai diputuskan
   * lewat Solution. Angka tercatatnya tetap hidup di tempatnya
   * masing-masing: Cutting Pcs di stage Cutting, Masuk Stok/Sisa di seksi
   * Penerimaan, dan gerbang Lanjut — tabel ini hanya cermin rencananya.
   */
  modeAktual?: boolean;
  /**
   * Data Cutting sudah disetujui, jadi pcs-nya tidak boleh diubah (Q11).
   *
   * Yang dinonaktifkan adalah INPUT-nya, bukan tombolnya. Kalau tombol yang
   * dinonaktifkan, fokus tetap ke input dan ketikan berikutnya masih masuk —
   * pola yang sama sudah dipakai untuk input unggah bukti di `KotakBukti`.
   */
  terkunci?: boolean;
  /**
   * Plan Qty boleh diedit (kartu draft di Propose). Di luar itu tampil teks
   * biasa — mengikuti pola terkunci yang sudah ada, bukan `disabled` yang
   * masih bisa difokuskan.
   */
  bisaEditPlan?: boolean;
  buktiCutting?: BuktiCutting;
  /**
   * Isi kanan judul seksi (fany 2026-10-30): tombol Discussion di kanan
   * judul "Color & Size Plan" — hanya saat panel Discussion tertutup; saat
   * terbuka tombolnya hilang dan panel ditutup lewat X pojok kanan atas.
   */
  kananJudul?: React.ReactNode;
  aksi?: AksiStage;
}) {
  const baris = barisVarian(kartu);
  const totalCutting = baris.reduce((s, b) => s + (cuttingPcs[b.kunci] ?? 0), 0);

  return (
    <section className="space-y-3">
      <JudulSeksi judul={modeCutting || modeAktual ? 'Color & Size' : 'Color & Size Plan'} kanan={kananJudul} />

      {/*
        Pembungkus KEMBALI selebar panel (revisi fany 2026-10-30 atas lebar
        rapat 2026-10-30): tabel selebar halaman seperti awal, bukan
        dibatasi jumlah lebar kolom — versi rapat menyisakan bolong besar
        di kanan panel.
      */}
      <div className="overflow-hidden rounded-lg border">
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="w-56 text-xs">Color</TableHead>
              <TableHead className="w-20 text-xs">Size</TableHead>
              <TableHead className="w-32 text-right text-xs">Sellable Stock</TableHead>
              {modeCutting && <TableHead className="w-32 text-right text-xs">Plan Qty</TableHead>}
              <TableHead className={`text-right text-xs ${modeCutting ? 'w-36' : 'w-32'}`}>
                {modeCutting ? 'Cutting Pcs' : 'Plan Qty'}
              </TableHead>
              {modeAktual && (
                <>
                  <TableHead className="w-28 text-right text-xs">Cut Qty</TableHead>
                  {/*
                    Real Qty WAJIB punya lebar (w-28) seperti kolom qty lain.
                    Dulu kolom terakhir tanpa lebar menelan seluruh sisa
                    lebar tabel (bug laporan pemilik 2026-10-27). Sejak
                    2026-10-30 lebar pembungkus ditulis eksplisit = jumlah
                    lebar kolom (lihat komentar di atas pembungkus): sisa
                    ruang panel tidak lagi dibagi ke kolom, kolom tetap
                    rapat, tabel menggeser sendiri kalau panel lebih sempit.
                  */}
                  <TableHead className="w-28 text-right text-xs">Real Qty</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {baris.map((b) => {
              const kunci = b.kunci;
              return (
                <TableRow key={kunci}>
                  <TableCell className="px-3 py-2">
                    <div>{b.warna}</div>
                    <div className="truncate text-xs tabular-nums text-muted-foreground">
                      {skuVarian(kartu, b.kode, b.ukuran)}
                    </div>
                  </TableCell>
                  <TableCell className="px-3 py-2 text-muted-foreground">{b.ukuran}</TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {b.stokBisaJual ?? '—'}
                  </TableCell>
                  {modeCutting && (
                    <TableCell className="px-3 py-2 text-right tabular-nums">{b.qty} pcs</TableCell>
                  )}
                  {modeCutting ? (
                    <TableCell className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        aria-label={`Cutting pcs ${b.warna} ${b.ukuran}`}
                        className="h-8 text-right tabular-nums"
                        value={cuttingPcs[kunci] ?? ''}
                        placeholder="—"
                        disabled={terkunci}
                        onChange={(e) => {
                          const mentah = e.target.value.trim();
                          // Kosong DIBEDAKAN dari 0, dan itu yang membuat gerbang
                          // bisa dihitung. Kotak yang dikosongkan berarti "belum diisi" —
                          // varian ini belum dipotong. Angka 0 berarti sudah diisi
                          // dan hasilnya memang nol, dan itu keputusan sah yang
                          // harus bisa dinyatakan. Kalau keduanya disamakan, satu
                          // saja varian yang memang tidak dipotong membuat
                          // gerbang tidak akan pernah terbuka.
                          if (mentah === '') {
                            aksi?.isiCutting(kartu, kunci, NaN);
                            return;
                          }
                          const n = Number(mentah);
                          aksi?.isiCutting(kartu, kunci, Number.isFinite(n) && n >= 0 ? n : NaN);
                        }}
                      />
                    </TableCell>
                  ) : bisaEditPlan ? (
                    <TableCell className="px-3 py-2">
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        inputMode="numeric"
                        aria-label={`Plan qty ${b.warna} ${b.ukuran}`}
                        className="h-8 text-right tabular-nums"
                        value={b.qty}
                        onChange={(e) => {
                          const mentah = e.target.value.trim();
                          // Kotak yang dikosongkan berarti 0, bukan "belum
                          // diisi": baris plan tidak bisa dihapus dari tabel
                          // ini, dan total plan harus tetap bisa dihitung.
                          // (Beda dengan Cutting Pcs, di mana kosong berarti
                          // varian belum dipotong dan gerbangnya membaca
                          // kekosongan itu.)
                          if (mentah === '') {
                            aksi?.ubahPlanQty?.(kartu, kunci, 0);
                            return;
                          }
                          const n = Number(mentah);
                          if (Number.isFinite(n) && n >= 0) aksi?.ubahPlanQty?.(kartu, kunci, n);
                        }}
                      />
                    </TableCell>
                  ) : (
                    <TableCell className="px-3 py-2 text-right tabular-nums">{b.qty} pcs</TableCell>
                  )}
                  {modeAktual && (
                    <>
                      <TableCell className="px-3 py-2 text-right tabular-nums">{b.qty} pcs</TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums">{b.qty} pcs</TableCell>
                    </>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-xs text-muted-foreground">{varian} variation rows</span>
        {modeCutting ? (
          <span className="font-semibold tabular-nums">Total cutting {totalCutting} PCS</span>
        ) : modeAktual ? (
          // Total REAL, bukan total plan (keputusan pemilik 2026-10-29,
          // meneruskan aturan 2026-10-06/07: sesudah Receive, total dihitung
          // dari Real Qty). Angkanya sama dengan `pcs` karena kolom Real Qty
          // saat ini menampilkan Plan Qty (pembalikan 2026-10-27) — kalau
          // pembalikan itu suatu saat dibatalkan, total ini harus menjumlah
          // kolom Real Qty yang sebenarnya, bukan `pcs`.
          <span className="font-semibold tabular-nums">Total real {pcs} PCS</span>
        ) : (
          <span className="font-semibold tabular-nums">Total plan {pcs} PCS</span>
        )}
      </div>
    </section>
  );
}

// ===== Stage Propose =====
//
// Tidak ada komponen seksi Propose: BOM tidak ditampilkan di Propose (hanya
// di Prepare), dan Draft/Simpan hidup di FooterApproval. Rasional lengkapnya
// ada di komentar tempat seksi ini dulu dipanggil, di IsiPopup.

// ===== Footer Propose (bawah panel tengah) =====
//
// Tombol Approve/Reject menempel di bawah panel tengah: kolom scroll memakai
// flex-col dan footer ini `mt-auto`, jadi saat isi Propose pendek tombolnya
// duduk di bawah panel (bukan mengambang di bawah tabel); saat isi panjang
// ia mengikuti isi seperti tombol Lanjut stage lain. Tanpa garis pemisah
// (permintaan pemilik 2026-10-27: border-nya jelek). Konfirmasi
// "Setujui ...?" tampil di tempat yang sama — klik Approve → konfirmasi
// di sini → Ya, Approve.
//
// Selama kartu masih draft, posisi Approve DIGANTIKAN tombol Draft/Simpan
// (permintaan pemilik 2026-10-27): Approve baru muncul setelah kartu
// disimpan. Draft = tetap draft dan dialog ditutup (kembali ke papan, kartu
// tetap bisa diedit nanti). Simpan = kunci kartu dan TETAP di dialog,
// supaya Approve langsung bisa ditekan tanpa buka ulang.
//
// Reject di samping Approve (permintaan pemilik 2026-10-27, di footer dan
// di quick button diskusi "biar samaan"): Reject merah di kiri, Approve
// hijau di kanan. Reject mengembalikan kartu menjadi draft supaya bisa
// diperbaiki, dengan breaker penanda di diskusi — cerminan `kembalikanCutting`
// di PapanFulfillment. Konfirmasinya dua arah (mode 'approve'/'tolak')
// supaya teks kotaknya tidak tertukar.

function FooterApproval({
  kartu,
  tujuan,
  aksi,
  onTutup,
}: {
  kartu: KartuPdff;
  /** Stage setelah Propose di papan ini — di White Label bukan Prepare. */
  tujuan?: StagePapan;
  aksi?: AksiStage;
  /** Menutup dialog — dipakai tombol Draft di footer kartu draft. */
  onTutup?: () => void;
}) {
  // Konfirmasi dua arah: 'approve' atau 'tolak'. Polanya sama — klik aksi →
  // konfirmasi di footer → Ya. Tanpa mode, kotak tolak akan menanyakan teks
  // approve (atau sebaliknya).
  const [konfirmasi, setKonfirmasi] = useState<'approve' | 'tolak' | null>(null);
  // Tujuan approve mengikuti kolom berikutnya di papan ini. Menulis "Prepare"
  // tetap akan salah di papan White Label, yang langsung menuju Invoice
  // Logistic — dan teks popup adalah satu-satunya tempat pemilik melihat ke
  // mana kartunya akan pindah sebelum menekan tombolnya.
  const namaTujuan = tujuan?.label ?? 'stage berikutnya';

  // Baris aksi menempel di bawah panel (pembungkusnya `mt-auto` di kolom
  // scroll) — tanpa garis pemisah (permintaan pemilik 2026-10-27:
  // border-nya jelek). Lihat catatan di pemanggilnya di `IsiPopup`.
  return (
    <div>
      {konfirmasi ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {konfirmasi === 'approve' ? (
            <p className="text-xs">
              Setujui <span className="font-semibold">{kartu.productName}</span>? Produk dan
              variannya didaftarkan otomatis, lalu kartunya pindah ke {namaTujuan}.
            </p>
          ) : (
            <p className="text-xs">
              Tolak <span className="font-semibold">{kartu.productName}</span>? Kartunya
              kembali menjadi draft supaya bisa diperbaiki.
            </p>
          )}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setKonfirmasi(null)}>
              Batal
            </Button>
            {konfirmasi === 'approve' ? (
              <Button
                size="sm"
                className="bg-green-600 text-white hover:bg-green-700"
                onClick={() => aksi?.approve(kartu)}
              >
                Ya, Approve
              </Button>
            ) : (
              <Button size="sm" variant="destructive" onClick={() => aksi?.tolak?.(kartu)}>
                Ya, Reject
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <span />
          {/*
            Kartu draft: Draft/Simpan menggantikan posisi Approve. Tanpa
            handler simpanDraft, fallback-nya Approve yang terkunci seperti
            sebelumnya — supaya tidak ada dialog tanpa tombol sama sekali.
          */}
          {kartu.draft === true && aksi?.simpanDraft ? (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  aksi.simpanDraft?.(kartu, true);
                  onTutup?.();
                }}
              >
                Draft
              </Button>
              <Button type="button" onClick={() => aksi.simpanDraft?.(kartu, false)}>
                Simpan
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              {/*
                Reject di KIRI, Approve di KANAN (keputusan 2026-10-27):
                mengikuti pola kotak konfirmasi di atas (Batal kiri, aksi
                kanan), dan aksi utama (Approve) paling kanan + paling
                tegas. Reject merah (varian destructive), Approve hijau —
                tema belum punya token success, jadi hijaunya memakai
                green-600 seperti badge "Ready" di kartu papan.
                Tanpa handler tolak, hanya Approve yang tampil.
              */}
              {aksi?.tolak && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={kartu.draft === true}
                  onClick={() => setKonfirmasi('tolak')}
                >
                  Reject
                </Button>
              )}
              <Button
                type="button"
                className="bg-green-600 text-white hover:bg-green-700"
                disabled={kartu.draft === true}
                onClick={() => setKonfirmasi('approve')}
              >
                Approve
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ===== Panel diskusi per kartu =====
//
// Menempel di kartu (field `diskusi` di `KartuPdff`), jadi chat satu kartu
// tidak pernah tercampur dengan kartu lain. Breaker pindah stage bukan
// diketik orang — ia ditambahkan handler pindah stage di `PapanFulfillment`
// sebagai entri tipe 'breaker'. Pesan yang dikirim dari sini memakai jam
// sekarang; tanggalnya dikelompokkan jadi pemisah tanggal gaya WhatsApp.

/**
 * Teks yang DICARI untuk satu entri diskusi — dipakai hasilCari supaya
 * yang terhitung sama dengan yang tampil + disorot. Pesan biasa = teksnya
 * apa adanya; breaker = nama pemindah + judul kejadian + tanggal/jam
 * (bagian-bagian yang tampil di kartu breaker).
 */

function SeksiDiskusi({
  kartu,
  aksi,
  namaPengirim,
  bisaApprove,
  bolehLanjut,
  alasanLanjut,
  labelLanjut,
}: {
  kartu: KartuPdff;
  aksi?: AksiStage;
  /** Nama akun yang login — penanda "pesan saya" + nama pengirim baru. */
  namaPengirim?: string;
  /** Hanya di Propose tombol Approve/Reject cepat tampil (aturan tombol utama). */
  bisaApprove?: boolean;
  /** Gerbang tombol Lanjut cepat di stage lain — sama dengan gerbang sectionnya. */
  bolehLanjut?: boolean;
  /** Alasan gerbang tertutup (HPP live/payment), tampil sebagai title tombol. */
  alasanLanjut?: string | null;
  /** Label tombol Lanjut cepat; tidak ada = tidak ada stage berikutnya. */
  labelLanjut?: string;
}) {
  const [teks, setTeks] = useState('');
  // Cari pesan (permintaan pemilik 2026-10-27): ikon Search di header
  // membuka baris cari; Enter/panah melompat antar hasil, Escape menutup.
  const [cariTerbuka, setCariTerbuka] = useState(false);
  const [kataCari, setKataCari] = useState('');
  const [indeksHasil, setIndeksHasil] = useState(0);
  const refPesan = useRef(new Map<string, HTMLDivElement>());
  const daftar: PesanDiskusi[] = kartu.diskusi ?? [];
  const kirim = () => {
    const isi = teks.trim();
    if (!isi) return;
    aksi?.kirimDiskusi?.(kartu, isi);
    setTeks('');
  };

  // Nama saya: dari akun, atau 'Kamu' bila belum dimuat. Pesan lama yang
  // terlanjur memakai 'Kamu' tetap dihitung sebagai pesan sendiri.
  const namaSaya = namaPengirim ?? 'Kamu';
  const milikSaya = (pengirim?: string) => pengirim === namaSaya || pengirim === 'Kamu';
  // Pembuat kartu = penanda "Creator" di nama pengirim.
  const pembuat = kartu.detail.dibuatOleh;

  // Pemisah tanggal: tampil saat tanggal pesan BERBEDA dari pesan
  // sebelumnya (breaker tidak ikut menghitung — teksnya sudah memuat
  // tanggalnya sendiri). Ditulis tanpa variabel yang ditugasi ulang di
  // dalam map: pesan sebelumnya dicari dari daftar, bukan dari state
  // yang berjalan — supaya tidak ada penugasan ulang saat render.
  const baris = daftar.map((m, i) => {
    if (m.tipe === 'breaker') {
      return { kunci: m.id, pisah: null as string | null, lanjutan: false, pesan: m };
    }
    const sebelum = daftar
      .slice(0, i)
      .reverse()
      .find((x) => x.tipe === 'pesan');
    const pisah = sebelum?.tanggal !== m.tanggal ? m.tanggal : null;
    // Lanjutan (gaya WhatsApp, fany 2026-11-02): pesan berurutan dari
    // pengirim yang sama di hari yang sama — avatar + nama hanya di
    // bubble pertama, jam masuk ke ujung bubble, jaraknya rapat. Breaker
    // atau ganti tanggal memutus rangkaian (avatar muncul lagi).
    const itemSebelum = daftar[i - 1];
    const lanjutan =
      itemSebelum?.tipe === 'pesan' &&
      itemSebelum.pengirim === m.pengirim &&
      itemSebelum.tanggal === m.tanggal;
    return { kunci: m.id, pisah, lanjutan, pesan: m };
  });

  // Hasil cari: breaker ikut dihitung, dicocokkan dengan teksCari-nya
  // (nama pemindah + judul + tanggal/jam) — supaya yang terhitung sama
  // dengan yang tampil + disorot di kartu. Indeks dijepit supaya pesan
  // baru yang masuk saat mencari tidak membuat indeks keluar.
  const kata = kataCari.trim().toLowerCase();
  const hasilCari =
    kata === '' ? [] : baris.filter(({ pesan }) => teksCari(pesan).toLowerCase().includes(kata));
  const indeksAktif = hasilCari.length === 0 ? 0 : Math.min(indeksHasil, hasilCari.length - 1);
  const hasilAktif = hasilCari[indeksAktif] ?? null;

  const lompatHasil = (arah: 1 | -1) => {
    if (hasilCari.length === 0) return;
    const berikutnya = (indeksAktif + arah + hasilCari.length) % hasilCari.length;
    setIndeksHasil(berikutnya);
    const target = hasilCari[berikutnya];
    if (target) {
      refPesan.current.get(target.kunci)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const cariPesan = (nilai: string) => {
    setKataCari(nilai);
    setIndeksHasil(0);
    const k = nilai.trim().toLowerCase();
    if (k === '') return;
    const pertama = baris.find(({ pesan }) => teksCari(pesan).toLowerCase().includes(k));
    if (pertama) {
      refPesan.current.get(pertama.kunci)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const tutupCari = () => {
    setKataCari('');
    setCariTerbuka(false);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col space-y-3 p-3">
      {/*
        Kotak isi TANPA BORDER (fany 2026-10-30, bagian dari popup tanpa
        border): garis di sekeliling isi diskusi dihapus — isinya langsung
        di atas panel putih, seperti panel diskusi di Creator Space.
      */}
      {/*
        pr-10: X melayang di pojok kanan atas dialog menimpa baris ini —
        ikon cari digeser ke kiri supaya tidak ketutup X.
      */}
      <div className="flex items-center justify-between gap-2 pr-10">
        <h3 className="text-sm font-semibold">Discussion</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0"
          aria-label="Cari di diskusi"
          aria-expanded={cariTerbuka}
          onClick={() => {
            if (cariTerbuka) tutupCari();
            else setCariTerbuka(true);
          }}
        >
          <Search className="size-4" />
        </Button>
      </div>

      {cariTerbuka && (
        <div className="flex items-center gap-1.5">
          <Input
            value={kataCari}
            onChange={(e) => cariPesan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                lompatHasil(e.shiftKey ? -1 : 1);
              }
              if (e.key === 'Escape') {
                e.stopPropagation();
                tutupCari();
              }
            }}
            placeholder="Cari pesan..."
            aria-label="Cari pesan di diskusi"
            autoFocus
            className="h-8"
          />
          <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground" aria-live="polite">
            {kata === '' ? '' : `${hasilCari.length === 0 ? 0 : indeksAktif + 1}/${hasilCari.length}`}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            disabled={hasilCari.length === 0}
            onClick={() => lompatHasil(-1)}
            aria-label="Hasil sebelumnya"
          >
            <ChevronUp className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            disabled={hasilCari.length === 0}
            onClick={() => lompatHasil(1)}
            aria-label="Hasil berikutnya"
          >
            <ChevronDown className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={tutupCari}
            aria-label="Tutup pencarian"
          >
            <X className="size-4" />
          </Button>
        </div>
      )}

      {/*
        Daftar pesan mengisi sisa tinggi panel + scroll SENDIRI (permintaan
        fany 2026-10-30): tombol cepat + kolom ketik di bawahnya jadi nempel
        di dasar panel — tidak lagi ngambang saat chat pendek, tidak lagi
        makin turun saat chat bertambah.
      */}
      <div className="scroll-rapi min-h-0 flex-1 overflow-y-auto">
        {baris.map(({ kunci, pisah, lanjutan, pesan }) => (
          <div
            key={kunci}
            ref={(el) => {
              if (el) refPesan.current.set(kunci, el);
              else refPesan.current.delete(kunci);
            }}
            className={cn(
              'space-y-3 first:mt-0',
              // Jarak antar bubble PERSIS WhatsApp (fany 2026-11-02):
              // rangkaian yang sama rapat (2px), ganti pengirim / breaker /
              // chip tanggal 12px. Chip tanggal ke bubble di bawahnya juga
              // 12px (space-y-3).
              lanjutan ? 'mt-0.5' : 'mt-3'
            )}
          >
            {pisah && (
              <div className="flex justify-center">
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {pisah}
                </span>
              </div>
            )}
            {pesan.tipe === 'breaker' ? (
              // Kartu aksi BERWARNA ala Creator Space (fany 2026-10-30,
              // menggantikan chip abu 2026-10-30): breaker tampil seperti
              // pesan chat — nama + avatar pemindah di atas, kartu
              // ber-border warna menurut jenis kejadian di bawahnya
              // (judul + jam). Warnanya yang membedakan kartu aksi dari
              // chat biasa; rata mengikuti pengirimnya (sendiri = kanan),
              // seperti pesan. Tanpa pengirim, kartu tampil tanpa baris nama.
              <div
                className={`flex flex-col gap-1 ${
                  milikSaya(pesan.pengirim) ? 'items-end' : 'items-start'
                }`}
              >
                {pesan.pengirim && (
                  <span
                    className={`flex items-center gap-1.5 text-[11px] font-medium ${
                      warnaPengirim(pesan.pengirim).teks
                    } ${milikSaya(pesan.pengirim) ? 'flex-row-reverse' : ''}`}
                  >
                    <span
                      className={`flex size-9 items-center justify-center rounded-full text-[11px] font-semibold text-white ${warnaPengirim(pesan.pengirim).bg}`}
                    >
                      {inisialNama(pesan.pengirim)}
                    </span>
                    {pesan.pengirim}
                    {pesan.pengirim === pembuat && (
                      <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Creator
                      </span>
                    )}
                  </span>
                )}
                <div className={`w-full rounded-xl px-3 py-2 ${warnaBreaker(pesan.teks)}`}>
                  <div className="text-sm font-semibold">
                    {sorotTeks(stageBreaker(pesan.teks), kata, false)}
                  </div>
                  <div className="text-sm">
                    {sorotTeks(pesan.teks.split(' • ')[0], kata, hasilAktif?.kunci === kunci)}
                  </div>
                  {pesan.tanggal && pesan.waktu && (
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      {sorotTeks(`${pesan.tanggal} · ${pesan.waktu}`, kata, false)}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div
                className={`flex flex-col gap-1 ${
                  milikSaya(pesan.pengirim) ? 'items-end' : 'items-start'
                }`}
              >
                {/*
                  AVATAR + NAMA gaya WhatsApp (fany 2026-11-02): avatar bulat
                  inisial + nama hanya di BUBBLE PERTAMA tiap rangkaian pesan
                  berurutan dari pengirim yang sama — bubble lanjutan
                  (lanjutan) tidak punya nama/avatar, tapi tetap diberi
                  pengisi selebar avatar supaya tepi bubble-nya sejajar.
                  Pesan sendiri TANPA tulisan 'Kamu'. Nama digeser ml-11
                  supaya sejajar dengan bubble, bukan dengan avatar (avatar
                  36px + gap 8px = 44px). Jam TIDAK lagi di bawah bubble —
                  masuk ke ujung bubble (float kanan, ala WhatsApp).
                */}
                {!lanjutan && pesan.pengirim && !milikSaya(pesan.pengirim) && (
                  <span className={`ml-11 text-[11px] font-medium ${warnaPengirim(pesan.pengirim).teks}`}>
                    {pesan.pengirim}
                    {pesan.pengirim === pembuat && (
                      <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Creator
                      </span>
                    )}
                  </span>
                )}
                {/*
                  SEMUA bubble abu-abu (keputusan pemilik 2026-10-29): bubble
                  hitam pesan sendiri warnanya sama persis dengan tombol cepat
                  Lanjut yang hitam, jadi keduanya sulit dibedakan. Dengan
                  semua bubble bg-muted, tombol hitam jadi satu-satunya elemen
                  hitam di panel dan langsung kebaca sebagai tombol. Pesan
                  sendiri tetap dikenali dari rata kanan + avatar di kanan —
                  bukan dari warna, dan tanpa tulisan nama.
                */}
                <div className="flex items-center gap-2">
                  {pesan.pengirim && !milikSaya(pesan.pengirim) &&
                    (lanjutan ? (
                      <span className="size-9 shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ${warnaPengirim(pesan.pengirim).bg}`}
                      >
                        {inisialNama(pesan.pengirim)}
                      </span>
                    ))}
                  {/*
                    Bubble pesan sendiri HIJAU ala WhatsApp (fany
                    2026-11-02): #dcf8c6 (terang) / #005c4b (gelap) — pesan
                    orang lain tetap abu-abu. Tombol Lanjut hitam tetap
                    satu-satunya elemen hitam, jadi alasan bubble abu-abu
                    semua (2026-10-29) tidak dilanggar.
                  */}
                  <span
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-snug ${
                      milikSaya(pesan.pengirim)
                        ? 'rounded-br-sm bg-[#dcf8c6] dark:bg-[#005c4b]'
                        : 'rounded-bl-sm bg-muted'
                    }`}
                  >
                    {sorotTeks(pesan.teks, kata, hasilAktif?.kunci === kunci)}
                    {/*
                      Jam di UJUNG bubble (fany 2026-11-02, ala WhatsApp):
                      float kanan + mt-2 supaya sejajar dasar baris terakhir
                      — pesan pendek jamnya sebaris dengan teks, pesan
                      panjang jamnya di pojok kanan bawah bubble.
                    */}
                    <span className="float-right mt-2 ml-2 text-[10px] leading-none text-muted-foreground/60">
                      {pesan.waktu}
                    </span>
                  </span>
                  {pesan.pengirim && milikSaya(pesan.pengirim) &&
                    (lanjutan ? (
                      <span className="size-9 shrink-0" aria-hidden="true" />
                    ) : (
                      <span
                        className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white ${warnaPengirim(pesan.pengirim).bg}`}
                      >
                        {inisialNama(pesan.pengirim)}
                      </span>
                    ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/*
        Tombol cepat di diskusi (permintaan pemilik 2026-10-26, dipindah
        2026-10-26 ke atas tombol kirim; Reject ditambah 2026-10-27 "biar
        samaan" dengan footer; diperluas 2026-10-27 ke semua stage):
        langsung jalan TANPA konfirmasi — itu yang membuatnya "cepat".
        Di Propose, Approve/Reject seperti footer, terkunci selama draft.
        Di stage lain, satu tombol Lanjut yang gerbangnya SAMA dengan tombol
        Lanjut di section stage itu (dihitung pemanggil dari helper yang
        sama), terkunci selama draft juga. Reject tidak ada di luar Propose:
        tidak ada aksi tolak umum — `tolak` mengembalikan usulan jadi draft.
        Menekan tombol apa pun menutup dialog, sama seperti tombol utama
        (aksi yang sama). Susunan dan warnanya sama dengan footer: Reject
        merah di kiri, Approve hijau di kanan. Tombol Lanjut di stage lain
        HITAM (varian default) — yang berwarna hanya di Propose (permintaan
        pemilik 2026-10-27).
      */}
      {bisaApprove && aksi?.approve ? (
        <div className="flex justify-end gap-2">
          {aksi?.tolak && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={kartu.draft === true}
              onClick={() => aksi.tolak?.(kartu)}
            >
              Reject
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            className="bg-green-600 text-white hover:bg-green-700"
            disabled={kartu.draft === true}
            onClick={() => aksi.approve?.(kartu)}
          >
            Approve
          </Button>
        </div>
      ) : labelLanjut && aksi ? (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            disabled={!bolehLanjut || kartu.draft === true}
            title={alasanLanjut ?? undefined}
            onClick={() => aksi.lanjutStage(kartu)}
          >
            {labelLanjut}
          </Button>
        </div>
      ) : null}

      {aksi?.kirimDiskusi && (
        <div className="flex gap-2">
          <Input
            value={teks}
            onChange={(e) => setTeks(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') kirim();
            }}
            placeholder="Tulis pesan…"
            aria-label="Tulis pesan diskusi"
          />
          <Button
            type="button"
            size="icon"
            onClick={kirim}
            disabled={teks.trim() === ''}
            aria-label="Kirim pesan"
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        </div>
      )}
    </section>
  );
}

// ===== Stage Prepare =====

function SeksiPrepare({
  kartu,
  ringkas,
  kunciBaris = {},
  aksi,
}: {
  kartu: KartuPdff;
  ringkas: RingkasanBahan;
  /** Baris bahan yang sudah dikunci (centang) — peta kunci baris -> `true`. */
  kunciBaris?: Record<string, boolean>;
  /** Stage berikutnya di papan ini — di papan White Label bukan Cutting. */
  tujuan?: StagePapan;
  aksi?: AksiStage;
}) {
  // Baris bahan untuk dot progres di bawah, dari sumber yang sama dengan
  // tabel — supaya dot ke-n selalu berarti baris ke-n.
  const barisBahan = bahanKartu(kartu);

  return (
    <section className="space-y-3">
      <JudulSeksi judul="Material Requirements (BOM)" />

      <TabelBahan kartu={kartu} kunciBaris={kunciBaris} aksi={aksi} />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
        <div className="min-w-[240px] flex-1 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Material readiness</span>
            <span className="tabular-nums text-muted-foreground">
              {ringkas.siap}/{ringkas.total}
            </span>
          </div>
          {/*
            Progres strip (permintaan pemilik 2026-10-27, contoh visualnya
            dot + "3/6", lalu revisi: strip, bukan dot): satu segmen per
            baris bahan, melebar mengisi kotak — supaya kebaca sebagai
            progress bar sampai ke tulisan "siap/total" di kanan atas, bukan
            garis putus-putus. Sejak 2026-11-10 segmennya mengikuti KUNCI,
            bukan angka stok: hijau kalau barisnya sudah dikunci, merah kalau
            stoknya kurang (Run Out — tidak bisa dikunci), abu-abu kalau
            stoknya cukup tapi belum dikunci. Hitungan "siap/total" di atas
            juga hitungan kunci — lihat `ringkasBahan()`.
          */}
          <div className="flex items-center gap-1" aria-label={`${ringkas.siap} dari ${ringkas.total} baris bahan terkunci`}>
            {barisBahan.map((b) => (
              <span
                key={b.kunci}
                className={cn(
                  'h-2.5 flex-1 rounded-full',
                  kunciBaris[b.kunci] === true
                    ? 'bg-green-500'
                    : b.status === 'kurang'
                      ? 'bg-red-500'
                      : 'bg-zinc-300 dark:bg-zinc-600'
                )}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ===== Stage Cutting =====
//
// Daftar pekerjaan Cutting: pcs hasil potong per varian (lewat tabel di atas)
// plus dua bukti unggah. Keduanya WAJIB, dan gerbangnya sama bentuknya dengan
// Prepare: tombol lanjut mati sampai syaratnya terpenuhi.
//
// Keputusan owner 25 September 2026: kedua bukti wajib. Yang dituangkan di sini
// adalah bentuk presentation-nya, belum penyimpanan — berkasnya dibaca browser
// dan ditampilkan sebagai object URL, tidak dikirim ke server. Alasannya sudah
// ada di catatan grilling 24 Sep: mengunggah ke server tanpa tabel pemilik
// menghasilkan berkas yatim, yang sudah punya tiketnya sendiri.

function SeksiCutting({
  kartu,
  ringkas,
  bukti,
  terkunci,
  aksi,
}: {
  kartu: KartuPdff;
  ringkas: RingkasanCutting;
  bukti: Record<string, BerkasBukti[]>;
  /** Data sudah disetujui: input dan bukti terkunci, tombol Lanjut hilang. */
  terkunci: boolean;
  aksi?: AksiStage;
}) {
  const persenBukti = ringkas.totalBukti > 0 ? Math.round((ringkas.bukti / ringkas.totalBukti) * 100) : 0;
  const persenVarian = ringkas.total > 0 ? Math.round((ringkas.terisi / ringkas.total) * 100) : 0;

  return (
    <section className="space-y-3">
      <JudulSeksi judul="Bukti Cutting" />

      <div className="grid gap-3 sm:grid-cols-2">
        {JENIS_BUKTI_CUTTING.map((j) => (
          <KotakBukti
            key={j.id}
            jenis={j.id}
            judul={j.judul}
            terima={j.terima}
            sudahAda={(bukti[j.id] ?? []).length > 0}
            berkas={bukti[j.id] ?? []}
            terkunci={terkunci}
            aksi={aksi}
            kartu={kartu}
          />
        ))}
      </div>

      {/*
        Progres ini TETAP di seksi ini, menempel pada bukti yang diukurnya
        (permintaan pemilik 2026-10-27: yang pindah ke bawah panel hanya
        tombol Lanjut-nya, bukan kotaknya). Tombolnya dirender IsiPopup
        sebagai footer bawah panel (mt-auto, seperti FooterApproval di
        Propose), supaya selalu di tepi bawah saat isi pendek dan mengikuti
        isi saat isi panjang.
      */}
      <div className="rounded-lg border p-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Pcs cutting per varian</span>
              <span className="tabular-nums text-muted-foreground">
                {ringkas.terisi}/{ringkas.total} terisi
              </span>
            </div>
            <Progress value={persenVarian} className="h-2" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Bukti terkumpul</span>
              <span className="tabular-nums text-muted-foreground">
                {ringkas.bukti}/{ringkas.totalBukti} jenis
              </span>
            </div>
            <Progress value={persenBukti} className="h-2" />
          </div>
        </div>
      </div>
    </section>
  );
}

// ===== Tiga tahap akhir: Invoice Logistic, Invoice Product, Upload =====
//
// Ketiganya TIDAK punya perhitungan. Yang diisi orang cuma tanggal, satu
// pilihan, satu angka, dan berkas — jadi bentuk ketiganya sama, dan yang
// berbeda cuma daftar buktinya.
//
// DUA KOREKSI OWNER YANG DITEGASKAN DI SINI, karena keduanya pernah salah
// dibaca dan salah baca itu tidak memunculkan error apa pun:
//
//   1. `jumlahUploadPos` = ANGKA (berapa PCS yang sudah masuk POS). Ia bukan
//      hitungan berkas, dan berbeda dari `proofUploadEcommerce` (screenshot
//      sudah tayang di marketplace) dan `uploadPos` (screenshot sudah masuk
//      POS). Tiga field ini tidak boleh saling menggantikan.
//
//   2. `flowTransaction` menentukan BUKTI MANA yang muncul — dua jalur, field
//      berbeda. Keduanya tidak pernah dirender bersamaan: dua kotak sekaligus
//      membuat orang mengunggah ke tempat yang salah tanpa ada yang menahan,
//      dan Finance Validate tidak akan bisa tahu mana yang seharusnya ada.
//
// GERBANGNYA SAMA BENTUKNYA dengan Prepare dan Cutting: tombol lanjut mati
// sampai isian wajibnya lengkap, dan alasannya ditulis di layar. Untuk
// `jumlahUploadPos`, yang dituntut adalah TERISI — bukan lebih dari nol. Angka
// 0 adalah pernyataan yang sah ("belum ada yang masuk POS"), dan justru itu
// yang dilaporkan sebagai temuan di Finance Validate; kalau 0 ikut menahan
// kartu di sini, temuan itu tidak akan pernah bisa muncul.

/**
 * Satu kolom isian di tahap akhir.
 *
 * Saat `terkunci`, isiannya TIDAK dirender sama sekali dan diganti teks biasa —
 * bukan `disabled`. Aturan owner untuk tiga tahap ini "terkunci total, tidak
 * ada pengecualian": tidak ada tombol pembuka seperti "Kembalikan ke Cutting"
 * di Q11. Kotak yang masih ada tapi mati tetap terlihat seperti sesuatu yang
 * bisa dinyalakan lagi, dan di layar presentasi itu janji yang tidak ada.
 */
function KolomTahap({
  label,
  terkunci,
  teks,
  children,
}: {
  label: string;
  terkunci: boolean;
  /** Nilai yang ditampilkan saat terkunci — sudah berbentuk label, bukan kode. */
  teks: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      {terkunci ? (
        <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">{teks || '—'}</div>
      ) : (
        children
      )}
    </div>
  );
}

/** Daftar isian yang masih kurang, untuk ditulis di baris status. */
function kurangTahap(
  jenis: readonly { id: string; judul: string }[],
  bukti: Record<string, BerkasBukti[]>,
  wajib: { nama: string; terisi: boolean }[]
): string[] {
  return [
    ...wajib.filter((w) => !w.terisi).map((w) => w.nama),
    ...jenis.filter((j) => (bukti[j.id]?.length ?? 0) === 0).map((j) => j.judul),
  ];
}

function SeksiInvoiceLogistic({
  kartu,
  bukti,
  terkunci,
  aksi,
}: {
  kartu: KartuPdff;
  bukti: Record<string, BerkasBukti[]>;
  terkunci: boolean;
  tujuan?: StagePapan;
  aksi?: AksiStage;
}) {
  const tahap = kartu.tahapAkhir ?? {};
  const kode = tahap.kodeShipmentLivou ?? '';
  const tanggal = tahap.dateInvoiceLogistic ?? '';
  const total = tahap.totalPaymentLogistic;

  return (
    <section className="space-y-3">
      <JudulSeksi judul="Invoice Logistic" />

      <div className="grid gap-3 sm:grid-cols-3">
        <KolomTahap label="Kode Shipment Livou" terkunci={terkunci} teks={kode}>
          <Input
            aria-label="Kode shipment Livou"
            placeholder="SH-CN-2609-002"
            value={kode}
            onChange={(e) => aksi?.ubahTahap(kartu, 'kodeShipmentLivou', e.target.value)}
          />
        </KolomTahap>

        <KolomTahap label="Tanggal Invoice Logistic" terkunci={terkunci} teks={tanggal}>
          <Input
            type="date"
            aria-label="Tanggal invoice logistic"
            value={tanggal}
            onChange={(e) =>
              aksi?.ubahTahap(kartu, 'dateInvoiceLogistic', e.target.value || undefined)
            }
          />
        </KolomTahap>

        {/*
          Total Payment buat logistic (fany 2026-11-10) — sederet dengan Kode
          Shipment + Tanggal, pola yang sama dengan Total Payment di Invoice
          Product: kosong dibedakan dari 0, dan wajib buat Lanjut.
        */}
        <KolomTahap label="Total Payment (Rp)" terkunci={terkunci} teks={total !== undefined ? rupiah(total) : ''}>
          <Input
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            aria-label="Total payment logistic"
            placeholder="—"
            value={total !== undefined ? String(total) : ''}
            onChange={(e) => {
              const mentah = e.target.value.trim();
              if (mentah === '') {
                aksi?.ubahTahap(kartu, 'totalPaymentLogistic', undefined);
                return;
              }
              const n = Number(mentah);
              if (Number.isFinite(n) && n >= 0) aksi?.ubahTahap(kartu, 'totalPaymentLogistic', n);
            }}
          />
        </KolomTahap>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {JENIS_BUKTI_INVOICE_LOGISTIC.map((j) => (
          <KotakBukti
            key={j.id}
            jenis={j.id}
            judul={j.judul}
            terima={j.terima}
            sudahAda={(bukti[j.id]?.length ?? 0) > 0}
            berkas={bukti[j.id] ?? []}
            terkunci={terkunci}
            aksi={aksi}
            kartu={kartu}
          />
        ))}
      </div>
    </section>
  );
}

function SeksiInvoiceProduct({
  kartu,
  sumber,
  bukti,
  terkunci,
  aksi,
  onTutup,
}: {
  kartu: KartuPdff;
  sumber: SumberPapan;
  bukti: Record<string, BerkasBukti[]>;
  terkunci: boolean;
  tujuan?: StagePapan;
  aksi?: AksiStage;
  onTutup?: () => void;
}) {
  const { approvals, tambahApproval } = useApprovalStore();
  const [modalApprovalBuka, setModalApprovalBuka] = useState(false);

  const tahap = kartu.tahapAkhir ?? {};
  const tanggal = tahap.dateInvoiceProduct ?? '';
  const flow = tahap.flowTransaction ?? '';
  const solusi = tahap.solution ?? '';
  const total = tahap.totalPaymentProduct;
  const tanggalPayment = tahap.datePaymentProduct ?? '';
  const approvalTerkait = cariApprovalUntukKartu(approvals, kartu.id, kartu.workcode);
  const berkasInvoice = bukti['invoice_product']?.[0];
  // Solution + Log Solution cuma muncul kalau ada masalah (fany 2026-11-10):
  // toggle dicentang, atau sudah pernah diisi. Kalau tidak ada masalah,
  // dropdown "Belum dipilih" yang selalu tampil cuma jadi noise di layar.
  const adaMasalah =
    tahap.adaMasalahInvoiceProduct === true ||
    solusi !== '' ||
    (tahap.logSolution ?? '').trim() !== '';

  // Daftar bukti mengikuti jalur yang dipilih. Tanpa jalur, bukti ketiganya
  // belum diketahui — jadi yang dituntut baru invoice-nya saja, bukan bukti
  // yang mungkin bukan milik kartu ini.
  const jenis = jenisBuktiTahap('invoice-product', flow);

  const metaApproval = approvalTerkait ? stageMetaApproval(approvalTerkait.stage) : null;
  const progressApproval = approvalTerkait ? progressStageApproval(approvalTerkait.stage) : 0;

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <JudulSeksi judul="Invoice Product" />
        <div className="pointer-events-auto flex items-center gap-2">
          {approvalTerkait ? (
            <Link
              to="/modul/approval-transactions"
              onClick={onTutup}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
              Lihat di Approval Kanban
            </Link>
          ) : null}
          {!terkunci && (
            <Button
              type="button"
              size="sm"
              className="rounded-full px-3.5"
              onClick={() => setModalApprovalBuka(true)}
            >
              <ClipboardCheck className="mr-1.5 size-3.5" />
              Create Approval
            </Button>
          )}
        </div>
      </div>

      {/* Ringkasan status Approval Pembayaran (tersinkron ke Approval Transactions Kanban) */}
      {approvalTerkait && metaApproval ? (
        <div className="pointer-events-auto space-y-2 rounded-xl border bg-muted/20 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={cn('size-2 rounded-full', metaApproval.warna)} />
              <span className="text-xs font-semibold text-foreground">
                Approval Pembayaran · {approvalTerkait.tervalidasi ? 'Tervalidasi Finance' : metaApproval.label}
              </span>
            </div>
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">
              {progressApproval}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-foreground transition-all"
              style={{ width: `${progressApproval}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {approvalTerkait.vendor} · {rupiah(approvalTerkait.amount)} · {approvalTerkait.paymentType}
            </span>
            <Link
              to="/modul/approval-transactions"
              onClick={onTutup}
              className="font-medium text-primary hover:underline"
            >
              Lacak di Approval Transactions →
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed bg-muted/15 px-3.5 py-2.5 text-xs text-muted-foreground">
          <span>
            Buat request approval pembayaran agar progres validasi Finance dapat dipantau di Approval Transactions Kanban.
          </span>
        </div>
      )}

      {/* Dialog Create Approval (template Finance: New transaction request) */}
      <Dialog open={modalApprovalBuka} onOpenChange={setModalApprovalBuka}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogTitle className="sr-only">New transaction request</DialogTitle>
          <DialogDescription className="sr-only">
            Form pengajuan approval transaksi pembayaran untuk {kartu.productName}
          </DialogDescription>
          <FormApprovalBaru
            nilaiAwal={prefillApprovalDariKartu(
              kartu,
              sumber,
              berkasInvoice?.nama ?? null,
              berkasInvoice?.url ?? null
            )}
            onBatal={() => setModalApprovalBuka(false)}
            onSimpan={(data) => {
              tambahApproval(data);
              setModalApprovalBuka(false);
            }}
          />
        </DialogContent>
      </Dialog>

      <div className="grid gap-3 sm:grid-cols-2">
        <KolomTahap label="Tanggal Invoice Product" terkunci={terkunci} teks={tanggal}>
          <Input
            type="date"
            aria-label="Tanggal invoice product"
            value={tanggal}
            onChange={(e) =>
              aksi?.ubahTahap(kartu, 'dateInvoiceProduct', e.target.value || undefined)
            }
          />
        </KolomTahap>

        <KolomTahap label="Flow Transaksi" terkunci={terkunci} teks={labelDari(FLOW_TRANSAKSI, flow)}>
          <Select
            value={flow || NONE_TAHAP}
            onValueChange={(v) =>
              aksi?.ubahTahap(kartu, 'flowTransaction', v === NONE_TAHAP ? undefined : String(v))
            }
          >
            <SelectTrigger aria-label="Flow transaksi" className="w-full">
              {/* Fungsi child: tanpa ini base-ui menampilkan nilai mentahnya
                  (`livou_transfer` dengan garis bawah), dan itu bukan yang
                  ditulis di kolomnya. Pola sama dengan pemilih jenis bahan. */}
              <SelectValue>
                {(v: string) => (v === NONE_TAHAP ? 'Belum dipilih' : labelDari(FLOW_TRANSAKSI, v))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE_TAHAP}>Belum dipilih</SelectItem>
              {FLOW_TRANSAKSI.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </KolomTahap>

        <KolomTahap label="Total Payment (Rp)" terkunci={terkunci} teks={total !== undefined ? rupiah(total) : ''}>
          <Input
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            aria-label="Total payment"
            placeholder="—"
            value={total !== undefined ? String(total) : ''}
            onChange={(e) => {
              const mentah = e.target.value.trim();
              // Kosong DIBEDAKAN dari 0, sama seperti input Jumlah Upload POS:
              // kotak yang dikosongkan berarti "belum diisi", angka 0 berarti
              // sudah diisi dan totalnya memang nol.
              if (mentah === '') {
                aksi?.ubahTahap(kartu, 'totalPaymentProduct', undefined);
                return;
              }
              const n = Number(mentah);
              if (Number.isFinite(n) && n >= 0) aksi?.ubahTahap(kartu, 'totalPaymentProduct', n);
            }}
          />
        </KolomTahap>

        <KolomTahap label="Tanggal Payment" terkunci={terkunci} teks={tanggalPayment}>
          <Input
            type="date"
            aria-label="Tanggal payment"
            value={tanggalPayment}
            onChange={(e) =>
              aksi?.ubahTahap(kartu, 'datePaymentProduct', e.target.value || undefined)
            }
          />
        </KolomTahap>
      </div>

      {/* Toggle "Ada masalah" (fany 2026-11-10): Solution + Log Solution cuma
          muncul kalau ada masalah yang perlu diputuskan. `undefined` berarti
          toggle dimatikan — kuncinya dihapus, bukan diisi `false`. Toggle-nya
          cuma tampil di stage sekarang (`aksi` ada): di tampilan riwayat
          `aksi` sudah undefined, jadi yang tampil di sana hanya Solution +
          Log yang sudah tercatat — lewat `adaMasalah` di bawah. */}
      {aksi && (
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox
            checked={tahap.adaMasalahInvoiceProduct === true}
            disabled={terkunci}
            onCheckedChange={(v) =>
              aksi?.ubahTahap(kartu, 'adaMasalahInvoiceProduct', v === true ? true : undefined)
            }
          />
          Ada masalah dengan invoice ini
        </label>
      )}

      {adaMasalah && (
        <div className="grid gap-3 sm:grid-cols-2">
          <KolomTahap label="Solution" terkunci={terkunci} teks={labelDari(SOLUSI, solusi)}>
            <Select
              value={solusi || NONE_TAHAP}
              onValueChange={(v) =>
                aksi?.ubahTahap(kartu, 'solution', v === NONE_TAHAP ? undefined : String(v))
              }
            >
              <SelectTrigger aria-label="Solution" className="w-full">
                <SelectValue>
                  {(v: string) => (v === NONE_TAHAP ? 'Belum dipilih' : labelDari(SOLUSI, v))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_TAHAP}>Belum dipilih</SelectItem>
                {SOLUSI.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </KolomTahap>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">Log Solution</div>
            <Textarea
              aria-label="Log solution"
              rows={2}
              placeholder="Mis. total invoice selisih, dibayar menyusul minggu depan."
              value={tahap.logSolution ?? ''}
              onChange={(e) =>
                aksi?.ubahTahap(kartu, 'logSolution', e.target.value || undefined)
              }
            />
          </div>
        </div>
      )}

      {/* Bukti yang dirender mengikuti `jenis` di atas — SATU daftar, bukan dua
          blok yang masing-masing menyembunyikan diri. Kalau bloknya ditulis dua
          kali lalu salah satunya disembunyikan, tidak ada yang menjamin daftar
          yang dihitung untuk gerbang sama dengan yang terlihat di layar. */}
      <div className="grid gap-3 sm:grid-cols-2">
        {jenis.map((j) => (
          <KotakBukti
            key={j.id}
            jenis={j.id}
            judul={j.judul}
            terima={j.terima}
            sudahAda={(bukti[j.id]?.length ?? 0) > 0}
            berkas={bukti[j.id] ?? []}
            terkunci={terkunci}
            aksi={aksi}
            kartu={kartu}
          />
        ))}
      </div>
    </section>
  );
}

function SeksiUpload({
  kartu,
  bukti,
  terkunci,
  aksi,
}: {
  kartu: KartuPdff;
  bukti: Record<string, BerkasBukti[]>;
  terkunci: boolean;
  tujuan?: StagePapan;
  aksi?: AksiStage;
}) {
  const tahap = kartu.tahapAkhir ?? {};
  const jumlah = tahap.jumlahUploadPos;
  const terisi = jumlah !== undefined;
  const voucherId = tahap.voucherIdImportPos;

  return (
    <section className="space-y-3">
      <JudulSeksi judul="Upload" />

      <div className="grid gap-3 sm:grid-cols-2">
        {/*
          Voucher ID dari import POS (fany 2026-11-10) — di kiri Jumlah Upload
          POS. Referensi saja, bukan syarat lanjut: gerbang Upload tetap jumlah
          pcs + dua bukti, jadi field ini tidak masuk `kurangTahap`.
        */}
        <KolomTahap label="Voucher ID import POS" terkunci={terkunci} teks={voucherId ?? ''}>
          <Input
            aria-label="Voucher ID import POS"
            placeholder="—"
            value={voucherId ?? ''}
            onChange={(e) =>
              aksi?.ubahTahap(kartu, 'voucherIdImportPos', e.target.value || undefined)
            }
          />
        </KolomTahap>
        <KolomTahap
          label="Jumlah Upload POS (pcs)"
          terkunci={terkunci}
          teks={terisi ? `${jumlah} pcs` : ''}
        >
          <div className="space-y-1">
            <Input
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              aria-label="Jumlah upload POS"
              placeholder="—"
              value={terisi ? String(jumlah) : ''}
              onChange={(e) => {
                const mentah = e.target.value.trim();
                // Kosong DIBEDAKAN dari 0, sama seperti input pcs Cutting:
                // kotak yang dikosongkan berarti "belum diisi", angka 0 berarti
                // sudah diisi dan hasilnya memang nol.
                if (mentah === '') {
                  aksi?.ubahTahap(kartu, 'jumlahUploadPos', undefined);
                  return;
                }
                const n = Number(mentah);
                if (Number.isFinite(n) && n >= 0) aksi?.ubahTahap(kartu, 'jumlahUploadPos', n);
              }}
            />
          </div>
        </KolomTahap>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {JENIS_BUKTI_UPLOAD.map((j) => (
          <KotakBukti
            key={j.id}
            judul={j.judul}
            jenis={j.id}
            terima={j.terima}
            sudahAda={(bukti[j.id]?.length ?? 0) > 0}
            berkas={bukti[j.id] ?? []}
            terkunci={terkunci}
            aksi={aksi}
            kartu={kartu}
          />
        ))}
      </div>
    </section>
  );
}

/**
 * Stage penutup: upload screenshot mutasi rekening — dan hanya itu.
 *
 * Dulu stage ini menampilkan daftar temuan dari seluruh tahap sebelumnya
 * (fany 2026-11-10: dihapus): logikanya, kartu tidak bisa sampai ke sini
 * tanpa menyelesaikan stage sebelumnya, karena tiap stage punya gerbangnya
 * sendiri — jadi tidak ada yang perlu diperiksa lagi di sini. Yang tersisa
 * adalah bukti mutasi rekening, dan bukti itulah yang menahan kartu sampai
 * diunggah (tombol Selesaikan validasi di bawah panel).
 */
// ===== Stage Finance Validate =====
//
// Validasi mutasi lawan invoice — jadi detail invoice-nya harus bisa dibuka
// dari sini, tanpa balik ke stage invoice dulu (fany 2026-11-10).
//
// Baris invoice di ATAS kotak mutasi: kotak mutasi adalah kerjaan stage ini,
// baris invoice adalah acuannya. Production cuma satu baris (Invoice
// Product); White Label dua baris (Invoice Logistic + Invoice Product),
// sama seperti tabel HPP-nya. Total payment tampil sekilas di barisnya,
// supaya mutasi bisa dibandingkan tanpa membuka detail dulu.
//
// Diklik, barisnya geser jadi tampilan detail (pola Ganti Layar yang sama
// seperti detail receipt dan detail payment HPP — 280ms, transform saja).
// Kotak mutasi TIDAK ikut geser: ia yang sedang divalidasi, jadi harus tetap
// kelihatan saat detail invoice dibuka. Detailnya baca saja — ngeditnya tetap
// di stage invoice-nya.
function SeksiFinanceValidate({
  kartu,
  sumber,
  bukti,
  terkunci,
  aksi,
  onTutup,
}: {
  kartu: KartuPdff;
  /** Papan tempat kartu ini dibuka — penentu baris invoice yang tampil. */
  sumber: SumberPapan;
  /** Bukti tahap akhir kartu ini — store `buktiTahap`, tempat SS mutasi disimpan. */
  bukti: Record<string, BerkasBukti[]>;
  /** Data stage ini sudah terkunci: bukti tidak bisa ditambah/dihapus. */
  terkunci?: boolean;
  aksi?: AksiStage;
  onTutup?: () => void;
}) {
  const { approvals } = useApprovalStore();
  const approvalTerkait = cariApprovalUntukKartu(approvals, kartu.id, kartu.workcode);
  const metaApproval = approvalTerkait ? stageMetaApproval(approvalTerkait.stage) : null;
  const progressApproval = approvalTerkait ? progressStageApproval(approvalTerkait.stage) : 0;

  // Detail invoice yang sedang dibuka: `null` = daftar baris invoice.
  const [detail, setDetail] = useState<JenisDetailPayment | null>(null);

  const tahap = kartu.tahapAkhir ?? {};
  const entri: { jenis: JenisDetailPayment; label: string; total: number | undefined }[] =
    sumber === 'whitelabel'
      ? [
          { jenis: 'logistic', label: 'Invoice Logistic', total: tahap.totalPaymentLogistic },
          { jenis: 'product', label: 'Invoice Product', total: tahap.totalPaymentProduct },
        ]
      : [{ jenis: 'product', label: 'Invoice Product', total: tahap.totalPaymentProduct }];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <JudulSeksi judul="Finance Validate" />
        <Link
          to="/modul/approval-transactions"
          onClick={onTutup}
          className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <ExternalLink className="size-3.5" />
          Buka Approval Transactions
        </Link>
      </div>

      {/* Status otomatis dari Approval Transactions Kanban (Production & White Label) */}
      {approvalTerkait && metaApproval ? (
        <div
          className={cn(
            'pointer-events-auto space-y-3 rounded-xl border p-4',
            approvalTerkait.tervalidasi
              ? 'border-emerald-200 bg-emerald-50/60'
              : 'border-amber-200 bg-amber-50/40'
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              {approvalTerkait.tervalidasi ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              ) : (
                <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', metaApproval.warna)} />
              )}
              <div>
                <p className="text-sm font-semibold text-foreground">
                  {approvalTerkait.tervalidasi
                    ? 'Otomatis Tervalidasi dari Approval Transactions'
                    : `Menunggu Validasi Finance (${metaApproval.label})`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {approvalTerkait.tervalidasi
                    ? `Divalidasi oleh ${approvalTerkait.validatedBy ?? 'Finance Livou'} pada ${approvalTerkait.validatedAt ?? approvalTerkait.tanggal}.`
                    : 'Validasi dilakukan di papan Approval Transactions pada tahap Data Verification & Validation.'}
                </p>
              </div>
            </div>
            <span className="rounded-full border bg-background px-2.5 py-0.5 text-xs font-semibold tabular-nums">
              {progressApproval}%
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-background/80">
            <div
              className={cn(
                'h-full rounded-full transition-all',
                approvalTerkait.tervalidasi ? 'bg-emerald-600' : 'bg-foreground'
              )}
              style={{ width: `${progressApproval}%` }}
            />
          </div>

          <div className="grid gap-2 rounded-lg border bg-background/90 p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="text-muted-foreground">Vendor &amp; Kategori</span>
              <div className="font-medium text-foreground">
                {approvalTerkait.vendor} · {approvalTerkait.mainCategory}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Nominal &amp; Metode</span>
              <div className="font-semibold tabular-nums text-foreground">
                {rupiah(approvalTerkait.amount)} · {approvalTerkait.paymentType}
              </div>
            </div>
            <div>
              <span className="text-muted-foreground">Dokumen Terverifikasi</span>
              <div className="truncate font-medium text-foreground">
                {approvalTerkait.mutasiName || approvalTerkait.invoiceName || 'Belum dilampirkan'}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed bg-muted/20 p-3.5 text-xs text-muted-foreground">
          <span>
            Belum ada kartu approval pembayaran terhubung. Buat approval di step Invoice Product atau buka Approval Transactions Kanban.
          </span>
          <Link
            to="/modul/approval-transactions"
            onClick={onTutup}
            className="font-medium text-primary hover:underline"
          >
            Approval Transactions →
          </Link>
        </div>
      )}

      {/* Daftar baris invoice ⇄ detail invoice yang dipilih. */}
      <div className="overflow-hidden">
        <div
          className="flex w-[200%] transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: detail ? 'translateX(-50%)' : 'translateX(0)' }}
        >
          {/* Layar 1: baris invoice. */}
          <div className="w-1/2 shrink-0 pr-px">
            <div className="overflow-hidden rounded-lg border">
              {entri.map((e) => (
                <div
                  key={e.jenis}
                  tabIndex={0}
                  onClick={() => setDetail(e.jenis)}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      setDetail(e.jenis);
                    }
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 border-b px-3 py-2 text-sm last:border-b-0 hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="font-medium">{e.label}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span className="tabular-nums">
                      {e.total !== undefined ? rupiah(e.total) : '—'}
                    </span>
                    <ChevronRight className="size-4" />
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Layar 2: detail invoice yang dipilih. */}
          <div className="w-1/2 shrink-0 pl-px">
            {detail && (
              <DetailPayment
                kartu={kartu}
                bukti={bukti}
                jenis={detail}
                judul={detail === 'product' ? 'Invoice Product' : 'Invoice Logistic'}
                kembaliLabel="Kembali ke Finance Validate"
                kembali={() => setDetail(null)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Fallback unggah SS mutasi manual hanya bila belum tervalidasi otomatis dari Approval Kanban */}
      {!approvalTerkait?.tervalidasi && (
        <div className="grid gap-3 sm:grid-cols-2">
          {JENIS_BUKTI_FINANCE_VALIDATE.map((j) => (
            <KotakBukti
              key={j.id}
              jenis={j.id}
              judul={j.judul}
              terima={j.terima}
              sudahAda={(bukti[j.id]?.length ?? 0) > 0}
              berkas={bukti[j.id] ?? []}
              terkunci={terkunci ?? false}
              aksi={aksi}
              kartu={kartu}
            />
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Panel data terkunci: ringkasan angka, riwayat pengembalian, dan tombol
 * "Kembalikan ke Cutting" (Q11).
 *
 * Hanya dirender saat `terkunci` — kalau tidak, panel ini akan menawarkan
 * tombol untuk membuka data yang belum pernah ditutup, dan jejaknya jadi
 * catatan pengembalian untuk sesuatu yang tidak dikembalikan.
 *
 * Alasan WAJIB diisi sebelum tombol konfirmasi hidup. Jejak yang dicatat
 * setiap kali data dibuka kembali adalah waktu, alasan, dan total pcs saat itu;
 * tanpa alasan, jejaknya cuma berbunyi "ada perubahan" tanpa menjelaskan
 * kenapa, dan itu tidak menolong siapa pun yang membacanya.
 */
function PanelKembalikan({
  kartu,
  ringkas,
  kembalikan,
  aksi,
}: {
  kartu: KartuPdff;
  ringkas: RingkasanCutting;
  kembalikan: CatatanKembalikan[];
  aksi?: AksiStage;
}) {
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [alasan, setAlasan] = useState('');
  const alasanCukup = alasan.trim().length > 0;
  // Ditutup di akhir, dan alasannya ikut dibuang — membuka panel lagi
  // tidak boleh mewarisi alasan yang sudah pernah dikonfirmasi di panel
  // sebelumnya.
  const tutup = () => {
    setKonfirmasi(false);
    setAlasan('');
  };

  return (
    <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50/50 p-3 dark:border-emerald-800 dark:bg-emerald-950/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium">Data Cutting terkunci</p>
          <p className="text-xs text-muted-foreground">
            {ringkas.terisi}/{ringkas.total} varian terisi · total {ringkas.totalPcs} pcs ·{' '}
            {ringkas.bukti}/{ringkas.totalBukti} bukti
          </p>
        </div>
        {!konfirmasi && (
          <Button variant="outline" size="sm" onClick={() => setKonfirmasi(true)}>
            Kembalikan ke Cutting
          </Button>
        )}
      </div>

      {kembalikan.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium">Riwayat dikembalikan</p>
          <ul className="space-y-1.5">
            {[...kembalikan].reverse().map((k, i) => (
              <li
                // Waktu + posisi: `i` berasal dari `reverse()`, jadi urutannya
                // sudah terbalik. Dua entri dengan waktu sama tetap punya key beda.
                key={`${k.waktu}-${i}`}
                className="space-y-0.5 rounded bg-background px-2 py-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="tabular-nums text-muted-foreground">{formatWaktu(k.waktu)}</span>
                  <span className="tabular-nums">{k.totalPcs} pcs saat itu</span>
                </div>
                <p className="text-muted-foreground">{k.alasan}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {konfirmasi && (
        <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/40">
          <p className="text-xs text-amber-900 dark:text-amber-100">
            Kartu akan kembali ke stage Cutting dan pcs-nya bisa diubah lagi. Angka saat ini
            ({ringkas.totalPcs} pcs) dan alasan ini ikut dicatat.
          </p>
          <Input
            aria-label="Alasan mengembalikan ke Cutting"
            placeholder="Alasan pengembalian"
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={tutup}>
              Batal
            </Button>
            <Button
              size="sm"
              disabled={!alasanCukup}
              onClick={() => {
                aksi?.kembalikanCutting(kartu, alasan.trim());
                tutup();
              }}
            >
              Ya, Kembalikan
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Waktu ISO jadi yang enak dibaca, dalam zona waktu lokal.
 *
 * `toLocaleString` tanpa opsi kedua memakai zona waktu mesin, jadi angka yang
 * sama bisa tampil berbeda di laptop dan laptop berikutnya — dan catatan ini
 * justru dipakai untuk membandingkan "kapan angka ini berubah".
 */
function formatWaktu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Popup lihat gambar di dalam aplikasi (fany 2026-11-04, "ga bsa pop up
 * aja kah? daripada ke halaman baru"): isinya sengaja cuma gambar —
 * mengikuti `PopupBuktiPasar`. Animasi dialog 300ms ease-out
 * scale-from-0.97, sama seperti dialog lain (ketentuan). PDF tidak lewat
 * sini: PDF dibuka di tab baru karena bukan gambar.
 *
 * Diekspor supaya thumbnail PO (PopupPo) memakai pola yang sama persis,
 * bukan salinan kedua yang bisa berbeda animasi/ukurannya.
 */
export function DialogGambar({
  gambar,
  keterangan,
  onTutup,
}: {
  gambar: { nama: string; url: string } | null;
  keterangan: string;
  onTutup: () => void;
}) {
  return (
    <Dialog
      open={gambar !== null}
      onOpenChange={(buka) => {
        if (!buka) onTutup();
      }}
    >
      <DialogContent
        className="duration-300 ease-out sm:max-w-2xl"
        style={{ '--tw-enter-scale': '0.97' } as CSSProperties}
      >
        <DialogTitle>{gambar?.nama ?? keterangan}</DialogTitle>
        <DialogDescription>{keterangan}</DialogDescription>
        {gambar && (
          <img
            src={gambar.url}
            alt={gambar.nama}
            className="max-h-[70vh] w-full rounded-md border object-contain"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Satu baris berkas bukti. Thumbnail GAMBAR membuka popup in-app;
 * PDF/berkas lain membuka tab baru. Kegagalan memuat gambar dicatat per
 * URL+tipe, jadi mengganti berkas (URL/tipe berubah) otomatis mencoba
 * lagi — state gagal berkas lama tidak menempel ke berkas baru.
 */
function BarisBerkasBukti({
  berkas: b,
  terkunci,
  onHapus,
}: {
  berkas: BerkasBukti;
  terkunci: boolean;
  onHapus: () => void;
}) {
  const [gambarDibuka, setGambarDibuka] = useState(false);
  const [gagalUntuk, setGagalUntuk] = useState<string | null>(null);
  const kunciGambar = `${b.tipe}|${b.url}`;
  const adalahGambar = b.tipe.startsWith('image/') && gagalUntuk !== kunciGambar;
  return (
    <li className="space-y-1 rounded bg-background px-2 py-1.5 text-xs">
      <div className="flex items-center gap-2">
        {adalahGambar ? (
          // Pratinjau, bukan sekadar nama berkas: untuk "foto SS register"
          // isi fotonya justru satu-satunya yang perlu diperiksa sebelum
          // kartu boleh lanjut. Klik thumbnail = popup gambar in-app,
          // bukan tab baru.
          <button
            type="button"
            aria-label={`Lihat ${b.nama}`}
            title={`Lihat ${b.nama}`}
            onClick={() => setGambarDibuka(true)}
            className="shrink-0 cursor-pointer"
          >
            <img
              src={b.url}
              alt={b.nama}
              className="size-10 rounded border object-cover"
              onError={() => setGagalUntuk(kunciGambar)}
            />
          </button>
        ) : (
          <FileText className="size-4 shrink-0 text-muted-foreground" />
        )}
        <span className="min-w-0 flex-1 truncate">{b.nama}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {(b.ukuran / 1024).toFixed(0)} KB
        </span>
        {/* PDF (dan berkas bukan gambar) tidak bisa dirender di sini, jadi
            dibuka di tab baru. Dirender sebagai <a>, bukan <button> dengan
            onClick: ini memang tautan. Gambar tidak memakai tombol ini —
            jalannya lewat thumbnail + popup di atas. */}
        {!adalahGambar && (
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0"
            aria-label={`Buka ${b.nama}`}
            render={<a href={b.url} target="_blank" rel="noopener noreferrer" />}
          >
            <ExternalLink />
          </Button>
        )}
        {!terkunci && (
          <Button
            variant="ghost"
            size="icon"
            className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
            aria-label={`Hapus ${b.nama}`}
            onClick={onHapus}
          >
            <X />
          </Button>
        )}
      </div>
      <DialogGambar
        gambar={gambarDibuka ? { nama: b.nama, url: b.url } : null}
        keterangan="Bukti"
        onTutup={() => setGambarDibuka(false)}
      />
    </li>
  );
}

export function KotakBukti({
  jenis,
  judul,
  terima,
  sudahAda,
  berkas,
  aksi,
  kartu,
  terkunci = false,
}: {
  jenis: string;
  judul: string;
  terima: string;
  sudahAda: boolean;
  berkas: BerkasBukti[];
  /**
   * Hanya dua handler yang dipakai komponen ini.
   *
   * Bukan `AksiStage` penuh, karena pemanggil stage HPP memang harus menyimpan
   * buktinya di store yang BERBEDA dari `buktiCutting` — lihat `AksiBuktiHpp`
   * di `SeksiHppPrice.tsx`. Kalau prop ini menuntut `AksiStage`, pemanggil itu
   * dipaksa mengoper objek yang menunjuk store Cutting, dan bukti kalkulasi
   * berakhir tersimpan di sana. Persempit ke yang benar-benar dibaca membuat
   * pemanggil kedua tidak perlu berbohong soal store mana yang dia pakai.
   */
  aksi?: {
    tambahBukti: (kartu: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => Promise<void> | void;
    hapusBukti: (kartu: KartuPdff, jenis: string, nama: string) => Promise<void> | void;
  };
  kartu: KartuPdff;
  /** Bukti sudah disetujui: tidak bisa ditambah, tidak bisa dihapus. */
  terkunci?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [mengunggah, setMengunggah] = useState(false);

  return (
    <div
      className={`space-y-2 rounded-lg border p-3 ${
        sudahAda ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20' : ''
      }`}
    >
      <div className="flex items-start gap-2">
        {sudahAda ? (
          <FileText className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        ) : (
          <Paperclip className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        )}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{judul}</div>
        </div>
      </div>

      {berkas.length > 0 && (
        <ul className="space-y-1.5">
          {berkas.map((b) => (
            <BarisBerkasBukti
              key={b.id ?? b.nama}
              berkas={b}
              terkunci={terkunci}
              onHapus={() => void aksi?.hapusBukti(kartu, jenis, String(b.id ?? b.nama))}
            />
          ))}
        </ul>
      )}

      {/* Input file disembunyikan, tombol yang mengetik label-nya. Pola yang
          sama dipakai di halaman Pembelian Material, dan alasannya sama:
          `disabled` harus dipasang pada INPUT-nya, bukan pada Button — kalau
          Button yang dinonaktifkan, klik tetap diteruskan ke input dan
          berkas kedua lolos masuk tanpa terlihat. */}
      {!terkunci && (
        <Button
          variant={sudahAda ? 'outline' : 'secondary'}
          size="sm"
          className="w-full"
          disabled={mengunggah}
          onClick={() => input.current?.click()}
        >
          {mengunggah ? 'Mengunggah…' : sudahAda ? 'Tambah berkas lain' : 'Unggah'}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept={terima}
        className="hidden"
        aria-label={`Unggah ${judul}`}
        disabled={terkunci || mengunggah}
        onChange={(e) => {
          const dipilih = Array.from(e.target.files ?? []);
          // Dikosongkan setelah dipakai supaya berkas yang sama bisa dipilih
          // ulang — tanpa ini, memilih berkas yang sama dua kali tidak memicu
          // onChange, jadi tombolnya terlihat tidak bekerja.
          e.target.value = '';
          if (dipilih.length === 0 || !aksi) return;
          // SEQUENTIAL, bukan paralel: token CSRF dirotasi server setelah
          // tiap mutasi, unggahan bersamaan membawa token hangus. Tombol
          // + input mati selama antrean jalan supaya batch kedua tidak
          // ikut berangkat di tengah.
          setMengunggah(true);
          void jalankanBerurutan(dipilih, (f) => Promise.resolve(aksi.tambahBukti(kartu, jenis, f))).finally(
            () => setMengunggah(false),
          );
        }}
      />
    </div>
  );
}

// ===== Stage Receive (tiket 6) =====
//
// Bentuknya mengikuti mockup owner 24 September 2026, dan yang paling penting
// dipertahankan dari mockup itu bukan tata letaknya, melainkan SATU data:
// popup ini adalah FORM, sedangkan halaman `/modul/barang-datang` adalah
// DAFTAR dari data yang sama (Q6). Karena itu tidak ada satu pun angka di sini
// yang disimpan di dalam komponen ini — semuanya dibaca dari `kedatangan` yang
// hidup di papan, supaya popup dan halaman tidak bisa menampilkan dua angka
// berbeda untuk barang yang sama.
//
// Empat angka di atas, tiga tab di bawah, dan formulir per varian di tab
// kedua. Yang TIDAK dipakai dari mockup: tab "Dokumen" dan "Masalah" diisi
// ringkasan yang memang sudah ada datanya (bukti, dan temuan Finance
// Validate) — tab kosong dengan judul menggoda lebih buruk daripada tidak ada
// tab sama sekali, karena pemilik akan mengkliknya saat presentasi.

const LABEL_STATUS_TERIMA: Record<Kedatangan['status'], string> = {
  draft: 'Draft',
  final: 'Tersimpan',
};

/**
 * Detail satu receipt Riwayat Kedatangan (varian Ganti Layar, pilihan fany
 * 2026-10-30 — dipromosikan dari prototipe `/prototypes/riwayat-kedatangan`):
 * fakta + tabel per varian + ringkasan + bukti terima. Isinya SAMA dengan
 * `IsiDetail` prototipe; yang berbeda hanya sumber datanya (kedatangan
 * kartu ini, bukan data contoh).
 */
function DetailReceipt({
  kartu,
  receipt,
  kedatangan,
  planTotal,
  buktiKartu = {},
}: {
  kartu: KartuPdff;
  receipt: Kedatangan;
  /** Semua kedatangan kartu ini — dipakai menghitung sisa setelah receipt ini. */
  kedatangan: Kedatangan[];
  planTotal: number;
  /** Bukti per kartu (store `buktiReceive`) — dipakai mencari berkas asli
      tiap bukti receipt berdasarkan nama, supaya fotonya bisa ditampilkan
      dan dibuka. */
  buktiKartu?: Record<string, BerkasBukti[]>;
}) {
  // Gambar yang sedang dibuka sebagai popup (fany 2026-11-04).
  const [gambarDibuka, setGambarDibuka] = useState<BerkasBukti | null>(null);
  // Thumbnail yang gagal dimuat, dicatat per tipe+URL: berkas pengganti
  // dengan URL/tipe baru dicoba lagi, tidak ikut dianggap gagal.
  const [thumbnailGagal, setThumbnailGagal] = useState<ReadonlySet<string>>(new Set());
  const varian = barisVarian(kartu);
  const baris = Object.entries(receipt.datang).map(([kunci, datang]) => {
    const v = varian.find((b) => b.kunci === kunci);
    const [kode, ukuran] = kunci.split('|');
    return {
      warna: v?.warna ?? kode ?? kunci,
      ukuran: v?.ukuran ?? ukuran ?? '',
      plan: v?.qty ?? 0,
      datang,
      masuk: masukStokKedatangan(receipt, kunci),
    };
  });
  const totalDatang = baris.reduce((s, b) => s + b.datang, 0);
  const totalMasuk = baris.reduce((s, b) => s + b.masuk, 0);
  // Total Cut Qty = jumlah Plan Qty baris-baris receipt ini — sama seperti
  // kolom Cut Qty di tabel Color & Size yang menampilkan Plan Qty
  // (keputusan pemilik 2026-10-27); fany 2026-11-04 minta kolomnya juga
  // ditambah di detail receipt, totalnya ikut di baris ringkasan.
  const totalCut = baris.reduce((s, b) => s + b.plan, 0);
  // Sisa setelah receipt ini: plan − masuk kumulatif receipt final sampai
  // urut ini. Draft tidak ikut — sama seperti `ringkasTerima`.
  const masukKumulatif = [...kedatangan]
    .filter((k) => k.status === 'final' && k.urut <= receipt.urut)
    .reduce(
      (s, k) =>
        s +
        Object.keys(k.datang).reduce((a, kunci) => a + masukStokKedatangan(k, kunci), 0),
      0
    );
  const sisaSetelah = Math.max(0, planTotal - masukKumulatif);
  // Bukti receipt = catatan di kedatangan + berkas server yang
  // kedatangan_id-nya menunjuk receipt ini (yang kedua sumber kebenaran
  // persisten; yang pertama menjaga receipt lama tetap tampil).
  const berkasServer = Object.values(buktiKartu)
    .flat()
    .filter((f) => receipt.id && f.kedatanganId === receipt.id);
  const bukti = [
    ...(receipt.bukti ?? []),
    ...berkasServer
      .filter((f) => !(receipt.bukti ?? []).some((b) => b.nama === f.nama))
      .map((f) => ({
        jenis: (f.nama.toLowerCase().includes('surat') ? 'Surat Jalan' : 'Bukti Terima') as
          | 'Bukti Terima'
          | 'Surat Jalan',
        nama: f.nama,
      })),
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-muted-foreground">Tanggal</dt>
          <dd className="font-medium">{formatTanggal(receipt.tanggal)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Lokasi</dt>
          <dd className="font-medium">{labelDari(LOKASI_TERIMA, receipt.lokasi)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Dicatat Oleh</dt>
          <dd className="font-medium">{receipt.dicatatOleh || '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Status</dt>
          <dd>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                receipt.status === 'draft'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              )}
            >
              {LABEL_STATUS_TERIMA[receipt.status]}
            </span>
          </dd>
        </div>
      </dl>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="text-xs">Warna</TableHead>
              <TableHead className="w-14 text-xs">Size</TableHead>
              <TableHead className="text-right text-xs">Plan Qty</TableHead>
              {/* Kolom Cut Qty (fany 2026-11-04): di kanan Plan Qty, isinya
                  MENAMPILKAN Plan Qty — sama persis seperti kolom Cut Qty di
                  tabel Color & Size di atas (keputusan pemilik 2026-10-27):
                  tabel ini hanya cermin rencana, bukan angka tercatat. */}
              <TableHead className="text-right text-xs">Cut Qty</TableHead>
              <TableHead className="text-right text-xs">Datang</TableHead>
              <TableHead className="text-right text-xs">Masuk Stok</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {baris.map((b) => (
              <TableRow key={`${b.warna}-${b.ukuran}`}>
                <TableCell className="px-3 py-2 text-xs">{b.warna}</TableCell>
                <TableCell className="px-3 py-2 text-xs text-muted-foreground">
                  {b.ukuran}
                </TableCell>
                <TableCell className="px-3 py-2 text-right text-xs tabular-nums">
                  {b.plan} pcs
                </TableCell>
                <TableCell className="px-3 py-2 text-right text-xs tabular-nums">
                  {b.plan} pcs
                </TableCell>
                <TableCell className="px-3 py-2 text-right text-xs tabular-nums">
                  {b.datang} pcs
                </TableCell>
                <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
                  {b.masuk} pcs
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <span className="text-xs text-muted-foreground">
          {baris.length} variation rows
        </span>
        <span className="font-semibold tabular-nums">
          Cut {totalCut} pcs • Datang {totalDatang} pcs • Masuk Stok {totalMasuk} pcs • Sisa setelah ini{' '}
          {sisaSetelah} pcs
        </span>
      </div>

      <div>
        <h4 className="mb-2 text-sm font-semibold">Bukti Terima</h4>
        {bukti.length === 0 ? (
          <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            Belum ada bukti
          </div>
        ) : (
          <ul className="space-y-2">
            {bukti.map((b) => {
              // Varian C (fany 2026-11-04): baris tetap seperti semula,
              // ditambah thumbnail KOTAK di kiri — fotonya bisa dilihat dan
              // dibuka, bukan cuma nama berkas.
              //
              // Bukti receipt hanya menyimpan {jenis, nama}; berkas aslinya
              // hidup di store per kartu (`buktiReceive`), jadi dicari
              // berdasarkan nama. Kalau ketemu, thumbnail-nya foto asli dan
              // barisnya bisa dibuka: GAMBAR dibuka sebagai popup di dalam
              // aplikasi (fany 2026-11-04, "ga bsa pop up aja kah? daripada
              // ke halaman baru"), PDF tetap dibuka di tab baru karena bukan
              // gambar. Kalau tidak ketemu — mis. receipt contoh yang namanya
              // ditulis tangan di data — tampil kotak pengganti (ikon gambar /
              // ikon berkas) dan barisnya bukan tautan.
              const berkas =
                berkasServer.find((f) => f.nama === b.nama) ??
                Object.values(buktiKartu)
                  .flat()
                  .find((f) => f.nama === b.nama && !f.kedatanganId);
              const adalahGambar = berkas
                ? berkas.tipe.startsWith('image/') &&
                  !thumbnailGagal.has(`${berkas.tipe}|${berkas.url}`)
                : /\.(jpe?g|png|webp)$/i.test(b.nama);
              const isi = (
                <>
                  {berkas && adalahGambar ? (
                    <img
                      src={berkas.url}
                      alt={b.nama}
                      className="size-12 shrink-0 rounded-md border object-cover"
                      onError={() =>
                        setThumbnailGagal((lama) => new Set(lama).add(`${berkas.tipe}|${berkas.url}`))
                      }
                    />
                  ) : (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-md border bg-muted/50">
                      {adalahGambar ? (
                        <IkonGambar className="size-5 text-muted-foreground" />
                      ) : (
                        <FileText className="size-5 text-muted-foreground" />
                      )}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{b.nama}</span>
                    <span className="block text-xs text-muted-foreground">{b.jenis}</span>
                  </span>
                  {berkas && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
                </>
              );
              return (
                <li key={b.nama} className="rounded-lg border text-sm">
                  {berkas && adalahGambar ? (
                    <button
                      type="button"
                      onClick={() => setGambarDibuka(berkas)}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left"
                    >
                      {isi}
                    </button>
                  ) : berkas ? (
                    <a
                      href={berkas.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 px-3 py-2"
                    >
                      {isi}
                    </a>
                  ) : (
                    <div className="flex items-center gap-3 px-3 py-2">{isi}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <DialogGambar
        gambar={gambarDibuka ? { nama: gambarDibuka.nama, url: gambarDibuka.url } : null}
        keterangan="Bukti Terima"
        onTutup={() => setGambarDibuka(null)}
      />
    </div>
  );
}

function SeksiReceive({
  kartu,
  sumber,
  ringkas,
  kedatangan,
  bukti,
  tahap,
  terkunci = false,
  aksi,
}: {
  kartu: KartuPdff;
  sumber: SumberPapan;
  ringkas: RingkasanTerima;
  kedatangan: Kedatangan[];
  bukti: Record<string, BerkasBukti[]>;
  tujuan?: StagePapan;
  /** Isi tahap akhir kartu — dibaca untuk gerbang Q9 (Solution + Log). */
  tahap: DataTahapAkhir;
  /** Upload bukti dinonaktifkan (kartu contoh/belum tersimpan). */
  terkunci?: boolean;
  aksi?: AksiStage;
}) {
  // Draft yang sedang diisi. Satu saja per kartu: dua draft sekaligus berarti
  // dua angka yang sama-sama "belum disimpan", dan tidak ada cara tahu mana
  // yang dipakai saat penerimaannya disimpan.
  const draft = kedatangan.find((k) => k.status === 'draft');

  const baris = barisPenerimaan(kartu, ringkas, draft);
  // Gerbang Lanjut hanya menghitung receipt yang sudah TERSIMPAN (fany
  // 2026-11-06): `baris` ikut draft supaya Sisa di tabel bergerak saat
  // diketik, tapi tombol Lanjut tidak boleh kebuka sebelum draft-nya disimpan
  // final. `ringkas` hanya menghitung receipt final. Gerbangnya sendiri kini
  // dihitung di `IsiPopup` (`bolehLanjutChat`), dengan aturan yang sama —
  // tombolnya menempel di bawah panel, bukan di sini.
  const lengkap = ringkas.sisa === 0;
  const solusi = tahap.solution ?? '';

  const [draftBaru, setDraftBaru] = useState(false);
  // Detail receipt yang dipilih (varian Ganti Layar): `diDetail` menggeser
  // track ke layar detail; receipt-nya disimpan supaya kembali tidak perlu
  // memilih ulang.
  const [receiptTerpilih, setReceiptTerpilih] = useState<Kedatangan | null>(null);
  const [diDetail, setDiDetail] = useState(false);
  const bukaDetail = (k: Kedatangan) => {
    // Draft masih diketik di formulir di atas — detail hanya untuk receipt
    // final yang sudah tersimpan.
    if (k.status !== 'final') return;
    setReceiptTerpilih(k);
    setDiDetail(true);
  };
  // Ditutup sendiri oleh yang memakainya. Dipisah dari `draftBaru` karena
  // formulirnya kini terbuka sejak awal: tanpa penanda ini, tombol silang
  // tidak bisa menutupnya — syarat "masih ada sisa" tetap benar, jadi
  // formulirnya muncul lagi seketika dan tombolnya terasa rusak.
  const [formDitutup, setFormDitutup] = useState(false);
  // Formulirnya TERBUKA sejak awal selama masih ada yang perlu diterima.
  //
  // Mockup owner menggambarnya terbuka — lengkap dengan badge 'Receipt #3' —
  // dan stage ini memang ada untuk mencatat kedatangan. Membiarkannya di balik
  // satu klik membuat tabel per variannya, yang justru inti mockup itu, tidak
  // terlihat sampai ada yang menekan tombol; yang terlihat lebih dulu cuma
  // ringkasan dan riwayat.
  //
  // Kartu yang sudah penuh tetap tertutup: di sana tidak ada lagi yang bisa
  // dicatat, dan tombol "Catat Barang Datang"-nya memang sudah mati.
  const terbuka = !formDitutup && (draftBaru || Boolean(draft) || ringkas.sisa > 0);

  // Nomor kedatangan berikutnya dihitung SETIAP render, bukan disimpan di
  // state formulir. Kalau ia ikut jadi nilai awal `useState`, nomornya
  // terhitung sekali saat komponen lahir — dan kedatangan kedua yang dicatat
  // tanpa menutup popup akan memakai nomor yang sama, lalu menimpa yang
  // pertama lewat pencocokan `urut`. Tidak ada yang gagal; yang terlihat cuma
  // "kok riwayatnya cuma satu?".
  const urutBaru = kedatangan.reduce((m, k) => Math.max(m, k.urut), 0) + 1;

  const [form, setForm] = useState<Kedatangan>(() => ({
    // Id stabil sejak formulir lahir: bukti yang diunggah sebelum draft
    // disimpan sudah mengait ke kedatangan yang benar.
    id: idKedatanganBaru(),
    urut: 0,
    tanggal: new Date().toISOString().slice(0, 10),
    lokasi: LOKASI_TERIMA[0].value,
    sumber: SUMBER_TERIMA[0].value,
    datang: {},
    dicatatOleh: '',
    status: 'draft',
  }));

  // Surat Jalan DITAMPILKAN untuk kedua papan (fany 2026-11-04): kotak
  // unggahnya duduk di kanan Bukti Terima, supaya surat jalan vendor bisa
  // diunggah saat mencatat kedatangan — bukan hanya dilihat di riwayat.
  // Dulu disembunyikan di Production karena dasar kesesuaiannya hasil
  // cutting, bukan surat jalan; tapi berkasnya tetap perlu diunggah, dan
  // bagian Bukti Terima di riwayat sudah menampilkan jenis ini.
  const jenisBukti = JENIS_BUKTI_RECEIVE;

  // Kedatangan yang sedang diisi (draft tersimpan atau formulir baru) dan
  // buktinya: hanya berkas dengan kedatangan_id itu yang tampil di formulir,
  // bukan seluruh bukti Receive kartu.
  const kedatanganAktif = draft ?? form;
  const buktiForm: Record<string, BerkasBukti[]> = Object.fromEntries(
    Object.entries(bukti).map(([jenis, daftar]) => [
      jenis,
      daftar.filter((b) => b.kedatanganId === kedatanganAktif.id),
    ])
  );
  const aksiBuktiReceive: AksiStage | undefined = aksi && {
    ...aksi,
    tambahBukti: (k, jenis, berkas) => aksi.tambahBukti(k, jenis, berkas, kedatanganAktif.id),
  };
  const buktiUntukIsi = (id: string | undefined) =>
    Object.entries(bukti).flatMap(([jenis, daftar]) =>
      daftar
        .filter((b) => b.kedatanganId === id)
        .map((b) => ({
          jenis: (jenis === 'surat-jalan' ? 'Surat Jalan' : 'Bukti Terima') as
            | 'Bukti Terima'
            | 'Surat Jalan',
          nama: b.nama,
        }))
    );

  return (
    <section className="space-y-4">
      <JudulSeksi judul="Penerimaan Barang" />

      {/* Empat kartu angka. Susunannya mengikuti mockup: Plan → Masuk Stok →
          Sisa → Kedatangan. Yang dibaca lebih dulu adalah "berapa yang
          direncanakan", baru "berapa yang sudah masuk" — bukan sebaliknya. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KartuAngka label="Plan" nilai={`${ringkas.plan} pcs`} />
        <KartuAngka
          label="Masuk Stok"
          nilai={`${ringkas.masukStok} pcs`}
          keterangan={`${ringkas.persen}% dari plan`}
          nada={ringkas.masukStok > 0 ? 'hijau' : 'netral'}
        />
        <KartuAngka
          label="Sisa"
          nilai={`${ringkas.sisa} pcs`}
          // Kartu ini hanya menjumlahkan kedatangan yang sudah TERSIMPAN,
          // sedangkan tabel di bawah menghitung draft yang sedang diisi
          // (sengaja — supaya sisanya bergerak saat diketik). Dua angka "Sisa"
          // di satu layar tanpa keterangan terbaca seperti salah hitung, jadi
          // keterangannya muncul justru hanya saat keduanya memang berbeda.
          keterangan={draft ? 'belum termasuk draft di bawah' : undefined}
          nada={ringkas.sisa > 0 ? 'kuning' : 'hijau'}
        />
        <KartuAngka
          label="Kedatangan"
          nilai={`${ringkas.jumlahKedatangan}×`}
          keterangan={ringkas.terakhir ? `terakhir ${formatTanggal(ringkas.terakhir)}` : 'belum ada'}
        />
      </div>

      {/* Tombol catat. Hanya muncul saat formulirnya sedang tertutup — baik
          karena sudah penuh, maupun karena yang memakainya menutupnya sendiri.
          Menekannya membuka kembali yang tadi ditutup, bukan membuat formulir
          kedua: isian yang belum disimpan tidak boleh hilang karena satu klik
          yang tidak sengaja.
          
          Di tampilan RIWAYAT (stage Receive sudah lewat) tombol ini
          DIHILANGKAN seluruhnya (fany 2026-11-04): tidak ada lagi yang perlu
          dicatat, kedatangannya cukup dilihat di Riwayat Kedatangan di bawah.
          `aksi` sudah undefined di tampilan itu (aksiReceive). */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {ringkas.jumlahKedatangan > 0
              ? `${ringkas.jumlahKedatangan} kedatangan tercatat`
              : 'Barang belum pernah datang'}
          </span>
          {draft && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              Draft belum disimpan
            </span>
          )}
        </div>
        {aksi && !terbuka && (
          <Button
            onClick={() => {
              setFormDitutup(false);
              setDraftBaru(true);
            }}
            disabled={ringkas.sisa === 0}
            title={
              ringkas.sisa === 0
                ? 'Semua varian sudah terpenuhi — tidak ada yang perlu dicatat lagi.'
                : undefined
            }
          >
            <Plus /> Catat Barang Datang
          </Button>
        )}
      </div>

      {/* Formulir penerimaan — hanya saat terbuka, dan hanya saat stage ini
          memang sedang berjalan (bukan tampilan riwayat): lihat catatan di
          tombol catat di atas. */}
      {aksi && terbuka && (
        <div className="space-y-3 rounded-lg border-2 border-blue-200 p-3 dark:border-blue-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">Catat Barang Datang</span>
              <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                Receipt #{draft?.urut ?? urutBaru}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              aria-label="Tutup formulir penerimaan"
              onClick={() => {
                // Menutup formulir TIDAK membuang apa pun — ia hanya
                // menyembunyikannya, dan tombol "Catat Barang Datang" membuka
                // kembali isian yang sama.
                //
                // Sebelumnya tombol silang ini sekaligus menghapus draft yang
                // tersimpan. Karena formulirnya kini terbuka sejak awal, satu
                // klik tidak sengaja akan menghapus catatan yang sudah dibuat —
                // dan yang terlihat cuma riwayat yang menyusut, tanpa pesan apa
                // pun. Membuang draft harus jadi tindakan tersendiri, bukan
                // akibat sampingan dari menutup jendela.
                setDraftBaru(false);
                setFormDitutup(true);
              }}
            >
              <X />
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">Tanggal Datang</div>
              <Input
                type="date"
                aria-label="Tanggal datang"
                value={draft?.tanggal ?? form.tanggal}
                onChange={(e) => {
                  const v = e.target.value;
                  if (draft) aksi?.simpanKedatangan(kartu, { ...draft, tanggal: v });
                  else setForm((f) => ({ ...f, tanggal: v }));
                }}
              />
            </div>

            {/*
              Lokasi Terima BUKAN pilihan: satu-satunya gudang yang ada adalah
              Gudang (Livou HQ Office) — belum ada gudang lain (keputusan
              pemilik 2026-10-27). Ditampilkan sebagai teks tetap, bukan
              dropdown, supaya tidak terlihat seperti ada pilihan lain.
              Field "Ke Mana Barangnya" DIHAPUS di ronde yang sama: barang
              yang datang tidak mungkin langsung ke pembeli, pasti masuk stok
              gudang — `sumber` di data selalu 'stok'.
            */}
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">Lokasi Terima</div>
              <div className="flex h-9 items-center rounded-md border bg-muted/30 px-3 text-sm">
                Gudang (Livou HQ Office)
              </div>
            </div>
          </div>

          {sumber === 'production' && (
            <ReceiveQrScanner
              workcode={kartu.workcode}
              judulKartu={kartu.productName}
              baris={baris}
              datang={draft?.datang ?? form.datang}
              onApplyScan={(hasil) => {
                const dasar: Kedatangan = draft ?? form;
                const isi = { ...dasar.datang, [hasil.kunci]: hasil.nilaiBaru };
                const baru = { ...dasar, datang: isi };
                if (draft) aksi?.simpanKedatangan(kartu, baru);
                else setForm(baru);

                catatAktivitas({
                  pageKey: '/modul/production-fulfillment',
                  pageLabel: 'Production Fulfillment',
                  actor: dasar.dicatatOleh || 'Lia Wulandari',
                  actorRole: 'Gudang',
                  actionType: 'scan_qr',
                  actionTitle: 'Mencatat penerimaan via scan QR',
                  entityLabel: `${kartu.productName} · Receive`,
                  entityCode: kartu.workcode,
                  stageBadge: {
                    label: hasil.melebihiPlan ? 'OVER PLAN' : 'RECEIVE',
                    tone: hasil.melebihiPlan ? 'amber' : 'emerald',
                  },
                  fields: [
                    { label: 'Varian', after: `${hasil.warna} / ${hasil.ukuran}` },
                    { label: 'Jumlah Scan', after: `+${hasil.qtyTambah} pcs` },
                    {
                      label: 'Datang Sekarang',
                      before: `${hasil.nilaiSebelum} pcs`,
                      after: `${hasil.nilaiBaru} pcs`,
                    },
                    { label: 'Sisa Varian', after: `${hasil.sisaSetelah} pcs` },
                  ],
                });
              }}
              onUndoScan={(kunci, nilaiSebelum, meta) => {
                const dasar: Kedatangan = draft ?? form;
                const isi = { ...dasar.datang };
                if (nilaiSebelum === undefined) delete isi[kunci];
                else isi[kunci] = nilaiSebelum;
                const baru = { ...dasar, datang: isi };
                if (draft) aksi?.simpanKedatangan(kartu, baru);
                else setForm(baru);

                catatAktivitas({
                  pageKey: '/modul/production-fulfillment',
                  pageLabel: 'Production Fulfillment',
                  actor: dasar.dicatatOleh || 'Lia Wulandari',
                  actorRole: 'Gudang',
                  actionType: 'update',
                  actionTitle: 'Membatalkan hasil scan QR penerimaan',
                  entityLabel: `${kartu.productName} · Receive`,
                  entityCode: kartu.workcode,
                  stageBadge: { label: 'BATAL SCAN', tone: 'amber' },
                  fields: [
                    { label: 'Varian', after: `${meta.warna} / ${meta.ukuran}` },
                    {
                      label: 'Datang Sekarang',
                      after: `${nilaiSebelum ?? 0} pcs`,
                    },
                  ],
                });
              }}
            />
          )}

          <TabelPenerimaan
            baris={baris}
            sumber={sumber}
            datang={draft?.datang ?? form.datang}
            onUbah={(kunci, nilai) => {
              // Dua jalur tulis yang sengaja dipisah: begitu draft-nya ada di
              // papan, tiap ketikan langsung naik ke sana — supaya angka di
              // empat kartu atas ikut bergerak saat diketik. Sebelum ada
              // draft, ketikannya masih di komponen ini, dan draft-nya baru
              // lahir saat Simpan Draft ditekan.
              const dasar: Kedatangan = draft ?? form;
              const isi = { ...dasar.datang };
              if (nilai === undefined) delete isi[kunci];
              else isi[kunci] = nilai;
              const baru = { ...dasar, datang: isi };
              if (draft) aksi?.simpanKedatangan(kartu, baru);
              else setForm(baru);
            }}
          />

          {/* Bukti penerimaan. Memakai KotakBukti yang sama dengan tahap lain —
              unggah, pratinjau foto, dan buka di tab baru sudah diurus di sana,
              dan menyalinnya berarti aturan "nama kembar tidak dihitung dua
              kali" punya versi kedua yang bisa berbeda. */}
          <div className="grid gap-3 sm:grid-cols-2">
            {jenisBukti.map((j) => (
              <KotakBukti
                key={j.id}
                jenis={j.id}
                judul={j.judul}
                terima={j.terima}
                sudahAda={(buktiForm[j.id]?.length ?? 0) > 0}
                berkas={buktiForm[j.id] ?? []}
                terkunci={terkunci}
                aksi={aksiBuktiReceive}
                kartu={kartu}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex gap-2">
              {/* Membuang draft jadi tindakan TERSENDIRI, bukan akibat sampingan
                  dari menutup formulir. Tombolnya hanya ada kalau memang ada
                  draft yang tersimpan — sebelum ini, satu-satunya cara
                  membuangnya adalah tombol silang, dan itu sekarang cuma
                  menyembunyikan. */}
              {draft && (
                <Button
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    aksi?.hapusKedatangan(kartu, draft.urut);
                    setDraftBaru(false);
                    setForm((f) => ({ ...f, id: idKedatanganBaru(), datang: {} }));
                  }}
                >
                  Buang Draft
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  // `urut` diambil dari `draft ?? urutBaru`, bukan dari `form`:
                  // formulir baru belum punya nomor sampai disimpan, dan
                  // menulis `form.urut` yang masih 0 membuat kedatangan
                  // pertamanya menimpa baris yang salah.
                  const isi: Kedatangan = {
                    ...(draft ?? form),
                    id: kedatanganAktif.id ?? idKedatanganBaru(),
                    bukti: buktiUntukIsi(kedatanganAktif.id),
                    // Lokasi selalu gudang HQ — tidak ada pilihan lain.
                    lokasi: LOKASI_TERIMA[0].value,
                    urut: draft?.urut ?? urutBaru,
                    status: 'draft',
                  };
                  aksi?.simpanKedatangan(kartu, isi);
                  setDraftBaru(false);
                }}
              >
                Simpan Draft
              </Button>
              <Button
                onClick={() => {
                  const isi: Kedatangan = {
                    ...(draft ?? form),
                    id: kedatanganAktif.id ?? idKedatanganBaru(),
                    bukti: buktiUntukIsi(kedatanganAktif.id),
                    // Lokasi selalu gudang HQ — tidak ada pilihan lain.
                    lokasi: LOKASI_TERIMA[0].value,
                    urut: draft?.urut ?? urutBaru,
                    status: 'final',
                  };
                  aksi?.simpanKedatangan(kartu, isi);
                  const totalDatangBaru = Object.values(isi.datang).reduce(
                    (sum, val) => sum + (Number(val) || 0),
                    0
                  );
                  catatAktivitas({
                    pageKey: '/modul/production-fulfillment',
                    pageLabel: 'Production Fulfillment',
                    actor: isi.dicatatOleh || 'Admin Lokal',
                    actorRole: 'Gudang',
                    actionType: 'create',
                    actionTitle: `Menyimpan penerimaan Receipt #${isi.urut}`,
                    entityLabel: `${kartu.productName} (${sumber === 'production' ? 'Production' : 'White Label'})`,
                    entityCode: kartu.workcode,
                    stageBadge: { label: 'RECEIVE', tone: 'emerald' },
                    fields: [
                      { label: 'Receipt', after: `#${isi.urut}` },
                      { label: 'Tanggal', after: isi.tanggal },
                      { label: 'Total Datang', after: `${totalDatangBaru} pcs` },
                      { label: 'Lokasi Terima', after: 'Gudang (Livou HQ Office)' },
                    ],
                  });
                  setDraftBaru(false);
                  // Formulir berikutnya kedatangan BARU dengan id baru —
                  // buktinya tidak boleh mengait ke receipt yang barusan final.
                  setForm({
                    id: idKedatanganBaru(),
                    urut: 0,
                    tanggal: new Date().toISOString().slice(0, 10),
                    lokasi: LOKASI_TERIMA[0].value,
                    sumber: SUMBER_TERIMA[0].value,
                    datang: {},
                    dicatatOleh: '',
                    status: 'draft',
                  });
                }}
              >
                Simpan Penerimaan
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Gerbang keluar (Q9). Dua jalan, dan keduanya ditulis apa adanya di
          layar: barangnya lengkap, ATAU selisihnya sudah diputuskan. Selisih
          yang belum diputuskan menahan kartu — bukan karena angkanya kurang,
          melainkan karena tidak ada yang bisa menindaklanjuti angka yang tidak
          dijelaskan. */}
      <div className="space-y-3 rounded-lg border p-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">Kelengkapan penerimaan</span>
          <span className="tabular-nums text-muted-foreground">
            {ringkas.masukStok}/{ringkas.plan} pcs ({ringkas.persen}%)
          </span>
        </div>
        <Progress value={ringkas.persen} className="h-2" />

        {/* Pemutus selisih. Ditampilkan hanya saat memang ada selisih yang
            menghalangi — kalau semua varian sudah penuh, kolom ini cuma
            meminta orang mengisi sesuatu yang tidak dibutuhkan. */}
        {!lengkap && (
          <div className="grid gap-3 sm:grid-cols-2">
            <KolomTahap
              label="Solution"
              terkunci={false}
              teks={labelDari(SOLUSI, solusi)}
            >
              <Select
                value={solusi || NONE_TAHAP}
                onValueChange={(v) =>
                  aksi?.ubahTahap(kartu, 'solution', v === NONE_TAHAP ? undefined : String(v))
                }
              >
                <SelectTrigger aria-label="Solution" className="w-full">
                  <SelectValue>
                    {(v: string) =>
                      v === NONE_TAHAP ? 'Belum dipilih' : labelDari(SOLUSI, v)
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_TAHAP}>Belum dipilih</SelectItem>
                  {SOLUSI.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </KolomTahap>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">Log Solution</div>
              <Textarea
                aria-label="Log solution"
                rows={2}
                placeholder="Mis. kekurangan 2 pcs dikirim menyusul minggu depan."
                value={tahap.logSolution ?? ''}
                onChange={(e) =>
                  aksi?.ubahTahap(kartu, 'logSolution', e.target.value || undefined)
                }
              />
            </div>
          </div>
        )}
      </div>

      {/* Riwayat kedatangan — tabel yang sama dengan mockup, termasuk kolom
          "Dicatat Oleh". Baris final bisa diklik: detailnya MENGGANTIKAN
          tabel (varian Ganti Layar, pilihan fany 2026-10-30) — geser 280ms,
          transform saja, tanpa perubahan opacity. */}
      <div className="overflow-hidden">
        <div
          className="flex w-[200%] transition-transform duration-280 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: diDetail ? 'translateX(-50%)' : 'translateX(0)' }}
        >
          {/* Layar 1: daftar riwayat. */}
          <div className="w-1/2 shrink-0 space-y-2 pr-px">
            <div className="text-sm font-semibold">Riwayat Kedatangan</div>
        {kedatangan.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
            Belum ada barang yang datang untuk workcode ini.
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="text-xs">Receipt</TableHead>
                  <TableHead className="text-xs">Tanggal</TableHead>
                  <TableHead className="text-xs">Lokasi</TableHead>
                  <TableHead className="text-right text-xs">Datang</TableHead>
                  <TableHead className="text-right text-xs">Masuk Stok</TableHead>
                  <TableHead className="text-xs">Dicatat Oleh</TableHead>
                  <TableHead className="w-16 text-xs">Status</TableHead>
                  <TableHead className="w-8" aria-label="Buka detail" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...kedatangan]
                  .sort((a, b) => b.urut - a.urut)
                  .map((k) => {
                    const masuk = Object.keys(k.datang).reduce(
                      (s, kunci) => s + masukStokKedatangan(k, kunci),
                      0
                    );
                    const datang = Object.values(k.datang).reduce((s, n) => s + n, 0);
                    const bisaBuka = k.status === 'final';
                    return (
                      <TableRow
                        key={k.urut}
                        tabIndex={bisaBuka ? 0 : undefined}
                        onClick={() => bukaDetail(k)}
                        onKeyDown={(e) => {
                          if (bisaBuka && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            bukaDetail(k);
                          }
                        }}
                        className={
                          bisaBuka
                            ? 'cursor-pointer hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                            : undefined
                        }
                      >
                        <TableCell className="px-3 py-2 text-xs tabular-nums">#{k.urut}</TableCell>
                        <TableCell className="px-3 py-2 text-xs">
                          {formatTanggal(k.tanggal)}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-xs">
                          {labelDari(LOKASI_TERIMA, k.lokasi)}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right text-xs tabular-nums">
                          {datang}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
                          {masuk}
                        </TableCell>
                        <TableCell className="px-3 py-2 text-xs">
                          {k.dicatatOleh || (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-2">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                              k.status === 'draft'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            )}
                          >
                            {LABEL_STATUS_TERIMA[k.status]}
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-2 text-muted-foreground">
                          {bisaBuka ? <ChevronRight className="size-4" /> : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          </div>
        )}
          </div>

          {/* Layar 2: detail receipt yang dipilih. */}
          <div className="w-1/2 shrink-0 pl-px">
            {receiptTerpilih ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDiDetail(false)}
                  >
                    <ArrowLeft className="size-4" />
                    Kembali ke riwayat
                  </Button>
                  <h3 className="font-mono text-base font-semibold">
                    Receipt #{receiptTerpilih.urut}
                  </h3>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      receiptTerpilih.status === 'draft'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    )}
                  >
                    {LABEL_STATUS_TERIMA[receiptTerpilih.status]}
                  </span>
                </div>
                <DetailReceipt
                  kartu={kartu}
                  receipt={receiptTerpilih}
                  kedatangan={kedatangan}
                  planTotal={ringkas.plan}
                  buktiKartu={bukti}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Pilih salah satu baris riwayat untuk melihat detailnya.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Tabel penerimaan per varian — kolomnya persis mockup owner.
 *
 * `Masuk Stok` dan `Sisa` TIDAK bisa diketik: keduanya turunan. Mengizinkan
 * orang mengetiknya berarti angka yang tersimpan bisa tidak sama dengan
 * `Datang`, dan tidak ada pemeriksaan yang bisa tahu mana yang benar.
 */
function TabelPenerimaan({
  baris,
  sumber,
  datang,
  onUbah,
}: {
  baris: BarisPenerimaan[];
  sumber: SumberPapan;
  datang: Record<string, number>;
  onUbah: (kunci: string, nilai: number | undefined) => void;
}) {
  const totalDatang = baris.reduce((s, b) => s + b.datang, 0);
  const totalMasuk = baris.reduce((s, b) => s + b.masuk, 0);
  const totalSisa = baris.reduce((s, b) => s + b.sisa, 0);
  const totalCut = baris.reduce((s, b) => s + b.plan, 0);

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="text-xs">Warna</TableHead>
            <TableHead className="w-14 text-xs">Size</TableHead>
            <TableHead className="text-right text-xs">Plan</TableHead>
            {/* Kolom Cut (fany 2026-11-04): di kanan Plan, supaya yang
                menerima bisa membandingkan Plan dengan yang terpotong sebelum
                mencatat kedatangan. Isinya MENAMPILKAN Plan Qty — sama
                persis seperti kolom Cut Qty di tabel Color & Size di atas
                (keputusan pemilik 2026-10-27): tabel ini hanya cermin
                rencana, bukan angka tercatat; angka cutting tercatat tetap
                hidup di stage Cutting. '—' dihapus atas permintaan fany
                ("cut nya jangan - samain sama kyk yang di color & size
                aja") — jadi tidak ada lagi selisih tampilan antara kedua
                tabel. Hanya tampil, tidak bisa diedit dari sini. */}
            <TableHead className="text-right text-xs">Cut</TableHead>
            <TableHead className="text-right text-xs">Sudah Datang</TableHead>
            <TableHead className="w-24 text-right text-xs">Datang Sekarang</TableHead>
            <TableHead className="text-right text-xs">Masuk Stok</TableHead>
            <TableHead className="text-right text-xs">Sisa</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {baris.map((b) => (
            <TableRow key={b.kunci}>
              <TableCell className="px-3 py-1.5 text-xs">{b.warna}</TableCell>
              <TableCell className="px-3 py-1.5 text-xs text-muted-foreground">
                {b.ukuran}
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right text-xs tabular-nums">
                {b.plan}
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right text-xs tabular-nums text-muted-foreground">
                {b.plan}
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right text-xs tabular-nums text-muted-foreground">
                {b.sudahDatang}
              </TableCell>
              <TableCell className="px-2 py-1">
                <Input
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  aria-label={`Datang sekarang ${b.warna} ${b.ukuran}`}
                  className="h-8 text-right tabular-nums"
                  value={datang[b.kunci] ?? ''}
                  placeholder="—"
                  onChange={(e) => {
                    // Kosong DIBEDAKAN dari 0 — sama seperti input pcs di
                    // Cutting. Kosong berarti "belum diisi", 0 berarti "memang
                    // tidak ada yang datang di varian ini".
                    const mentah = e.target.value.trim();
                    if (mentah === '') {
                      onUbah(b.kunci, undefined);
                      return;
                    }
                    const n = Number(mentah);
                    onUbah(b.kunci, Number.isFinite(n) && n >= 0 ? n : undefined);
                  }}
                />
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right text-xs font-semibold tabular-nums">
                {b.masuk}
              </TableCell>
              <TableCell className="px-3 py-1.5 text-right text-xs tabular-nums">
                {b.sisa === 0 ? (
                  <span className="text-emerald-700 dark:text-emerald-400">0</span>
                ) : (
                  b.sisa
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        {/* Total di baris kaki, bukan di atas: yang dibaca setelah mengetik
            adalah jumlahnya, dan jumlah di atas memaksa mata bolak-balik.

            Labelnya "Total (termasuk draft)" — bukan sekadar "Total". Angka di
            baris ini ikut menghitung yang sedang diketik, sedangkan kartu
            "Sisa" di atas hanya menghitung yang sudah disimpan; tanpa penanda
            ini, dua angka berbeda di satu layar terbaca seperti salah hitung,
            dan yang dicurigai lebih dulu adalah tabelnya. */}
        <TableBody>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableCell colSpan={3} className="px-3 py-2 text-xs font-semibold">
              Total
              <span className="ml-1 font-normal text-muted-foreground">(termasuk draft)</span>
            </TableCell>
            <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
              {totalCut}
            </TableCell>
            <TableCell />
            <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
              {totalDatang}
            </TableCell>
            <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
              {totalMasuk}
            </TableCell>
            <TableCell className="px-3 py-2 text-right text-xs font-semibold tabular-nums">
              {totalSisa}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
      {sumber === 'whitelabel' && (
        <p className="border-t bg-muted/20 px-3 py-1.5 text-[11px] text-muted-foreground">
          Kesesuaian di papan ini diukur terhadap surat jalan vendor, bukan hasil cutting.
        </p>
      )}
    </div>
  );
}

/** Satu kartu angka di atas popup Receive. */
function KartuAngka({
  label,
  nilai,
  keterangan,
  nada = 'netral',
}: {
  label: string;
  nilai: string;
  keterangan?: string;
  nada?: 'netral' | 'hijau' | 'kuning';
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        nada === 'hijau' && 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20',
        nada === 'kuning' && 'border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/20'
      )}
    >
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{nilai}</div>
      {keterangan && <div className="text-[11px] text-muted-foreground">{keterangan}</div>}
    </div>
  );
}

/**
 * Tanggal ISO (`2026-09-15`) jadi `15 Sep 2026`.
 *
 * Ditulis sendiri, tidak memakai `toLocaleDateString`: string `YYYY-MM-DD`
 * diurai sebagai UTC oleh `Date`, jadi di mesin berzona +7 hasilnya bisa
 * mundur sehari — dan tanggal terima yang mundur sehari adalah kesalahan yang
 * tidak terlihat salah.
 */
function formatTanggal(iso: string): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!cocok) return iso || '—';
  const [, tahun, bulan, hari] = cocok;
  const nama = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ][Number(bulan) - 1];
  return `${Number(hari)} ${nama} ${tahun}`;
}

// ===== Stage yang belum punya alur =====

function SeksiBelumAda() {
  return (
    <section className="space-y-3">
      <div className="rounded-lg border border-dashed p-6 text-center">
        <p className="text-sm font-medium">Belum ada isi khusus untuk stage ini</p>
      </div>
    </section>
  );
}

// ===== Tabel bahan (BOM) =====
//
// Tabel kesiapan bahan di Prepare: pill Perlu Beli tiap baris DIHITUNG dari
// stok (Ready kalau Available mencukupi Total Require, Run Out kalau kurang),
// bukan dipilih — dan jumlah yang masih harus dibeli tertulis di bawah
// pill-nya. Kolom Status lama dihapus: perannya diganti pill ini ditambah
// dot progres di bawah tabel. Lebar pembungkus KEMBALI selebar panel
// (revisi fany 2026-10-30 atas lebar rapat 864px): tabel selebar halaman
// seperti awal.
//
// Kolom Kunci (fany 2026-11-10): centang per baris buat MENGUNCI stok
// bahan itu buat kartu ini — dan checklist ini JADI SYARAT Lanjut ke
// Cutting, semua baris harus dikunci dulu. Baris yang stoknya kurang
// (Run Out) tidak bisa dicentang: tidak ada stok yang bisa dikunci, jadi
// kotaknya mati sampai stoknya ada. Di tampilan riwayat (`aksi` undefined)
// kotaknya juga mati — yang tampil hanya kunci yang sudah tercatat.

function TabelBahan({
  kartu,
  kunciBaris = {},
  aksi,
}: {
  kartu: KartuPdff;
  kunciBaris?: Record<string, boolean>;
  aksi?: AksiStage;
}) {
  const bahan = bahanKartu(kartu);
  // Pembungkus KEMBALI selebar panel (revisi fany 2026-10-30, sama seperti
  // SeksiWarnaUkuran): tabel selebar halaman seperti awal.
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="w-12 text-center text-xs">Kunci</TableHead>
            <TableHead className="w-52 text-xs">Material</TableHead>
            <TableHead className="w-28 text-xs">Variant</TableHead>
            <TableHead className="w-32 text-xs">Applies To</TableHead>
            <TableHead className="w-24 text-right text-xs">Qty / Pcs</TableHead>
            <TableHead className="w-28 text-right text-xs">Total Require</TableHead>
            <TableHead className="w-24 text-right text-xs">Available</TableHead>
            <TableHead className="w-28 text-xs">Perlu Beli</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {bahan.map((b) => (
            <BarisBahanTabel
              key={b.kunci}
              baris={b}
              terkunci={kunciBaris[b.kunci] === true}
              kartu={kartu}
              aksi={aksi}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function BarisBahanTabel({
  baris: b,
  terkunci,
  kartu,
  aksi,
}: {
  baris: BarisBahan;
  terkunci: boolean;
  kartu: KartuPdff;
  aksi?: AksiStage;
}) {
  const ready = b.status === 'ready';
  return (
    <TableRow>
      <TableCell className="px-3 py-2 text-center">
        <Checkbox
          checked={terkunci}
          disabled={!aksi || !ready}
          aria-label={`Kunci ${b.material}`}
          onCheckedChange={(v) => aksi?.ubahKunciBahan(kartu, b.kunci, v === true)}
        />
      </TableCell>
      <TableCell className="px-3 py-2">{b.material}</TableCell>
      <TableCell className="px-3 py-2 text-muted-foreground">{b.varian}</TableCell>
      <TableCell className="px-3 py-2 text-muted-foreground">{b.berlaku}</TableCell>
      <TableCell className="px-3 py-2 text-right tabular-nums">{b.perPcs}</TableCell>
      <TableCell className="px-3 py-2 text-right tabular-nums">{b.total}</TableCell>
      <TableCell className="px-3 py-2 text-right tabular-nums">{b.fifo}</TableCell>
      <TableCell className="px-3 py-2">
        {/*
          Pill Perlu Beli (permintaan pemilik 2026-10-27, contoh visualnya
          status pill Failed/Succeeded): tampilannya saja, bukan pilihan —
          hanya SATU pill yang tampil, mengikuti rumus stok: Ready hijau
          kalau stok mencukupi, Run Out merah kalau kurang.
        */}
        <span
          className={cn(
            'inline-block rounded-full px-2.5 py-1 text-[11px] font-medium',
            ready
              ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200'
              : 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
          )}
        >
          {ready ? 'Ready' : 'Run Out'}
        </span>
        <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
          {b.status === 'kurang' ? `Beli ${angka(b.kurangQty ?? 0)} ${b.satuan}` : '—'}
        </p>
      </TableCell>
    </TableRow>
  );
}
