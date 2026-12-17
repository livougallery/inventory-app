import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListFilter, Search, SlidersHorizontal, TriangleAlert } from 'lucide-react';
import TabelPratinjau, { type KolomPratinjau } from '@/components/TabelPratinjau';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PapanPo from './material-fulfillment/PapanPo';
import FormPoBaru from './material-fulfillment/FormPoBaru';
import type { AksiPo } from './material-fulfillment/PopupPo';
import type { BarisItem, KartuPo, MasterMaterial, StagePapan } from './material-fulfillment/data-po';
import type { PesanDiskusi } from './production-fulfillment/data-kanban';
import { PAPAN_PO, kartuBaru, ringkasDatang, stageKartu } from './material-fulfillment/data-po';
import {
  buatMaterialMaster,
  cariMasterSama,
  hapusBerkas,
  itemTanpaMaster,
  muatMaterialMaster,
  muatPoCards,
  muatVendorMaster,
  normalisasiMaster,
  pesanGalat,
  simpanPoCard,
  tandaiItemDatang,
  unggahBerkas,
  type VendorMaster,
} from '@/lib/liveSemuaApi';

// ===== Halaman Material Fulfillment: PROGRESS > Material Fulfillment =====
//
// Dua tampilan, satu data:
//
//   - PAPAN menjawab "PO mana yang sedang di tahap mana" — dibaca sambil
//     bergerak, sering, dan yang penting justru sebarannya.
//   - DAFTAR PO menjawab "udah dikirim belum vendor X?" — pertanyaan yang
//     paling sering muncul setiap hari, dan sifatnya melintas kolom. Papan
//     menjawabnya buruk: mata harus menyapu mendatar lima kartu di lima kolom
//     untuk tahu jawabannya. Tabel menjawabnya dalam satu baris.
//
// Karena itu STATE-nya dipegang halaman ini, bukan di dalam papan. Kalau
// `pindah` dan `datang` hidup di PapanPo, memindahkan kartu di papan tidak
// mengubah apa yang tertulis di tabel — dua tampilan satu data, tapi salah
// satunya menampilkan angka basi. State yang sama juga yang membuat satu PO
// yang sama bisa dibuka dari papan maupun dari tabel.

/** Bentuk baris tabel: kartu PO + turunannya yang sudah dihitung. */
interface BarisPo extends KartuPo {
  stage_label: string;
  material: string;
  workcode: string;
  /** "sudah/total" — disimpan sbg teks supaya kolom bisa menampilkannya. */
  datang: string;
  total_po: number;
}

/**
 * Label tahap untuk kolom "Stage" di tab "Daftar PO".
 *
 * Dipisah dari komponen supaya HANYA ADA SATI definisi yang bisa diuji.
 * Sebelumnya ekspresinya ditulis inline di dalam `useMemo`, dan smoke test
 * menulis ulang salinannya sendiri lalu memeriksa salinan itu — hasilnya hijau
 * walau komponennya masih berbahasa Indonesia (28 Sep). Smoke test sekarang
 * mengimpor fungsi ini, bukan meniruinya.
 *
 * Fallback-nya label kolom pertama, jadi ia ikut bahasa label yang lain:
 * kartu yang stage-nya tidak ada di papan akan tampil "Proposed", bukan
 * "Diajukan" sendirian di tengah tabel yang sisanya Bahasa Inggris.
 */
export function labelStage(
  id: string,
  semua: KartuPo[],
  pindah: Record<string, string>,
  stages: StagePapan[]
): string {
  // Catatan: cabang "??" di bawah praktis tak terjangkau. stageKartu()
  // selalu mengembalikan id yang ada di stages (kalau tidak, stages[0].id),
  // jadi find() selalu berhasil. Menulis test yang mengubah fallback ini
  // menjadi "Diajukan" lalu berharap check-nya merah tidak berhasil — check
  // itu hijau apa adanya (mutasi 8 dan 9, 28 Sep). Yang bisa diuji cuma
  // stages kosong, yang mengembalikan "-".
  return (
    stages.find((s) => s.id === stageKartu(id, semua, pindah, stages))?.label ?? stages[0]?.label ?? '-'
  );
}

