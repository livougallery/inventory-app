import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiJson } from './api';
import { muatKartu } from './fulfillmentApi';
import {
  petakanMasterData,
  type HasilMasterData,
  type KartuMasterData,
  type SumberMasterApi,
} from './masterData';
import type { ProdukApi } from './registerProduk';
import type { KeadaanHppLive, SumberPapan } from '@/pages/production-fulfillment/hpp';

export interface PilihanSumberMasterData {
  register?: boolean;
  production?: boolean;
  whitelabel?: boolean;
  master?: boolean;
  /** False = hook diam (tidak fetch, tidak loading) — untuk pemanggil kondisional. */
  aktif?: boolean;
}

const MASTER_KOSONG: SumberMasterApi = {
  materials: [],
  transactions: [],
  batches: [],
  shipments: [],
  poTransactions: [],
  files: [],
  hppSnapshots: [],
  ddlBelumJalan: false,
};

/** Backend lama belum mengirim field live-semua; yang kosong tetap kosong. */
function normalisasiMaster(master: SumberMasterApi): SumberMasterApi {
  return {
    materials: master.materials ?? [],
    transactions: master.transactions ?? [],
    batches: master.batches ?? [],
    shipments: master.shipments ?? [],
    poTransactions: master.poTransactions ?? [],
    files: master.files ?? [],
    hppSnapshots: master.hppSnapshots ?? [],
    ddlBelumJalan: master.ddlBelumJalan === true,
  };
}

// Retry terbatas khusus GET idempotent yang gagal di tunnel (502/503/504
// atau network putus). Error permanen (401/500/validasi) langsung dilempar
// supaya halaman menampilkan error jujur, bukan menunggu percuma. POST
// snapshot HPP tidak lewat sini dan tidak pernah di-retry.
async function denganRetryGet<T>(muat: () => Promise<T>): Promise<T> {
  const jedaMs = [400, 1000];
  for (let percobaan = 0; ; percobaan += 1) {
    try {
      return await muat();
    } catch (err) {
      const pesan = err instanceof Error ? err.message : '';
      const sementara =
        /HTTP (502|503|504)\b/.test(pesan) ||
        /failed to fetch|network|load failed/i.test(pesan);
      if (!sementara || percobaan >= jedaMs.length) throw err;
      await new Promise((resolve) => setTimeout(resolve, jedaMs[percobaan]));
    }
  }
}

async function muatKartuMaster(sumber: 'production' | 'whitelabel'): Promise<KartuMasterData[]> {
  const hasil = await muatKartu(sumber);
  if (hasil.tabelBelumAda) {
    throw new Error('Tabel fulfillment belum tersedia di database.');
  }
  return hasil.kartu.map((kartu) => ({
    kartu,
    simpanan: hasil.simpanan[kartu.id] ?? {
      cuttingPcs: {},
      kedatangan: [],
      riwayatKembalikan: [],
      disetujuiCutting: false,
      sudahLewat: [],
      temuanTertutup: [],
    },
  }));
}

async function muatMasterData(pilihan: PilihanSumberMasterData): Promise<HasilMasterData> {
  const { register, production, whitelabel, master } = pilihan;
  const [registerRows, productionRows, whitelabelRows, masterRows] = await Promise.all([
    register
      ? denganRetryGet(() =>
          apiJson<{ ok: true; data: ProdukApi[] }>('/api/register-produk/products/register'),
        ).then((hasil) => hasil.data)
      : Promise.resolve([] as ProdukApi[]),
    production
      ? denganRetryGet(() => muatKartuMaster('production'))
      : Promise.resolve([] as KartuMasterData[]),
    whitelabel
      ? denganRetryGet(() => muatKartuMaster('whitelabel'))
      : Promise.resolve([] as KartuMasterData[]),
    master
      ? denganRetryGet(() =>
          apiJson<{ ok: true; data: SumberMasterApi }>('/api/master-data'),
        ).then((hasil) => normalisasiMaster(hasil.data))
      : Promise.resolve(MASTER_KOSONG),
  ]);
  return petakanMasterData({
    register: registerRows,
    production: productionRows,
    whitelabel: whitelabelRows,
    master: masterRows,
  });
}

// ===== Cache bersama =====
//
// Papan Production, seksi HPP popup, dan halaman Master/Report membaca
// mapper yang sama. Tanpa cache, membuka popup memuat Register+Production+
// master-data lagi padahal papan baru saja memuatnya untuk badge — dan dua
// muatan itu bisa selesai pada data yang berbeda. Cache per kombinasi
// sumber: muatan bersama (in-flight dishare), hasil dipakai ulang 30 detik,
// sesudah itu dimuat ulang di latar sambil data lama tetap tampil.
// `refresh()` membuang entri kombinasi itu dan memuat ulang.

interface EntriCacheMasterData {
  data: HasilMasterData | null;
  promise: Promise<HasilMasterData> | null;
  dimuatPada: number;
}

const cacheMasterData = new Map<string, EntriCacheMasterData>();
const UMUR_CACHE_MS = 30_000;

function kunciCache(pilihan: PilihanSumberMasterData): string {
  return [
    pilihan.register ? 'register' : '',
    pilihan.production ? 'production' : '',
    pilihan.whitelabel ? 'whitelabel' : '',
    pilihan.master ? 'master' : '',
  ].join('|');
}

