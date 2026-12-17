// Jembatan API Production Fulfillment — bentuk layar <-> bentuk baris database.
//
// Cerminan lib/registerProduk.ts untuk Register: backend mengembalikan baris
// mentah (snake_case, kolom JSONB sudah terurai), pemetaan ke KartuPdff hidup
// di sini, satu-satunya tempat yang tahu kedua bentuk itu. Backend sengaja
// tidak tahu field di dalam kolom JSONB, supaya stage yang masih dirancang
// ulang tidak memaksa perubahan route tiap kali fieldnya bertambah.
//
// Bentuk baris mengikuti features/fulfillment/sql/schema.sql. Satu kartu =
// satu baris utuh; diskusi menempel sebagai array di bawah kunci `diskusi`.

import { apiJson, withCsrf } from '@/lib/api';
import { pastikanIdKedatangan } from '../pages/production-fulfillment/data-kanban';
import type {
  BarisWarna,
  CatatanKembalikan,
  DataTahapAkhir,
  KartuPdff,
  Kedatangan,
  PesanDiskusi,
  SpesifikasiAksesori,
  SpesifikasiKain,
} from '../pages/production-fulfillment/data-kanban';
import type { SumberPapan } from '../pages/production-fulfillment/hpp';

export interface BarisDiskusi {
  pesan_id: string;
  tipe: 'pesan' | 'breaker';
  pengirim: string | null;
  teks: string;
  waktu: string;
  tanggal: string;
  urut: number;
}

export interface BarisKartu {
  id: string;
  sumber: SumberPapan;
  stage: string;
  workcode: string;
  product_name: string;
  brand: string;
  batch: string;
  kategori_vendor: string;
  nama_vendor: string;
  date_request: string;
  pic: string;
  inisial: string;
  dibuat_oleh: string;
  tanggal_dibuat: string;
  design_code: string;
  kategori: string;
  draft: boolean;
  ongkos_jahit_per_pcs: number | null;
  warna: BarisWarna[];
  aksesori: SpesifikasiAksesori[];
  kain: SpesifikasiKain[];
  label_tersedia: Record<string, number>;
  tahap_akhir: DataTahapAkhir;
  cutting_pcs: Record<string, number>;
  kedatangan: Kedatangan[];
  riwayat_kembalikan: CatatanKembalikan[];
  disetujui_cutting: boolean;
  sudah_lewat: string[];
  temuan_tertutup: string[];
  diskusi?: BarisDiskusi[];
}

/**
 * Isi per kartu yang di layar hidup di store terpisah (bukan di KartuPdff):
 * pcs cutting, kedatangan, riwayat kembalikan, dan penanda stage. Saat
 * memuat, nilai-nilai ini ditanam kembali ke store-nya masing-masing;
 * saat menyimpan, nilai saat ini dibaca dari store dan ikut terkirim.
 */
export interface SimpananKartu {
  cuttingPcs: Record<string, number>;
  kedatangan: Kedatangan[];
  riwayatKembalikan: CatatanKembalikan[];
  disetujuiCutting: boolean;
  sudahLewat: string[];
  temuanTertutup: string[];
}

function sebagaiArray<T>(nilai: unknown): T[] {
  return Array.isArray(nilai) ? (nilai as T[]) : [];
}

function sebagaiRecord(nilai: unknown): Record<string, number> {
  if (nilai && typeof nilai === 'object' && !Array.isArray(nilai)) {
    return nilai as Record<string, number>;
  }
  return {};
}

function sebagaiStringArray(nilai: unknown): string[] {
  return Array.isArray(nilai) ? nilai.filter((v): v is string => typeof v === 'string') : [];
}

/** Kartu layar -> baris database. `sumber` papan kartu itu. */
export function kartuKeBaris(
  kartu: KartuPdff,
  sumber: SumberPapan,
  simpanan?: Partial<SimpananKartu>,
): BarisKartu {
  return {
    id: kartu.id,
    sumber,
    stage: kartu.stage,
    workcode: kartu.workcode,
    product_name: kartu.productName,
    brand: kartu.brand,
    batch: kartu.batch,
    kategori_vendor: kartu.kategoriVendor,
    nama_vendor: kartu.namaVendor,
    date_request: kartu.dateRequest,
    pic: kartu.pic,
    inisial: kartu.inisial,
    dibuat_oleh: kartu.detail.dibuatOleh,
    tanggal_dibuat: kartu.detail.tanggalDibuat,
    design_code: kartu.detail.designCode,
    kategori: kartu.detail.kategori,
    draft: kartu.draft === true,
    ongkos_jahit_per_pcs: kartu.detail.ongkosJahit?.perPcs ?? null,
    warna: kartu.detail.warna,
    aksesori: kartu.detail.aksesori,
    kain: kartu.detail.kain,
    label_tersedia: kartu.detail.labelTersedia,
    // Pricing harga jual final menempel di tahap_akhir (JSONB existing):
    // detail.pricingHargaJual adalah bentuk layar, tahap_akhir slot simpannya.
    tahap_akhir: {
      ...(kartu.tahapAkhir ?? {}),
      ...(kartu.detail.pricingHargaJual
        ? { pricingHargaJual: kartu.detail.pricingHargaJual }
        : {}),
    },
    cutting_pcs: simpanan?.cuttingPcs ?? {},
    kedatangan: simpanan?.kedatangan ?? [],
    riwayat_kembalikan: simpanan?.riwayatKembalikan ?? [],
    disetujui_cutting: simpanan?.disetujuiCutting ?? false,
    sudah_lewat: simpanan?.sudahLewat ?? [],
    temuan_tertutup: simpanan?.temuanTertutup ?? [],
    diskusi: (kartu.diskusi ?? []).map((pesan, i) => ({
      pesan_id: pesan.id,
      tipe: pesan.tipe,
      pengirim: pesan.pengirim ?? null,
      teks: pesan.teks,
      waktu: pesan.waktu,
      tanggal: pesan.tanggal,
      urut: i,
    })),
  };
}

