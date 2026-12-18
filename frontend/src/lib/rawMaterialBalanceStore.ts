import { useSyncExternalStore } from 'react';
import type { KartuApproval } from './approvalStore';

export type KategoriRawMaterial = 'fabric' | 'accessories';

export type StatusStokRawMaterial = 'aman' | 'menipis' | 'habis';

export const ALASAN_BALANCING = [
  'Stock Opname',
  'Susut / Cutting Waste',
  'Cacat / Reject',
  'Koreksi Input',
  'Retur Supplier',
  'Sisa Produksi Masuk Gudang',
] as const;

export type AlasanBalancing = (typeof ALASAN_BALANCING)[number];

export interface SeedRawMaterial {
  /** Kunci stabil unik per material + variasi (mis. "MT-KN-001::Black"). */
  materialKey: string;
  kode: string;
  nama: string;
  kategori: KategoriRawMaterial;
  jenis: string;
  variasi: string;
  satuan: string;
  hargaSatuan: number;
  supplier: string;
  lokasi: string;
  stokAwal: number;
  terpakaiProduksi: number;
  stokMinimum: number;
}

export interface CatatanBalancing {
  id: string;
  tanggal: string; // YYYY-MM-DD
  waktu: string; // HH:MM
  pic: string;
  materialKey: string;
  kode: string;
  nama: string;
  kategori: KategoriRawMaterial;
  jenis: string;
  variasi: string;
  satuan: string;
  hargaSatuan: number;
  stokSistem: number;
  stokFisik: number;
  /** stokFisik - stokSistem (positif = surplus, negatif = kurang/susut). */
  selisih: number;
  /** selisih * hargaSatuan */
  nilaiSelisih: number;
  alasan: string;
  catatan: string;
}

export interface PosisiRawMaterial {
  materialKey: string;
  kode: string;
  nama: string;
  kategori: KategoriRawMaterial;
  jenis: string;
  variasi: string;
  satuan: string;
  hargaSatuan: number;
  supplier: string;
  lokasi: string;
  stokAwal: number;
  masukPoDatang: number;
  inboundPoBelumDatang: number;
  jumlahPoInbound: number;
  terpakaiProduksi: number;
  penyesuaianBalancing: number;
  /** stokAwal + masukPoDatang - terpakaiProduksi + penyesuaianBalancing (dibatasi >= 0). */
  stokTersedia: number;
  stokMinimum: number;
  nilaiStok: number;
  status: StatusStokRawMaterial;
  lastBalancedAt: string | null;
  lastBalancedBy: string | null;
}

export interface RingkasanKategoriRawMaterial {
  kategori: KategoriRawMaterial;
  label: string;
  totalSku: number;
  totalQty: number;
  nilaiStok: number;
  aman: number;
  menipis: number;
  habis: number;
  inboundQty: number;
  inboundNilai: number;
}

export interface RingkasanJenisRawMaterial {
  kategori: KategoriRawMaterial;
  jenis: string;
  totalSku: number;
  totalQty: number;
  satuanUtama: string;
  nilaiStok: number;
}

export interface RingkasanLokasiRawMaterial {
  lokasi: string;
  totalSku: number;
  nilaiStok: number;
  perluPerhatian: number;
}

export interface ItemInboundPo {
  poId: string;
  noPo: string;
  tglPo: string;
  stage: string;
  vendor: string;
  kategori: KategoriRawMaterial;
  kode: string;
  nama: string;
  variasi: string;
  qty: number;
  satuan: string;
  nilai: number;
}

export interface RingkasanDashboardRawMaterial {
  totalSku: number;
  totalNilaiStok: number;
  totalAman: number;
  totalMenipis: number;
  totalHabis: number;
  totalPerluPerhatian: number;
  totalInboundItem: number;
  totalInboundNilai: number;
  fabric: RingkasanKategoriRawMaterial;
  accessories: RingkasanKategoriRawMaterial;
  perJenis: RingkasanJenisRawMaterial[];
  perLokasi: RingkasanLokasiRawMaterial[];
  daftarAlert: PosisiRawMaterial[];
}

export function buatMaterialKey(kode: string, nama: string, variasi: string): string {
  const idBagian = (kode || nama).trim().toUpperCase();
  const varBagian = (variasi || 'Standar').trim().toLowerCase();
  return `${idBagian}::${varBagian}`;
}

