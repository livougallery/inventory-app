import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Search, X } from 'lucide-react';
import { KATEGORI_VENDOR, PIC, SIZE } from '@/lib/opsi';
import { apiJson } from '@/lib/api';
import { daftarProdukDariApi, type ProdukApi } from '@/lib/registerProduk';
import { PRODUK_REGISTER, type ProdukRegister, type SpesifikasiProduksi } from '@/lib/produk';
import type {
  BarisWarna,
  DataProduksiBaru,
  SpesifikasiAksesori,
  SpesifikasiKain,
} from './data-kanban';

// ===== Picker "Tambah Produksi" (menggantikan form 3 bagian, 2026-10-26) =====
//
// Popup ini sekarang HANYA memilih satu produk, lewat search bar bergaya
// morphing-search (beUI): ketik untuk filter, dropdown membuka KE ATAS,
// produk yang dipilih menampilkan fotonya DI SAMPING kolom info (baris
// horizontal, permintaan pemilik 2026-10-30 — foto 9:16 di tengah saja
// terlihat kecil dengan ruang kosong di kiri-kanannya), dan pilihannya
// tunggal — memilih produk lain menggantikan pilihan, bukan menambah.
// Tombol Create membuat kartu DRAFT di Propose (masih bisa diedit di popup
// kartu, terkunci setelah Simpan) lalu morph geser ke halaman kartu itu.
//
// Isi kartu TIDAK diketik di sini: warna, ukuran, dan bahan diambil dari
// spesifikasi produk di Register, lewat jalur yang sama dengan pengisian
// otomatis form lama (`isiDariProduk` + `pisahBahan`) — jadi kartu dari
// picker datanya identik dengan kartu dari form lama yang produknya dipilih
// dari katalog. Vendor, tanggal, dan pembuat memakai nilai bawaan yang sama
// (vendor dari spesifikasi, hari ini, PIC pertama); kategori vendor yang
// tidak cocok dengan papan ini dibiarkan kosong dan dilengkapi di kartu,
// bukan ditebak — kartu draft memang untuk dilengkapi.

const UKURAN = [...SIZE];

interface WarnaForm {
  key: number;
  nama: string;
  kode: string;
  /** Qty per ukuran. String supaya field bisa dikosongkan saat diketik ulang. */
  pcs: Record<string, string>;
}
/**
 * Jenis bahan.
 *
 * Nilainya sengaja "kain"/"aksesori", mengikuti keluarga `raw_materials.tipe`
 * di halaman Stok Material — bukan kosakata baru yang cuma hidup di form ini.
 */
type JenisBahan = 'kain' | 'aksesori';

/**
 * Satu baris bahan di form.
 *
 * Kain dan aksesori dulu dua daftar terpisah dengan dua tombol tambah. Setelah
 * dibandingkan, bentuk fieldnya ternyata persis sama — yang benar-benar berbeda
 * adalah cara barisnya menjadi baris BOM nanti: kain dihitung per warna,
 * aksesori satu angka untuk semua varian (lihat `bahanKartu` di data-kanban.ts).
 * Jadi jenisnya disimpan sebagai kolom di barisnya, bukan sebagai dua tabel.
 */
interface BahanForm {
  key: number;
  jenis: JenisBahan;
  nama: string;
  perPcs: string;
  satuan: string;
  tersedia: string;
}

let nomorBaris = 1;
const barisKosong = <T,>(isi: Omit<T, 'key'>): T => ({ key: nomorBaris++, ...isi }) as T;

/** Angka > 0, selain itu null — supaya field yang dikosongkan tidak jadi 0 diam-diam. */
function angka(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}
/**
 * Angka termasuk NOL, untuk kolom STOK.
 *
 * Stok satu-satunya kolom di form ini yang nol-nya berarti: "barangnya habis"
 * adalah keadaan yang nyata, dan membedakannya dari "belum dicatat" justru
 * gunanya perbaikan ini. `angka()` menolak nol, jadi memakainya di sini membuat
 * stok yang benar-benar kosong ikut terbaca "Belum dicatat" — dua keadaan yang
 * berbeda jadi tampak sama, persis kebalikan dari yang mau dicapai.
 *
 * Yang dikosongkan tetap null: itu memang belum dicatat, dan `bahanKartu()`
 * menampilkannya sebagai "Belum dicatat" tanpa badge merah.
 */
