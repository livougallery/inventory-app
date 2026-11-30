// ===== Tampilan Discussion (dipakai popup Production + PO) =====
//
// Satu sumber untuk gaya Discussion di kedua papan: warna per pengirim,
// inisial avatar, sorot kata cari, dan kartu breaker pindah stage. Tinggal
// di sini — bukan di salah satu popup — supaya file popup yang mengekspor
// komponen TIDAK ikut mengekspor fungsi (aturan fast refresh: berkas yang
// mengekspor komponen hanya boleh mengekspor komponen).
//
// Keputusan tampilannya tetap yang disepakati fany: warna per pengirim ala
// grup WhatsApp (2026-11-02), sorot huruf cocok diblok kuning / aktif amber
// (2026-10-30), kartu breaker berwarna menurut jenis kejadian ala Creator
// Space (2026-10-30).
import type { PesanDiskusi } from '@/pages/production-fulfillment/data-kanban';

/** Teks yang dicari di satu pesan. */
export function teksCari(pesan: PesanDiskusi): string {
  if (pesan.tipe !== 'breaker') return pesan.teks;
  const judul = pesan.teks.split(' • ')[0];
  const waktu = pesan.tanggal && pesan.waktu ? `${pesan.tanggal} · ${pesan.waktu}` : '';
  return [pesan.pengirim ?? '', judul, waktu].filter(Boolean).join(' ');
}

/**
 * Inisial avatar dari nama: huruf depan kata PERTAMA + kata TERAKHIR
 * ("Jan Chun Siong" -> "JS", "Rani" -> "R") — sama dengan field `inisial`
 * di kartu (bukan dua kata pertama: "JC" salah).
 */
export function inisialNama(nama: string): string {
  const kata = nama.split(' ').filter(Boolean);
  if (kata.length === 0) return '';
  if (kata.length === 1) return kata[0][0].toUpperCase();
  return (kata[0][0] + kata[kata.length - 1][0]).toUpperCase();
}

/**
 * Warna PER PENGIRIM ala grup WhatsApp (fany 2026-11-02): tiap orang punya
 * satu warna tetap — avatar bulat warna solid + inisial putih, namanya teks
 * warna yang sama — supaya sekilas kebaca siapa yang ngomong tanpa baca
 * nama. Warna dipilih dari hash nama (jumlah kode huruf) supaya stabil:
 * orang yang sama selalu dapat warna yang sama, orang baru dapat warna
 * berikutnya. Kelas Tailwind ditulis literal supaya compiler menemukannya.
 * Hasil untuk pengirim contoh: Rani = violet, Kamu = amber, Jan Chun
 * Siong = cyan, admin = orange.
 */
const WARNA_PENGIRIM = [
  { bg: 'bg-teal-600', teks: 'text-teal-600' },
  { bg: 'bg-orange-600', teks: 'text-orange-600' },
  { bg: 'bg-violet-600', teks: 'text-violet-600' },
  { bg: 'bg-emerald-600', teks: 'text-emerald-600' },
  { bg: 'bg-blue-600', teks: 'text-blue-600' },
  { bg: 'bg-pink-600', teks: 'text-pink-600' },
  { bg: 'bg-amber-700', teks: 'text-amber-700' },
  { bg: 'bg-cyan-600', teks: 'text-cyan-600' },
] as const;

export function warnaPengirim(nama?: string): { bg: string; teks: string } {
  if (!nama) return { bg: 'bg-muted', teks: 'text-muted-foreground' };
  let jumlah = 0;
  for (const huruf of nama) jumlah += huruf.charCodeAt(0);
  return WARNA_PENGIRIM[jumlah % WARNA_PENGIRIM.length];
}

/**
 * Warna kartu breaker mengikuti JENIS kejadiannya, ala kartu aksi di
 * Creator Space (fany 2026-10-30): pindah stage biru, ditolak merah,
 * kembali kuning. Pilihan warna ini keputusan Viladelvia — fany boleh
 * ganti satu kata.
 */
export function warnaBreaker(teks: string): string {
  if (teks.startsWith('Ditolak')) {
    return 'border-2 border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/40';
  }
  if (teks.startsWith('Kembali')) {
    return 'border-2 border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40';
  }
  if (teks.startsWith('Pindah ke ') || teks.startsWith('Disetujui')) {
    return 'border-2 border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/40';
  }
  return 'border bg-background';
}

/**
 * Nama stage tujuan breaker, jadi baris pertama kartu (fany 2026-10-30):
 * kartu berisi stage, kata-kata, lalu tanggal · jam — contoh "Prepare" /
 * "Pindah ke Prepare" / "07 May 2026 · 11:05". Diambil dari teks breaker
 * yang sama (pola tetap dari `tambahBreaker`), jadi tidak ada field baru.
 */
export function stageBreaker(teks: string): string {
  const judul = teks.split(' • ')[0];
  // Baris kata-kata diakhiri titik (fany 2026-10-30) — titiknya bukan bagian
  // dari nama stage, jadi dilepas dulu sebelum dipotong.
  const bersih = judul.endsWith('.') ? judul.slice(0, -1) : judul;
  if (bersih.startsWith('Pindah ke ')) return bersih.slice('Pindah ke '.length);
  if (bersih.startsWith('Kembali ke ')) return bersih.slice('Kembali ke '.length);
  // "Disetujui, lanjut ke Prepare" (approve Propose) — tujuannya sesudah
  // "lanjut ke".
  const lanjut = bersih.match(/lanjut ke (.+)$/);
  if (lanjut) return lanjut[1];
  // "Ditolak, kembali ke draft" — tujuannya draft.
  const kembali = bersih.match(/kembali ke (\w+)/i);
  if (kembali) {
    const kata = kembali[1];
    return kata.charAt(0).toUpperCase() + kata.slice(1);
  }
  return bersih;
}

/**
 * Sorot huruf yang cocok dengan kata cari, ala WhatsApp (fany 2026-10-30):
 * SEMUA kecocokan diblok kuning, kecocokan yang sedang aktif (yang
 * dilompati tombol naik/turun) diblok amber yang lebih gelap. Bukan lagi
 * ring di sekeliling bubble — yang diblok hurufnya. Tanpa kata cari,
 * teks dikembalikan apa adanya.
 */
export function sorotTeks(teks: string, kata: string, aktif: boolean) {
  if (kata === '') return teks;
  const lolos = kata.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bagian = teks.split(new RegExp(`(${lolos})`, 'gi'));
  let pertama = true;
  return bagian.map((b, i) => {
    if (b.toLowerCase() !== kata) return b;
    const kini = aktif && pertama;
    pertama = false;
    return (
      <span
        key={i}
        className={kini ? 'rounded-sm bg-amber-400' : 'rounded-sm bg-yellow-200'}
      >
        {b}
      </span>
    );
  });
}
