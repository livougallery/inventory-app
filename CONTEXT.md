# Inventory App

Aplikasi gudang dan produksi untuk Livou Group: material masuk, produksi, HPP, sampai
barang jadi siap dijual. Glosarium ini menetapkan istilah mana yang dipakai supaya
percakapan, tiket, dan nama di kode tidak bercabang.

Cakupan: Fulfillment (Production + Material), Cutting, Receive, produksi/biaya, dan
Register Produk. Kalau satu istilah belum ada di sini, jangan anggap istilahnya tidak
ada di app — bisa jadi baru belum masuk glosarium.

## Language

### Fulfillment

**Production Fulfillment**:
Perjalanan satu pekerjaan produksi dari usulan sampai divalidasi finance, dibagi menjadi
beberapa stage.
_Avoid_: alur produksi, workflow PDFF

**Workcode PDFF**:
Penanda unik satu pekerjaan fulfillment, gabungan SKU design, batch, dan kode sumber
produksi. Satu workcode boleh punya banyak varian warna/ukuran. Bentuknya
`PDFF_<brand>-<desain>_B-<batch>_<sumber>` (mis. `PDFF_LVU-…`, `PDFF_CSC-…`);
suffix sumbernya yang terakhir.
_Avoid_: kode produksi, no. batch

**Sumber Produksi**:
Penanda asal barang, dibaca dari suffix workcode — `PRDN` untuk yang dibuat sendiri,
`WHLB` untuk yang dibeli utuh dari vendor luar negeri. Menentukan rumus HPP kartu, tapi
**bukan** penentunya: kartu tahu papannya sendiri, dan workcode hanya dipakai sebagai
pengecek. Kalau workcode dan papan bertentangan, papannya yang menang.
_Avoid_: kategori produk, jenis produksi

**Kartu**:
Satu workcode yang sedang berada di satu stage. Satu kartu boleh berisi banyak varian.
_Avoid_: item, task, tiket

**Stage**:
Satu tahap dalam perjalanan fulfillment. Satu kartu berada di tepat satu stage pada satu
waktu, dan hanya bisa pindah ke stage berikutnya di papan yang sama. Di papan, satu
stage tampil sebagai kolom.
_Avoid_: status

**Stage Production**: Propose → Prepare → Cutting → Receive → Invoice Product → HPP & Price → Upload → Finance Validate.

**Stage White Label**: Propose → Invoice Logistic → Receive → Invoice Product → HPP & Price → Upload → Finance Validate.

**Terkunci**:
Setelah kartu pindah ke stage berikutnya, isinya tidak bisa diubah lagi — termasuk
bukti (PDF, foto). Kartu tidak pernah mundur ke stage sebelumnya, dengan tepat satu
pengecualian: persetujuan Cutting bisa dibuka lagi lewat "Kembalikan ke Cutting" —
kartu mundur ke stage Cutting, dan setiap pengembalian mencatat kapan, alasannya,
dan total pcs saat itu. Di luar itu, yang bisa dilakukan hanya menyelesaikan temuan
sampai kartu boleh lanjut.
_Avoid_: editable, belum final

**Finance Validate**:
Stage penutup, sekali jalan. Kalau angkanya tidak cocok, kartu **tetap tinggal di sini**
— tidak ada jalan mundur. Stage ini menampilkan daftar temuan apa yang tidak cocok,
supaya nyangkutnya kelihatan dan bukan diam saja. Kartu baru boleh lanjut setelah
temuannya ditutup.
_Avoid_: approval finance, validasi final

**Temuan**:
Satu ketidaksesuaian yang ditemukan Finance Validate (angka, bukti, atau
kelengkapan) yang menahan kartu lanjut. Temuan ditutup satu per satu; yang sudah
tertutup tetap tampil dengan statusnya, tidak hilang.

**White Label**:
Produk yang dibeli utuh dari vendor luar negeri, bukan dipotong dan dijahit sendiri.
Papan White Label tidak punya Cutting, karena tidak ada pemotongan di sini.
_Avoid_: beli jadi, import

**Material Fulfillment**:
Perjalanan satu pengajuan pembelian material dari diusulkan sampai selesai, di papan
PO: Proposed → Approved → Ordered → Received → Completed. Beda dari Production
Fulfillment: yang bergerak di sini pesanan materialnya, bukan pekerjaan produksinya.

### Cutting

**Cutting**:
Pemotongan kain oleh vendor menjadi potongan siap jahit. Hanya ada di papan Production.
_Avoid_: potong, gunting

**Cutting Total Pcs**:
Jumlah potongan yang benar-benar dihasilkan cutting, dicatat per varian lalu dijumlah
menjadi satu angka untuk seluruh workcode.

**Bukti Cutting**:
Foto-foto hasil pemotongan dari vendor. Boleh lebih dari satu per kartu.

**Register Cutting PDF**:
Berkas PDF dari sistem lain yang mencatat hasil cutting. Diunggah apa adanya dan dibuka
di tab baru; app ini tidak membuatnya sendiri.

### Receive