function normalisasiSatuan(satuan: string): string {
  const s = satuan.trim().toLowerCase();
  if (s === 'meter') return 'm';
  return s || 'pcs';
}

export function deteksiKategoriRawMaterial(subCategory: string): KategoriRawMaterial | null {
  const s = subCategory.trim().toUpperCase();
  if (s === 'KAIN' || s === 'FABRIC') return 'fabric';
  if (s === 'AKSESORIS' || s === 'ACCESSORIES') return 'accessories';
  return null;
}

export function hitungStatusStok(stokTersedia: number, stokMinimum: number): StatusStokRawMaterial {
  if (stokTersedia <= 0) return 'habis';
  if (stokTersedia <= stokMinimum) return 'menipis';
  return 'aman';
}

export const SEED_RAW_MATERIAL: readonly SeedRawMaterial[] = [
  // ===== FABRIC =====
  {
    materialKey: buatMaterialKey('MT-KN-001', 'Kain Rayon', 'Black'),
    kode: 'MT-KN-001',
    nama: 'Kain Rayon',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Black',
    satuan: 'm',
    hargaSatuan: 85000,
    supplier: 'Toko Kain Makmur',
    lokasi: 'Livou HQ Office',
    stokAwal: 95,
    terpakaiProduksi: 60,
    stokMinimum: 50,
  },
  {
    materialKey: buatMaterialKey('MT-KN-001', 'Kain Rayon', 'Ivory'),
    kode: 'MT-KN-001',
    nama: 'Kain Rayon',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Ivory',
    satuan: 'm',
    hargaSatuan: 85000,
    supplier: 'Toko Kain Makmur',
    lokasi: 'Livou HQ Office',
    stokAwal: 110,
    terpakaiProduksi: 45,
    stokMinimum: 40,
  },
  {
    materialKey: buatMaterialKey('MT-KN-002', 'Kain Linen', 'Black'),
    kode: 'MT-KN-002',
    nama: 'Kain Linen',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Black',
    satuan: 'm',
    hargaSatuan: 78000,
    supplier: 'Konveksi Sejahtera Mandiri',
    lokasi: 'Konveksi',
    stokAwal: 140,
    terpakaiProduksi: 115,
    stokMinimum: 45,
  },
  {
    materialKey: buatMaterialKey('MT-KN-002', 'Kain Linen', 'Ivory'),
    kode: 'MT-KN-002',
    nama: 'Kain Linen',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Ivory',
    satuan: 'm',
    hargaSatuan: 78000,
    supplier: 'Konveksi Sejahtera Mandiri',
    lokasi: 'Konveksi',
    stokAwal: 90,
    terpakaiProduksi: 90,
    stokMinimum: 40,
  },
  {
    materialKey: buatMaterialKey('MT-KN-014', 'Kain Crepe', 'Black'),
    kode: 'MT-KN-014',
    nama: 'Kain Crepe',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Black',
    satuan: 'm',
    hargaSatuan: 92000,
    supplier: 'Toko Kain Makmur Jaya',
    lokasi: 'Livou HQ Office',
    stokAwal: 24,
    terpakaiProduksi: 45,
    stokMinimum: 50,
  },
  {
    materialKey: buatMaterialKey('MAT-FAB-001', 'Kain Katun Combed 30s', 'Hitam'),
    kode: 'MAT-FAB-001',
    nama: 'Kain Katun Combed 30s',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Hitam',
    satuan: 'yard',
    hargaSatuan: 45000,
    supplier: 'Toko Kain Makmur',
    lokasi: 'Livou HQ Office',
    stokAwal: 160,
    terpakaiProduksi: 48,
    stokMinimum: 40,
  },
  {
    materialKey: buatMaterialKey('MAT-FAB-007', 'Kain Rayon Ecer', 'Navy'),
    kode: 'MAT-FAB-007',
    nama: 'Kain Rayon Ecer',
    kategori: 'fabric',
    jenis: 'Ecer',
    variasi: 'Navy',
    satuan: 'm',
    hargaSatuan: 38000,
    supplier: 'Toko Kain Makmur',
    lokasi: 'Konveksi',
    stokAwal: 28,
    terpakaiProduksi: 16,
    stokMinimum: 15,
  },

  // ===== ACCESSORIES =====
  {
    materialKey: buatMaterialKey('MT-AK-004', 'Karet Pinggang', 'Hitam'),
    kode: 'MT-AK-004',
    nama: 'Karet Pinggang',
    kategori: 'accessories',
    jenis: 'Karet',
    variasi: 'Hitam',
    satuan: 'm',
    hargaSatuan: 12000,
    supplier: 'Aksesoris Jaya Abadi',
    lokasi: 'Livou HQ Office',
    stokAwal: 120,
    terpakaiProduksi: 92,
    stokMinimum: 60,
  },
  {
    materialKey: buatMaterialKey('MT-AK-007', 'Resleting 20cm', 'Hitam'),
    kode: 'MT-AK-007',
    nama: 'Resleting 20cm',
    kategori: 'accessories',
    jenis: 'Resleting',
    variasi: 'Hitam',
    satuan: 'pcs',
    hargaSatuan: 4500,
    supplier: 'Toko Resleting Sentosa',
    lokasi: 'Konveksi',
    stokAwal: 180,
    terpakaiProduksi: 140,
    stokMinimum: 80,
  },
  {
    materialKey: buatMaterialKey('MT-AK-007', 'Resleting 20cm', 'Cream'),
    kode: 'MT-AK-007',
    nama: 'Resleting 20cm',
    kategori: 'accessories',
    jenis: 'Resleting',
    variasi: 'Cream',
    satuan: 'pcs',
    hargaSatuan: 4500,
    supplier: 'Toko Resleting Sentosa',
    lokasi: 'Konveksi',
    stokAwal: 95,
    terpakaiProduksi: 95,
    stokMinimum: 80,
  },
  {
    materialKey: buatMaterialKey('MT-AK-011', 'Kancing Kaca', 'Merah'),
    kode: 'MT-AK-011',
    nama: 'Kancing Kaca',
    kategori: 'accessories',
    jenis: 'Kancing',
    variasi: 'Merah',
    satuan: 'pcs',
    hargaSatuan: 800,
    supplier: 'Toko Kancing Batik',
    lokasi: 'Livou HQ Office',
    stokAwal: 70,
    terpakaiProduksi: 150,
    stokMinimum: 100,
  },
  {
    materialKey: buatMaterialKey('MT-AK-015', 'Hak Kait YKK', 'Navy'),
    kode: 'MT-AK-015',
    nama: 'Hak Kait YKK',
    kategori: 'accessories',
    jenis: 'Hak Kait',
    variasi: 'Navy',
    satuan: 'pcs',
    hargaSatuan: 2500,
    supplier: 'Toko Hak Kait Nusantara',
    lokasi: 'Livou HQ Office',
    stokAwal: 60,
    terpakaiProduksi: 90,
    stokMinimum: 80,
  },
  {
    materialKey: buatMaterialKey('MAT-ACC-014', 'Kancing Baju Mutu A', 'Putih'),
    kode: 'MAT-ACC-014',
    nama: 'Kancing Baju Mutu A',
    kategori: 'accessories',
    jenis: 'Kancing',
    variasi: 'Putih',
    satuan: 'pcs',
    hargaSatuan: 2500,
    supplier: 'CV Aksesoris Jaya',
    lokasi: 'Livou HQ Office',
    stokAwal: 500,
    terpakaiProduksi: 185,
    stokMinimum: 150,
  },
  {
    materialKey: buatMaterialKey('MAT-ACC-021', 'Resleting YKK No. 5', 'Hitam'),
    kode: 'MAT-ACC-021',
    nama: 'Resleting YKK No. 5',
    kategori: 'accessories',
    jenis: 'Resleting',
    variasi: 'Hitam',
    satuan: 'pcs',
    hargaSatuan: 8000,
    supplier: 'CV Aksesoris Jaya',
    lokasi: 'Konveksi',
    stokAwal: 140,
    terpakaiProduksi: 55,
    stokMinimum: 50,
  },
];