function entriCache(kunci: string): EntriCacheMasterData {
  let entri = cacheMasterData.get(kunci);
  if (!entri) {
    entri = { data: null, promise: null, dimuatPada: 0 };
    cacheMasterData.set(kunci, entri);
  }
  return entri;
}

/**
 * Muat hanya sumber yang dibutuhkan halaman ini.
 *
 * Tidak ada fallback data contoh: satu sumber gagal berarti halaman menampilkan
 * error yang bisa dicoba lagi. Menampilkan contoh saat database gagal justru
 * membuat tambahan Register/Progress terlihat hilang tanpa penjelasan.
 */
export function useMasterData(pilihan: PilihanSumberMasterData) {
  const { register, production, whitelabel, master } = pilihan;
  const aktif = pilihan.aktif !== false;
  const kunci = kunciCache(pilihan);
  // Keadaan hasil fetch terakhir, terikat kombinasi sumbernya. Data/loading
  // yang tampil DITURUNKAN saat render dari cache + keadaan ini, jadi effect
  // tidak perlu setState sinkron (dan data kombinasi lama tidak tampil
  // seolah milik kombinasi baru selagi memuat).
  const [keadaan, setKeadaan] = useState<{
    kunci: string;
    data: HasilMasterData | null;
    error: string | null;
    memuatUlang: boolean;
  }>(() => ({
    kunci,
    data: cacheMasterData.get(kunci)?.data ?? null,
    error: null,
    memuatUlang: false,
  }));
  const [versi, setVersi] = useState(0);
  const versiRef = useRef(0);

  const entriRender = cacheMasterData.get(kunci);
  const data =
    keadaan.kunci === kunci ? (keadaan.data ?? entriRender?.data ?? null) : (entriRender?.data ?? null);
  const error = keadaan.kunci === kunci ? keadaan.error : null;
  const loading = aktif && data === null && error === null;
  const refreshing = aktif && data !== null && error === null && keadaan.memuatUlang;

  useEffect(() => {
    if (!aktif) return;
    let hidup = true;
    const entri = entriCache(kunci);
    const segar =
      entri.data !== null && Date.now() - entri.dimuatPada < UMUR_CACHE_MS && versi === 0;
    if (segar) return;
    if (!entri.promise || versi !== versiRef.current) {
      versiRef.current = versi;
      const promise: Promise<HasilMasterData> = muatMasterData({
        register,
        production,
        whitelabel,
        master,
      }).then((hasil) => {
        entri.data = hasil;
        entri.dimuatPada = Date.now();
        return hasil;
      });
      entri.promise = promise;
      void promise
        .catch(() => undefined)
        .finally(() => {
          if (entri.promise === promise) entri.promise = null;
        });
    }
    entri.promise
      .then((hasil) => {
        if (hidup) setKeadaan({ kunci, data: hasil, error: null, memuatUlang: false });
      })
      .catch((err: unknown) => {
        if (hidup) {
          setKeadaan((sebelumnya) => ({
            kunci,
            data: sebelumnya.kunci === kunci ? sebelumnya.data : (entri.data ?? null),
            error: err instanceof Error ? err.message : 'Data belum bisa dimuat.',
            memuatUlang: false,
          }));
        }
      });

    return () => {
      hidup = false;
    };
  }, [versi, aktif, kunci, register, production, whitelabel, master]);

  const refresh = useCallback(() => {
    cacheMasterData.delete(kunci);
    setKeadaan((sebelumnya) => ({
      kunci,
      data: sebelumnya.kunci === kunci ? sebelumnya.data : null,
      error: null,
      memuatUlang: true,
    }));
    setVersi((nilai) => nilai + 1);
  }, [kunci]);

  return { data, loading, refreshing, error, refresh };
}

/**
 * Hasil HPP live satu papan dari mapper bersama: peta cardId -> baris
 * `kartuHpp` (hpp + alasan + detail) beserta keadaan muatnya. Papan
 * memuatnya SEKALI lalu meneruskan peta yang sama ke Kartu (badge),
 * Popup (tombol Lanjut), dan Seksi HPP — bukan tiga muatan terpisah.
 *
 * Hanya Production yang butuh Register/FIFO. White Label dihitung dari
 * payment tahap akhir kartu sendiri, jadi hook ini diam di papan itu.
 */
export function useKartuHppLive(
  sumber: SumberPapan,
  aktif = true,
): KeadaanHppLive & {
  data: HasilMasterData | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
} {
  const perlu = aktif && sumber === 'production';
  const live = useMasterData(
    perlu
      ? { register: true, production: true, master: true }
      : { aktif: false },
  );
  const perKartu = useMemo(
    () =>
      new Map(
        (live.data?.kartuHpp ?? [])
          .filter((r) => r.sumber === 'production')
          .map((r) => [r.id, r] as const),
      ),
    [live.data],
  );
  const status: KeadaanHppLive['status'] = !perlu
    ? 'tidak-aktif'
    : live.data
      ? 'siap'
      : live.error
        ? 'error'
        : 'memuat';
  return {
    status,
    perKartu,
    error: live.error,
    refresh: live.refresh,
    data: live.data,
    loading: perlu && live.loading,
    refreshing: live.refreshing,
  };
}