**Receive**:
Stage tempat barang yang datang dari vendor dicatat masuk. Satu kartu boleh menerima
barang berkali-kali sebelum selesai.
_Avoid_: terima stock, penerimaan barang

**Kedatangan**:
Satu peristiwa barang tiba, dengan satu tanggal dan satu surat jalan. Satu workcode boleh
punya banyak kedatangan. Inilah yang dihitung kolom "Kedatangan" pada kartu.
_Avoid_: pengiriman, batch datang, penerimaan

**Penerimaan**:
Tindakan mencatat satu kedatangan ke sistem. Sebuah kedatangan tersimpan sebagai satu
penerimaan.
_Avoid_: receipt, transaksi terima

**Draft Penerimaan**:
Penerimaan yang sudah dicatat tapi belum dikunci. Boleh diubah atau dibuang.

**Datang Sekarang**:
Jumlah fisik barang yang tiba pada kedatangan ini. Tidak pernah dikurangi apa pun —
barang yang sampai selalu dihitung masuk.
_Avoid_: qty datang, real terima

**Masuk Stok**:
Jumlah barang jadi dari satu kedatangan: sama dengan `Datang Sekarang` per
varian, tidak pernah negatif. Sejak 2026-10-27 tidak ada lagi pengurangan
reject — kolom Reject dihapus dari form Catat Barang Datang karena barang yang
datang tetap diterima dan masuk stok. Juga penanda bahwa arrival sudah lengkap.
_Avoid_: real terima, qty diterima

**Reject** (dihapus 2026-10-27):
Dulu: barang yang datang tapi ditolak (cacat atau salah) pada satu kedatangan,
dicatat per varian dan mengurangi Masuk Stok. Kolom Reject dan Keterangan
Reject dihapus dari form Catat Barang Datang — semua barang yang datang masuk
stok. Jangan pakai istilah ini untuk barang yang datang.

**Sudah Datang**:
Total pcs dari kedatangan-kedatangan **sebelumnya** untuk satu varian — yang dipakai
rumus Sisa di samping Masuk Stok dari kedatangan terakhir.

**Sisa**:
Kekurangan barang yang masih harus datang untuk satu varian.
Selalu `Plan − (Sudah Datang + Masuk Stok)`.

**Surat Jalan**:
Dokumen pengiriman dari vendor yang menyatakan barang apa saja yang dikirim. Menjadi
pembanding jumlah barang, bukan bukti serah terima.
_Avoid_: DO, delivery order

**Bukti Terima**:
Dokumen atau foto yang menandakan barang sudah diterima di sisi penerima. Beda dari surat
jalan: surat jalan dari pengirim, bukti terima dari penerima.
_Avoid_: tanda terima, BAST

**Barang Datang**:
Halaman daftar seluruh penerimaan lintas workcode. Bukan nama lain dari Receive: Receive
adalah stage-nya, Barang Datang adalah tampilan daftarnya.
_Avoid_: penerimaan barang, barang masuk

### Kesesuaian

Dua istilah ini mengukur hal yang berbeda dan tidak boleh saling menggantikan. Menyamakannya
membuat rapat berhenti karena "kok tidak sesuai, padahal sudah sesuai".

**Kesesuaian Real Stock**:
Selisih antara yang datang dan yang seharusnya datang, diukur terhadap **cutting** untuk
produk Production. Menjawab "apakah hasil potongannya lengkap". Tidak berlaku untuk White
Label, yang tidak punya cutting.

**Kesesuaian Surat Jalan**:
Selisih antara surat jalan dan barang yang benar-benar diterima, diukur **per kedatangan**.
Menjawab "apakah ada barang hilang atau rusak di perjalanan". Ini dasar kesesuaian untuk
White Label.
_Avoid_: selisih kirim, kesesuaian pengiriman

**Solusi**:
Keputusan atas barang yang tidak sesuai: refund, transfer, atau dikirim ulang.

**Log Solution**:
Catatan naratif yang menjelaskan solusinya, misalnya kapan barang susulan dijanjikan tiba.

### Produksi & biaya

**Batch**:
Sekelompok produksi satu produk pada satu rentang waktu. Batch punya nomor sendiri dan
bukan pengganti workcode PDFF.
_Avoid_: gelombang, produksi

**BOM**:
Daftar bahan yang dibutuhkan untuk membuat satu produk, beserta jumlah per pcs —
di Register dicatat per warna. Jenisnya dikunci kode, empat belas (keputusan
pemilik 2026-10-30, mengikuti REGISTER BOM): bahan `roll` dan `ecer`, plus
aksesoris `benang jahit`, `benang obras`, `hak kait`, `kancing`, `resleting`,
`label`, `karet`, `renda`, `pita`, `kain keras`, `kain furing`, `kain pelapis`.
Jenis di luar daftar itu ditolak backend. `label` di web = satu jenis; di
REGISTER BOM ia terpisah jadi LABEL BRAND dan LABEL SIZE. Kain keras, kain
furing, dan kain pelapis disimpan sebagai aksesoris (komponen yang dijahit ke
dalam busana), bukan sebagai kain.