export const RIWAYAT_BALANCING_AWAL: CatatanBalancing[] = [
  {
    id: 'bal-seed-01',
    tanggal: '2026-09-25',
    waktu: '16:20',
    pic: 'Jan Chun Siong',
    materialKey: buatMaterialKey('MT-KN-014', 'Kain Crepe', 'Black'),
    kode: 'MT-KN-014',
    nama: 'Kain Crepe',
    kategori: 'fabric',
    jenis: 'Roll',
    variasi: 'Black',
    satuan: 'm',
    hargaSatuan: 92000,
    stokSistem: 99,
    stokFisik: 95,
    selisih: -4,
    nilaiSelisih: -368000,
    alasan: 'Susut / Cutting Waste',
    catatan: 'Penyusutan ujung roll batch Elodie & cutting sample',
  },
  {
    id: 'bal-seed-02',
    tanggal: '2026-09-24',
    waktu: '14:05',
    pic: 'Lina Wijaya',
    materialKey: buatMaterialKey('MT-AK-011', 'Kancing Kaca', 'Merah'),
    kode: 'MT-AK-011',
    nama: 'Kancing Kaca',
    kategori: 'accessories',
    jenis: 'Kancing',
    variasi: 'Merah',
    satuan: 'pcs',
    hargaSatuan: 800,
    stokSistem: 180,
    stokFisik: 190,
    selisih: 10,
    nilaiSelisih: 8000,
    alasan: 'Stock Opname',
    catatan: 'Ditemukan 1 pack cadangan di rak QC',
  },
];

