import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListFilter, Plus, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import {
  Kanban,
  KanbanBoard,
  KanbanColumn,
  KanbanColumnContent,
} from '@/components/reui/kanban';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { kartuBolehPersist, kartuKeBaris, muatKartu, simpanKartu } from '@/lib/fulfillmentApi';
import { useKartuHppLive } from '@/lib/useMasterData';
import {
  hapusBerkas,
  kelompokkanBerkas,
  muatBerkas,
  muatKunci,
  pesanGalat,
  toggleKunci,
  unggahBerkas,
  type MetadataBerkas,
  type StoreBukti,
} from '@/lib/liveSemuaApi';
import KartuFulfillment from './KartuFulfillment';
import PopupKartu, { type AksiStage } from './PopupKartu';
import SeksiHppPrice, { type BuktiHppPrice } from './SeksiHppPrice';
import FormProduksiBaru from './FormProduksiBaru';
import type {
  BahanTerkunci,
  BerkasBukti,
  BuktiCutting,
  BuktiReceive,
  BuktiTahapAkhir,
  CuttingPcs,
  DataProduksiBaru,
  DataTahapAkhir,
  KartuPdff,
  KomponenPricingPersen,
  KedatanganKartu,
  KembalikanCutting,
  StagePapan,
} from './data-kanban';
import {
  CUTTING_PCS_CONTOH,
  KEDATANGAN_CONTOH,
  kartuBaru,
  pastikanIdKedatangan,
  ringkasCutting,
  stageKartu,
  stageSetelah,
} from './data-kanban';

// ===== Papan Kanban =====
//
// Delapan kolom sejajar, lebih lebar dari layar, jadi digulir horizontal.
// Satu kolom = satu tahap. Itu sebabnya papan ini tidak punya baris tab:
// kalau tahap jadi tab, yang terlihat hanya satu kolom terisi dan tujuh kolom
// kosong — dan gunanya papan (melihat sebaran sekaligus) hilang.
//
// Lebar kolom 280px. Di ruang konten ~1600px itu berarti ~5 kolom terlihat,
// sisanya digulir. Angka di header kolom yang memberi tahu sisanya ada berapa.
//
// DRAG SENGAJA TIDAK DIPASANG — dan itu bukan sekadar tidak memanggil
// `KanbanItemHandle`. `KanbanItem` sendiri tidak dipakai, karena komponen itu
// memasang `role="button"`, `tabindex="0"`, dan `aria-roledescription="sortable"`
// pada pembungkusnya. Akibatnya, di dalamnya lahir dua masalah sekaligus:
// tombol di dalam tombol (HTML yang tidak sah), dan dua perhentian Tab per
// kartu — satu di antaranya mengumumkan "sortable" padahal tidak ada yang bisa
// digeser, dan tidak melakukan apa pun saat ditekan Enter.
//
// Karena itu kartunya berdiri sendiri: satu elemen `<button>` yang benar-benar
// membuka popup, satu perhentian Tab, dan tidak ada janji drag yang tidak ada.
// `Kanban`/`KanbanBoard`/`KanbanColumn`/`KanbanColumnContent` tetap dipakai
// untuk tata letaknya. `KanbanOverlay` juga tidak dipakai: lapisan bayangan itu
// hanya muncul saat ada yang diseret, dan tidak ada yang bisa diseret.
//
// PINDAH STAGE lewat popup, bukan lewat geser: approve di Propose, dan tombol
// lanjut di Prepare setelah semua bahan dicentang. Papan menyimpan
// perpindahannya di state; lihat `pindah` di bawah.

// ===== Penyimpanan bukti =====
//
// Dipisah dari komponen supaya dipakai dua store (bukti Cutting dan bukti HPP)
// lewat SATU implementasi. Bentuk keduanya sama persis —
// `Record<kartuId, Record<jenis, BerkasBukti[]>>` — jadi perbedaan store tidak
// perlu membawa perbedaan aturan.

/**
 * Tambah metadata berkas DARI SERVER ke satu store. State hanya berubah
 * setelah unggah berhasil — berkas yang gagal unggah tidak pernah tampil
 * sebagai bukti yang sudah terkumpul (gerbang stage membaca store ini).
 */
function tambahMetadata(
  lama: BuktiCutting,
  kartuId: string,
  jenis: string,
  meta: MetadataBerkas
): BuktiCutting {
  const jenisKartu: Record<string, BerkasBukti[]> = { ...(lama[kartuId] ?? {}) };
  const daftar = [...(jenisKartu[jenis] ?? [])];
  if (!daftar.some((b) => b.id === meta.id)) {
    daftar.push({
      id: meta.id,
      nama: meta.nama,
      ukuran: meta.ukuran,
      tipe: meta.mime,
      url: meta.url,
      ...(meta.kedatangan_id ? { kedatanganId: meta.kedatangan_id } : {}),
    });
  }
  jenisKartu[jenis] = daftar;
  return { ...lama, [kartuId]: jenisKartu };
}

/** Buang satu berkas (berdasarkan id server) dari satu store. */
function buangMetadata(
  lama: BuktiCutting,
  kartuId: string,
  jenis: string,
  berkasId: string
): BuktiCutting {
  const jenisKartu: Record<string, BerkasBukti[]> = { ...(lama[kartuId] ?? {}) };
  jenisKartu[jenis] = (jenisKartu[jenis] ?? []).filter((b) => b.id !== berkasId);
  return { ...lama, [kartuId]: jenisKartu };
}

/** Pilihan filter status — labelnya dipakai langsung sebagai nilai filter. */
const STATUS_DRAFT = 'Draft';
const STATUS_TERSIMPAN = 'Sudah disimpan';