/**
 * Gabung tiga sumber kartu jadi satu daftar: contoh bawaan, hasil form
 * "Pembelian Material", dan hasil suntingan popup.
 *
 * Suntingan menang atas kartu aslinya — popup menyunting kartu yang sudah ada,
 * bukan membuat kartu baru. Kartu hasil form TIDAK punya `sunting` sampai popup
 * menyimpan, dan itu benar: ia sudah utuh sejak form ditutup.
 *
 * Dipisah dari komponen dan DI-EKSPOR supaya smoke test memakai definisi yang
 * sama. Ini akar bug "tombol Pembelian Material diam": `semua` dulu hanya
 * diturunkan dari `KARTU_PO`, sehingga kartu hasil form tidak punya tempat
 * muncul. Kalau test menulis ulang `[...KARTU_PO, ...baru]` di dalam dirinya,
 * test itu lulus walau kodenya masih salah (28 Sep).
 */
export function gabungKartu(
  bawaan: KartuPo[],
  baru: KartuPo[],
  sunting: Record<string, KartuPo>
): KartuPo[] {
  return [...bawaan, ...baru].map((k) => sunting[k.id] ?? k);
}

/**
 * Cap waktu untuk entri diskusi, sudah berbentuk tampil ("26 Okt 2026",
 * "15:40") — pola yang sama dengan `PapanFulfillment.tsx`: jam dirakit
 * manual, bukan `toLocaleTimeString('id-ID')`, karena pemisah jam di locale
 * itu bertitik ("15.40") di sebagian runtime, dan bubble chat harus membaca
 * "15:40" di mana pun.
 */
function capWaktu(): { tanggal: string; jam: string } {
  const d = new Date();
  const jam = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const tanggal = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  return { tanggal, jam };
}