/**
 * Menghitung posisi stok raw material (Fabric & Accessories) saat ini secara live
 * dari gabungan:
 * 1) Baseline stok gudang (`seedItems`)
 * 2) Transaksi Approval berkategori MATERIAL (KAIN / AKSESORIS):
 *    - `datang === true` menambah `masukPoDatang` (masuk ke stok tersedia)
 *    - `datang !== true` tercatat sebagai `inboundPoBelumDatang` (dalam perjalanan / proses PO)
 * 3) Riwayat balancing (`riwayat`) yang menjumlahkan seluruh `selisih` penyesuaian fisik.
 */
export function hitungPosisiRawMaterial(
  approvals: readonly KartuApproval[],
  riwayat: readonly CatatanBalancing[],
  seedItems: readonly SeedRawMaterial[] = SEED_RAW_MATERIAL
): PosisiRawMaterial[] {
  const map = new Map<string, PosisiRawMaterial>();

  for (const s of seedItems) {
    map.set(s.materialKey, {
      materialKey: s.materialKey,
      kode: s.kode,
      nama: s.nama,
      kategori: s.kategori,
      jenis: s.jenis,
      variasi: s.variasi,
      satuan: normalisasiSatuan(s.satuan),
      hargaSatuan: s.hargaSatuan,
      supplier: s.supplier,
      lokasi: s.lokasi,
      stokAwal: s.stokAwal,
      masukPoDatang: 0,
      inboundPoBelumDatang: 0,
      jumlahPoInbound: 0,
      terpakaiProduksi: s.terpakaiProduksi,
      penyesuaianBalancing: 0,
      stokTersedia: 0,
      stokMinimum: s.stokMinimum,
      nilaiStok: 0,
      status: 'aman',
      lastBalancedAt: null,
      lastBalancedBy: null,
    });
  }

  for (const kartu of approvals) {
    if (kartu.mainCategory.trim().toUpperCase() !== 'MATERIAL') continue;
    const kategori = deteksiKategoriRawMaterial(kartu.subCategory);
    if (!kategori) continue;

    const items = kartu.materialItems ?? [];
    for (const item of items) {
      if (!item.nama.trim()) continue;
      const variasi = item.varian?.trim() || 'Standar';
      const key = buatMaterialKey(item.kode, item.nama, variasi);
      let entry = map.get(key);

      if (!entry) {
        const satuan = normalisasiSatuan(item.satuan);
        entry = {
          materialKey: key,
          kode: item.kode || `MT-${kategori === 'fabric' ? 'KN' : 'AK'}-NEW`,
          nama: item.nama.trim(),
          kategori,
          jenis: kartu.jenisMaterial?.trim() || (kategori === 'fabric' ? 'Roll' : 'Aksesoris'),
          variasi,
          satuan,
          hargaSatuan: item.harga || 0,
          supplier: kartu.vendor || '—',
          lokasi: item.datang ? 'Livou HQ Office' : 'Konveksi',
          stokAwal: 0,
          masukPoDatang: 0,
          inboundPoBelumDatang: 0,
          jumlahPoInbound: 0,
          terpakaiProduksi: 0,
          penyesuaianBalancing: 0,
          stokTersedia: 0,
          stokMinimum: kategori === 'fabric' ? 30 : 50,
          nilaiStok: 0,
          status: 'aman',
          lastBalancedAt: null,
          lastBalancedBy: null,
        };
        map.set(key, entry);
      }

      if (item.harga > 0) {
        entry.hargaSatuan = item.harga;
      }

      if (item.datang) {
        entry.masukPoDatang += Math.max(0, Number(item.qty) || 0);
      } else {
        entry.inboundPoBelumDatang += Math.max(0, Number(item.qty) || 0);
        entry.jumlahPoInbound += 1;
      }
    }
  }

  // Terapkan riwayat balancing (riwayat disimpan terbaru di depan)
  for (const cat of riwayat) {
    const entry = map.get(cat.materialKey);
    if (!entry) continue;
    entry.penyesuaianBalancing += cat.selisih;
    const capWaktu = `${cat.tanggal} ${cat.waktu}`.trim();
    if (!entry.lastBalancedAt || capWaktu > entry.lastBalancedAt) {
      entry.lastBalancedAt = capWaktu;
      entry.lastBalancedBy = cat.pic;
    }
  }

  const hasil: PosisiRawMaterial[] = [];
  for (const entry of map.values()) {
    const mentah =
      entry.stokAwal +
      entry.masukPoDatang -
      entry.terpakaiProduksi +
      entry.penyesuaianBalancing;
    const stokTersedia = Math.max(0, Math.round(mentah * 100) / 100);
    const nilaiStok = Math.round(stokTersedia * entry.hargaSatuan);
    const status = hitungStatusStok(stokTersedia, entry.stokMinimum);
    hasil.push({
      ...entry,
      stokTersedia,
      nilaiStok,
      status,
    });
  }

  // Urutkan: Fabric dulu lalu Accessories, kemudian kode & variasi
  return hasil.sort((a, b) => {
    if (a.kategori !== b.kategori) return a.kategori === 'fabric' ? -1 : 1;
    const cmpKode = a.kode.localeCompare(b.kode, 'id');
    if (cmpKode !== 0) return cmpKode;
    return a.variasi.localeCompare(b.variasi, 'id');
  });
}