**HPP**:
Harga pokok produksi per unit. **Selalu dihitung di dalam app** — tidak pernah diisi
bebas dari luar. Ada dua bentuk, karena dua supply chain berbeda:

**HPP Produksi**:
Untuk barang yang dibuat sendiri. Sumber biayanya baris bahan (yang sudah termasuk
ongkos jahit sebagai kategori `cmt_cost`) dibagi barang jadi. Kalau ongkos jahit belum
terisi, kartu **macet di HPP & Price** — bukan dihitung setengah jadi. Harga bahan
yang dipakai adalah harga FIFO dari pembelian material, bukan harga terakhir.
Pembaginya total pcs kartu — semua barang yang datang dihitung masuk, tanpa
pengurangan apa pun — keputusan pemilik, supaya HPP sama dengan hitungan di
luar app.

**HPP White Label**:
Untuk barang yang dibeli utuh dari luar negeri. Sumber biainya
`actualIdrPaidProduct ÷ totalPcs`, ditambah ongkos kirim (`actualIdrPaidLogistic ÷
totalPcs`). `pricePerPcs` tidak dipakai — di satu titik ia tidak cocok dengan
`totalPrice ÷ totalPcs`, jadi tidak bisa jadi sumber.
_Avoid_: HPP Final/pcs, modal, HPP (tanpa keterangan)

**Shipment**:
Satu pengiriman barang White Label dari vendor luar negeri, berkode sendiri
(mis. `SH-TH-…`). HPP White Label dihitung per shipment.

**Tertutup**:
Kartu yang sudah melewati Finance Validate. Isinya terkunci permanen.

**Harga Jual Final**:
Dihitung dari HPP ditambah **komponen pricing persentase per kartu** (Biaya
Operasional, Manpower, Marketing, Creative, Marketplace Fee; bawaan total 65%),
dapat diubah di stage HPP & Price dan tersimpan per kartu. Progress, Master
Data, dan Report memakai rumus yang sama.
_Avoid_: selling price, harga e-commerce

**Jumlah Upload POS**:
Berapa pcs produk ini yang sudah masuk ke point-of-sale. Angka, bukan bukti.
Berbeda dari **Proof Upload Ecommerce** dan **Upload POS**, yang keduanya berupa
bukti screenshot — jadi tiga field ini tidak boleh saling menggantikan.
_Avoid_: jumlah e-commerce, jumlah produk terjual

**Proof Upload Ecommerce** dan **Upload POS**:
Bukti screenshot bahwa produk sudah diunggah — masing-masing ke kanal e-commerce
dan ke POS. Keduanya bukti, bukan angka; jangan tertukar dengan Jumlah Upload POS.

**Material**:
Bahan mentah: kain, aksesori, label. Punya stok dan varian.
_Avoid_: bahan baku, raw material

**Vendor**:
Pihak luar yang mengerjakan sesuatu untuk Livou. Satu tabel untuk semua tipe, dibedakan
kolom tipe: produksi, bahan baku, atau import. Kata "bahan baku" bertahan hanya
sebagai nilai tipe ini di database; di teks lain, bahan disebut Material. Selain
tipe, vendor juga berkategori mengikuti sumber produksi — Production:
Inhouse/Konveksi/Garment; White Label: China/Thailand/Indonesia.
_Avoid_: supplier, toko, pemasok

**PO**:
Pesanan pembelian material ke vendor.
_Avoid_: purchase order

### Register Produk

**Warna**:
Warna master sebuah produk — data tersendiri, dengan nama dan kode yang dua-duanya
unik (mis. Hitam/HTP). Kode warna ikut membentuk kode varian.

**Varian**:
Satu kombinasi warna × ukuran dari satu produk, dengan kode varian seperti
`LVU-TOP-11-HTP-M`. BOM dicatat per warna, jadi semua varian satu warna berbagi
BOM yang sama.

**Kelengkapan BOM**:
Selesainya BOM satu produk. Produk berstatus **COMPLETED** hanya kalau setiap
jenis BOM di semua warna sudah diputuskan: diisi materialnya, atau dinyatakan
"no need". Satu jenis saja yang masih kosong ("—") membuat produk **DRAFT**.
_Avoid_: selesai, final

**No Need**:
Keputusan eksplisit bahwa satu jenis bahan tidak dipakai untuk satu warna.
Terhitung sudah diputuskan untuk Kelengkapan BOM. Beda dari kosong: kosong
berarti belum diputuskan. No need tidak boleh sekaligus memilih material —
backend menolaknya.

**Status Pasar**:
Keadaan satu produk di satu marketplace (Shopee, TikTok, Shopify): terdaftar
atau belum. Terdaftar dibuktikan satu **Foto Bukti** per (produk, platform),
tidak lebih.

**Stok Register**:
Angka stok per varian di Register: Stok Masuk (barang ada di gudang), bisa jual
(yang bebas dijual), dan Stok Menunggu (belum lolos proses). Kartu produk
menampilkan "N bisa jual" per baris warna dan "Total Stock" untuk totalnya —
dua nama berbeda, disengaja. Bukan **Masuk Stok** versi Receive: itu hitungan
kedatangan, ini stok gudang.