export default function PapanFulfillment({
  stages,
  kartu,
  sumber,
}: {
  stages: StagePapan[];
  kartu: KartuPdff[];
  /** Papan mana yang sedang dibuka — menentukan daftar kategori vendor di form. */
  sumber: 'production' | 'whitelabel';
}) {
  // Hasil HPP live bersama: dimuat sekali di papan (hook/cache
  // useMasterData), lalu peta cardId -> hasil mapper diteruskan ke badge
  // Kartu, gerbang Lanjut Popup, dan Seksi HPP. Production saja —
  // White Label membaca payment tahap akhir kartu.
  const hppLive = useKartuHppLive(sumber);
  const [terbukaId, setTerbukaId] = useState<string | null>(null);
  /**
   * Morph Geser sedang berjalan (Create dari picker → kartu). True hanya
   * pada render penutupan picker + pembukaan kartu: picker memakai flag ini
   * untuk keluar ke kiri, kartu untuk masuk dari kanan. Direset saat kartu
   * ditutup dan saat picker dibuka biasa, supaya penutupan/pembukaan normal
   * tetap memakai animasi bawaan.
   */
  const [geserMorph, setGeserMorph] = useState(false);
  /**
   * Nama akun yang login, untuk pengirim pesan diskusi — diambil sekali dari
   * GET /api/me (diperbaiki 2026-10-26; dulu endpoint itu 500). Null =
   * belum/gagal dimuat, dan pengirim jatuh kembali ke 'Kamu' seperti semula.
   * Di link publik AUTO_LOGIN, semua pembuka memakai akun admin yang sama,
   * jadi nama ini baru berbeda antar orang kalau mereka login pakai akun
   * masing-masing (AUTO_LOGIN dimatikan).
   */
  const [namaPengirim, setNamaPengirim] = useState<string | null>(null);
  useEffect(() => {
    let batal = false;
    fetch('/api/me', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        const nama = json?.user?.nama_lengkap || json?.user?.username;
        if (!batal && typeof nama === 'string' && nama) setNamaPengirim(nama);
      })
      .catch(() => {
        // Biarkan null: pengirim kembali ke 'Kamu'.
      });
    return () => {
      batal = true;
    };
  }, []);
  const [kartuTambahan, setKartuTambahan] = useState<KartuPdff[]>([]);
  const [pindah, setPindah] = useState<Record<string, string>>({});
  /**
   * Kartu dari database (lapisan data, 2026-10-27). Null = belum/gagal
   * dimuat: papan memakai kartu contoh seperti semula. Begitu muat berhasil,
   * daftar server MENGGANTIKAN contoh — seed memakai id contoh yang sama,
   * jadi tidak ada kartu ganda.
   */
  const [kartuServer, setKartuServer] = useState<KartuPdff[] | null>(null);
  /**
   * Papan yang datanya sedang dipegang `kartuServer`. Dibandingkan dengan
   * `sumber` saat render: begitu papan berganti, daftar server lama tidak
   * boleh tampil — dan tidak boleh tersimpan ke papan yang salah — sampai
   * muatan papan baru tiba.
   */
  const [sumberTermuat, setSumberTermuat] = useState<string | null>(null);
  /** Cuplikan terakhir yang tersimpan per id — penanda "sudah sinkron". */
  const cuplikanTersimpan = useRef(new Map<string, string>());
  /**
   * Id kartu yang sudah pernah tersimpan lewat autosave (kartu baru di
   * papan yang tersambung). Versi state dari cuplikan di atas, supaya
   * banner/gembok upload-Kunci ikut terbuka begitu simpan pertama
   * berhasil — ref saja tidak memicu render ulang.
   */
  const [idTersimpan, setIdTersimpan] = useState<ReadonlySet<string>>(new Set());
  /**
   * Antrean mutasi bukti/Kunci: SATU-SATU, tidak paralel. Token CSRF
   * dirotasi server setelah tiap mutasi; dua mutasi bersamaan (multi-
   * upload, centang Kunci cepat, hapus berkas) membuat yang kedua
   * membawa token hangus.
   */
  const antreanMutasi = useRef<Promise<unknown>>(Promise.resolve());
  const antreMutasi = useCallback(<T,>(kerja: () => Promise<T>): Promise<T> => {
    const hasil = antreanMutasi.current.then(kerja, kerja);
    antreanMutasi.current = hasil.catch(() => {});
    return hasil;
  }, []);
  // Cari + filter papan (permintaan pemilik 2026-10-27): teks cari, vendor,
  // dan status draft. Filter multi-pilih per dimensi, seperti filter di
  // halaman Register: array kosong = dimensi itu tidak menyaring. Hidup di
  // sini (bukan di halaman) karena kartu tambahan + `daftarVendor` juga
  // hidup di sini.
  const [cari, setCari] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const jumlahFilterAktif = vendorFilter.length + statusFilter.length;
  const filterAktif = cari.trim() !== '' || jumlahFilterAktif > 0;
  const alihFilter = (daftar: string[], nilai: string) =>
    daftar.includes(nilai) ? daftar.filter((v) => v !== nilai) : [...daftar, nilai];
  // Dimulai dari `CUTTING_PCS_CONTOH` — data pratinjau, bukan database.
  // Kartu contoh yang sudah lewat Cutting membawa pcs-nya; yang belum sampai
  // mulai dari kosong. Disalin per kartu supaya state tidak menulis ke
  // konstantanya (pola yang sama dengan `kedatangan` di bawah).
  const [cuttingPcs, setCuttingPcs] = useState<CuttingPcs>(() =>
    Object.fromEntries(Object.entries(CUTTING_PCS_CONTOH).map(([id, isi]) => [id, { ...isi }]))
  );
  /**
   * Baris bahan yang sudah DIKUNCI di Prepare — centang per baris (fany
   * 2026-11-10: checklist jadi syarat Lanjut ke Cutting, semua baris harus
   * dikunci dulu). Mulai dari kosong: tidak ada kartu contoh yang membawa
   * kunci, jadi semua kartu di Prepare mulai dari 0 terkunci.
   *
   * Disimpan di luar kartu, sama seperti `cuttingPcs` — dan sama seperti
   * itu pula, kunci ini baru hidup di sesi ini: belum ada kolomnya di baris
   * simpanan (`kartuKeBaris`), jadi belum ikut tersimpan ke server saat
   * seam-nya aktif. Kolomnya urusan lapisan data, bukan popup ini.
   */
  const [bahanTerkunci, setBahanTerkunci] = useState<BahanTerkunci>(() => ({}));
  // Bukti TIDAK di-seed dari contoh: isinya dimuat dari
  // /api/live-semua/files per kartu. Gagal muat/DDL belum jalan = store
  // kosong + banner error, bukan bukti contoh yang membuka gerbang stage.
  const [buktiCutting, setBuktiCutting] = useState<BuktiCutting>({});
  /**
   * Bukti kalkulasi HPP — store TERPISAH dari `buktiCutting`.
   *
   * Bukan dua nama untuk satu state: `ringkasCutting` membaca `buktiCutting`
   * untuk menghitung apakah kartu boleh keluar dari stage Cutting, jadi
   * Bukti HPP yang ikut di sana akan membuat kartu Cutting terlihat selesai
   * tanpa bukti potong yang sah. Bentuk dan aturannya sama, asalnya tidak.
   */
  const [buktiHpp, setBuktiHpp] = useState<BuktiHppPrice>({});
  /**
   * Bukti tiga tahap akhir — store KETIGA, terpisah dari dua di atas.
   *
   * Id jenisnya sudah berbeda per tahap (`invoiceLogistic` vs `uploadPos`),
   * jadi tidak ada berkas yang bisa terhitung dua kali. Yang membuatnya harus
   * terpisah tetap sama: `ringkasCutting` membaca `buktiCutting` sebagai syarat
   * keluar dari Cutting, dan berkas dari tahap ini tidak boleh ikut ke sana.
   */
  const [buktiTahap, setBuktiTahap] = useState<BuktiTahapAkhir>({});
  /**
   * Bukti penerimaan (stage Receive) — store KEEMPAT.
   *
   * Terpisah dari `buktiTahap` bukan karena id-nya bentrok, melainkan karena
   * `SeksiFinanceValidate` menggabungkan tiga store lain jadi satu peta untuk
   * menghitung temuan. Foto barang datang yang ikut ke peta itu akan muncul
   * sebagai bukti di tahap yang tidak pernah mengunggahnya.
   */
  const [buktiReceive, setBuktiReceive] = useState<BuktiReceive>({});
  /**
   * Kedatangan barang per kartu (stage Receive).
   *
   * Dimulai dari `KEDATANGAN_CONTOH` — data pratinjau, bukan database. Yang
   * diketik orang di popup ditumpuk di atasnya, sama seperti `tahapAkhir`:
   * kartu contoh yang sudah punya riwayat tetap menampilkannya, dan kartu yang
   * belum punya mulai dari kosong.
   *
   * BUKAN di dalam `KartuPdff`. Kalau kedatangan disimpan di kartu, tiap
   * ketikan di formulir penerimaan berarti menyalin seluruh kartu — dan kartu
   * itu juga dibaca kolom kanban, jadi satu ketikan di popup akan me-render
   * ulang seluruh papan.
   */
  const [kedatangan, setKedatangan] = useState<KedatanganKartu>(() =>
    Object.fromEntries(Object.entries(KEDATANGAN_CONTOH).map(([id, isi]) => [id, [...isi]]))
  );
  /**
   * Isian tiga tahap akhir (kode shipment, tanggal, flow, jumlah upload POS).
   *
   * Disimpan di luar kartu, sama seperti `cuttingPcs`: kartu di
   * `data-kanban.ts` adalah data pratinjau, dan yang diketik orang di popup
   * tidak boleh ikut menulis ke sana — kalau iya, tiap kartu perlu salinannya
   * sendiri dan angka hasil ketik orang hilang begitu halamannya dimuat ulang.
   *
   * Nilainya ditumpuk di ATAS `kartu.tahapAkhir` saat dibaca, jadi kartu contoh
   * yang sudah punya isinya tetap menampilkan isinya, dan yang belum punya
   * mulai dari kosong.
   */
  const [tahapAkhir, setTahapAkhir] = useState<Record<string, DataTahapAkhir>>({});
  /**
   * Kartu yang sudah diubah dari popup (vendor, plan qty, draft, diskusi).
   *
   * Disimpan sebagai kartu UTUH per id, lalu ditumpuk di `semua` — pola yang
   * sama dengan `tahapAkhir`: array sumber (`kartu`, `kartuTambahan`) tidak
   * pernah ditulis, jadi data pratinjau di `data-kanban.ts` tetap murni dan
   * kartu yang sama terlihat sama di kolom papan maupun di popupnya. Bedanya
   * dengan `tahapAkhir`: yang ditumpuk di sini adalah field kartu sendiri
   * (`draft`, `diskusi`, vendor, plan qty), karena brief memintanya menempel
   * di objek kartu — bukan store terpisah per jenis isian.
   */
  const [kartuUbah, setKartuUbah] = useState<Record<string, KartuPdff>>({});
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [kembalikan, setKembalikan] = useState<KembalikanCutting>({});
  /**
   * Stage yang sudah dilewati tiap kartu — penentu "terkunci total" di tiga
   * tahap akhir.
   *
   * Diisi saat kartu MENINGGALKAN sebuah stage, dan tidak pernah dikosongkan:
   * kartu yang sudah lewat Invoice Logistic membawa jejak itu seterusnya.
   *
   * BUKAN diturunkan dari `stage`, dengan alasan yang sama seperti
   * `disetujuiCutting`: kartu contoh bawaan sudah duduk di 'upload' dan
   * 'invoice-product' tanpa pernah melewati apa pun, dan mengunci mereka akan
   * membekukan data yang justru sedang didemokan.
   */
  const [sudahLewat, setSudahLewat] = useState<Record<string, string[]>>({});
  /**
   * Id temuan Finance Validate yang sudah ditutup, per kartu.
   *
   * Yang disimpan HANYA id-nya, bukan temuan itu sendiri: temuannya dihitung
   * ulang dari data tiap kali popup dibuka (`temuan.ts`), jadi temuan yang
   * sudah tidak berlaku hilang sendiri. Menyimpan salinan temuan berarti
   * menyimpan yang bisa basi — dan temuan basi terus menahan kartu tanpa
   * alasan yang bisa dilihat di layar.
   *
   * Tidak dikosongkan saat kartu pindah: kartu yang sudah lewat Finance
   * Validate tetap membawa riwayat temuannya, sama seperti `sudahLewat`.
   */
  const [temuanTertutup, setTemuanTertutup] = useState<Record<string, string[]>>({});
  // Kartu yang Cutting-nya sudah pernah disetujui. BUKAN diturunkan dari
  // `pindah`: kartu contoh bawaan sudah datang dengan `stage: 'receive'`
  // tanpa pernah ada approve Cutting untuk mereka, dan menjadikannya
  // terkunci akan membekukan data yang justru sedang didemokan — tanpa
  // tombol Kembalikan pun, karena tidak ada jejak pengembaliannya.
  const [disetujuiCutting, setDisetujuiCutting] = useState<Record<string, boolean>>({});
  /** Error muat/unggah bukti + Kunci — ditampilkan jujur, ada Coba lagi. */
  const [galatBukti, setGalatBukti] = useState<string | null>(null);
  /** Error simpan kartu ke database (autosave). */
  const [galatSimpan, setGalatSimpan] = useState<string | null>(null);
  const [ulangSimpan, setUlangSimpan] = useState(0);
  const [memuatPapan, setMemuatPapan] = useState(true);

  /**
   * Muat berkas bukti (4 store) + checklist Kunci untuk kartu-kartu server.
   * Gagal (termasuk 503 DDL_BELUM_JALAN) = banner error + store kosong;
   * tidak ada bukti contoh yang disisipkan sebagai pengganti.
   */
  const muatBerkasDanKunci = useCallback(async (ids: string[]) => {
    try {
      const [kunci, ...perKartu] = await Promise.all([
        muatKunci(),
        ...ids.map((id) => muatBerkas('fulfillment', id)),
      ]);
      const cutting: BuktiCutting = {};
      const hpp: BuktiHppPrice = {};
      const tahap: BuktiTahapAkhir = {};
      const receive: BuktiReceive = {};
      ids.forEach((id, i) => {
        const g = kelompokkanBerkas(perKartu[i]);
        if (Object.keys(g.buktiCutting).length > 0) cutting[id] = g.buktiCutting;
        if (Object.keys(g.buktiHpp).length > 0) hpp[id] = g.buktiHpp;
        if (Object.keys(g.buktiTahap).length > 0) tahap[id] = g.buktiTahap;
        if (Object.keys(g.buktiReceive).length > 0) receive[id] = g.buktiReceive;
      });
      setBahanTerkunci(kunci);
      setBuktiCutting(cutting);
      setBuktiHpp(hpp);
      setBuktiTahap(tahap);
      setBuktiReceive(receive);
      setGalatBukti(null);
    } catch (e) {
      setGalatBukti(`Gagal memuat bukti & Kunci dari database: ${pesanGalat(e)}`);
    }
  }, []);

  // Muat kartu dari database saat papan dibuka/berganti. Gagal (tabel belum
  // dibuat, backend mati) = tetap tampil dengan data contoh berlabel
  // "contoh"; `sumberTermuat` tidak ikut maju sehingga effect simpan di
  // bawah tidak menulis apa pun.
  useEffect(() => {
    let batal = false;
    muatKartu(sumber)
      .then(({ kartu: dimuat, simpanan, tabelBelumAda }) => {
        if (batal) return;
        setMemuatPapan(false);
        if (tabelBelumAda) {
          setGalatBukti(
            'Tabel kartu fulfillment belum ada di database — papan menampilkan kartu contoh dan bukti/Kunci belum persisten.'
          );
          return;
        }
        // Isi store terpisah dari barisnya, supaya pcs cutting, kedatangan,
        // dan riwayat kembalikan yang tersimpan ikut kembali ke layar.
        const dariSimpanan = <T,>(
          pilih: (s: (typeof simpanan)[string]) => T,
        ): Record<string, T> =>
          Object.fromEntries(
            Object.entries(simpanan).map(([id, s]) => [id, pilih(s)]),
          );
        setCuttingPcs((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.cuttingPcs),
        }));
        setKedatangan((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.kedatangan),
        }));
        setKembalikan((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.riwayatKembalikan),
        }));
        setDisetujuiCutting((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.disetujuiCutting),
        }));
        setSudahLewat((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.sudahLewat),
        }));
        setTemuanTertutup((sebelum) => ({
          ...sebelum,
          ...dariSimpanan((s) => s.temuanTertutup),
        }));
        setIdTersimpan(new Set());
        cuplikanTersimpan.current = new Map(
          dimuat.map((k) => [
            k.id,
            JSON.stringify(kartuKeBaris(k, sumber, simpanan[k.id])),
          ]),
        );
        setKartuServer(dimuat);
        setSumberTermuat(sumber);
        void muatBerkasDanKunci(dimuat.map((k) => k.id));
      })
      .catch((e) => {
        if (batal) return;
        setMemuatPapan(false);
        setGalatBukti(`Gagal memuat kartu dari database: ${pesanGalat(e)}`);
      });
    return () => {
      batal = true;
    };
  }, [sumber, muatBerkasDanKunci]);

  // Daftar server hanya berlaku untuk papan yang memuatnya. Null = belum
  // dimuat / papan sudah berganti: `semua` memakai kartu contoh.
  const kartuEfektif = sumberTermuat === sumber ? kartuServer : null;
  const serverSiap = kartuEfektif !== null;
  /**
   * Kartu yang boleh menulis persisten (bukti/Kunci). Kartu contoh
   * fallback saat muat gagal TIDAK boleh: owner berkasnya tidak ada di
   * server dan buktinya akan membuka gerbang kartu yang tidak ada.
   * Kartu baru di papan tersambung boleh setelah autosave pertamanya
   * berhasil (`idTersimpan`).
   */
  const idServer = useMemo(
    () => new Set((kartuEfektif ?? []).map((k) => k.id)),
    [kartuEfektif],
  );
  const bolehPersist = useCallback(
    (kartuId: string) =>
      kartuBolehPersist({ serverSiap, idServer, idTersimpan, kartuId }),
    [serverSiap, idServer, idTersimpan],
  );
  const alasanPersistNonaktif = serverSiap
    ? 'Kartu ini belum tersimpan di database — upload bukti dan Kunci dinonaktifkan sampai kartu tersimpan.'
    : 'Kartu contoh — data database belum termuat, jadi upload bukti, Kunci, dan simpan persisten dinonaktifkan.';

  // Kartu bawaan + kartu yang baru ditambahkan lewat form, lalu isian tiga
  // tahap akhir yang diketik orang ditumpuk di atasnya.
  //
  // Ditumpuk di SINI, sekali, bukan di dalam popup: seluruh papan membaca
  // `semua`, jadi kartu yang sama harus terlihat sama di kolomnya dan di
  // popupnya. Kalau penumpukan itu dilakukan di popup, kartu di papan tetap
  // membawa `tahapAkhir` yang lama dan dua tempat itu bisa berbeda.
  const semua = useMemo(() => {
    const dasar = [...(kartuEfektif ?? kartu), ...kartuTambahan];
    return dasar.map((k) => {
      const ubahan = tahapAkhir[k.id];
      const ubah = kartuUbah[k.id];
      if (!ubahan && !ubah) return k;
      // Urutan penting: `kartuUbah` dulu, `tahapAkhir` terakhir. Kartu ubah
      // menyimpan salinan kartu utuh dari saat diubah — termasuk
      // `tahapAkhir` saat itu. Kalau urutannya dibalik, isian tahap akhir
      // yang diketik SETELAH kartu diubah akan tertimpa salinan lama itu.
      // `tahapAkhir` tidak pernah bersentuhan dengan field yang diubah dari
      // popup Propose (vendor, plan qty, draft, diskusi), jadi menumpuknya
      // terakhir tidak menghilangkan apa pun.
      const gabung = ubah ? { ...k, ...ubah } : k;
      return ubahan ? { ...gabung, tahapAkhir: { ...gabung.tahapAkhir, ...ubahan } } : gabung;
    });
  }, [kartu, kartuEfektif, kartuTambahan, tahapAkhir, kartuUbah]);

  // Simpan perubahan kembali ke database, tertunda 1 detik setelah perubahan
  // terakhir — satu efek untuk semua jenis perubahan (pindah stage, edit
  // Propose, ketikan tahap akhir, kedatangan, tutup temuan), bukan satu
  // sisipan di tiap handler. Hanya kartu yang isinya berubah dari cuplikan
  // terakhir yang dikirim; gagal simpan dibiarkan untuk perubahan berikutnya
  // (cuplikannya tidak ikut maju), dan papan tidak pernah rusak karenanya.
  // Stage yang dikirim adalah stage efektif (`pindah` menumpuk `stage`
  // kartu), sama seperti yang dihitung `stageKartu` untuk kolom papan.
  useEffect(() => {
    if (!serverSiap) return;
    const timer = setTimeout(() => {
      for (const k of semua) {
        const baris = kartuKeBaris(k, sumber, {
          cuttingPcs: cuttingPcs[k.id] ?? {},
          kedatangan: kedatangan[k.id] ?? [],
          riwayatKembalikan: kembalikan[k.id] ?? [],
          disetujuiCutting: disetujuiCutting[k.id] ?? false,
          sudahLewat: sudahLewat[k.id] ?? [],
          temuanTertutup: temuanTertutup[k.id] ?? [],
        });
        baris.stage = pindah[k.id] ?? k.stage;
        const cuplikan = JSON.stringify(baris);
        if (cuplikanTersimpan.current.get(k.id) === cuplikan) continue;
        simpanKartu(baris)
          .then(() => {
            cuplikanTersimpan.current.set(k.id, cuplikan);
            setIdTersimpan((lama) => (lama.has(k.id) ? lama : new Set(lama).add(k.id)));
            setGalatSimpan(null);
          })
          .catch((e) => {
            // Cuplikan tidak maju, jadi Coba lagi mengirim ulang kartu ini.
            setGalatSimpan(
              `Gagal menyimpan kartu ${k.workcode} ke database: ${pesanGalat(e)} — perubahan belum tersimpan.`
            );
          });
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    semua,
    serverSiap,
    sumber,
    pindah,
    cuttingPcs,
    kedatangan,
    kembalikan,
    disetujuiCutting,
    sudahLewat,
    temuanTertutup,
    ulangSimpan,
  ]);

  // Cari mencocokkan nama produk + workcode; filter vendor memakai nama
  // vendor kartu; filter status memakai flag draft. Diterapkan HANYA di
  // `kolom` (yang tampil), bukan di `semua` — logika popup/stage tetap
  // melihat seluruh kartu, termasuk yang sedang terfilter.
  const kataKunci = cari.trim().toLowerCase();
  const lolosFilter = useCallback(
    (k: KartuPdff) =>
      (kataKunci === '' ||
        k.productName.toLowerCase().includes(kataKunci) ||
        k.workcode.toLowerCase().includes(kataKunci)) &&
      (vendorFilter.length === 0 || vendorFilter.includes(k.namaVendor)) &&
      (statusFilter.length === 0 ||
        (k.draft === true
          ? statusFilter.includes(STATUS_DRAFT)
          : statusFilter.includes(STATUS_TERSIMPAN))),
    [kataKunci, vendorFilter, statusFilter]
  );

  const kolom = useMemo(
    () =>
      Object.fromEntries(
        stages.map((s) => [
          s.id,
          semua.filter(
            (k) => stageKartu(k.id, semua, pindah, stages) === s.id && lolosFilter(k)
          ),
        ])
      ) as Record<string, KartuPdff[]>,
    [stages, semua, pindah, lolosFilter]
  );

  /** Jumlah kartu yang tampil setelah cari/filter — untuk hitungan baris toolbar. */
  const tampil = stages.reduce((n, s) => n + (kolom[s.id] ?? []).length, 0);

  /**
   * Opsi dropdown Vendor di panel kiri: nama vendor yang sudah ada di
   * kartu-kartu papan, ditambah "Livou" (nilai bawaan form). '—' dibuang:
   * itu penanda "belum diisi" dari form, bukan nama vendor.
   */
  const daftarVendor = useMemo(
    () =>
      Array.from(
        new Set([...semua.map((k) => k.namaVendor).filter((v) => v && v !== '—'), 'Livou'])
      ),
    [semua]
  );
  /**
   * Pasangan vendor → kategori yang sudah ada di data kartu (menang yang
   * pertama). Dipakai pengisian otomatis kategori: vendor yang tidak ada di
   * sini TIDAK ditebak kategorinya — pengguna memilih sendiri, disiplin yang
   * sama dengan `vendorCocok` di form.
   */
  const petaVendor = useMemo(() => {
    const peta: Record<string, string> = {};
    for (const k of semua) {
      if (k.namaVendor && k.kategoriVendor && !(k.namaVendor in peta)) {
        peta[k.namaVendor] = k.kategoriVendor;
      }
    }
    return peta;
  }, [semua]);

  const kartuTerbuka = terbukaId ? semua.find((k) => k.id === terbukaId) : undefined;
  const stageTerbuka = kartuTerbuka
    ? stages.find((s) => s.id === stageKartu(kartuTerbuka.id, semua, pindah, stages))
    : undefined;
  const stageSetelahTerbuka = stageTerbuka ? stageSetelah(stages, stageTerbuka.id) : undefined;

  /**
   * Cap waktu untuk entri diskusi, sudah berbentuk tampil ("26 Okt 2026",
   * "15:40"). Jam dirakit manual, bukan `toLocaleTimeString('id-ID')`:
   * pemisah jam di locale itu bertitik ("15.40") di sebagian runtime, dan
   * bubble chat harus membaca "15:40" di mana pun.
   */
  const capWaktu = () => {
    const d = new Date();
    const jam = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const tanggal = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    return { tanggal, jam };
  };
  const tambahBreaker = (k: KartuPdff, teks: string, patch?: Partial<KartuPdff>) => {
    const { tanggal, jam } = capWaktu();
    // Breaker MENCATAT siapa yang memindahkan (fany 2026-10-30): chip di
    // diskusi menampilkan nama pemindahnya. Fallback 'Kamu' sama seperti
    // pesan baru (baris 736) — sebelum nama akun dimuat, dan sebelum ada
    // akun user sungguhan (saat ini semua orang 'admin').
    const entri = {
      id: `b-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      tipe: 'breaker' as const,
      pengirim: namaPengirim ?? 'Kamu',
      teks: `${teks} • ${tanggal} · ${jam}`,
      waktu: jam,
      tanggal,
    };
    // `patch` (mis. draft:true untuk tolak) HARUS menumpang pembaruan yang
    // sama: dua setKartuUbah berurutan yang sama-sama menyebar `k` yang
    // sudah basi akan saling menghapus — yang kedua menimpa diskusi yang
    // baru ditulis yang pertama.
    setKartuUbah((lama) => ({
      ...lama,
      [k.id]: { ...k, ...patch, diskusi: [...(k.diskusi ?? []), entri] },
    }));
  };

  /**
   * Handler bukti satu store: unggah/hapus LANGSUNG ke API, state diganti
   * dari metadata server. Gagal = banner error dan store tidak berubah,
   * jadi gerbang stage tidak pernah terbuka oleh berkas yang tidak ada.
   */
  const handlerBukti = (
    store: StoreBukti,
    isi: BuktiCutting,
    setIsi: React.Dispatch<React.SetStateAction<BuktiCutting>>
  ) => ({
    tambah: (k: KartuPdff, jenis: string, berkas: File, kedatanganId?: string) => {
      if (!bolehPersist(k.id)) {
        setGalatBukti(alasanPersistNonaktif);
        return Promise.resolve();
      }
      return antreMutasi(async () => {
        try {
          const meta = await unggahBerkas({
            ownerType: 'fulfillment',
            ownerId: k.id,
            store,
            jenis,
            kedatanganId,
            file: berkas,
          });
          setIsi((lama) => tambahMetadata(lama, k.id, jenis, meta));
          if (store === 'buktiReceive' && kedatanganId) {
            // Receipt terkait ikut mencatat bukti ini (jenis label + nama),
            // supaya detail receipt menampilkannya walau metadata belum
            // termuat ulang.
            const label = jenis === 'surat-jalan' ? 'Surat Jalan' : 'Bukti Terima';
            setKedatangan((lama) => ({
              ...lama,
              [k.id]: (lama[k.id] ?? []).map((kd) =>
                kd.id === kedatanganId &&
                !(kd.bukti ?? []).some((b) => b.nama === meta.nama && b.jenis === label)
                  ? { ...kd, bukti: [...(kd.bukti ?? []), { jenis: label, nama: meta.nama }] }
                  : kd
              ),
            }));
          }
          setGalatBukti(null);
        } catch (e) {
          setGalatBukti(`Gagal mengunggah bukti: ${pesanGalat(e)}`);
        }
      });
    },
    hapus: (k: KartuPdff, jenis: string, idAtauNama: string) => {
      if (!bolehPersist(k.id)) {
        setGalatBukti(alasanPersistNonaktif);
        return Promise.resolve();
      }
      const berkas = (isi[k.id]?.[jenis] ?? []).find(
        (b) => b.id === idAtauNama || b.nama === idAtauNama
      );
      if (!berkas?.id) {
        setGalatBukti('Berkas ini tidak punya id server, tidak bisa dihapus dari database.');
        return Promise.resolve();
      }
      return antreMutasi(async () => {
        try {
          await hapusBerkas(berkas.id as string);
          setIsi((lama) => buangMetadata(lama, k.id, jenis, berkas.id as string));
          if (store === 'buktiReceive' && berkas.kedatanganId) {
            setKedatangan((lama) => ({
              ...lama,
              [k.id]: (lama[k.id] ?? []).map((kd) =>
                kd.id === berkas.kedatanganId
                  ? { ...kd, bukti: (kd.bukti ?? []).filter((b) => b.nama !== berkas.nama) }
                  : kd
              ),
            }));
          }
          setGalatBukti(null);
        } catch (e) {
          setGalatBukti(`Gagal menghapus bukti: ${pesanGalat(e)}`);
        }
      });
    },
  });
  const buktiCuttingHandler = handlerBukti('buktiCutting', buktiCutting, setBuktiCutting);
  const buktiHppHandler = handlerBukti('buktiHpp', buktiHpp, setBuktiHpp);
  const buktiTahapHandler = handlerBukti('buktiTahap', buktiTahap, setBuktiTahap);
  const buktiReceiveHandler = handlerBukti('buktiReceive', buktiReceive, setBuktiReceive);

  const aksi: AksiStage = {
    approve: (k) => {
      // Tujuan diambil dari urutan kolom papan, bukan ditulis 'prepare': papan
      // White Label tidak punya Prepare, kolom setelah Propose di sana Invoice
      // Logistic. Menulis 'prepare' di sini membuat kartunya lenyap dari papan
      // begitu di-approve — tanpa error.
      const tujuan = stageSetelah(stages, 'propose');
      if (tujuan) {
        tambahBreaker(k, `Disetujui, lanjut ke ${tujuan.label}.`);
        setPindah((lama) => ({ ...lama, [k.id]: tujuan.id }));
      }
      setTerbukaId(null);
    },
    tolak: (k) => {
      // Cerminan `kembalikanCutting`: usulan yang ditolak kembali menjadi
      // draft supaya bisa diperbaiki, dengan jejak breaker di diskusi.
      // Kartu tetap di Propose — tidak ada stage sebelumnya untuk kembali.
      tambahBreaker(k, 'Ditolak, kembali ke draft.', { draft: true });
      setTerbukaId(null);
    },
    lanjutStage: (k) => {
      // Sama: tujuan selalu kolom berikutnya DI PAPAN INI. Di papan White Label
      // kolom setelah Prepare tidak ada — kartunya langsung dari Propose ke
      // Invoice Logistic.
      const sekarang = stageKartu(k.id, semua, pindah, stages);
      const tujuan = stageSetelah(stages, sekarang);
      // Hanya lewat Cutting yang mengunci data Cutting. Menandainya di tahap
      // lain akan mengunci angka yang tidak pernah disetujui siapa pun.
      if (sekarang === 'cutting') setDisetujuiCutting((lama) => ({ ...lama, [k.id]: true }));
      // Tiga tahap akhir terkunci total: yang dilewati dicatat di sini, saat
      // kartunya benar-benar meninggalkannya. Tahap lain tidak ikut dicatat —
      // daftar ini khusus penjaga tahap akhir, dan mencampurnya dengan stage
      // yang punya mekanisme sendiri (Cutting) membuat dua aturan berbeda
      // terlihat seperti satu.
      if (sekarang === 'invoice-logistic' || sekarang === 'invoice-product' || sekarang === 'upload') {
        setSudahLewat((lama) => {
          const punya = lama[k.id] ?? [];
          return punya.includes(sekarang) ? lama : { ...lama, [k.id]: [...punya, sekarang] };
        });
      }
      if (tujuan) {
        tambahBreaker(k, `Pindah ke ${tujuan.label}.`);
        setPindah((lama) => ({ ...lama, [k.id]: tujuan.id }));
      }
      setTerbukaId(null);
    },
    kembalikanCutting: (k, alasan) => {
      // Q11: approve Cutting tidak mencatat siapa yang menyetujuinya (Q1),
      // jadi satu-satunya cara tahu angkanya pernah diubah adalah jejak
      // pengembalian ini. Tiga hal dicatat — kapan, alasan, dan total pcs
      // saat itu — supaya selisihnya dengan angka akhir bisa dibaca langsung.
      const totalPcs = ringkasCutting(k, cuttingPcs, buktiCutting).totalPcs;
      setKembalikan((lama) => ({
        ...lama,
        [k.id]: [...(lama[k.id] ?? []), { waktu: new Date().toISOString(), alasan, totalPcs }],
      }));
      tambahBreaker(k, 'Kembali ke Cutting.');
      setPindah((lama) => ({ ...lama, [k.id]: 'cutting' }));
      setTerbukaId(null);
    },
    isiCutting: (k, kunci, pcs) => {
      setCuttingPcs((lama) => {
        const isiKartu: Record<string, number> = { ...(lama[k.id] ?? {}) };
        // NaN berarti kotak dikosongkan. Kunci DIHAPUS, bukan diisi NaN: kunci
        // yang masih ada dengan nilai NaN akan lolos pemeriksaan "sudah
        // terisi" di ringkasan, dan gerbangnya terbuka untuk varian yang
        // belum diisi. Lihat catatan di `ringkasCutting()`.
        if (Number.isNaN(pcs)) delete isiKartu[kunci];
        else isiKartu[kunci] = pcs;
        return { ...lama, [k.id]: isiKartu };
      });
    },
    ubahKunciBahan: (k, kunci, ya) => {
      if (!bolehPersist(k.id)) {
        setGalatBukti(alasanPersistNonaktif);
        return Promise.resolve();
      }
      // Toggle ATOMIC satu kunci di server, state dari responsnya.
      // Server dulu, state kemudian: gate/badge Prepare membaca state
      // ini, jadi centang yang gagal tersimpan tidak boleh membuka
      // gerbang. Lewat antrean mutasi yang sama dengan upload bukti
      // supaya rotasi CSRF tidak saling menghanguskan.
      return antreMutasi(() => toggleKunci(k.id, kunci, ya))
        .then((tersimpan) => {
          setBahanTerkunci((lama) => ({
            ...lama,
            [k.id]: Object.fromEntries(tersimpan.map((x) => [x, true as const])),
          }));
          setGalatBukti(null);
        })
        .catch((e) => {
          setGalatBukti(`Gagal menyimpan Kunci: ${pesanGalat(e)}`);
        });
    },
    tambahBukti: buktiCuttingHandler.tambah,
    hapusBukti: buktiCuttingHandler.hapus,
    tambahBuktiHpp: buktiHppHandler.tambah,
    hapusBuktiHpp: buktiHppHandler.hapus,
    tambahBuktiTahap: buktiTahapHandler.tambah,
    hapusBuktiTahap: buktiTahapHandler.hapus,
    tambahBuktiReceive: buktiReceiveHandler.tambah,
    hapusBuktiReceive: buktiReceiveHandler.hapus,
    simpanKedatangan: (k, dataMentah) =>
      setKedatangan((lama) => {
        // Id stabil dipastikan di sini juga: bukti Receive mengait lewat id
        // ini dan simpan kartu mempertahankannya.
        const data = pastikanIdKedatangan(k.id, dataMentah);
        const punya = lama[k.id] ?? [];
        // Dicocokkan lewat `urut`, bukan posisi di array: yang dikirim dari
        // formulir adalah salinan satu kedatangan, dan mencarinya berdasarkan
        // indeks berarti satu baris yang terhapus di tempat lain menggeser
        // seluruh sisanya — lalu penerimaan yang salah yang ikut tertimpa.
        const ada = punya.some((x) => x.urut === data.urut);
        const baru = ada ? punya.map((x) => (x.urut === data.urut ? data : x)) : [...punya, data];
        return { ...lama, [k.id]: baru };
      }),
    hapusKedatangan: (k, urut) => {
      const dibuang = (kedatangan[k.id] ?? []).find((x) => x.urut === urut);
      setKedatangan((lama) => ({
        ...lama,
        [k.id]: (lama[k.id] ?? []).filter((x) => x.urut !== urut),
      }));
      // Berkas bukti receipt yang dibuang ikut dihapus dari server supaya
      // tidak yatim; gagal hapus dilaporkan, bukan didiamkan.
      if (dibuang?.id && bolehPersist(k.id)) {
        const berkas = Object.values(buktiReceive[k.id] ?? {})
          .flat()
          .filter((b) => b.kedatanganId === dibuang.id && b.id);
        // Berurutan lewat antrean mutasi (rotasi CSRF), bukan paralel.
        void antreMutasi(async () => {
          for (const b of berkas) {
            try {
              await hapusBerkas(b.id as string);
              setBuktiReceive((lama) => {
                let hasil = lama;
                for (const jenis of Object.keys(lama[k.id] ?? {})) {
                  hasil = buangMetadata(hasil, k.id, jenis, b.id as string);
                }
                return hasil;
              });
            } catch (e) {
              setGalatBukti(`Draft dibuang, berkas buktinya gagal dihapus: ${pesanGalat(e)}`);
            }
          }
        });
      }
    },
    tutupTemuan: (k, id) =>
      setTemuanTertutup((lama) => {
        const punya = lama[k.id] ?? [];
        // Menutup dua kali tidak menambah apa-apa, dan daftar yang tumbuh
        // tanpa batas membuat "berapa temuan yang sudah ditutup" tidak lagi
        // bisa dibaca dari panjangnya.
        return punya.includes(id) ? lama : { ...lama, [k.id]: [...punya, id] };
      }),
    // Lima handler tampilan detail 3 panel. Semuanya menulis lewat
    // `kartuUbah` (kartu utuh per id) — lihat catatan di state itu — dan
    // semuanya memakai `k` dari popup, yang SUDAH gabungan `semua`, jadi
    // tidak ada yang tertimpa oleh penumpukan di `semua`.
    ubahVendor: (k, namaVendor, kategoriVendor) =>
      setKartuUbah((lama) => ({ ...lama, [k.id]: { ...k, namaVendor, kategoriVendor } })),
    ubahOngkosJahit: (k, perPcs) =>
      setKartuUbah((lama) => ({
        ...lama,
        [k.id]: {
          ...k,
          detail: {
            ...k.detail,
            ongkosJahit: perPcs === undefined ? undefined : { perPcs },
          },
        },
      })),
    ubahPricingHargaJual: (k, pricingHargaJual) =>
      setKartuUbah((lama) => ({
        ...lama,
        [k.id]: {
          ...k,
          detail: {
            ...k.detail,
            pricingHargaJual,
          },
        },
      })),
    ubahPlanQty: (k, kunci, qty) => {
      // Pencocokan kunci meniru `barisVarian()` di `data-kanban.ts` persis:
      // `${kode}|${ukuran}`, dengan `#n` untuk duplikat ke-n. Menghitung
      // ulang di sini (bukan mengimpor barisnya) karena yang diubah adalah
      // struktur `warna` di dalam kartu, dan barisnya sendiri tidak membawa
      // posisi — hanya kuncinya.
      const nomor = new Map<string, number>();
      const warnaBaru = k.detail.warna.map((w) => ({
        ...w,
        pcs: w.pcs.map((p) => {
          const teks = `${w.kode}|${p.ukuran}`;
          const ke = (nomor.get(teks) ?? 0) + 1;
          nomor.set(teks, ke);
          const kunciBaris = ke === 1 ? teks : `${teks}#${ke}`;
          return kunciBaris === kunci ? { ...p, qty } : p;
        }),
      }));
      setKartuUbah((lama) => ({
        ...lama,
        [k.id]: { ...k, detail: { ...k.detail, warna: warnaBaru } },
      }));
    },
    simpanDraft: (k, draft) =>
      setKartuUbah((lama) => ({ ...lama, [k.id]: { ...k, draft } })),
    kirimDiskusi: (k, teks) => {
      const { tanggal, jam } = capWaktu();
      const entri = {
        id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        tipe: 'pesan' as const,
        pengirim: namaPengirim ?? 'Kamu',
        teks,
        waktu: jam,
        tanggal,
      };
      setKartuUbah((lama) => ({
        ...lama,
        [k.id]: { ...k, diskusi: [...(k.diskusi ?? []), entri] },
      }));
    },
    ubahTahap: (k, kolom, nilai) =>
      setTahapAkhir((lama) => {
        const isi: DataTahapAkhir = { ...(lama[k.id] ?? {}) };
        // `undefined` berarti kolomnya DIKOSONGKAN — kuncinya dihapus, bukan
        // diisi `undefined`. Bedanya nyata saat kolom itu dibaca lagi: kunci
        // yang masih ada dengan nilai `undefined` tetap lolos pemeriksaan
        // "sudah ada isinya" di beberapa tempat, dan kotak yang sudah
        // dikosongkan akan terlihat terisi.
        //
        // Nilainya ditulis lewat `Record<string, ...>`, bukan `isi[kolom]`
        // langsung: `keyof DataTahapAkhir` adalah gabungan semua kuncinya, dan
        // TypeScript tidak bisa membuktikan `nilai` cocok untuk kunci MANA pun
        // secara khusus. Pemanggilnyalah yang tahu kolom mana yang dia ubah —
        // lihat pemanggilan di `PopupKartu.tsx`, yang selalu memasangkan nama
        // kolom dengan jenis nilainya.
        const peta = isi as Record<string, string | number | boolean | KomponenPricingPersen | undefined>;
        if (nilai === undefined) delete peta[kolom];
        else peta[kolom] = nilai;
        return { ...lama, [k.id]: isi };
      }),
  };

  function tambahProduksi(data: DataProduksiBaru, draft: boolean) {
    // Nomor kartu baru diambil dari yang terbesar + 1, bukan dari jumlah kartu:
    // jumlahnya tidak pernah turun, jadi id bisa terpakai dua kali begitu ada
    // kartu yang dihapus.
    const nomorBaru =
      semua.reduce((maks, k) => {
        const n = Number(k.id.replace(/^b-/, ''));
        return Number.isFinite(n) ? Math.max(maks, n) : maks;
      }, 0) + 1;
    // `draft` menempel di kartu sejak lahir: Draft → masih bisa diedit di
    // Propose; Simpan → langsung terkunci. Kartu lama tanpa field ini
    // dianggap tersimpan (lihat `KartuPdff.draft`).
    const idBaru = `b-${nomorBaru}`;
    setKartuTambahan((lama) => [...lama, { ...kartuBaru(idBaru, data, sumber), draft }]);
    // Id dikembalikan supaya pemanggil bisa langsung membuka kartu barunya —
    // picker "Tambah Produksi" morph geser ke halaman kartu ini, bukan cuma
    // menaruhnya di papan.
    return idBaru;
  }

  return (
    <>
      {/* `onValueChange` sengaja kosong: tidak ada yang bisa dipindahkan dengan
          drag, jadi tidak ada perubahan susunan yang perlu disimpan. Prop ini
          tetap dioper karena `Kanban` mensyaratkannya. */}
      {/* Cari + filter kartu — ikut pola halaman Register (permintaan
          pemilik 2026-10-27, hemat tempat): kotak cari + SATU tombol
          Filter berisi submenu per dimensi (vendor, status), dengan badge
          jumlah filter aktif. Hitungan di ujung kanan baris yang sama
          menjadi hitungan hasil saat ada cari/filter aktif — di sinilah
          tempatnya, bukan di baris tab (keputusan Viladelvia, bisa
          dikoreksi): yang berubah saat mencari/menyaring adalah jumlah
          kartu yang tampil, jadi keterangannya duduk di sebelah kontrolnya.
          Baris ini `shrink-0` supaya tinggi papan (Kanban `flex-1`) tidak
          ikut tertekan saat barisnya membungkus di layar sempit. */}
      {(galatBukti || galatSimpan) && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" />
          <span className="flex-1">{galatBukti ?? galatSimpan}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (galatSimpan) setUlangSimpan((n) => n + 1);
              if (galatBukti && kartuEfektif) {
                void muatBerkasDanKunci(kartuEfektif.map((k) => k.id));
              }
            }}
          >
            Coba lagi
          </Button>
        </div>
      )}
      {!memuatPapan && !serverSiap && (
        <div
          role="alert"
          className="flex shrink-0 flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <TriangleAlert className="size-4 shrink-0" />
          <span className="flex-1">{alasanPersistNonaktif}</span>
        </div>
      )}
      {memuatPapan && (
        <div aria-busy="true" aria-label="Memuat papan" className="flex shrink-0 gap-3 overflow-hidden">
          {stages.slice(0, 5).map((stage) => (
            <div key={stage.id} className="w-[280px] shrink-0 space-y-2 rounded-xl border bg-muted/40 p-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-28 w-full" />
            </div>
          ))}
        </div>
      )}
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <div className="relative w-full max-w-xs sm:w-auto">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama produk atau workcode"
            aria-label="Cari kartu"
            className="pl-8"
          />
        </div>

        {/* Satu tombol Filter, dengan submenu per dimensi — persis seperti
            halaman Register. `DropdownMenuGroup` membungkus isi menu karena
            Base UI menuntut begitu; tanpa itu seluruh halaman putih. */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm" className="gap-2">
                <ListFilter className="h-4 w-4" />
                Filter
                {jumlahFilterAktif > 0 && (
                  <Badge className="ml-0.5 h-5 min-w-5 px-1 tabular-nums">
                    {jumlahFilterAktif}
                  </Badge>
                )}
              </Button>
            }
          />
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Saring papan
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                Vendor
                {vendorFilter.length > 0 && (
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {vendorFilter.length}
                  </span>
                )}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {daftarVendor.length === 0 ? (
                  <DropdownMenuItem disabled>Tidak ada pilihan</DropdownMenuItem>
                ) : (
                  daftarVendor.map((v) => (
                    <DropdownMenuCheckboxItem
                      key={v}
                      checked={vendorFilter.includes(v)}
                      onCheckedChange={() => setVendorFilter(alihFilter(vendorFilter, v))}
                    >
                      {v}
                    </DropdownMenuCheckboxItem>
                  ))
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                Status
                {statusFilter.length > 0 && (
                  <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                    {statusFilter.length}
                  </span>
                )}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {[STATUS_DRAFT, STATUS_TERSIMPAN].map((s) => (
                  <DropdownMenuCheckboxItem
                    key={s}
                    checked={statusFilter.includes(s)}
                    onCheckedChange={() => setStatusFilter(alihFilter(statusFilter, s))}
                  >
                    {s}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {jumlahFilterAktif > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    onClick={() => {
                      setVendorFilter([]);
                      setStatusFilter([]);
                    }}
                    className="justify-center font-medium"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Bersihkan semua filter
                  </DropdownMenuItem>
                </DropdownMenuGroup>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Kata "contoh" hanya jujur saat papan memang sedang memakai data
            contoh (muat database gagal/belum selesai). Begitu kartu datang
            dari database, menyebutnya contoh itu salah — apalagi saat live
            di depan owner (diubah 2026-12-03 atas delegasi pemilik). */}
        <p className="ml-auto text-xs text-muted-foreground tabular-nums">
          {filterAktif
            ? `Menampilkan ${tampil} dari ${semua.length} kartu`
            : `${stages.length} tahap • ${semua.length} kartu${sumberTermuat === sumber ? '' : ' contoh'}`}
        </p>
      </div>

      <Kanban value={kolom} onValueChange={() => {}} getItemValue={(k) => k.id} className="flex min-h-0 flex-1 flex-col">
        {/* `sm:grid-cols-none` wajib ada, meski kelihatannya mubazir.
            Bawaan komponennya `grid auto-rows-fr gap-4 sm:grid-cols-3` —
            papan 3 kolom. `flex` di bawah ini menang atas `grid`, tapi
            `sm:grid-cols-3` TIDAK ikut terhapus: tailwind-merge hanya
            menyelesaikan konflik dalam bucket yang sama, dan varian `sm:`
            dianggap terpisah. Sekarang ia tidak berpengaruh (template kolom
            tidak berlaku pada flex), tapi begitu seseorang menghapus `flex`,
            papan langsung berubah jadi 3 kolom tanpa ada yang menyadarinya.
            Karena itu dimatikan terang-terangan. */}
        <KanbanBoard className="flex min-h-0 flex-1 items-stretch gap-3 overflow-x-auto pb-4 sm:grid-cols-none">
          {stages.map((s) => {
            const isi = kolom[s.id] ?? [];
            return (
              <KanbanColumn
                key={s.id}
                value={s.id}
                className="flex min-h-0 w-[280px] shrink-0 flex-col gap-0 rounded-xl border bg-muted/40"
              >
                <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    {/* Titik warna tahap. ReUI tidak mewarnai kolomnya sendiri —
                        contoh resminya pun menambahkan penanda seperti ini per
                        kolom — jadi warna dipasang di sini, bukan di komponen
                        registry yang akan tertimpa saat diperbarui. */}
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', s.warna)}
                      aria-hidden="true"
                    />
                    <span className="truncate text-xs font-semibold">{s.label}</span>
                  </span>
                  <span className="shrink-0 rounded-full bg-background px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                    {isi.length}
                  </span>
                </div>

                {/* Usulan produksi baru dibuat dari kolom Propose — di situlah
                    usulan lahir. Tombolnya tetap di dalam kolom, bukan di
                    toolbar halaman: pemilik yang melihat kolom kosong langsung
                    tahu caranya mengisi, tanpa harus tahu dulu ada toolbar.
                    owner 28 Sep 2026: posisinya DIPINDAH ke atas kartu, tepat
                    di bawah judul kolom. Di bawah deretan kartu, tombolnya
                    ikut ter-scroll dan hilang ke bawah layar begitu kolomnya
                    panjang — persis di saat kolom itu paling butuh diisi. */}
                {s.id === 'propose' && (
                  <div className="shrink-0 px-2 pb-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start border border-dashed text-muted-foreground"
                      disabled={!serverSiap}
                      title={serverSiap ? undefined : alasanPersistNonaktif}
                      onClick={() => {
                        setGeserMorph(false);
                        setFormTerbuka(true);
                      }}
                    >
                      <Plus /> Tambah Produksi
                    </Button>
                  </div>
                )}

                {/*
                  Scroll per stage (permintaan pemilik 2026-10-26): daftar
                  kartu di tiap kolom mengisi sisa tinggi papan dan
                  meng-scroll sendiri (`overflow-y-auto`) — jadi satu stage
                  bisa di-scroll tanpa menggerakkan seluruh halaman. Judul
                  kolom + tombol Tambah Produksi di atasnya tetap diam
                  (`shrink-0`), hanya kartunya yang bergerak. Rantai
                  tingginya: papan `flex-1 min-h-0` → board `items-stretch`
                  → kolom `min-h-0` → daftar ini `min-h-0 flex-1`. `pt-2`:
                  kartu pertama tidak menempel di tepi atas scroll container,
                  supaya bayangan hover-nya tidak terpotong.
                */}
                <KanbanColumnContent value={s.id} className="min-h-0 flex-1 gap-2 overflow-y-auto px-2 pt-2 pb-2">
                  {isi.map((k) => (
                    <KartuFulfillment
                      key={k.id}
                      kartu={k}
                      stageId={s.id}
                      onBuka={(kartuDibuka) => setTerbukaId(kartuDibuka.id)}
                      konteks={{
                        sumber,
                        cuttingPcs,
                        bahanTerkunci,
                        buktiCutting,
                        buktiHpp,
                        buktiTahap,
                        kedatangan,
                        temuanTertutup,
                        hppLive,
                      }}
                    />
                  ))}

                  {isi.length === 0 && s.id !== 'propose' && (
                    <p className="px-1 py-6 text-center text-[11px] text-muted-foreground">
                      {filterAktif
                        ? 'Tidak ada kartu yang cocok.'
                        : 'Belum ada kartu di tahap ini.'}
                    </p>
                  )}
                </KanbanColumnContent>
              </KanbanColumn>
            );
          })}
        </KanbanBoard>
      </Kanban>

      <PopupKartu
        kartu={kartuTerbuka ?? null}
        stage={stageTerbuka}
        stageBerikutnya={stageSetelahTerbuka}
        sumber={sumber}
        cuttingPcs={cuttingPcs}
        bahanTerkunci={bahanTerkunci}
        buktiCutting={buktiCutting}
        buktiHpp={buktiHpp}
        buktiTahap={buktiTahap}
        buktiReceive={buktiReceive}
        kedatangan={kedatangan}
        renderHpp={(p) => <SeksiHppPrice {...p} />}
        kembalikan={kembalikan}
        disetujuiCutting={disetujuiCutting}
        sudahLewat={sudahLewat}
        temuanTertutup={temuanTertutup}
        hppLive={hppLive}
        aksi={aksi}
        onTutup={() => {
          setTerbukaId(null);
          setGeserMorph(false);
        }}
        daftarVendor={daftarVendor}
        petaVendor={petaVendor}
        namaPengirim={namaPengirim ?? undefined}
        geserMasuk={geserMorph}
        persistNonaktif={
          kartuTerbuka && !bolehPersist(kartuTerbuka.id) ? alasanPersistNonaktif : null
        }
      />

      <FormProduksiBaru
        terbuka={formTerbuka}
        sumber={sumber}
        geserKeluar={geserMorph}
        onTutup={() => setFormTerbuka(false)}
        onSimpan={(data, draft) => {
          // Satu batch state: kartu dibuat, picker ditutup, kartu langsung
          // dibuka — picker keluar ke kiri dan kartu masuk dari kanan dalam
          // 280ms yang sama (morph Geser).
          const idBaru = tambahProduksi(data, draft);
          setGeserMorph(true);
          setFormTerbuka(false);
          setTerbukaId(idBaru);
        }}
      />
    </>
  );
}