/**
 * Mengambil daftar item PO Material (Fabric & Accessories) yang belum datang (inbound).
 */
export function daftarInboundPoRawMaterial(approvals: readonly KartuApproval[]): ItemInboundPo[] {
  const hasil: ItemInboundPo[] = [];
  for (const kartu of approvals) {
    if (kartu.mainCategory.trim().toUpperCase() !== 'MATERIAL') continue;
    const kategori = deteksiKategoriRawMaterial(kartu.subCategory);
    if (!kategori) continue;
    for (const item of kartu.materialItems ?? []) {
      if (!item.nama.trim() || item.datang) continue;
      const qty = Math.max(0, Number(item.qty) || 0);
      hasil.push({
        poId: kartu.id,
        noPo: kartu.noPo || kartu.judul,
        tglPo: kartu.tglPo || kartu.tanggal,
        stage: kartu.stage,
        vendor: kartu.vendor,
        kategori,
        kode: item.kode,
        nama: item.nama,
        variasi: item.varian || 'Standar',
        qty,
        satuan: normalisasiSatuan(item.satuan),
        nilai: Math.round(qty * (item.harga || 0)),
      });
    }
  }
  return hasil;
}

function buatRingkasanKategori(
  kategori: KategoriRawMaterial,
  label: string,
  items: readonly PosisiRawMaterial[]
): RingkasanKategoriRawMaterial {
  const subset = items.filter((i) => i.kategori === kategori);
  let totalQty = 0;
  let nilaiStok = 0;
  let aman = 0;
  let menipis = 0;
  let habis = 0;
  let inboundQty = 0;
  let inboundNilai = 0;

  for (const item of subset) {
    totalQty += item.stokTersedia;
    nilaiStok += item.nilaiStok;
    if (item.status === 'aman') aman += 1;
    else if (item.status === 'menipis') menipis += 1;
    else habis += 1;
    inboundQty += item.inboundPoBelumDatang;
    inboundNilai += Math.round(item.inboundPoBelumDatang * item.hargaSatuan);
  }

  return {
    kategori,
    label,
    totalSku: subset.length,
    totalQty: Math.round(totalQty * 100) / 100,
    nilaiStok,
    aman,
    menipis,
    habis,
    inboundQty: Math.round(inboundQty * 100) / 100,
    inboundNilai,
  };
}

