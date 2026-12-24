export interface ParsedQrReceive {
  workcode: string;
  kunci: string;
}

export interface BarisQrTarget {
  kunci: string;
  warna: string;
  ukuran: string;
  plan: number;
  sudahDatang: number;
  datang: number;
  masuk: number;
  sisa: number;
}

export interface HasilScanQrReceiveOk {
  ok: true;
  workcode: string;
  kunci: string;
  warna: string;
  ukuran: string;
  qtyTambah: number;
  nilaiSebelum: number;
  nilaiBaru: number;
  sisaSetelah: number;
  melebihiPlan: boolean;
  pesan: string;
}

export interface HasilScanQrReceiveError {
  ok: false;
  kodeError: 'kosong' | 'format' | 'workcode_beda' | 'varian_tidak_ada';
  pesan: string;
}

export type HasilScanQrReceive = HasilScanQrReceiveOk | HasilScanQrReceiveError;

const QR_PREFIX = 'LVQR';

/**
 * Membangun payload QR yang ringkas dan deterministik agar mudah dipindai
 * bahkan dari label cetak kecil.
 */
export function buatPayloadQrReceive(workcode: string, kunci: string): string {
  return `${QR_PREFIX}|${workcode.trim()}|${kunci.trim()}`;
}

/**
 * Mengurai payload QR dari label Receive Production.
 * Mendukung format ringkas `LVQR|<workcode>|<kunci>` dan JSON `{ workcode, kunci }`.
 */
export function parsePayloadQrReceive(raw: string): ParsedQrReceive | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(`${QR_PREFIX}|`)) {
    const parts = trimmed.split('|');
    if (parts.length < 3) return null;
    const workcode = parts[1].trim();
    const kunci = parts.slice(2).join('|').trim();
    if (!workcode || !kunci) return null;
    return { workcode, kunci };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const workcode = String(obj.workcode ?? obj.w ?? '').trim();
      const kunci = String(obj.kunci ?? obj.k ?? obj.variant ?? '').trim();
      if (!workcode || !kunci) return null;
      return { workcode, kunci };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Memproses hasil scan QR pada tahap Receive khusus papan Production.
 * Tidak memutasi input — mengembalikan nilai baru untuk `datang[kunci]`.
 */
export function prosesScanQrReceive(
  raw: string,
  kartuWorkcode: string,
  baris: readonly BarisQrTarget[],
  datangSaatIni: Readonly<Record<string, number>>,
  qtyScan = 1
): HasilScanQrReceive {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      ok: false,
      kodeError: 'kosong',
      pesan: 'Kode QR masih kosong.',
    };
  }

  const parsed = parsePayloadQrReceive(trimmed);
  if (!parsed) {
    return {
      ok: false,
      kodeError: 'format',
      pesan: 'Format QR tidak dikenali. Gunakan label QR Production Receive.',
    };
  }

  const targetWc = kartuWorkcode.trim().toLowerCase();
  if (parsed.workcode.trim().toLowerCase() !== targetWc) {
    return {
      ok: false,
      kodeError: 'workcode_beda',
      pesan: `QR milik ${parsed.workcode}, bukan ${kartuWorkcode}.`,
    };
  }

  const targetKey = parsed.kunci.trim().toLowerCase();
  const match = baris.find((b) => b.kunci.trim().toLowerCase() === targetKey);
  if (!match) {
    return {
      ok: false,
      kodeError: 'varian_tidak_ada',
      pesan: `Varian "${parsed.kunci}" tidak ditemukan di kartu ini.`,
    };
  }

  const qtyAman = Number.isFinite(qtyScan) && qtyScan > 0 ? Math.floor(qtyScan) : 1;
  const nilaiSebelum = datangSaatIni[match.kunci] ?? 0;
  const nilaiBaru = nilaiSebelum + qtyAman;
  const totalMasukBaru = match.sudahDatang + nilaiBaru;
  const sisaSetelah = Math.max(0, match.plan - totalMasukBaru);
  const melebihiPlan = totalMasukBaru > match.plan;

  const pesan = melebihiPlan
    ? `+${qtyAman} pcs ${match.warna} / ${match.ukuran} (total ${nilaiBaru} pcs, melebihi plan ${match.plan} pcs)`
    : `+${qtyAman} pcs ${match.warna} / ${match.ukuran} (total datang ${nilaiBaru} pcs, sisa ${sisaSetelah} pcs)`;

  return {
    ok: true,
    workcode: kartuWorkcode,
    kunci: match.kunci,
    warna: match.warna,
    ukuran: match.ukuran,
    qtyTambah: qtyAman,
    nilaiSebelum,
    nilaiBaru,
    sisaSetelah,
    melebihiPlan,
    pesan,
  };
}
