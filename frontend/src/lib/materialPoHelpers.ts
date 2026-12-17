import type { BarisItem, MasterMaterial } from './materialCatalog';
import { VENDOR_MATERIAL_DEFAULT, kategoriDari } from './materialCatalog';

export interface OpsiVendor {
  nama: string;
  tipeLabel?: string;
}

export interface DetailVariasiNota {
  id: number;
  varian: string;
  qty: number;
  harga: number;
}

export interface GrupMaterialNota {
  id: number;
  materialId: number | null;
  kode: string;
  nama: string;
  satuan: string;
  foto: string | null;
  variasi: DetailVariasiNota[];
}

export interface RingkasanNota {
  jumlahMaterial: number;
  jumlahVariasi: number;
  totalQty: number;
  grandTotal: number;
}

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** Tanggal hari ini dalam format lokal `YYYY-MM-DD` untuk `<input type="date">`. */
export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Format tanggal ISO `YYYY-MM-DD` menjadi format tampil ringkas ("17 Des 2026"). */
export function formatTanggalPo(isoOrText: string): string {
  const trimmed = isoOrText.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  const tahun = Number(match[1]);
  const bulanIdx = Number(match[2]) - 1;
  const hari = Number(match[3]);
  if (bulanIdx < 0 || bulanIdx > 11 || hari < 1 || hari > 31) return trimmed;
  return `${hari} ${BULAN_ID[bulanIdx]} ${tahun}`;
}

/**
 * Generate No. PO berikutnya secara otomatis dari daftar No. PO yang sudah ada.
 * Format: `PO-YYYY-NNNN` (contoh: `PO-2026-0009`).
 */
export function generateNextNoPo(
  existingNoPos: readonly string[],
  year: number = new Date().getFullYear()
): string {
  let maxSeq = 0;
  for (const noPo of existingNoPos) {
    const m = /PO-\d{4}-(\d+)/i.exec(noPo.trim());
    if (m) {
      const seq = Number(m[1]);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `PO-${year}-${nextSeq}`;
}

/**
 * Daftar vendor untuk dropdown: memakai data API bila tersedia, dan
 * fallback ke vendor default + vendor unik dari daftar kartu approval yang ada.
 */
export function daftarVendorFallback(
  kartuSumber: readonly { vendor: string; subCategory?: string; mainCategory?: string }[],
  apiVendors: readonly { nama: string; tipe_label?: string }[] | null
): OpsiVendor[] {
  if (apiVendors && apiVendors.length > 0) {
    return apiVendors.map((v) => ({ nama: v.nama, tipeLabel: v.tipe_label }));
  }
  const unik = new Map<string, OpsiVendor>();
  for (const v of VENDOR_MATERIAL_DEFAULT) {
    unik.set(v.nama, { nama: v.nama, tipeLabel: v.tipeLabel });
  }
  for (const k of kartuSumber) {
    const nama = k.vendor.trim();
    if (!nama || unik.has(nama)) continue;
    const sub = (k.subCategory ?? '').toUpperCase();
    const tipeLabel =
      sub === 'KAIN'
        ? 'Kain'
        : sub === 'AKSESORIS'
          ? 'Aksesoris'
          : sub === 'CMT COST' || sub === 'PRODUCT FULFILLMENT'
            ? 'Jasa'
            : undefined;
    unik.set(nama, { nama, tipeLabel });
  }
  return [...unik.values()].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

/** Deduplikasi daftar PIC agar tidak ada opsi kembar di dropdown. */
export function daftarPicUnik(pics: readonly string[]): string[] {
  const seen = new Set<string>();
  const hasil: string[] = [];
  for (const p of pics) {
    const bersih = p.trim();
    if (!bersih || seen.has(bersih)) continue;
    seen.add(bersih);
    hasil.push(bersih);
  }
  return hasil;
}

export function buatGrupMaterialKosong(
  grupId: number,
  kategori: string,
  variasiId: number,
  master?: MasterMaterial
): GrupMaterialNota {
  const satuanDefault = master?.satuan ?? kategoriDari(kategori).satuan;
  return {
    id: grupId,
    materialId: master?.id ?? null,
    kode: master?.kode_bahan ?? '',
    nama: master?.nama ?? '',
    satuan: satuanDefault,
    foto: master?.foto_path ?? null,
    variasi: [
      {
        id: variasiId,
        varian: master?.varian_list[0] ?? '',
        qty: 0,
        harga: 0,
      },
    ],
  };
}

export function tambahVariasiKeGrup(
  grup: GrupMaterialNota,
  variasiId: number,
  varianListMaster: readonly string[] = []
): GrupMaterialNota {
  const sudahDipakai = new Set(grup.variasi.map((v) => v.varian.trim().toLowerCase()));
  const saranVarian =
    varianListMaster.find((v) => !sudahDipakai.has(v.trim().toLowerCase())) ?? '';
  const hargaTerakhir = grup.variasi[grup.variasi.length - 1]?.harga ?? 0;

  return {
    ...grup,
    variasi: [
      ...grup.variasi,
      {
        id: variasiId,
        varian: saranVarian,
        qty: 0,
        harga: hargaTerakhir,
      },
    ],
  };
}

export function flattenGrupKeBarisItem(grupList: readonly GrupMaterialNota[]): BarisItem[] {
  const hasil: BarisItem[] = [];
  let keyCounter = 1;
  for (const grup of grupList) {
    const namaBersih = grup.nama.trim();
    if (!namaBersih) continue;
    for (const v of grup.variasi) {
      hasil.push({
        key: keyCounter++,
        materialId: grup.materialId,
        kode: grup.kode.trim(),
        nama: namaBersih,
        varian: v.varian.trim(),
        satuan: grup.satuan.trim() || 'pcs',
        qty: Number.isFinite(v.qty) && v.qty > 0 ? v.qty : 0,
        harga: Number.isFinite(v.harga) && v.harga > 0 ? v.harga : 0,
        foto: grup.foto,
      });
    }
  }
  return hasil;
}

export function hitungRingkasanNota(grupList: readonly GrupMaterialNota[]): RingkasanNota {
  const grupTerisi = grupList.filter((g) => g.nama.trim() !== '');
  let jumlahVariasi = 0;
  let totalQty = 0;
  let grandTotal = 0;

  for (const g of grupTerisi) {
    for (const v of g.variasi) {
      jumlahVariasi += 1;
      const q = Number.isFinite(v.qty) && v.qty > 0 ? v.qty : 0;
      const h = Number.isFinite(v.harga) && v.harga > 0 ? v.harga : 0;
      totalQty += q;
      grandTotal += q * h;
    }
  }

  return {
    jumlahMaterial: grupTerisi.length,
    jumlahVariasi,
    totalQty,
    grandTotal,
  };
}