/**
 * Menghitung seluruh metrik KPI & breakdown untuk Dashboard Monitoring Raw Material.
 */
export function hitungRingkasanDashboardRawMaterial(
  items: readonly PosisiRawMaterial[]
): RingkasanDashboardRawMaterial {
  const fabric = buatRingkasanKategori('fabric', 'Fabric', items);
  const accessories = buatRingkasanKategori('accessories', 'Accessories', items);

  const perJenisMap = new Map<string, RingkasanJenisRawMaterial>();
  const perLokasiMap = new Map<string, RingkasanLokasiRawMaterial>();

  let totalInboundItem = 0;
  for (const item of items) {
    if (item.inboundPoBelumDatang > 0) totalInboundItem += item.jumlahPoInbound;

    const jenisKey = `${item.kategori}::${item.jenis}`;
    const existingJenis = perJenisMap.get(jenisKey);
    if (existingJenis) {
      existingJenis.totalSku += 1;
      existingJenis.totalQty = Math.round((existingJenis.totalQty + item.stokTersedia) * 100) / 100;
      existingJenis.nilaiStok += item.nilaiStok;
      const satuanAda = existingJenis.satuanUtama.split(' / ');
      if (!satuanAda.includes(item.satuan)) {
        existingJenis.satuanUtama = [...satuanAda, item.satuan].sort().join(' / ');
      }
    } else {
      perJenisMap.set(jenisKey, {
        kategori: item.kategori,
        jenis: item.jenis || 'Lainnya',
        totalSku: 1,
        totalQty: item.stokTersedia,
        satuanUtama: item.satuan,
        nilaiStok: item.nilaiStok,
      });
    }

    const lokKey = item.lokasi || 'Lainnya';
    const existingLok = perLokasiMap.get(lokKey);
    const perlu = item.status === 'aman' ? 0 : 1;
    if (existingLok) {
      existingLok.totalSku += 1;
      existingLok.nilaiStok += item.nilaiStok;
      existingLok.perluPerhatian += perlu;
    } else {
      perLokasiMap.set(lokKey, {
        lokasi: lokKey,
        totalSku: 1,
        nilaiStok: item.nilaiStok,
        perluPerhatian: perlu,
      });
    }
  }

  const daftarAlert = items
    .filter((i) => i.status === 'habis' || i.status === 'menipis')
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'habis' ? -1 : 1;
      const rasioA = a.stokMinimum > 0 ? a.stokTersedia / a.stokMinimum : 1;
      const rasioB = b.stokMinimum > 0 ? b.stokTersedia / b.stokMinimum : 1;
      return rasioA - rasioB;
    });

  return {
    totalSku: items.length,
    totalNilaiStok: fabric.nilaiStok + accessories.nilaiStok,
    totalAman: fabric.aman + accessories.aman,
    totalMenipis: fabric.menipis + accessories.menipis,
    totalHabis: fabric.habis + accessories.habis,
    totalPerluPerhatian: fabric.menipis + fabric.habis + accessories.menipis + accessories.habis,
    totalInboundItem,
    totalInboundNilai: fabric.inboundNilai + accessories.inboundNilai,
    fabric,
    accessories,
    perJenis: [...perJenisMap.values()].sort((a, b) => b.nilaiStok - a.nilaiStok),
    perLokasi: [...perLokasiMap.values()].sort((a, b) => b.nilaiStok - a.nilaiStok),
    daftarAlert,
  };
}

function formatTanggalWaktu(now: Date): { tanggal: string; waktu: string } {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return {
    tanggal: `${y}-${m}-${d}`,
    waktu: `${hh}:${mm}`,
  };
}

