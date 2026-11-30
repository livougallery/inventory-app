# ADR 0001: Jenis BOM menjadi 14 (mengikuti REGISTER BOM)

Status: Diputuskan 2026-10-30 oleh fany (opsi "Ikuti sheet penuh, jadi 14 jenis").

## Konteks

Website mengunci 9 jenis BOM (roll, ecer + 7 aksesoris) di 3 tempat: `opsi.ts`,
`jenisKeKategori` di backend Register, dan CHECK `raw_materials` di `db.js`.
REGISTER BOM di Sheets punya 12 pasang kolom; yang terpakai nyata: label brand,
label size, benang jahit, benang obras, resleting, kain keras, kain furing,
hak kait, kancing (31 baris, 4 SKU, diverifikasi 2026-10-30). Renda, pita, karet
kolomnya ada tapi kosong. Pertanyaan benang (9 vs 10 jenis) sudah ditanyakan
3x sejak 2026-10-21 tanpa jawaban sampai keputusan ini.

## Keputusan

Jenis BOM menjadi 14 nilai: `roll`, `ecer`, `benang jahit`, `benang obras`,
`hak kait`, `kancing`, `resleting`, `label`, `karet`, `renda`, `pita`,
`kain keras`, `kain furing`, `kain pelapis`.

- `label` tetap 1 jenis di web (REGISTER BOM memisah LABEL BRAND + LABEL SIZE).
- Kain keras, kain furing, kain pelapis disimpan sebagai `aksesoris` (preceden:
  kain pelapis sudah begitu), bukan sebagai kain.
- Urutan chip aksesoris: benang jahit, benang obras, hak kait, kancing,
  resleting, label, karet, renda, pita, kain keras, kain furing, kain pelapis
  (benang di atas mengikuti ketentuan; sisanya urutan lama + urutan kolom sheet).
- `kain pelapis` (hanya ada di web, tidak ada di REGISTER BOM) dipertahankan.

## Konsekuensi

- DDL CHECK `raw_materials` harus dilonggarkan di Supabase live oleh fany
  (file `~/workspace/user/files/ddl-bom-14-jenis.sql`); tanpa itu backend baru
  tetap ditolak database.
- `fungsiKelengkapanBom` otomatis menuntut 14 jenis diputuskan: produk yang
  sekarang COMPLETED kembali DRAFT sampai 5 jenis baru diputuskan eksplisit
  (diisi atau `no need`). Tidak ada `no need` massal otomatis.
- Pertanyaan terbuka (tidak menghambat implementasi, dicatat di sini):
  apakah kain keras/furing adalah nama lain dari kain pelapis, atau tiga bahan
  berbeda? Bila ternyata sama, salah satu nilai perlu didepresiasi — keputusan
  lanjutan, bukan revisi diam-diam.
- Resolusi 2026-10-30 (fany, opsi "Tetap pisah 14 jenis"): TETAP PISAH.
  Kain keras, kain furing, dan kain pelapis satu keluarga (komponen yang
  dijahit ke dalam busana), tapi tiga slot berbeda — REGISTER BOM membuktikan
  keduanya dipakai bersamaan di celana yang sama (Vislin DD8035 0,25 +
  Luna Soft 0,04 di LVU-PNT), dan web hanya membolehkan satu keputusan per
  jenis per warna, sehingga penggabungan akan membuang satu bahan.
  Implementasi 14 jenis tidak diubah.
- HPP tidak ikut berubah di ADR ini: FIFO web masih contoh hardcode, dan
  pertanyaan HPP (arti HPP APPROVAL, CMT Rp0, cakupan komponen) masih menunggu
  jawaban fany — lihat `keputusan-bom-hpp-2026-10-30.md`.
