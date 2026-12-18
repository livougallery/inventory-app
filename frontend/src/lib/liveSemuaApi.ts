// Jembatan API "live semua" — PO Material Fulfillment, berkas bukti, dan
// checklist Kunci Prepare.
//
// Kontrak backend (pekerja backend, 2026-12-17):
//   GET/PUT/DELETE /api/live-semua/po-cards[/:id]
//   POST           /api/live-semua/po-cards/:id/items/:itemId/arrive
//   POST           /api/live-semua/files (multipart: file + owner_type,
//                  owner_id, store, jenis, kedatangan_id)
//   GET            /api/live-semua/files?owner_type=&owner_id=
//   DELETE         /api/live-semua/files/:id
//   GET            /api/live-semua/kunci        -> { card_id: [keys] }
//   POST           /api/live-semua/kunci/:cardId { kunci, terkunci }
//                  (toggle ATOMIC satu kunci; balasan = daftar kunci terbaru)
//
// Item PO wajib bermaterial (`material_id`), gerbang stage ditegakkan
// server, dan berkas hanya diterima untuk owner yang benar-benar ada —
// frontend tidak mengandalkan penolakan itu sebagai UI: gerbang dan
// tombolnya sudah ditutup di layar sebelum permintaan dibuat.
//
// Tabel belum ada -> 503 dengan code DDL_BELUM_JALAN. Itu BUKAN alasan untuk
// menampilkan data contoh: pemanggil menampilkan error jujur + Coba lagi.
// Karena itu berkas ini TIDAK memakai `apiJson` dari lib/api — helper itu
// membuang status dan code, padahal keduanya yang membedakan "DDL belum
// jalan" dari "server mati". Token CSRF tetap diambil lewat `withCsrf`
// yang sama, supaya aturan rotasi tokennya satu implementasi.

import { urlUnggahan, withCsrf } from '@/lib/api';
import type {
  BahanTerkunci,
  BerkasBukti,
} from '../pages/production-fulfillment/data-kanban';
import type { MasterMaterial as BaseMasterMaterial } from '@/lib/materialCatalog';

export interface MasterMaterial extends BaseMasterMaterial {
  jenis?: string;
  variants?: { id: number; nama_varian: string }[];
}

export interface PesanDiskusi {
  id: string;
  tipe: 'pesan' | 'breaker';
  pengirim?: string;
  teks: string;
  waktu: string;
  tanggal: string;
}

export interface BarisItem {
  id?: string;
  key: number;
  materialId: number | null;
  materialVariantId?: number | null;
  kode: string;
  nama: string;
  varian: string;
  satuan: string;
  qty: number;
  harga: number;
  fotoFileId?: number | string | null;
  foto: string | null;
  datang?: boolean;
  arrivedAt?: string | null;
  stockBatchId?: number | string | null;
}

export interface KartuPo {
  id: string;
  stage: string;
  noPo: string;
  vendorId?: number | null;
  vendor: string;
  kategori: string;
  jenis: string;
  workcodes: string[];
  tglPo: string;
  pic: string;
  inisial: string;
  catatan: string;
  items: BarisItem[];
  diskusi?: PesanDiskusi[];
  fotoNotaFileId?: number | string | null;
  fotoNota: string | null;
  buktiBayarFileId?: number | string | null;
  buktiBayar: string | null;
}

function itemPoKosong(it: BarisItem): boolean {
  return (
    it.materialId === null &&
    it.kode.trim() === '' &&
    it.nama.trim() === '' &&
    it.varian.trim() === '' &&
    it.qty === 0 &&
    it.harga === 0
  );
}

export class LiveSemuaError extends Error {
  status: number;
  code: string | null;
  constructor(pesan: string, status: number, code: string | null) {
    super(pesan);
    this.name = 'LiveSemuaError';
    this.status = status;
    this.code = code;
  }
  /** Tabel live-semua belum dibuat di database (DDL belum dijalankan). */
  get ddlBelumJalan(): boolean {
    return this.code === 'DDL_BELUM_JALAN' || this.status === 503;
  }
}