function angkaStok(v: string): number | null {
  if (v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Kode warna cadangan kalau pemilik hanya mengetik namanya. */
function kodeDari(nama: string): string {
  return nama.trim().replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
}

/**
 * Kode warna yang dijamin belum dipakai baris lain.
 *
 * Kode warna dipakai sebagai KUNCI di `perWarna` (lihat `pisahBahan`), jadi dua
 * kode yang sama membuat satu baris menimpa baris lain — kainnya kehilangan
 * satu spek warna, jumlah baris BOM di papan diam-diam berkurang, dan SKU
 * variannya jadi kembar. Tidak ada error di mana pun; yang terlihat cuma kartu
 * dengan satu warna lebih sedikit daripada yang tadi diketik.
 *
 * Dua warna berbeda bisa jatuh ke kode yang sama dengan mudah: "Black" dan
 * "Blackberry" sama-sama jadi "BLA" kalau kolom Code dikosongkan. Karena itu
 * bentrokan diselesaikan bertahap:
 *
 *   1. kode apa adanya, kalau belum dipakai
 *   2. diperpanjang dari nama aslinya ("BLA" -> "BLAC") — hasilnya masih
 *      terbaca sebagai singkatan warnanya, bukan angka tempelan
 *   3. baru diberi nomor urut, untuk nama yang hurufnya sudah habis dipakai
 *
 * Kode yang dikembalikan LANGSUNG dicatat ke `dipakai`. Itu disengaja: versi
 * sebelumnya mengembalikannya begitu saja dan menyerahkan pencatatannya ke
 * pemanggil, sehingga lupa satu baris `.add()` mengembalikan bug aslinya tanpa
 * satu pun tanda. Sekarang tidak ada cara memakainya salah — pemeriksaan dan
 * pencatatannya satu paket.
 *
 * Diekspor supaya bisa diperiksa langsung: `pisahBahan` menerima kode apa
 * adanya, jadi satu-satunya penjaga bentrokan ada di sini — dan penjaga yang
 * tidak bisa dipanggil dari test tidak bisa dibuktikan bekerja.
 */
export function kodeUnik(nama: string, kodeEksplisit: string, dipakai: Set<string>): string {
  const dasar = kodeEksplisit.trim() || kodeDari(nama) || 'WRN';
  const pilih = (kandidat: string) => {
    dipakai.add(kandidat);
    return kandidat;
  };
  if (!dipakai.has(dasar)) return pilih(dasar);

  const huruf = nama.trim().replace(/[^A-Za-z]/g, '').toUpperCase();
  for (let n = dasar.length + 1; n <= huruf.length; n++) {
    const kandidat = huruf.slice(0, n);
    if (!dipakai.has(kandidat)) return pilih(kandidat);
  }

  for (let i = 2; ; i++) {
    const kandidat = `${dasar}${i}`;
    if (!dipakai.has(kandidat)) return pilih(kandidat);
  }
}

function inisialDari(nama: string): string {
  return nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');
}

/** Tanggal hari ini sebagai yyyy-mm-dd, untuk nilai awal Date Request. */
function hariIni(): string {
  const d = new Date();
  const dua = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`;
}

/**
 * Singkatan bulan yang dipakai kartu di papan — "Sep", bukan "Sept".
 *
 * Ditulis sebagai daftar, bukan lewat `toLocaleDateString('en-GB')`: bentuk
 * keluaran locale itu berubah mengikuti versi ICU, dan untuk September ia
 * menghasilkan "Sept" — satu huruf lebih panjang dari setiap kartu contoh di
 * papan yang sama. Kartu baru dan kartu lama lalu berdampingan di satu kolom
 * dengan gaya tanggal yang berbeda. Daftar ini membuat keluarannya tidak
 * bergantung pada locale mesin mana pun.
 */
const BULAN_SINGKAT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Ubah 2026-09-15 jadi 15 Sep 2026 — bentuk yang dipakai kartu di papan.
 *
 * Yang tidak berbentuk `yyyy-mm-dd` dikembalikan apa adanya, TIDAK diganti
 * tanggal hari ini: mengarang tanggal lebih berbahaya daripada menampilkan
 * nilai yang jelas salah.
 */
function tanggalTampil(iso: string): string {
  const cocok = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!cocok) return iso;
  const [, tahun, bulan, hari] = cocok;
  const nama = BULAN_SINGKAT[Number(bulan) - 1];
  return nama ? `${hari} ${nama} ${tahun}` : iso;
}

// ===== Pengisian otomatis dari Register Produk =====
//
// Memilih produk yang sudah terdaftar mengisi seluruh kartu ini, dan semuanya
// tetap bisa diubah setelahnya di popup kartu. Tujuannya memperpendek
// pengisian: yang biasanya diketik ulang (kode desain, kategori, rencana warna
// per ukuran, daftar bahan) sudah ada di Register, dan mengetiknya lagi hanya
// menambah kesempatan salah.
//
// Bentuk keluarannya `WarnaForm`/`BahanForm` — bentuk STATE FORM, bukan bentuk
// katalog. Konversinya sengaja lewat fungsi ini, bukan disebar di dalam
// komponennya: satu tempat yang bisa diperiksa, dan satu tempat yang salah
// kalau bentuk salah satunya berubah.
//
// Fungsi ini TIDAK menyentuh `dateRequest` dan `pic`: keduanya bukan sifat
// produk melainkan keputusan orang yang mengisi form hari itu, dan mengisinya
// dari katalog berarti menebak. Nilai awalnya sudah terisi (hari ini, PIC
// pertama), jadi kartunya tetap lengkap tanpa ditebak.

/** Isi baris warna & bahan dari spesifikasi produk Register. */
export function isiDariProduk(sp: SpesifikasiProduksi): {
  warna: WarnaForm[];
  bahan: BahanForm[];
} {
  const warna: WarnaForm[] = sp.warna.map((w) =>
    barisKosong<WarnaForm>({
      nama: w.nama,
      kode: w.kode,
      // Ukuran yang tidak direncanakan dikosongkan, bukan diisi "0" — sama
      // seperti baris awal form lama, dan `angka()` memperlakukan keduanya
      // sama saja saat dihitung.
      pcs: Object.fromEntries(
        UKURAN.map((u) => {
          const qty = w.pcs.find((p) => p.ukuran === u)?.qty ?? 0;
          return [u, qty > 0 ? String(qty) : ''];
        })
      ),
    })
  );

  const bahan: BahanForm[] = [
    ...sp.kain.map((k) => {
      const pemakaian = Object.values(k.perWarna).map((v) => v.perPcs);
      const stok = Object.values(k.perWarna)
        .map((v) => v.tersedia)
        .filter((n): n is number => n !== undefined);

      return barisKosong<BahanForm>({
        jenis: 'kain' as const,
        nama: k.nama,
        // Satu baris kain di picker ini cuma punya SATU angka pemakaian dan SATU
        // angka stok, sedangkan kain di Register boleh berbeda per warna.
        // Arah pembulatannya sengaja dipilih yang paling aman untuk badge
        // kekurangan: pemakaian diambil yang TERBESAR dan stok yang TERKECIL,
        // supaya kebutuhan bahan tidak pernah tampak lebih kecil daripada
        // kenyataan. Menampilkan kekurangan yang ternyata tidak ada hanya
        // merepotkan; tidak menampilkan yang ada membuat produksi kekurangan
        // bahan — dan gate Prepare tidak menahannya.
        // Kain tanpa satu pun warna di `perWarna` dikosongkan, bukan diisi
        // angka hasil `Math.max()` dari daftar kosong: `Math.max()` tanpa
        // argumen mengembalikan `-Infinity`, dan `String(-Infinity)` adalah
        // teks "-Infinity" yang akan mengendap di field qty sebagai nilai yang
        // terlihat seperti angka. Field kosong ditolak `pisahBahan()` seperti
        // baris setengah terisi lainnya — gagal dengan berisik, bukan tersimpan
        // sebagai angka karangan.
        perPcs: pemakaian.length ? String(Math.max(...pemakaian)) : '',
        satuan: k.satuan,
        tersedia: stok.length ? String(Math.min(...stok)) : '',
      });
    }),
    ...sp.aksesori.map((a) =>
      barisKosong<BahanForm>({
        jenis: 'aksesori' as const,
        nama: a.nama,
        perPcs: String(a.perPcs),
        satuan: a.satuan,
        tersedia: a.tersedia === undefined ? '' : String(a.tersedia),
      })
    ),
  ];

  return { warna, bahan };
}

/**
 * Label kategori vendor untuk kode ini di papan yang sedang dibuka, atau ''
 * bila kodenya tidak ada di daftar papan itu.
 *
 * Katalog Register berisi produk PRODUKSI (inhouse/konveksi/garment), sedangkan
 * papan White Label memakai daftar lain (china/thailand/indonesia). Mengisi
 * kategori produksi ke papan White Label menghasilkan dropdown yang menampilkan
 * nilai di luar pilihannya — terlihat seperti terisi, padahal tidak sah.
 *
 * Yang tidak cocok dibiarkan kosong dan dipilih sendiri oleh penggunanya, bukan
 * ditebak.
 *
 * Yang dikembalikan LABEL, bukan kodenya: `Select` kategori vendor di form lama
 * menyimpan label (`value={o.label}`), jadi state-nya berisi "Konveksi", bukan
 * "konveksi". Mengembalikan kode di sini membuat dropdownnya kosong tanpa error
 * sama sekali.
 */
export function vendorCocok(
  kode: string,
  opsi: readonly { value: string; label: string }[]
): string {
  return opsi.find((o) => o.value === kode)?.label ?? '';
}

export function pisahBahan(
  bahan: BahanForm[],
  barisWarna: BarisWarna[]
): { kain: SpesifikasiKain[]; aksesori: SpesifikasiAksesori[] } {
  const kain: SpesifikasiKain[] = [];
  const aksesori: SpesifikasiAksesori[] = [];

  for (const b of bahan) {
    const nama = b.nama.trim();
    const perPcs = angka(b.perPcs);
    if (nama === '' || perPcs === null) continue;
    const tersedia = angkaStok(b.tersedia) ?? undefined;

    if (b.jenis === 'kain') {
      // Satu pemakaian per pcs berlaku untuk semua warna, jadi tiap kode warna
      // mendapat angka yang sama. Stoknya juga sama — ini stok bahan, bukan
      // stok per warna.
      const perWarna: Record<string, { perPcs: number; tersedia?: number }> = {};
      for (const w of barisWarna) perWarna[w.kode] = { perPcs, tersedia };
      kain.push({ nama, satuan: b.satuan, perWarna });
    } else {
      aksesori.push({
        nama,
        varian: '—',
        berlaku: 'All variations',
        perPcs,
        satuan: b.satuan,
        tersedia,
      });
    }
  }

  return { kain, aksesori };
}

export default function FormProduksiBaru({
  terbuka,
  sumber,
  onTutup,
  onSimpan,
  geserKeluar,
}: {
  terbuka: boolean;
  sumber: 'production' | 'whitelabel';
  onTutup: () => void;
  /**
   * `draft` membedakan tombol Create dari Simpan form lama — keduanya membuat
   * kartu di Propose dengan validasi yang sama. Create selalu draft: kartu
   * masih bisa diedit di popupnya; Simpan di popup kartu yang menguncinya.
   */
  onSimpan: (data: DataProduksiBaru, draft: boolean) => void;
  /**
   * Morph Geser: saat true, dialog ini keluar ke kiri (bukan fade+zoom
   * bawaan). Dipakai HANYA pada penutupan lewat Create — penutupan lain
   * (X, klik-di-luar) memakai animasi bawaan. Style-nya dipasang
   * khusus pada render penutupan (`!terbuka`), jadi tidak pernah berjalan
   * saat dialog masih terbuka.
   */
  geserKeluar?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ProdukRegister | null>(null);
  const [dropupTerbuka, setDropupTerbuka] = useState(false);
  const [error, setError] = useState('');

  const opsiVendor = KATEGORI_VENDOR[sumber === 'production' ? 'production' : 'white_label'];

  // Daftar produk dari Register LIVE (endpoint yang sama dengan halaman
  // Register Produk, pemetaan yang sama lewat `daftarProdukDariApi`).
  //
  // Sebelumnya picker ini menyaring `PRODUK_REGISTER` statis — empat produk
  // contoh — jadi produk yang benar-benar terdaftar di Register (Meera
  // Sweater, Row Pants, Gena Pants) tidak pernah bisa dipilih dan kartu
  // produksi untuk produk asli tidak bisa dibuat sama sekali. Terbukti saat
  // testing input data real Gena Pants, 2026-12-03: "Produk tidak
  // ditemukan." untuk semua produk di luar empat contoh itu.
  //
  // `PRODUK_REGISTER` hanya jadi cadangan bila muat gagal (server mati):
  // persis pola papan di belakang form ini, yang juga jatuh ke kartu contoh
  // dan tidak menyimpan apa pun ke server selama muatnya gagal. Begitu muat
  // berhasil, daftar contoh TIDAK dicampur — yang tampil murni produk live.
  const [produkLive, setProdukLive] = useState<ProdukRegister[] | null>(null);
  useEffect(() => {
    let batal = false;
    apiJson<{ data: ProdukApi[] }>('/api/register-produk/products/register')
      .then((json) => {
        if (!batal) setProdukLive(daftarProdukDariApi(json.data));
      })
      .catch(() => {
        // Diam saja: daftar contoh tetap dipakai (lihat komentar di atas).
      });
    return () => {
      batal = true;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const daftar = (produkLive ?? PRODUK_REGISTER).filter(
    (p) =>
      q === '' ||
      `${p.nama} ${p.spesifikasi.designCode} ${p.kategori}`.toLowerCase().includes(q)
  );

  function reset() {
    setQuery('');
    setPicked(null);
    setDropupTerbuka(false);
    setError('');
  }

  function pilih(p: ProdukRegister) {
    setPicked(p);
    setDropupTerbuka(false);
    setError('');
  }

  function hapusPilihan() {
    setPicked(null);
    setQuery('');
    setDropupTerbuka(true);
  }

  function buat() {
    if (!picked) return;
    const sp = picked.spesifikasi;
    const { warna: warnaForm, bahan: bahanForm } = isiDariProduk(sp);

    // Konversi yang sama dengan `simpan()` form lama: warna tanpa qty dibuang,
    // kode bentrok diselesaikan `kodeUnik`, bahan dipisah `pisahBahan`.
    //
    // SATU pengecualian (2026-12-03, temuan testing data real Gena Pants):
    // produk dari Register live TIDAK membawa angka rencana sama sekali —
    // varian Register hanya mencatat warna & ukuran yang ada (`qty: 0` di
    // `produkDariApi`), karena qty produksi memang bukan urusan Register.
    // Membuang semua baris tanpa qty seperti biasa berarti SEMUA produk
    // asli ditolak ("belum punya rencana warna & ukuran") dan hanya empat
    // produk contoh bawaan — yang spesifikasinya membawa qty contoh — yang
    // bisa dibuatkan kartu. Jadi: bila tidak ada satu pun qty di seluruh
    // spesifikasi, warna & ukurannya tetap dibawa dengan qty 0 (ukuran
    // persis dari spesifikasi, bukan semua ukuran yang dikenal form), dan
    // angkanya diisi saat draft kartu diedit di popup Propose — memang di
    // situlah plan qty diedit untuk kartu draft. Produk yang punya qty di
    // sebagian ukuran tetap memakai aturan lama: ukuran tanpa qty dibuang.
    const adaQtyDiSpec = sp.warna.some((w) => w.pcs.some((p) => p.qty > 0));
    const barisWarna: BarisWarna[] = [];
    const kodeDipakai = new Set<string>();
    warnaForm.forEach((w, i) => {
      const nama = w.nama.trim();
      if (nama === '') return;
      let pcs = UKURAN.map((u) => ({ ukuran: u, qty: angka(w.pcs[u] ?? '') ?? 0 })).filter(
        (p) => p.qty > 0
      );
      if (pcs.length === 0 && !adaQtyDiSpec) {
        // Ukuran disaring lewat UKURAN: spesifikasi membawa teks bebas,
        // sedangkan baris warna form hanya menerima ukuran yang dikenalnya.
        const ukuranSpec = new Set((sp.warna[i]?.pcs ?? []).map((p) => p.ukuran));
        pcs = UKURAN.filter((u) => ukuranSpec.has(u)).map((u) => ({ ukuran: u, qty: 0 }));
      }
      if (pcs.length === 0) return;
      const kode = kodeUnik(nama, w.kode, kodeDipakai);
      barisWarna.push({ nama, kode, pcs });
    });
    if (barisWarna.length === 0) {
      setError('Produk ini belum punya rencana warna & ukuran di Register.');
      return;
    }

    const { kain, aksesori } = pisahBahan(bahanForm, barisWarna);
    if (kain.length === 0 && aksesori.length === 0) {
      setError('Produk ini belum punya daftar bahan di Register.');
      return;
    }

    // Label sengaja TIDAK diisi dari picker ini: stok label dicatat per ukuran
    // di gudang, dan mengarang angkanya di sini akan membuat badge "Ready"
    // muncul berdasarkan stok yang tidak pernah ada. Selama belum dicatat,
    // barisnya dilewati — lihat komentar di bahanKartu().
    const labelTersedia: Record<string, number> = {};
    const pic = PIC[0];

    onSimpan(
      {
        productName: picked.nama,
        designCode: sp.designCode,
        kategori: picked.kategori,
        batch: sp.batch || 'B-00',
        kategoriVendor: vendorCocok(sp.kategoriVendor, opsiVendor),
        namaVendor: sp.namaVendor || '—',
        dateRequest: tanggalTampil(hariIni()),
        pic,
        inisial: inisialDari(pic) || '—',
        warna: barisWarna,
        labelTersedia,
        aksesori,
        kain,
      },
      true
    );
  }

  return (
    <Dialog
      open={terbuka}
      onOpenChange={(buka) => {
        if (!buka) {
          reset();
          onTutup();
        }
      }}
    >
      <DialogContent
        // Dialog SEGEDE FOTO (varian J, pilihan fany 2026-10-30): foto 4:5
        // h-72 = 230px lebar, + padding dialog 24px kiri-kanan = 278px.
        // Search, foto, dan footer semuanya 230px — satu kolom rapi.
        className="overflow-visible sm:max-w-[278px]"
        style={
          !terbuka && geserKeluar
            ? { animation: 'geser-keluar 280ms cubic-bezier(0.22,1,0.36,1)' }
            : undefined
        }
      >
        <DialogHeader>
          <DialogTitle className="text-base">Tambah Produksi</DialogTitle>
        </DialogHeader>

        {/* Dropdown membuka KE ATAS (bottom-full): panelnya menempel di atas
            bar, bukan di bawahnya. `overflow-visible` di DialogContent wajib —
            tanpa itu panel yang menjulur ke atas dialog terpotong. Daftar
            dibuka oleh KLIK di bar cari atau oleh ketikan, BUKAN oleh fokus:
            `autoFocus` di isian membuat fokus langsung terjadi saat popup
            muncul, jadi membuka lewat `onFocus` berarti daftarnya sudah
            terbuka sebelum pengguna menyentuh apa pun (diubah atas
            permintaan pemilik 2026-10-27). Daftar memakai `onMouseDown` +
            `preventDefault`, bukan `onClick`: tanpa itu, isian di atasnya
            kehilangan fokus lebih dulu (`onBlur` menutup daftarnya), dan
            kliknya tidak pernah sampai ke tombol ini. */}
        <div className="relative">
          <div className="flex h-11 items-center gap-2 rounded-full border bg-background px-4 focus-within:ring-2 focus-within:ring-ring/30">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {picked ? (
              <>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {picked.nama}
                </span>
                <button
                  type="button"
                  aria-label="Hapus pilihan"
                  onClick={hapusPilihan}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <Input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropupTerbuka(true);
                }}
                onClick={() => setDropupTerbuka(true)}
                onBlur={() => setDropupTerbuka(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && daftar.length > 0) pilih(daftar[0]);
                  if (e.key === 'Escape' && dropupTerbuka) {
                    // Tutup dropdown dulu, bukan dialognya: hentikan di sini
                    // supaya Escape bawaan dialog tidak ikut menutup popup.
                    e.stopPropagation();
                    setDropupTerbuka(false);
                  }
                }}
                placeholder="Cari nama produk…"
                aria-label="Cari nama produk"
                className="h-full border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
              />
            )}
          </div>

          {dropupTerbuka && !picked && (
            <div className="absolute bottom-full left-0 right-0 z-50 mb-2 overflow-hidden rounded-lg border bg-popover shadow-md">
              <div className="max-h-60 overflow-y-auto">
                {daftar.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-muted-foreground">
                    Produk tidak ditemukan.
                  </p>
                ) : (
                  daftar.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        pilih(p);
                      }}
                      className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-accent hover:text-accent-foreground"
                    >
                      {/* Baris hasil DITUMPUK (nama di atas, kode di bawah):
                          dialog cuma 278px — nama + kode sebaris tidak muat
                          dan nama akan terpotong saat dicari (varian J). */}
                      <span className="text-sm font-medium">{p.nama}</span>
                      <span className="text-xs text-muted-foreground">
                        {p.spesifikasi.designCode} • {p.kategori}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Foto produk DI TENGAH (4:5), muncul saat produk dipilih —
            varian J, pilihan fany 2026-10-30 setelah membandingkan 10
            varian (mockup A–J). Foto dummy gradasi netral — kartu belum
            punya field foto, sama seperti foto dummy di dialog kartu.
            Brand sengaja TIDAK ditampilkan di sini: `kartuBaru` menulis
            brand 'CASSCA' apa adanya, jadi menampilkan brand Register di
            picker berarti menjanjikan brand yang tidak tampil di kartu.
            Rasio 4:5 (fany 2026-10-30, menggantikan 9:16 varian A): tinggi
            dikunci (h-72) dan lebar mengikuti rasio = 230px, selebar isi
            dialog — pill designCode/kategori muat sebaris. Tulisan produk
            (nama + pill) OVERLAY di foto, seperti foto panel 1 di dialog
            kartu. Kolom info (Warna / Total plan / Bahan) TIDAK ada —
            ringkasan itu hanya hidup di varian samping (B/C). */}
        {picked && (
          <div className="relative mx-auto aspect-[4/5] h-72 overflow-hidden rounded-xl bg-gradient-to-br from-stone-300 to-stone-500">
            <span className="absolute inset-0 flex items-center justify-center text-7xl font-extrabold text-white/85">
              {picked.nama[0]}
            </span>
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/40 to-transparent px-3 pb-3 pt-12">
              <div className="text-base font-bold leading-tight text-white">{picked.nama}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="rounded-full border border-white/40 bg-white/15 px-2 py-0.5 font-mono text-xs font-medium text-white">
                  {picked.spesifikasi.designCode}
                </span>
                <span className="rounded-full border border-white/40 bg-white/15 px-2 py-0.5 text-xs font-medium text-white">
                  {picked.kategori}
                </span>
              </div>
            </div>
          </div>
        )}

        {error !== '' && <p className="text-xs text-destructive">{error}</p>}

        {/* Footer TANPA garis dan tanpa band abu-abu (fany 2026-10-30).
            Override lokal di sini saja — komponen shared DialogFooter
            sengaja TIDAK diubah supaya dialog lain tetap bergaris.
            Tombol Batal DIHAPUS (fany 2026-10-30): tombol X di pojok
            sudah untuk membatalkan — footer tinggal Create. */}
        <DialogFooter className="border-t-0 bg-transparent">
          <Button type="button" disabled={!picked} onClick={buat}>
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