function idEntri(awalan: string): string {
  return `${awalan}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Satu entri breaker "pindah stage" untuk diskusi kartu ini. */
function breakerPindah(teks: string): PesanDiskusi {
  const { tanggal, jam } = capWaktu();
  return {
    id: idEntri('b'),
    tipe: 'breaker',
    pengirim: 'Kamu',
    teks: `${teks} • ${tanggal} · ${jam}`,
    waktu: jam,
    tanggal,
  };
}

export default function MaterialFulfillment({
  kartuAwal = [],
}: {
  /**
   * Seam smoke test: kartu yang dianggap sudah termuat dari server.
   * Kosong di aplikasi — halaman memuat dari /api/live-semua/po-cards dan
   * TIDAK PERNAH jatuh ke kartu contoh bila API gagal/DDL belum jalan.
   */
  kartuAwal?: KartuPo[];
} = {}) {
  const [terbukaId, setTerbukaId] = useState<string | null>(null);
  const [kartuServer, setKartuServer] = useState<KartuPo[] | null>(
    kartuAwal.length > 0 ? kartuAwal : null
  );
  const [memuat, setMemuat] = useState(kartuAwal.length === 0);
  const [galatMuat, setGalatMuat] = useState<string | null>(null);
  const [galatAksi, setGalatAksi] = useState<string | null>(null);
  const [masterMaterial, setMasterMaterial] = useState<MasterMaterial[]>([]);
  const [vendorList, setVendorList] = useState<VendorMaster[]>([]);
  const [galatMaster, setGalatMaster] = useState<string | null>(null);
  const [formTerbuka, setFormTerbuka] = useState(false);
  const [formKey, setFormKey] = useState(0);
  /**
   * Versi kartu TERAKHIR DARI SERVER + daftar master terakhir, untuk
   * handler upload/buat-master di `aksi` (yang tidak dibuat ulang tiap
   * render). Upload pointer harus berbasis kartu server ini, BUKAN
   * suntingan lokal popup — kalau tidak, upload diam-diam menyimpan
   * edit lain yang belum tentu mau disimpan pengguna.
   */
  const kartuServerRef = useRef<KartuPo[] | null>(null);
  const masterRef = useRef<MasterMaterial[]>([]);
  useEffect(() => {
    kartuServerRef.current = kartuServer;
  }, [kartuServer]);
  useEffect(() => {
    masterRef.current = masterMaterial;
  }, [masterMaterial]);
  /** Buat-master yang sedang jalan per nama+kode — anti double-click. */
  const buatMasterJalan = useRef(new Map<string, Promise<BarisItem | null>>());
  /**
   * Antrean mutasi PO: upload/hapus berkas, centang datang, dan buat
   * master berjalan SATU-SATU. Paralel menghanguskan token CSRF yang
   * dirotasi server, dan dua upload pointer bersamaan saling menimpa
   * (yang kedua berbasis kartu server sebelum pointer pertama masuk).
   */
  const antreanMutasi = useRef<Promise<unknown>>(Promise.resolve());
  const antreMutasi = useCallback(<T,>(kerja: () => Promise<T>): Promise<T> => {
    const hasil = antreanMutasi.current.then(kerja, kerja);
    antreanMutasi.current = hasil.catch(() => {});
    return hasil;
  }, []);

  const muat = useCallback(async () => {
    setMemuat(true);
    setGalatMuat(null);
    try {
      setKartuServer(await muatPoCards());
    } catch (e) {
      // Jujur: papan kosong + error, bukan kartu contoh yang mengaku PO asli.
      setKartuServer(null);
      setGalatMuat(pesanGalat(e));
    } finally {
      setMemuat(false);
    }
    try {
      const [material, vendor] = await Promise.all([muatMaterialMaster(), muatVendorMaster()]);
      setMasterMaterial(material);
      setVendorList(vendor);
      setGalatMaster(null);
    } catch (e) {
      setGalatMaster(`Gagal memuat master vendor/material: ${pesanGalat(e)}`);
    }
  }, []);

  useEffect(() => {
    if (kartuAwal.length === 0) void muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cari + filter PAPAN (permintaan pemilik 2026-12-01: samakan papan ini
  // dengan papan Production Fulfillment): teks cari, vendor, dan kategori.
  const [cari, setCari] = useState('');
  const [vendorFilter, setVendorFilter] = useState<string[]>([]);
  const [kategoriFilter, setKategoriFilter] = useState<string[]>([]);
  const jumlahFilterAktif = vendorFilter.length + kategoriFilter.length;
  const filterAktif = cari.trim() !== '' || jumlahFilterAktif > 0;
  const alihFilter = (daftar: string[], nilai: string) =>
    daftar.includes(nilai) ? daftar.filter((v) => v !== nilai) : [...daftar, nilai];

  const semua = useMemo(() => kartuServer ?? [], [kartuServer]);

  const gantiKartu = useCallback((dariServer: KartuPo) => {
    setKartuServer((lama) => {
      const daftar = lama ?? [];
      return daftar.some((k) => k.id === dariServer.id)
        ? daftar.map((k) => (k.id === dariServer.id ? dariServer : k))
        : [...daftar, dariServer];
    });
  }, []);

  /**
   * Simpan kartu ke server lalu ganti state dengan balasan server.
   * Melempar bila gagal — pemanggil menampilkan error dan state lama
   * dipertahankan, tidak ada yang mengaku tersimpan.
   */
  const simpanKeServer = useCallback(
    async (kartu: KartuPo): Promise<KartuPo> => {
      const tanpaMaster = itemTanpaMaster(kartu.items);
      if (tanpaMaster.length > 0) {
        throw new Error(
          `Material belum nyambung master: ${tanpaMaster.map((b) => b.nama).join(', ')}. Pilih dari saran atau buat master baru di barisnya.`
        );
      }
      const dariServer = await simpanPoCard(kartu);
      gantiKartu(dariServer);
      return dariServer;
    },
    [gantiKartu]
  );

  const cobaSimpan = useCallback(
    async (kartu: KartuPo, tutupPopup = false): Promise<boolean> => {
      try {
        await simpanKeServer(kartu);
        setGalatAksi(null);
        if (tutupPopup) setTerbukaId(null);
        return true;
      } catch (e) {
        setGalatAksi(`Gagal menyimpan PO: ${pesanGalat(e)}`);
        return false;
      }
    },
    [simpanKeServer]
  );

  const aksi: AksiPo = useMemo(
    () => ({
      buka: (kartuId) => {
        setGalatAksi(null);
        setTerbukaId(kartuId);
      },
      tutup: () => setTerbukaId(null),
      buat: () => {
        setGalatAksi(null);
        setFormTerbuka(true);
      },
      tandaiDatang: (k, item) => antreMutasi(async () => {
        // Simpan edit popup DULU (PUT), baru arrive item versi tersimpan.
        // Arrive membaca qty/material dari baris server; menandai datang
        // dari suntingan yang belum tersimpan membuat batch FIFO lahir
        // dari angka lama. PUT gagal = arrive TIDAK dijalankan.
        let tersimpan: KartuPo;
        try {
          tersimpan = await simpanKeServer(k);
        } catch (e) {
          setGalatAksi(
            `Gagal menyimpan PO sebelum menandai datang: ${pesanGalat(e)} — item belum ditandai datang.`
          );
          return false;
        }
        const itemTersimpan =
          tersimpan.items.find((x) => x.id && x.id === item.id) ??
          tersimpan.items[k.items.findIndex((x) => x.key === item.key)];
        if (!itemTersimpan) {
          setGalatAksi('Item tidak ditemukan di PO tersimpan — muat ulang papan lalu coba lagi.');
          return false;
        }
        try {
          gantiKartu(await tandaiItemDatang(tersimpan, itemTersimpan));
          setGalatAksi(null);
          return true;
        } catch (e) {
          setGalatAksi(`Gagal menandai datang: ${pesanGalat(e)}`);
          return false;
        }
      }),
      lanjutStage: (k) => {
        const i = PAPAN_PO.findIndex((s) => s.id === k.stage);
        const tujuan = PAPAN_PO[i + 1];
        if (!tujuan) return false;
        const entri = breakerPindah(`Pindah ke ${tujuan.label}.`);
        return cobaSimpan(
          { ...k, stage: tujuan.id, diskusi: [...(k.diskusi ?? []), entri] },
          true
        );
      },
      selesaikan: (k) => {
        const entri = breakerPindah('Pindah ke Completed.');
        return cobaSimpan({ ...k, stage: 'selesai', diskusi: [...(k.diskusi ?? []), entri] }, true);
      },
      simpan: (k) => cobaSimpan(k),
      kirimDiskusi: (k, teks) => {
        const { tanggal, jam } = capWaktu();
        const entri: PesanDiskusi = {
          id: idEntri('d'),
          tipe: 'pesan',
          pengirim: 'Kamu',
          teks,
          waktu: jam,
          tanggal,
        };
        return cobaSimpan({ ...k, diskusi: [...(k.diskusi ?? []), entri] });
      },
      // Upload/hapus dokumen & foto item HANYA menggerakkan pointer
      // berkas: PUT-nya berbasis kartu server terakhir + pointer baru,
      // BUKAN suntingan lokal popup (`k` di sini bisa membawa edit yang
      // belum disimpan). Edit lokal tetap belum tersimpan dan Batal di
      // popup tetap membatalkannya; yang persisten hanya berkasnya.
      // Kartu yang belum ada di server tidak bisa jadi owner berkas —
      // hint simpan dulu, bukan upload yang pasti ditolak.
      unggahDokumen: (k, jenis, berkas) => antreMutasi(async () => {
        const dasar = kartuServerRef.current?.find((x) => x.id === k.id);
        if (!dasar) {
          setGalatAksi('PO belum tersimpan di server — simpan PO dulu sebelum mengunggah dokumen.');
          return null;
        }
        const lamaId = jenis === 'fotoNota' ? dasar.fotoNotaFileId : dasar.buktiBayarFileId;
        try {
          const meta = await unggahBerkas({
            ownerType: 'po',
            ownerId: dasar.id,
            store: 'po',
            jenis,
            file: berkas,
          });
          try {
            const dariServer = await simpanKeServer(
              jenis === 'fotoNota'
                ? { ...dasar, fotoNota: meta.url, fotoNotaFileId: meta.id }
                : { ...dasar, buktiBayar: meta.url, buktiBayarFileId: meta.id }
            );
            setGalatAksi(null);
            if (lamaId && lamaId !== meta.id) {
              // Berkas lama dibuang SETELAH kartu menunjuk yang baru.
              await hapusBerkas(lamaId).catch(() => {
                setGalatAksi('Dokumen baru tersimpan, berkas lama gagal dihapus dari server.');
              });
            }
            return dariServer;
          } catch (e) {
            await hapusBerkas(meta.id).catch(() => {});
            throw e;
          }
        } catch (e) {
          setGalatAksi(`Gagal mengunggah dokumen: ${pesanGalat(e)}`);
          return null;
        }
      }),
      hapusDokumen: (k, jenis) => antreMutasi(async () => {
        const dasar = kartuServerRef.current?.find((x) => x.id === k.id);
        if (!dasar) {
          setGalatAksi('PO belum tersimpan di server — tidak ada dokumen persisten untuk dihapus.');
          return null;
        }
        const lamaId = jenis === 'fotoNota' ? dasar.fotoNotaFileId : dasar.buktiBayarFileId;
        try {
          const dariServer = await simpanKeServer(
            jenis === 'fotoNota'
              ? { ...dasar, fotoNota: null, fotoNotaFileId: null }
              : { ...dasar, buktiBayar: null, buktiBayarFileId: null }
          );
          setGalatAksi(null);
          if (lamaId) {
            await hapusBerkas(lamaId).catch(() => {
              setGalatAksi('Dokumen terlepas dari PO, berkasnya gagal dihapus dari server.');
            });
          }
          return dariServer;
        } catch (e) {
          setGalatAksi(`Gagal menghapus dokumen: ${pesanGalat(e)}`);
          return null;
        }
      }),
      unggahFotoItem: (k, item, berkas) => antreMutasi(async () => {
        const dasar = kartuServerRef.current?.find((x) => x.id === k.id);
        const itemDasar = dasar?.items.find((x) => x.id && x.id === item.id);
        if (!dasar || !itemDasar) {
          setGalatAksi(
            'Item belum tersimpan di server — simpan PO dulu sebelum mengunggah foto item.'
          );
          return null;
        }
        const lamaId = itemDasar.fotoFileId;
        try {
          const meta = await unggahBerkas({
            ownerType: 'po',
            ownerId: dasar.id,
            store: 'po',
            jenis: 'itemFoto',
            file: berkas,
          });
          try {
            const dariServer = await simpanKeServer({
              ...dasar,
              items: dasar.items.map((x) =>
                x.id === itemDasar.id ? { ...x, foto: meta.url, fotoFileId: meta.id } : x
              ),
            });
            setGalatAksi(null);
            if (lamaId && lamaId !== meta.id) {
              await hapusBerkas(lamaId).catch(() => {
                setGalatAksi('Foto baru tersimpan, berkas lama gagal dihapus dari server.');
              });
            }
            return dariServer.items.find((x) => x.id && x.id === itemDasar.id) ?? null;
          } catch (e) {
            await hapusBerkas(meta.id).catch(() => {});
            throw e;
          }
        } catch (e) {
          setGalatAksi(`Gagal mengunggah foto item: ${pesanGalat(e)}`);
          return null;
        }
      }),
      hapusFotoItem: (k, item) => antreMutasi(async () => {
        const dasar = kartuServerRef.current?.find((x) => x.id === k.id);
        const itemDasar = dasar?.items.find((x) => x.id && x.id === item.id);
        if (!dasar || !itemDasar) {
          setGalatAksi('Item belum tersimpan di server — tidak ada foto persisten untuk dihapus.');
          return null;
        }
        try {
          const dariServer = await simpanKeServer({
            ...dasar,
            items: dasar.items.map((x) =>
              x.id === itemDasar.id ? { ...x, foto: null, fotoFileId: null } : x
            ),
          });
          setGalatAksi(null);
          if (itemDasar.fotoFileId) {
            await hapusBerkas(itemDasar.fotoFileId).catch(() => {
              setGalatAksi('Foto terlepas dari item, berkasnya gagal dihapus dari server.');
            });
          }
          return dariServer.items.find((x) => x.id && x.id === itemDasar.id) ?? null;
        } catch (e) {
          setGalatAksi(`Gagal menghapus foto item: ${pesanGalat(e)}`);
          return null;
        }
      }),
      buatMaster: (item: BarisItem, kategori: string, jenis?: string) => {
        // Anti double-click + dedupe: klik kedua untuk nama+kode yang
        // sama menunggu hasil klik pertama, dan master yang sudah ada
        // (nama atau kode sama di kategori ini) dipakai ulang — tidak
        // pernah ada POST kedua yang melahirkan master kembar.
        const kunciJalan = `${kategori}|${normalisasiMaster(item.nama)}|${normalisasiMaster(item.kode)}`;
        const sedangJalan = buatMasterJalan.current.get(kunciJalan);
        if (sedangJalan) return sedangJalan;
        const jalan = antreMutasi(async (): Promise<BarisItem | null> => {
          try {
            const sudahAda = cariMasterSama(masterRef.current, {
              nama: item.nama,
              kode: item.kode,
              kategori,
            });
            const master =
              sudahAda ??
              (await buatMaterialMaster({
                nama: item.nama,
                tipe: kategori,
                jenis,
                varian: item.varian,
                satuan: item.satuan,
                kode: item.kode,
              }));
            if (!sudahAda) {
              masterRef.current = [
                ...masterRef.current.filter((m) => m.id !== master.id),
                master,
              ];
              setMasterMaterial(masterRef.current);
            }
            setGalatAksi(null);
            const varianCocok = master.variants?.find(
              (v) => normalisasiMaster(v.nama_varian) === normalisasiMaster(item.varian)
            );
            return {
              ...item,
              materialId: master.id,
              materialVariantId: varianCocok?.id ?? null,
              kode: master.kode_bahan || item.kode,
              nama: master.nama,
              // Varian + satuan yang diketik di baris dipertahankan;
              // master baru sudah menerimanya lewat payload di atas.
              varian: item.varian,
              satuan: item.satuan?.trim() || master.satuan,
              foto: item.foto ?? (master.foto_path || null),
            };
          } catch (e) {
            setGalatAksi(`Gagal membuat master material: ${pesanGalat(e)}`);
            return null;
          } finally {
            buatMasterJalan.current.delete(kunciJalan);
          }
        });
        buatMasterJalan.current.set(kunciJalan, jalan);
        return jalan;
      },
    }),
    [antreMutasi, cobaSimpan, gantiKartu, simpanKeServer]
  );

  const state = useMemo(
    () => ({ pindah: {}, datang: {}, sunting: {}, terbukaId }),
    [terbukaId]
  );

  const baris = useMemo<BarisPo[]>(
    () =>
      semua.map((k) => {
        const ringkas = ringkasDatang(k.id, k.items, {});
        return {
          ...k,
          stage_label: labelStage(k.id, semua, {}, PAPAN_PO),
          material: k.items
            .filter((b) => b.nama.trim() !== '')
            .map((b) => (b.varian ? `${b.nama} ${b.varian}` : b.nama))
            .join(', '),
          workcode: k.workcodes.join(', '),
          datang: `${ringkas.sudah}/${ringkas.totalBaris}`,
          total_po: k.items.reduce((s, b) => s + b.qty * b.harga, 0),
        };
      }),
    [semua]
  );

  // SATU definisi label kategori: dipakai kolom tabel, filter papan, dan
  // pilihan filter — jangan ditulis ulang per tempat (pelajaran labelStage:
  // salinan kedua yang diperiksa test akan hijau walau aslinya berubah).
  const labelKategori = (kategori: KartuPo['kategori']) =>
    kategori === 'kain' ? 'Kain' : kategori === 'cmt_cost' ? 'Product Fulfillment' : 'Aksesoris';

  const kategoriLabel = (r: BarisPo) => labelKategori(r.kategori);

  /** Pilihan filter kategori — labelnya dipakai langsung sebagai nilai filter. */
  const PILIHAN_KATEGORI = ['Kain', 'Aksesoris', 'Product Fulfillment'];

  const daftarVendor = useMemo(
    () => [...new Set(semua.map((k) => k.vendor).filter((v) => v.trim() !== ''))].sort((a, b) => a.localeCompare(b, 'id')),
    [semua]
  );

  // Kartu yang tampil di papan setelah cari/filter. Diturunkan dari `semua`,
  // jadi kartu hasil form ikut tersaring dengan aturan yang sama — bukan
  // daftar terpisah. Popup membaca kartu dari daftar ini juga; itu aman
  // karena toolbar tidak bisa disentuh selagi popup terbuka (modal).
  const tersaring = useMemo(() => {
    const kataKunci = cari.trim().toLowerCase();
    return semua.filter((k) => {
      if (vendorFilter.length > 0 && !vendorFilter.includes(k.vendor)) return false;
      if (kategoriFilter.length > 0 && !kategoriFilter.includes(labelKategori(k.kategori)))
        return false;
      if (kataKunci === '') return true;
      const teks = [
        k.noPo,
        k.vendor,
        ...k.workcodes,
        ...k.items.map((b) => (b.varian ? `${b.nama} ${b.varian}` : b.nama)),
      ]
        .join(' ')
        .toLowerCase();
      return teks.includes(kataKunci);
    });
  }, [semua, cari, vendorFilter, kategoriFilter]);

  const columns = useMemo<KolomPratinjau<BarisPo>[]>(
    () => [
      { key: 'no_po', label: 'No. PO', value: (r) => r.noPo },
      {
        key: 'vendor',
        label: 'Vendor',
        value: (r) => r.vendor,
        filterOptions: [...new Set(baris.map((r) => r.vendor))].sort((a, b) =>
          a.localeCompare(b, 'id')
        ),
      },
      {
        key: 'kategori',
        label: 'Kategori',
        value: kategoriLabel,
        jenis: 'badge',
        filterOptions: ['Kain', 'Aksesoris', 'Product Fulfillment'],
      },
      { key: 'jenis', label: 'Jenis', value: (r) => r.jenis || null },
      { key: 'material', label: 'Material', value: (r) => r.material, lebar: 'max-w-72' },
      { key: 'workcode', label: 'Workcode', value: (r) => r.workcode, lebar: 'max-w-64' },
      {
        key: 'stage',
        label: 'Tahap',
        value: (r) => r.stage_label,
        jenis: 'badge',
        filterOptions: PAPAN_PO.map((s) => s.label),
      },
      {
        key: 'datang',
        label: 'Material Datang',
        value: (r) => Number(r.datang.split('/')[0]),
        render: (r) => {
          const [sudah, totalBaris] = r.datang.split('/').map(Number);
          return (
            <span className="whitespace-nowrap tabular-nums">
              <span className="font-medium">{sudah}</span>
              <span className="text-muted-foreground">/{totalBaris}</span>
            </span>
          );
        },
      },
      { key: 'tgl_po', label: 'Tgl PO', value: (r) => r.tglPo },
      { key: 'total', label: 'Total', value: (r) => r.total_po, jenis: 'uang' },
      { key: 'pic', label: 'PIC', value: (r) => r.pic },
    ],
    [baris]
  );

  const searchFields = useMemo(
    () => [
      { label: 'No. PO', get: (r: BarisPo) => r.noPo },
      { label: 'Vendor', get: (r: BarisPo) => r.vendor },
      { label: 'Material', get: (r: BarisPo) => r.material },
      { label: 'Workcode', get: (r: BarisPo) => r.workcode },
    ],
    []
  );

  return (
    <div className="space-y-4">
      {/* Blok judul halaman DIHAPUS (permintaan pemilik 2026-12-01: samakan
          halaman ini dengan Production Fulfillment). Di sana tidak ada
          judul besar + subjudul — halaman mulai dari tab bergaya garis,
          lalu toolbar papan. Hitungan tahap/PO pindah ke ujung kanan
          toolbar, tempatnya di Production juga di sana. (Banner pratinjau
          sudah lebih dulu dihapus dari halaman ini, 2026-11-10.) */}
      {galatMuat && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <TriangleAlert className="size-4 shrink-0" />
          <span className="flex-1">Gagal memuat PO dari database: {galatMuat}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void muat()}>
            Coba lagi
          </Button>
        </div>
      )}
      {galatMaster && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <TriangleAlert className="size-4 shrink-0" />
          <span className="flex-1">{galatMaster}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void muat()}>
            Coba lagi
          </Button>
        </div>
      )}
      {galatAksi && !terbukaId && !formTerbuka && (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {galatAksi}
        </p>
      )}
      {memuat && (
        <div aria-busy="true" aria-label="Memuat PO" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {PAPAN_PO.map((stage) => (
            <div key={stage.id} className="space-y-2 rounded-xl border bg-muted/40 p-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ))}
        </div>
      )}
      {!memuat && !galatMuat && kartuServer !== null && semua.length === 0 && (
        <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Belum ada PO di database. Buat PO pertama lewat tombol Pembelian Material di kolom Proposed.
        </div>
      )}
      <Tabs defaultValue="papan">
        <TabsList variant="line">
          <TabsTrigger value="papan">Papan</TabsTrigger>
          <TabsTrigger value="daftar">Daftar PO</TabsTrigger>
        </TabsList>

        <TabsContent value="papan" className="mt-4 space-y-4">
          {/* Toolbar cari + filter — pola yang sama dengan papan Production
              Fulfillment (dan halaman Register): kotak cari + SATU tombol
              Filter berisi submenu per dimensi (vendor, kategori), badge
              jumlah filter aktif, dan hitungan di ujung kanan yang menjadi
              hitungan HASIL saat cari/filter aktif. Angka totalnya bukan
              "contoh": begitu ada kartu dari form, jumlahnya ikut berubah,
              makanya ada keterangan "(n dari form)". */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-xs sm:w-auto">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari no. PO, vendor, material, atau workcode"
                aria-label="Cari PO"
                className="pl-8"
              />
            </div>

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
                    Kategori
                    {kategoriFilter.length > 0 && (
                      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                        {kategoriFilter.length}
                      </span>
                    )}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {PILIHAN_KATEGORI.map((k) => (
                      <DropdownMenuCheckboxItem
                        key={k}
                        checked={kategoriFilter.includes(k)}
                        onCheckedChange={() => setKategoriFilter(alihFilter(kategoriFilter, k))}
                      >
                        {k}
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
                          setKategoriFilter([]);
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
                ? `Menampilkan ${tersaring.length} dari ${semua.length} PO`
                : `${PAPAN_PO.length} tahap • ${semua.length} PO`}
            </p>
          </div>

          {/* `tersaring` (turunan `semua`), bukan `KARTU_PO` — papan harus
              menampilkan kartu hasil form. (Dulu `KARTU_PO` diteruskan
              langsung di sini, jadi meskipun `semua` sudah punya kartu baru,
              papan tetap tidak akan menampilkannya. Dua tempat, satu
              sumber.) */}
          <PapanPo
            stages={PAPAN_PO}
            kartu={tersaring}
            state={state}
            aksi={aksi}
            masterMaterial={masterMaterial}
            vendorList={vendorList}
            galat={galatAksi}
          />
        </TabsContent>

        <TabsContent value="daftar" className="mt-4">
          <TabelPratinjau
            rows={baris}
            columns={columns}
            searchFields={searchFields}
            searchPlaceholder="Cari no. PO, vendor, material, atau workcode…"
            itemLabel="PO"
            rowKey={(r) => r.id}
            onRowClick={(r) => aksi.buka(r.id)}
            emptyMessage="Belum ada PO."
          />
        </TabsContent>
      </Tabs>

      <FormPoBaru
        key={formKey}
        terbuka={formTerbuka}
        onTutup={() => setFormTerbuka(false)}
        masterMaterial={masterMaterial}
        vendorList={vendorList}
        galat={galatAksi ?? galatMaster}
        onBuatMaster={aksi.buatMaster}
        onSimpan={async (data) => {
          // Id dibuat klien (PUT = buat/ubah). Acak+cap waktu supaya PO
          // berkali-kali tidak pernah bentrok id.
          const id = `po-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
          const berhasil = await cobaSimpan(kartuBaru(id, data));
          if (berhasil) {
            setFormTerbuka(false);
            setFormKey((k) => k + 1);
          }
          return berhasil;
        }}
      />
    </div>
  );
}
