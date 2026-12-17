// ===== Katalog Master Material & Kategori PO untuk Approval Transactions =====

export interface BarisItem {
  key: number;
  materialId: number | null;
  kode: string;
  nama: string;
  varian: string;
  satuan: string;
  qty: number;
  harga: number;
  foto: string | null;
}

export interface OpsiKategori {
  value: string;
  label: string;
  jenis: string[];
  satuan: string;
}

export const KATEGORI: OpsiKategori[] = [
  { value: 'kain', label: 'Kain', jenis: ['Roll', 'Ecer'], satuan: 'm' },
  {
    value: 'aksesoris',
    label: 'Aksesoris',
    jenis: ['Hak Kait', 'Kancing', 'Resleting', 'Karet', 'Label', 'Renda', 'Kain Pelapis'],
    satuan: 'pcs',
  },
  {
    value: 'cmt_cost',
    label: 'Product Fulfillment',
    jenis: [],
    satuan: 'pcs',
  },
];

export const PIC: string[] = [
  'Jan Chun Siong',
  'Lina Wijaya',
  'Samuel Hartono',
];

export interface VendorMaterialSeed {
  nama: string;
  tipeLabel: string;
}

export const VENDOR_MATERIAL_DEFAULT: readonly VendorMaterialSeed[] = [
  { nama: 'Aksesoris Jaya Abadi', tipeLabel: 'Aksesoris' },
  { nama: 'Konveksi Sejahtera Mandiri', tipeLabel: 'Kain' },
  { nama: 'Percetakan Grafika', tipeLabel: 'Jasa' },
  { nama: 'Toko Hak Kait Nusantara', tipeLabel: 'Aksesoris' },
  { nama: 'Toko Kain Makmur', tipeLabel: 'Kain' },
  { nama: 'Toko Kain Makmur Jaya', tipeLabel: 'Kain' },
  { nama: 'Toko Kancing Batik', tipeLabel: 'Aksesoris' },
  { nama: 'Toko Resleting Sentosa', tipeLabel: 'Aksesoris' },
];

export function kategoriDari(value: string): OpsiKategori {
  return KATEGORI.find((k) => k.value === value) ?? KATEGORI[1];
}

export function jenisUntuk(kategori: string): string[] {
  return kategoriDari(kategori).jenis;
}

export interface MasterMaterial {
  id: number;
  kode_bahan: string;
  nama: string;
  kategori: string;
  satuan: string;
  varian_list: string[];
  foto_path: string;
}

function fotoContoh(warna: string, label: string): string {
  const teks = encodeURIComponent(label);
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="${warna}"/><text x="60" y="66" font-family="sans-serif" font-size="16" fill="#fff" text-anchor="middle">${teks}</text></svg>`
  )}`;
}

export const MASTER_MATERIAL: MasterMaterial[] = [
  {
    id: 1,
    kode_bahan: 'MT-KN-001',
    nama: 'Kain Rayon',
    kategori: 'kain',
    satuan: 'm',
    varian_list: ['Black', 'Ivory', 'Navy'],
    foto_path: fotoContoh('#334155', 'Rayon'),
  },
  {
    id: 2,
    kode_bahan: 'MT-KN-002',
    nama: 'Kain Linen',
    kategori: 'kain',
    satuan: 'm',
    varian_list: ['Black', 'Ivory'],
    foto_path: fotoContoh('#475569', 'Linen'),
  },
  {
    id: 3,
    kode_bahan: 'MT-KN-014',
    nama: 'Kain Crepe',
    kategori: 'kain',
    satuan: 'm',
    varian_list: ['Black', 'Ivory', 'Sage'],
    foto_path: fotoContoh('#0f766e', 'Crepe'),
  },
  {
    id: 4,
    kode_bahan: 'MT-AK-004',
    nama: 'Karet Pinggang',
    kategori: 'aksesoris',
    satuan: 'm',
    varian_list: ['Hitam', 'Cream'],
    foto_path: fotoContoh('#b45309', 'Karet'),
  },
  {
    id: 5,
    kode_bahan: 'MT-AK-007',
    nama: 'Resleting 20cm',
    kategori: 'aksesoris',
    satuan: 'pcs',
    varian_list: ['Hitam', 'Cream', 'Navy'],
    foto_path: fotoContoh('#7c3aed', 'Reslet'),
  },
  {
    id: 6,
    kode_bahan: 'MT-AK-011',
    nama: 'Kancing Kaca',
    kategori: 'aksesoris',
    satuan: 'pcs',
    varian_list: ['Merah', 'Hitam'],
    foto_path: fotoContoh('#be123c', 'Kancing'),
  },
  {
    id: 7,
    kode_bahan: 'MT-AK-015',
    nama: 'Hak Kait YKK',
    kategori: 'aksesoris',
    satuan: 'pcs',
    varian_list: ['Navy', 'Cream'],
    foto_path: fotoContoh('#0369a1', 'Hak Kait'),
  },
  {
    id: 8,
    kode_bahan: 'MT-PF-003',
    nama: 'Jasa Jahit',
    kategori: 'cmt_cost',
    satuan: 'pcs',
    varian_list: [],
    foto_path: fotoContoh('#065f46', 'Jasa'),
  },
];

export function cariMaterial(id: number | null): MasterMaterial | undefined {
  return MASTER_MATERIAL.find((m) => m.id === id);
}

export function masterPerKategori(kategori: string): MasterMaterial[] {
  return MASTER_MATERIAL.filter((m) => m.kategori === kategori);
}