/** Pesan error yang jujur untuk ditampilkan di layar. */
export function pesanGalat(e: unknown): string {
  if (e instanceof LiveSemuaError) {
    return e.ddlBelumJalan
      ? `Tabel database belum dibuat (DDL belum jalan): ${e.message}`
      : e.message;
  }
  return e instanceof Error ? e.message : 'Terjadi kesalahan tak dikenal';
}

async function liveJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin', ...init });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.ok !== true) {
    throw new LiveSemuaError(
      typeof json?.error === 'string' ? json.error : `HTTP ${res.status}`,
      res.status,
      typeof json?.code === 'string' ? json.code : null,
    );
  }
  return json as T;
}

async function mutasiJson<T>(path: string, method: string, body?: unknown): Promise<T> {
  const init = await withCsrf({
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return liveJson<T>(path, init);
}

// ===== Kartu PO: baris server <-> kartu layar =====

export interface BarisPoItem {
  id: string;
  material_id: number | null;
  material_variant_id: number | null;
  kode: string;
  nama: string;
  varian: string;
  satuan: string;
  qty: number;
  harga: number;
  foto_file_id: number | null;
  foto_url: string | null;
  datang: boolean;
  arrived_at: string | null;
  stock_batch_id: string | number | null;
}

export interface BarisPoDiskusi {
  pesan_id: string;
  tipe: 'pesan' | 'breaker';
  pengirim: string | null;
  teks: string;
  waktu: string;
  tanggal: string;
  urut: number;
}

export interface BarisPoCard {
  id: string;
  stage: string;
  no_po: string;
  vendor_id: number | null;
  vendor: string;
  kategori: string;
  jenis: string;
  workcodes: string[];
  tgl_po: string;
  pic: string;
  inisial: string;
  catatan: string;
  items: BarisPoItem[];
  diskusi: BarisPoDiskusi[];
  foto_nota_file_id: number | null;
  foto_nota_url: string | null;
  bukti_bayar_file_id: number | null;
  bukti_bayar_url: string | null;
}

function angka(nilai: unknown): number {
  const n = typeof nilai === 'string' ? Number(nilai) : (nilai as number);
  return Number.isFinite(n) ? n : 0;
}

function teks(nilai: unknown): string {
  return typeof nilai === 'string' ? nilai : nilai == null ? '' : String(nilai);
}

/** Baris server -> kartu layar. `key` baris = posisi; identitas stabilnya `id`. */
export function poCardKeKartu(baris: BarisPoCard): KartuPo {
  return {
    id: baris.id,
    stage: baris.stage,
    noPo: teks(baris.no_po),
    vendorId: baris.vendor_id ?? null,
    vendor: teks(baris.vendor),
    kategori: teks(baris.kategori) || 'aksesoris',
    jenis: teks(baris.jenis),
    workcodes: Array.isArray(baris.workcodes) ? baris.workcodes.filter((w) => typeof w === 'string') : [],
    tglPo: teks(baris.tgl_po),
    pic: teks(baris.pic),
    inisial: teks(baris.inisial),
    catatan: teks(baris.catatan),
    items: (baris.items ?? []).map(
      (it, i): BarisItem => ({
        key: i + 1,
        id: it.id,
        materialId: it.material_id ?? null,
        materialVariantId: it.material_variant_id ?? null,
        kode: teks(it.kode),
        nama: teks(it.nama),
        varian: teks(it.varian),
        satuan: teks(it.satuan) || 'pcs',
        qty: angka(it.qty),
        harga: angka(it.harga),
        foto: it.foto_url ?? null,
        fotoFileId: it.foto_file_id ?? null,
        datang: it.datang === true,
        arrivedAt: it.arrived_at ?? null,
        stockBatchId: it.stock_batch_id ?? null,
      }),
    ),
    fotoNota: baris.foto_nota_url ?? null,
    fotoNotaFileId: baris.foto_nota_file_id ?? null,
    buktiBayar: baris.bukti_bayar_url ?? null,
    buktiBayarFileId: baris.bukti_bayar_file_id ?? null,
    diskusi: [...(baris.diskusi ?? [])]
      .sort((a, b) => angka(a.urut) - angka(b.urut))
      .map((p) => ({
        id: p.pesan_id,
        tipe: p.tipe,
        ...(p.pengirim ? { pengirim: p.pengirim } : {}),
        teks: p.teks,
        waktu: p.waktu,
        tanggal: p.tanggal,
      })),
  };
}

/**
 * Kartu layar -> payload PUT. Item yang sudah datang tetap dikirim apa
 * adanya (datang/arrived_at/stock_batch_id ikut): backend yang menolak
 * perubahan pada item arrived dengan 409, frontend tidak menebak-nebak
 * menghapusnya — menghapus diam-diam justru menghilangkan jejak stok.
 */
export function kartuKePoCard(kartu: KartuPo): BarisPoCard {
  return {
    id: kartu.id,
    stage: kartu.stage,
    no_po: kartu.noPo,
    vendor_id: kartu.vendorId ?? null,
    vendor: kartu.vendor,
    kategori: kartu.kategori,
    jenis: kartu.jenis,
    workcodes: kartu.workcodes,
    tgl_po: kartu.tglPo,
    pic: kartu.pic,
    inisial: kartu.inisial,
    catatan: kartu.catatan,
    // Baris kosong murni (baru ditambah, belum diisi) TIDAK dikirim:
    // backend mewajibkan material_id di tiap item, dan baris kosong bukan
    // item. Baris terisi sebagian tetap dikirim apa adanya supaya server
    // yang menolaknya terang-terangan, bukan frontend yang membuangnya
    // diam-diam.
    items: kartu.items.filter((it) => !itemPoKosong(it)).map((it) => ({
      // Backend mewajibkan id item stabil dari klien. Baris baru lahir
      // dengan id di barisKosong(); fallback ini menjaga baris lama.
      id: it.id ?? `item-${kartu.id}-${it.key}`,
      material_id: it.materialId,
      material_variant_id: it.materialVariantId ?? null,
      kode: it.kode,
      nama: it.nama,
      varian: it.varian,
      satuan: it.satuan,
      qty: it.qty,
      harga: it.harga,
      foto_file_id: it.fotoFileId != null ? Number(it.fotoFileId) : null,
      foto_url: it.foto,
      datang: it.datang === true,
      arrived_at: it.arrivedAt ?? null,
      stock_batch_id: it.stockBatchId ?? null,
    })),
    diskusi: (kartu.diskusi ?? []).map((p, i) => ({
      pesan_id: p.id,
      tipe: p.tipe,
      pengirim: p.pengirim ?? null,
      teks: p.teks,
      waktu: p.waktu,
      tanggal: p.tanggal,
      urut: i,
    })),
    foto_nota_file_id: kartu.fotoNotaFileId != null ? Number(kartu.fotoNotaFileId) : null,
    foto_nota_url: kartu.fotoNota,
    bukti_bayar_file_id: kartu.buktiBayarFileId != null ? Number(kartu.buktiBayarFileId) : null,
    bukti_bayar_url: kartu.buktiBayar,
  };
}

/** Item yang belum nyambung ke master — belum boleh disimpan/ditandai datang. */
export function itemTanpaMaster(items: BarisItem[]): BarisItem[] {
  return items.filter((it) => it.nama.trim() !== '' && it.materialId === null);
}

export async function muatPoCards(): Promise<KartuPo[]> {
  const res = await liveJson<{ ok: true; data: BarisPoCard[] }>('/api/live-semua/po-cards');
  return (res.data ?? []).map(poCardKeKartu);
}

/**
 * Simpan satu kartu PO (PUT = buat sekaligus ubah, id dibuat klien untuk
 * kartu baru). Mengembalikan kartu DARI SERVER — id item dan cap datang
 * hanya sah dari sana, jadi state layar diganti dengan balasan ini, bukan
 * dengan salinan lokal yang mengaku tersimpan.
 */
export async function simpanPoCard(kartu: KartuPo): Promise<KartuPo> {
  const res = await mutasiJson<{ ok: true; data: BarisPoCard }>(
    `/api/live-semua/po-cards/${encodeURIComponent(kartu.id)}`,
    'PUT',
    kartuKePoCard(kartu),
  );
  return res.data ? poCardKeKartu(res.data) : kartu;
}

export async function hapusPoCard(id: string): Promise<void> {
  await mutasiJson(`/api/live-semua/po-cards/${encodeURIComponent(id)}`, 'DELETE');
}

/**
 * Tandai satu item sudah datang — inilah yang membuat batch FIFO-nya masuk.
 * Balasan server (kartu utuh atau item utuh) dipakai apa adanya; kalau
 * backend hanya menjawab ok, kartu dimuat ulang supaya state tidak menebak.
 */
export async function tandaiItemDatang(kartu: KartuPo, item: BarisItem): Promise<KartuPo> {
  if (!item.id) throw new Error('Item belum tersimpan di server, simpan PO dulu sebelum menandai datang.');
  if (item.materialId === null) {
    throw new Error(`"${item.nama}" belum nyambung ke master material — pilih atau buat master dulu.`);
  }
  const res = await mutasiJson<{ ok: true; data?: BarisPoCard }>(
    `/api/live-semua/po-cards/${encodeURIComponent(kartu.id)}/items/${encodeURIComponent(item.id)}/arrive`,
    'POST',
    { datang: true },
  );
  if (res.data && Array.isArray(res.data.items)) return poCardKeKartu(res.data);
  const semua = await muatPoCards();
  return semua.find((k) => k.id === kartu.id) ?? kartu;
}

// ===== Berkas bukti =====

export type OwnerBerkas = 'fulfillment' | 'po';

/** Nama store bukti Production/White Label — sama dengan nama state papan. */
export type StoreBukti = 'buktiCutting' | 'buktiHpp' | 'buktiTahap' | 'buktiReceive';

export interface MetadataBerkas {
  id: number;
  store: string;
  jenis: string;
  kedatangan_id: string | null;
  nama: string;
  mime: string;
  ukuran: number;
  url: string;
}

export function berkasKeBukti(meta: MetadataBerkas): BerkasBukti {
  return {
    id: meta.id,
    nama: meta.nama,
    ukuran: angka(meta.ukuran),
    tipe: meta.mime || '',
    url: meta.url,
    ...(meta.kedatangan_id ? { kedatanganId: meta.kedatangan_id } : {}),
  };
}

/**
 * Kelompokkan metadata satu kartu fulfillment ke empat store papan.
 * Store tak dikenal DIBUANG, bukan ditumpuk ke store pertama: berkas yang
 * salah store akan membuka gerbang stage yang tidak pernah mengunggahnya.
 */
export function kelompokkanBerkas(metas: MetadataBerkas[]): {
  buktiCutting: Record<string, BerkasBukti[]>;
  buktiHpp: Record<string, BerkasBukti[]>;
  buktiTahap: Record<string, BerkasBukti[]>;
  buktiReceive: Record<string, BerkasBukti[]>;
} {
  const hasil = {
    buktiCutting: {} as Record<string, BerkasBukti[]>,
    buktiHpp: {} as Record<string, BerkasBukti[]>,
    buktiTahap: {} as Record<string, BerkasBukti[]>,
    buktiReceive: {} as Record<string, BerkasBukti[]>,
  };
  for (const meta of metas) {
    const store = hasil[meta.store as StoreBukti];
    if (!store) continue;
    (store[meta.jenis] ??= []).push(berkasKeBukti(meta));
  }
  return hasil;
}

export async function muatBerkas(ownerType: OwnerBerkas, ownerId: string): Promise<MetadataBerkas[]> {
  const q = new URLSearchParams({ owner_type: ownerType, owner_id: ownerId });
  const res = await liveJson<{ ok: true; data: MetadataBerkas[] }>(
    `/api/live-semua/files?${q.toString()}`,
  );
  return Array.isArray(res.data) ? res.data : [];
}

export async function unggahBerkas(args: {
  ownerType: OwnerBerkas;
  ownerId: string;
  store: string;
  jenis: string;
  kedatanganId?: string;
  file: File;
}): Promise<MetadataBerkas> {
  const fd = new FormData();
  fd.append('file', args.file);
  fd.append('owner_type', args.ownerType);
  fd.append('owner_id', args.ownerId);
  fd.append('store', args.store);
  fd.append('jenis', args.jenis);
  if (args.kedatanganId) fd.append('kedatangan_id', args.kedatanganId);
  const init = await withCsrf({ method: 'POST', body: fd });
  const res = await liveJson<{ ok: true; data: MetadataBerkas }>('/api/live-semua/files', init);
  if (!res.data?.id) throw new Error('Server tidak mengembalikan metadata berkas.');
  return res.data;
}

export async function hapusBerkas(id: string | number): Promise<void> {
  await mutasiJson(`/api/live-semua/files/${encodeURIComponent(id)}`, 'DELETE');
}

/**
 * Jalankan pekerjaan async SATU-SATU, berurutan.
 *
 * Multi-upload tidak boleh paralel: server merotasi token CSRF setelah
 * tiap mutasi berhasil, jadi unggahan kedua yang berangkat bersamaan
 * membawa token yang sudah hangus dan gagal — atau lebih buruk, urutan
 * berkas di server tidak sama dengan urutan pilihan pengguna. Satu gagal
 * tidak menghentikan sisanya; pemanggil yang melaporkan kegagalannya.
 */
export async function jalankanBerurutan<T>(
  daftar: readonly T[],
  kerja: (item: T) => Promise<unknown>,
): Promise<void> {
  for (const item of daftar) {
    await kerja(item);
  }
}

// ===== Checklist Kunci Prepare =====

/** {card_id: [keys]} dari server -> bentuk state papan. */
export function kunciKeBahanTerkunci(peta: Record<string, string[]>): BahanTerkunci {
  return Object.fromEntries(
    Object.entries(peta ?? {}).map(([cardId, keys]) => [
      cardId,
      Object.fromEntries((Array.isArray(keys) ? keys : []).map((k) => [k, true as const])),
    ]),
  );
}

export async function muatKunci(): Promise<BahanTerkunci> {
  const res = await liveJson<{ ok: true; data?: Record<string, string[]> } & Record<string, unknown>>(
    '/api/live-semua/kunci',
  );
  const peta = (res.data ?? res) as Record<string, string[]>;
  // Buang kunci amplop respons kalau backend menjawab tanpa `data`.
  const { ok: _ok, ...sisa } = peta as Record<string, unknown>;
  return kunciKeBahanTerkunci((res.data ? peta : sisa) as Record<string, string[]>);
}

/**
 * Toggle SATU kunci secara atomic di server. Bukan PUT daftar utuh:
 * dua centang berurutan yang masing-masing mengirim daftar versi layar
 * bisa saling menimpa (yang kedua lahir dari state sebelum yang pertama
 * tersimpan). Server yang menggabungkan, dan state layar diganti dari
 * balasan server — bukan dari tebakan lokal.
 */
export async function toggleKunci(
  cardId: string,
  kunci: string,
  terkunci: boolean,
): Promise<string[]> {
  const res = await mutasiJson<{
    ok: true;
    data?: { kunci?: string[] } | string[];
    kunci?: string[];
  }>(`/api/live-semua/kunci/${encodeURIComponent(cardId)}`, 'POST', { kunci, terkunci });
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.data?.kunci)) return res.data.kunci;
  if (Array.isArray(res.kunci)) return res.kunci;
  // Tanpa daftar dari server, state tidak boleh ditebak: lempar supaya
  // centang di layar tetap seperti sebelum toggle dan errornya tampil.
  throw new Error('Server tidak mengembalikan daftar Kunci terbaru.');
}

