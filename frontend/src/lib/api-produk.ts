// ===== Adapter API produk: database -> tipe UI Register =====
// Mengambil data produk dari backend (/api/products) dan mengubahnya
// ke bentuk ProdukRegister yang dipakai UI. UI tidak perlu tahu
// soal struktur database.

import { apiJson, withCsrf } from './api';
import type { Platform, ProdukRegister, StatusPasar } from './produk';

interface ProdukDb {
  id: number;
  nama_produk: string;
  design_code: string;
  brand: string | null;
  kategori: string | null;
  created_at: string;
  shopee_foto: string | null;
  tiktok_foto: string | null;
  shopify_foto: string | null;
  jml_warna: string;
  jml_varian: string;
}

const PLATFORMS: Platform[] = ['shopee', 'tiktok', 'shopify'];

function statusPasar(row: ProdukDb): StatusPasar[] {
  return PLATFORMS.map((platform) => {
    const foto = row[`${platform}_foto` as keyof ProdukDb] as string | null;
    return { platform, terdaftar: !!foto, fotoBukti: foto };
  });
}

function keProdukRegister(row: ProdukDb): ProdukRegister {
  return {
    id: String(row.id),
    nama: row.nama_produk,
    brand: row.brand ?? '—',
    registerDate: row.created_at ? row.created_at.slice(0, 10) : '—',
    kategori: row.kategori ?? '—',
    foto: null, // foto produk utama belum ada kolomnya — pakai placeholder
    harga: 0,
    spesifikasi: {
      // Minimal agar kartu tampil; detail varian dimuat di DetailProduk via /api/products/:id
      warna: [],
    } as unknown as ProdukRegister['spesifikasi'],
    // Field tambahan untuk kartu (di luar tipe asli, dipakai via cast di UI)
    _db: {
      jmlWarna: Number(row.jml_warna),
      jmlVarian: Number(row.jml_varian),
      pasar: statusPasar(row),
      designCode: row.design_code,
    },
  } as ProdukRegister;
}

export async function fetchProduk(): Promise<ProdukRegister[]> {
  const json = await apiJson<{ data: ProdukDb[] }>('/api/products');
  return json.data.map(keProdukRegister);
}

export interface DataProdukBaruDb {
  nama_produk: string;
  design_code: string;
  brand?: string;
  kategori?: string;
}

export async function tambahProduk(data: DataProdukBaruDb): Promise<number> {
  const init = await withCsrf({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const json = await apiJson<{ data: { id: number } }>('/api/products', init);
  return json.data.id;
}

export async function simpanFotoPlatform(
  productId: string,
  platform: Platform,
  foto: string | null
): Promise<void> {
  const init = await withCsrf({
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ platform, foto }),
  });
  await apiJson(`/api/products/${productId}/platform`, init);
}

// ===== Warna =====

export interface WarnaDb {
  id: number;
  nama: string;
  kode: string;
}

export async function fetchWarna(): Promise<WarnaDb[]> {
  const json = await apiJson<{ data: WarnaDb[] }>('/api/warna');
  return json.data;
}

export async function tambahWarna(nama: string, kode: string): Promise<number> {
  const init = await withCsrf({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama, kode }),
  });
  const json = await apiJson<{ data: { id: number } }>('/api/warna', init);
  return json.data.id;
}
