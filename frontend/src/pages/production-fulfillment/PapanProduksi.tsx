import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PapanFulfillment from './PapanFulfillment';
import {
  KARTU_PRODUCTION,
  KARTU_WHITELABEL,
  PAPAN_PRODUCTION,
  PAPAN_WHITELABEL,
} from './data-kanban';

// ===== Halaman papan: PROGRESS > Production Fulfillment =====
//
// Papan ini DIPISAH dari tabel 40 kolom, dan pemisahannya disengaja bukan
// sekadar penataan menu. Keduanya menjawab pertanyaan yang berbeda:
//
//   - Papan menjawab "pekerjaan mana yang sedang di tahap mana" — dibaca
//     sambil bergerak, sering, dan yang penting justru sebarannya.
//   - Tabel menjawab "kolom apa saja yang dicatat untuk satu pekerjaan" —
//     dibaca saat menyusun laporan, dengan 40 kolom yang perlu tempat lebar.
//
// Selama keduanya satu halaman, papan selalu jadi tampilan kedua: ia berbagi
// ruang dengan toolbar tabel, dan tiap kali halaman dibuka yang terlihat lebih
// dulu adalah tabel. Pemisahan ini menaruh papan di tempatnya sendiri, dan
// menyisakan tabel di Master Data bersama enam modul lain yang bentuknya
// memang tabel.
//
// Saklar Production / White Label TETAP di sini, bukan dinaikkan ke sidebar:
// keduanya papan yang sama dengan tahap berbeda, dan memindahkannya ke menu
// akan membuat sidebar berisi dua entri yang isinya 90% sama.

export default function PapanProduksi() {
  const [sumber, setSumber] = useState<'production' | 'whitelabel'>('production');

  const papan = sumber === 'production' ? PAPAN_PRODUCTION : PAPAN_WHITELABEL;
  const kartu = sumber === 'production' ? KARTU_PRODUCTION : KARTU_WHITELABEL;

  return (
    // Rantai flex sampai papan: main sudah flex-col (Shell), halaman flex-1,
    // Kanban flex-1, board flex-1 — jadi scrollbar horizontal papan jatuh di
    // bawah halaman, bukan di tengah halaman tepat di bawah kolom terpendek.
    <div className="flex min-h-0 flex-1 flex-col space-y-4">
      {/* Banner "belum terhubung ke database" DIHAPUS dari papan ini
          (permintaan pemilik 2026-10-29): koneksi database sedang
          dikerjakan, jadi penanda pratinjaunya tidak lagi ditampilkan di
          sini. Komponen BannerPratinjau-nya sendiri tetap ada untuk
          halaman lain; yang dihapus hanya pemakaiannya di papan ini. */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Saklar papan, bentuk garis bawah (varian `line` ReUI `c-tabs-2`,
            sama seperti tab di halaman Register). Sengaja tetap satu baris
            dengan judul tahapannya, bukan tab di atas papan: yang berpindah
            di sini cuma sumber datanya, dan papannya sendiri langsung
            terlihat berubah. Hitungan kartu pindah ke baris cari/filter di
            bawah (di dalam PapanFulfillment) sejak 2026-10-27. */}
        <Tabs
          value={sumber}
          onValueChange={(nilai) => setSumber(nilai as 'production' | 'whitelabel')}
        >
          <TabsList variant="line">
            <TabsTrigger value="production">Production</TabsTrigger>
            <TabsTrigger value="whitelabel">White Label</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Papan TIDAK di-remount saat sumber ditukar.
          Sebelumnya di sini ada `key={sumber}`, dan komentarnya ditulis saat
          papan belum menyimpan apa pun — dulu `key` itu memang cuma menyegarkan
          tampilan. Sekarang tidak: `kartuTambahan`, `pindah`, dan isian
          tahap (cutting, bukti) hidup di dalam PapanFulfillment. Dengan `key`,
          menukar ke White Label lalu kembali menghapus kartu yang baru
          ditambahkan dan semua isian yang sudah dikerjakan — pekerjaan
          pengguna, bukan sekadar tampilan basi.

          Tanpa `key`, state itu tetap terpisah per papan karena id kartunya
          berbeda: kartu Production ber-id `p-*`, White Label `w-*`, dan kartu
          baru `b-*`. Peta `pindah` di-key oleh id kartu, jadi
          menukar papan tidak pernah mencampurnya. */}
      <PapanFulfillment stages={papan} kartu={kartu} sumber={sumber} />
    </div>
  );
}