// ===== Master vendor & material (endpoint existing) =====

export interface VendorMaster {
  id: number;
  nama: string;
  tipe_label?: string;
}

export async function muatVendorMaster(): Promise<VendorMaster[]> {
  const res = await liveJson<{ ok: true; data: VendorMaster[] }>('/api/vendors');
  return res.data ?? [];
}

interface BarisMaterialMaster {
  id: number;
  kode_bahan: string | null;
  nama: string;
  tipe: string;
  jenis?: string | null;
  satuan: string;
  foto_path: string;
  variants?: { id: number; nama_varian: string }[];
}

export function materialMasterKeLayar(baris: BarisMaterialMaster): MasterMaterial {
  const variants = baris.variants ?? [];
  return {
    id: baris.id,
    kode_bahan: baris.kode_bahan ?? '',
    nama: baris.nama,
    kategori: baris.tipe,
    ...(baris.jenis ? { jenis: baris.jenis } : {}),
    satuan: baris.satuan || 'pcs',
    varian_list: variants.map((v) => v.nama_varian),
    variants,
    // foto_path dari /api/materials adalah nama berkas di /uploads, bukan URL.
    foto_path: baris.foto_path ? urlUnggahan(baris.foto_path) : '',
  };
}

export async function muatMaterialMaster(): Promise<MasterMaterial[]> {
  const res = await liveJson<{ ok: true; data: BarisMaterialMaster[] }>('/api/materials');
  return (res.data ?? []).map(materialMasterKeLayar);
}

