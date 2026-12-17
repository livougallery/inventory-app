import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListFilter, Plus, Search, SlidersHorizontal } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import { kartuKeBaris, muatKartu, simpanKartu } from '@/lib/fulfillmentApi';
import { useApprovalStore } from '@/lib/approvalStore';
import KartuFulfillment from './KartuFulfillment';
import PopupKartu, { type AksiStage } from './PopupKartu';
import SeksiHppPrice, { type BuktiHppPrice } from './SeksiHppPrice';
import { barisContoh as barisContohHpp } from '@/pages/HppPratinjau';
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
  KedatanganKartu,
  KembalikanCutting,
  StagePapan,
} from './data-kanban';
import {
  BUKTI_CUTTING_CONTOH,
  BUKTI_HPP_CONTOH,
  BUKTI_TAHAP_CONTOH,
  CUTTING_PCS_CONTOH,
  KEDATANGAN_CONTOH,
  kartuBaru,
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

/** Tambah satu berkas ke satu kartu pada satu jenis bukti. */
function tambahBerkas(
  lama: BuktiCutting,
  kartuId: string,
  jenis: string,
  berkas: File
): BuktiCutting {
  const jenisKartu: Record<string, BerkasBukti[]> = { ...(lama[kartuId] ?? {}) };
  const daftar = [...(jenisKartu[jenis] ?? [])];
  // Berkas dengan nama sama tidak dihitung dua kali: `multiple` memungkinkan hal
  // itu, dan tanpa penjagaan dua baris dengan nama identik membuat tombol hapus
  // pertama ikut menghapus yang kedua diam-diam.
  if (!daftar.some((b) => b.nama === berkas.name)) {
    daftar.push({
      nama: berkas.name,
      ukuran: berkas.size,
      tipe: berkas.type,
      url: URL.createObjectURL(berkas),
    });
  } else {
    // Kembar yang ditolak tidak boleh menggantungkan object URL sia-sia: tidak
    // ada yang akan pernah merevoke-nya.
    return lama;
  }
  jenisKartu[jenis] = daftar;
  return { ...lama, [kartuId]: jenisKartu };
}

/** Buang satu berkas dari satu kartu pada satu jenis bukti. */
function buangBerkas(
  lama: BuktiCutting,
  kartuId: string,
  jenis: string,
  nama: string
): BuktiCutting {
  const jenisKartu: Record<string, BerkasBukti[]> = { ...(lama[kartuId] ?? {}) };
  const sisa = (jenisKartu[jenis] ?? []).filter((b) => b.nama !== nama);
  // Object URL tidak dikumpulkan garbage collector seperti memori biasa —
  // satu-satunya cara melepaskannya adalah revoke eksplisit, dan tanpa ini
  // setiap unggahan menahan isi berkasnya sampai halaman ditutup.
  for (const b of jenisKartu[jenis] ?? []) {
    if (b.nama === nama) URL.revokeObjectURL(b.url);
  }
  jenisKartu[jenis] = sisa;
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
  const [terbukaId, setTerbukaId] = useState<string | null>(null);
  const { approvals } = useApprovalStore();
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
  // Dimulai dari `BUKTI_CUTTING_CONTOH` — pola yang sama: disalin dua tingkat
  // (per kartu, per jenis) supaya hapus/tambah berkas tidak menyentuh
  // konstantanya.
  const [buktiCutting, setBuktiCutting] = useState<BuktiCutting>(() =>
    Object.fromEntries(
      Object.entries(BUKTI_CUTTING_CONTOH).map(([id, isi]) => [
        id,
        Object.fromEntries(Object.entries(isi).map(([jenis, berkas]) => [jenis, [...berkas]])),
      ])
    )
  );
  /**
   * Bukti kalkulasi HPP — store TERPISAH dari `buktiCutting`.
   *
   * Bukan dua nama untuk satu state: `ringkasCutting` membaca `buktiCutting`
   * untuk menghitung apakah kartu boleh keluar dari stage Cutting, jadi
   * Bukti HPP yang ikut di sana akan membuat kartu Cutting terlihat selesai
   * tanpa bukti potong yang sah. Bentuk dan aturannya sama, asalnya tidak.
   */
  const [buktiHpp, setBuktiHpp] = useState<BuktiHppPrice>(() =>
    Object.fromEntries(
      Object.entries(BUKTI_HPP_CONTOH).map(([id, isi]) => [
        id,
        Object.fromEntries(Object.entries(isi).map(([jenis, berkas]) => [jenis, [...berkas]])),
      ])
    )
  );
  /**
   * Bukti tiga tahap akhir — store KETIGA, terpisah dari dua di atas.
   *
   * Id jenisnya sudah berbeda per tahap (`invoiceLogistic` vs `uploadPos`),
   * jadi tidak ada berkas yang bisa terhitung dua kali. Yang membuatnya harus
   * terpisah tetap sama: `ringkasCutting` membaca `buktiCutting` sebagai syarat
   * keluar dari Cutting, dan berkas dari tahap ini tidak boleh ikut ke sana.
   */
  const [buktiTahap, setBuktiTahap] = useState<BuktiTahapAkhir>(() =>
    Object.fromEntries(
      Object.entries(BUKTI_TAHAP_CONTOH).map(([id, isi]) => [
        id,
        Object.fromEntries(Object.entries(isi).map(([jenis, berkas]) => [jenis, [...berkas]])),
      ])
    )
  );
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

  // Object URL dari pratinjau bukti tidak bisa dibiarkan menggantung.
  // Menyimpan state-nya di ref membuat cleanup terakhir bisa membaca nilai
  // terbaru tanpa harus menggantungkan effect ini ke setiap perubahan — kalau
  // dependensinya ikut `buktiCutting`, effect akan mencabut URL berkas yang
  // masih tampil setiap kali berkas lain ditambahkan.
  //
  // KETIGA store ikut di sini. Effect-nya satu, tiap URL dicabut satu kali;
  // kalau dipisah jadi tiga effect, ref untuk masing-masing store harus diurus
  // sendiri-sendiri, padahal bentuk cleanup-nya identik — dan satu store yang
  // lupa didaftarkan berarti berkasnya menahan memori sampai halaman ditutup,
  // tanpa gejala apa pun.
  const buktiRef = useRef({
    cutting: buktiCutting,
    hpp: buktiHpp,
    tahap: buktiTahap,
    receive: buktiReceive,
  });
  buktiRef.current = {
    cutting: buktiCutting,
    hpp: buktiHpp,
    tahap: buktiTahap,
    receive: buktiReceive,
  };
  useEffect(
    () => () => {
      const semua = [
        buktiRef.current.cutting,
        buktiRef.current.hpp,
        buktiRef.current.tahap,
        buktiRef.current.receive,
      ];
      for (const perKartu of semua) {
        for (const perJenis of Object.values(perKartu)) {
          for (const daftar of Object.values(perJenis)) {
            for (const b of daftar) URL.revokeObjectURL(b.url);
          }
        }
      }
    },
    []
  );

  // Muat kartu dari database saat papan dibuka/berganti. Gagal (tabel belum
  // dibuat, backend mati) = tetap tampil dengan data contoh; `sumberTermuat`
  // tidak ikut maju sehingga effect simpan di bawah tidak menulis apa pun.
  useEffect(() => {
    let batal = false;
    muatKartu(sumber)
      .then(({ kartu: dimuat, simpanan, tabelBelumAda }) => {
        if (batal || tabelBelumAda) return;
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
        cuplikanTersimpan.current = new Map(
          dimuat.map((k) => [
            k.id,
            JSON.stringify(kartuKeBaris(k, sumber, simpanan[k.id])),
          ]),
        );
        setKartuServer(dimuat);
        setSumberTermuat(sumber);
      })
      .catch(() => {
        // Tetap tampil dengan data contoh; tidak ada yang perlu diberitahu
        // di layar — banner pratinjau sudah menjelaskan keadaannya.
      });
    return () => {
      batal = true;
    };
  }, [sumber]);

  // Daftar server hanya berlaku untuk papan yang memuatnya. Null = belum
  // dimuat / papan sudah berganti: `semua` memakai kartu contoh.
  const kartuEfektif = sumberTermuat === sumber ? kartuServer : null;
  const serverSiap = kartuEfektif !== null;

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
          })
          .catch((e) => {
            console.error('[fulfillment] Gagal menyimpan kartu', k.id, e);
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
      setBahanTerkunci((lama) => {
        const isiKartu: Record<string, boolean> = { ...(lama[k.id] ?? {}) };
        // `false` berarti centangnya DILEPAS. Kunci DIHAPUS, bukan diisi
        // `false`: kunci yang masih ada dengan nilai `false` akan lolos
        // pemeriksaan "sudah terkunci" di `ringkasBahan()`, dan gerbang
        // Prepare terbuka untuk baris yang belum dikunci.
        if (!ya) delete isiKartu[kunci];
        else isiKartu[kunci] = true;
        return { ...lama, [k.id]: isiKartu };
      });
    },
    tambahBukti: (k, jenis, berkas) => setBuktiCutting((lama) => tambahBerkas(lama, k.id, jenis, berkas)),
    hapusBukti: (k, jenis, nama) => setBuktiCutting((lama) => buangBerkas(lama, k.id, jenis, nama)),
    // Dua handler di bawah sengaja memanggil fungsi yang SAMA dengan yang
    // dipakai `tambahBukti`/`hapusBukti`, hanya dengan store berbeda. Menyalin
    // logikanya berarti aturan "nama kembar tidak dihitung dua kali" dan revoke
    // object URL punya dua versi yang bisa berbeda.
    tambahBuktiHpp: (k, jenis, berkas) => setBuktiHpp((lama) => tambahBerkas(lama, k.id, jenis, berkas)),
    hapusBuktiHpp: (k, jenis, nama) => setBuktiHpp((lama) => buangBerkas(lama, k.id, jenis, nama)),
    // Tiga tahap akhir memakai fungsi yang sama lagi, dengan store ketiga.
    // Aturan "nama kembar tidak dihitung dua kali" dan revoke object URL tetap
    // satu implementasi.
    tambahBuktiTahap: (k, jenis, berkas) =>
      setBuktiTahap((lama) => tambahBerkas(lama, k.id, jenis, berkas)),
    hapusBuktiTahap: (k, jenis, nama) => setBuktiTahap((lama) => buangBerkas(lama, k.id, jenis, nama)),
    // Receive memakai fungsi yang sama lagi, dengan store keempat.
    tambahBuktiReceive: (k, jenis, berkas) =>
      setBuktiReceive((lama) => tambahBerkas(lama, k.id, jenis, berkas)),
    hapusBuktiReceive: (k, jenis, nama) =>
      setBuktiReceive((lama) => buangBerkas(lama, k.id, jenis, nama)),
    simpanKedatangan: (k, data) =>
      setKedatangan((lama) => {
        const punya = lama[k.id] ?? [];
        // Dicocokkan lewat `urut`, bukan posisi di array: yang dikirim dari
        // formulir adalah salinan satu kedatangan, dan mencarinya berdasarkan
        // indeks berarti satu baris yang terhapus di tempat lain menggeser
        // seluruh sisanya — lalu penerimaan yang salah yang ikut tertimpa.
        const ada = punya.some((x) => x.urut === data.urut);
        const baru = ada ? punya.map((x) => (x.urut === data.urut ? data : x)) : [...punya, data];
        return { ...lama, [k.id]: baru };
      }),
    hapusKedatangan: (k, urut) =>
      setKedatangan((lama) => ({
        ...lama,
        [k.id]: (lama[k.id] ?? []).filter((x) => x.urut !== urut),
      })),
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
        const peta = isi as Record<string, string | number | boolean | undefined>;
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

        <p className="ml-auto text-xs text-muted-foreground tabular-nums">
          {filterAktif
            ? `Menampilkan ${tampil} dari ${semua.length} kartu`
            : `${stages.length} tahap • ${semua.length} kartu contoh`}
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
                        barisHpp: barisContohHpp,
                        approvals,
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
        renderHpp={(p) => <SeksiHppPrice {...p} barisHpp={barisContohHpp} />}
        kembalikan={kembalikan}
        disetujuiCutting={disetujuiCutting}
        sudahLewat={sudahLewat}
        temuanTertutup={temuanTertutup}
        barisHpp={barisContohHpp}
        aksi={aksi}
        onTutup={() => {
          setTerbukaId(null);
          setGeserMorph(false);
        }}
        daftarVendor={daftarVendor}
        petaVendor={petaVendor}
        namaPengirim={namaPengirim ?? undefined}
        geserMasuk={geserMorph}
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