/** Baris database -> kartu layar + isi store terpisahnya. */
export function barisKeKartu(baris: BarisKartu): {
  kartu: KartuPdff;
  simpanan: SimpananKartu;
} {
  const kartu: KartuPdff = {
    id: baris.id,
    stage: baris.stage,
    productName: baris.product_name,
    brand: baris.brand,
    workcode: baris.workcode,
    batch: baris.batch,
    kategoriVendor: baris.kategori_vendor,
    namaVendor: baris.nama_vendor,
    dateRequest: baris.date_request,
    pic: baris.pic,
    inisial: baris.inisial,
    detail: {
      designCode: baris.design_code,
      kategori: baris.kategori,
      dibuatOleh: baris.dibuat_oleh,
      tanggalDibuat: baris.tanggal_dibuat,
      warna: sebagaiArray<BarisWarna>(baris.warna),
      labelTersedia: sebagaiRecord(baris.label_tersedia),
      aksesori: sebagaiArray<SpesifikasiAksesori>(baris.aksesori),
      kain: sebagaiArray<SpesifikasiKain>(baris.kain),
      ...(baris.ongkos_jahit_per_pcs != null
        ? { ongkosJahit: { perPcs: baris.ongkos_jahit_per_pcs } }
        : {}),
      ...(baris.tahap_akhir?.pricingHargaJual
        ? { pricingHargaJual: baris.tahap_akhir.pricingHargaJual }
        : {}),
    },
    ...(baris.draft ? { draft: true as const } : {}),
    diskusi: (baris.diskusi ?? []).map(
      (pesan): PesanDiskusi => ({
        id: pesan.pesan_id,
        tipe: pesan.tipe,
        ...(pesan.pengirim ? { pengirim: pesan.pengirim } : {}),
        teks: pesan.teks,
        waktu: pesan.waktu,
        tanggal: pesan.tanggal,
      }),
    ),
    ...(baris.tahap_akhir && Object.keys(baris.tahap_akhir).length > 0
      ? { tahapAkhir: baris.tahap_akhir }
      : {}),
  };
  return {
    kartu,
    simpanan: {
      cuttingPcs: sebagaiRecord(baris.cutting_pcs),
      // Id kedatangan dipastikan ada sejak dimuat: bukti Receive mengait
      // lewat id ini, dan simpan kartu berikutnya mempertahankannya.
      kedatangan: sebagaiArray<Kedatangan>(baris.kedatangan).map((k) =>
        pastikanIdKedatangan(baris.id, k),
      ),
      riwayatKembalikan: sebagaiArray<CatatanKembalikan>(baris.riwayat_kembalikan),
      disetujuiCutting: baris.disetujui_cutting,
      sudahLewat: sebagaiStringArray(baris.sudah_lewat),
      temuanTertutup: sebagaiStringArray(baris.temuan_tertutup),
    },
  };
}

interface MuatKartuResponse {
  ok: true;
  data: BarisKartu[];
  tabelBelumAda?: boolean;
}

/**
 * Bolehkan kartu ini menulis ke server (bukti, Kunci, simpan persisten)?
 *
 * Hanya kartu yang benar-benar ada di database: papan sudah termuat dari
 * server (`serverSiap`) DAN kartu ini termasuk yang termuat, atau sudah
 * pernah tersimpan lewat autosave (`idTersimpan`, kartu yang baru dibuat
 * di papan yang sudah tersambung). Kartu contoh fallback — papan gagal
 * muat / tabel belum ada — TIDAK boleh menulis: owner berkasnya tidak
 * ada di server, dan bukti yang menempel ke kartu contoh membuka
 * gerbang stage untuk kartu yang tidak pernah ada.
 */
export function kartuBolehPersist(args: {
  serverSiap: boolean;
  idServer: ReadonlySet<string>;
  idTersimpan: ReadonlySet<string>;
  kartuId: string;
}): boolean {
  return args.serverSiap && (args.idServer.has(args.kartuId) || args.idTersimpan.has(args.kartuId));
}

/**
 * Muat semua kartu satu papan. Melempar bila backend tidak menjawab —
 * pemanggil memakai data contoh sebagai gantinya (berlabel contoh, dengan
 * upload/Kunci/simpan persisten dinonaktifkan — lihat `kartuBolehPersist`),
 * jadi papan tidak pernah kosong hanya karena database belum tersambung.
 */
export async function muatKartu(sumber: SumberPapan): Promise<{
  kartu: KartuPdff[];
  simpanan: Record<string, SimpananKartu>;
  tabelBelumAda: boolean;
}> {
  const res = await apiJson<MuatKartuResponse>(
    `/api/fulfillment/cards?sumber=${sumber}`,
  );
  const kartu: KartuPdff[] = [];
  const simpanan: Record<string, SimpananKartu> = {};
  for (const baris of res.data) {
    const hasil = barisKeKartu(baris);
    kartu.push(hasil.kartu);
    simpanan[baris.id] = hasil.simpanan;
  }
  return { kartu, simpanan, tabelBelumAda: res.tabelBelumAda === true };
}

/** Simpan satu kartu utuh (upsert berdasarkan id). */
export async function simpanKartu(baris: BarisKartu): Promise<void> {
  const init = await withCsrf({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(baris),
  });
  await apiJson<{ ok: true }>(`/api/fulfillment/cards/${encodeURIComponent(baris.id)}`, init);
}