/** Normalisasi nama/kode master untuk dedupe: spasi & kapital tidak membedakan. */
export function normalisasiMaster(nilai: string): string {
  return nilai.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Master yang SUDAH ada untuk nama/kode ini (di kategori yang sama).
 * Nama sama ATAU kode sama berarti barang yang sama — membuat master
 * kedua memecah stoknya jadi dua. Kategori ikut dibandingkan: nama yang
 * sama di kategori lain adalah material lain (satu PO = satu kategori).
 */
export function cariMasterSama(
  daftar: MasterMaterial[],
  args: { nama: string; kode?: string; kategori?: string },
): MasterMaterial | undefined {
  const nama = normalisasiMaster(args.nama);
  const kode = normalisasiMaster(args.kode ?? '');
  if (!nama && !kode) return undefined;
  return daftar.find(
    (m) =>
      (args.kategori === undefined || m.kategori === args.kategori) &&
      ((nama !== '' && normalisasiMaster(m.nama) === nama) ||
        (kode !== '' && normalisasiMaster(m.kode_bahan) === kode)),
  );
}

/**
 * Buat master material baru secara EKSPLISIT (tombol "Buat master" di baris
 * nama bebas) lewat endpoint existing POST /api/materials. Tidak pernah
 * dipanggil diam-diam saat menyimpan PO: material duplikat karena salah
 * ketik adalah persis yang dicegah strip saran.
 *
 * Jenis (dari PO), varian, dan satuan baris ikut dikirim — master yang
 * lahir tanpa ketiganya kehilangan konteks PO yang membuatnya, dan baris
 * PO-nya sendiri tetap membawa varian/satuan yang diketik pengguna.
 * Jenis dikirim sebagai slug huruf kecil, bentuk yang disimpan master
 * (`roll`, `hak kait`), bukan label tampilannya (`Roll`, `Hak Kait`).
 */
export async function buatMaterialMaster(args: {
  nama: string;
  tipe: string;
  jenis?: string;
  varian?: string;
  satuan: string;
  kode?: string;
}): Promise<MasterMaterial> {
  const jenis = args.jenis?.trim().toLowerCase();
  const varian = args.varian?.trim();
  const res = await mutasiJson<{ ok: true; data: BarisMaterialMaster }>('/api/materials', 'POST', {
    nama: args.nama.trim(),
    tipe: args.tipe,
    satuan: args.satuan?.trim() || 'pcs',
    ...(args.kode?.trim() ? { kode_bahan: args.kode.trim() } : {}),
    ...(jenis ? { jenis } : {}),
    ...(varian ? { varian } : {}),
  });
  return materialMasterKeLayar({ ...res.data, foto_path: res.data.foto_path ?? '', variants: res.data.variants ?? [] });
}