/**
 * Membuat satu catatan balancing baru dari perbandingan stok sistem vs stok fisik aktual.
 * Mengembalikan null jika stokFisik tidak valid (< 0 / NaN) atau tidak ada perubahan selisih.
 */
export function buatCatatanBalancing(
  item: PosisiRawMaterial,
  stokFisik: number,
  alasan: string,
  pic: string,
  catatan: string = '',
  now: Date = new Date(),
  idOverride?: string
): CatatanBalancing | null {
  if (!Number.isFinite(stokFisik) || stokFisik < 0) return null;
  const fisikBulat = Math.round(stokFisik * 100) / 100;
  const selisih = Math.round((fisikBulat - item.stokTersedia) * 100) / 100;
  if (selisih === 0) return null;

  const { tanggal, waktu } = formatTanggalWaktu(now);
  return {
    id: idOverride ?? `bal-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    tanggal,
    waktu,
    pic: pic.trim() || 'Jan Chun Siong',
    materialKey: item.materialKey,
    kode: item.kode,
    nama: item.nama,
    kategori: item.kategori,
    jenis: item.jenis,
    variasi: item.variasi,
    satuan: item.satuan,
    hargaSatuan: item.hargaSatuan,
    stokSistem: item.stokTersedia,
    stokFisik: fisikBulat,
    selisih,
    nilaiSelisih: Math.round(selisih * item.hargaSatuan),
    alasan: alasan.trim() || 'Stock Opname',
    catatan: catatan.trim(),
  };
}

export interface DraftBalancingBaris {
  stokFisikStr: string;
  alasan: string;
  catatan: string;
}

/**
 * Membangun daftar catatan balancing dari batch draft input user.
 * Hanya baris yang memiliki angka stok fisik valid dan selisih != 0 yang dihasilkan.
 */
export function terapkanBatchBalancing(
  items: readonly PosisiRawMaterial[],
  drafts: Record<string, DraftBalancingBaris>,
  pic: string,
  now: Date = new Date()
): CatatanBalancing[] {
  const hasil: CatatanBalancing[] = [];
  let seq = 0;

  for (const item of items) {
    const draft = drafts[item.materialKey];
    if (!draft || draft.stokFisikStr.trim() === '') continue;
    const nilaiAngka = Number(draft.stokFisikStr);
    if (!Number.isFinite(nilaiAngka) || nilaiAngka < 0) continue;

    const record = buatCatatanBalancing(
      item,
      nilaiAngka,
      draft.alasan || 'Stock Opname',
      pic,
      draft.catatan || '',
      now,
      `bal-${now.getTime()}-${++seq}`
    );
    if (record) {
      hasil.push(record);
    }
  }

  return hasil;
}

// ===== Reactive localStorage Store =====

const STORAGE_KEY = 'inventory_raw_material_balancing_v1';

type Listener = () => void;
const listeners = new Set<Listener>();

function muatRiwayat(): CatatanBalancing[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...RIWAYAT_BALANCING_AWAL];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...RIWAYAT_BALANCING_AWAL];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as CatatanBalancing[];
    }
    return [...RIWAYAT_BALANCING_AWAL];
  } catch {
    return [...RIWAYAT_BALANCING_AWAL];
  }
}

let riwayatSnapshot: CatatanBalancing[] = muatRiwayat();

function persistAndNotify(next: CatatanBalancing[]) {
  riwayatSnapshot = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Abaikan jika localStorage penuh
    }
  }
  listeners.forEach((fn) => fn());
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CatatanBalancing[] {
  return riwayatSnapshot;
}

export function simpanCatatanBalancing(catatanBaru: CatatanBalancing[]): void {
  if (catatanBaru.length === 0) return;
  persistAndNotify([...catatanBaru, ...riwayatSnapshot]);
}

export function hapusCatatanBalancing(id: string): void {
  persistAndNotify(riwayatSnapshot.filter((c) => c.id !== id));
}

export function resetRiwayatBalancing(): void {
  persistAndNotify([...RIWAYAT_BALANCING_AWAL]);
}

export function useRawMaterialBalanceStore() {
  const riwayat = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    riwayat,
    simpanCatatanBalancing,
    hapusCatatanBalancing,
    resetRiwayatBalancing,
  };
}
