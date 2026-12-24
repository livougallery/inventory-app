import test from 'node:test';
import assert from 'node:assert/strict';
import { KARTU_APPROVAL_CONTOH, type KartuApproval } from '../src/lib/approvalStore';
import {
  buatCatatanBalancing,
  buatMaterialKey,
  daftarInboundPoRawMaterial,
  deteksiKategoriRawMaterial,
  hitungPosisiRawMaterial,
  hitungRingkasanDashboardRawMaterial,
  RIWAYAT_BALANCING_AWAL,
  SEED_RAW_MATERIAL,
  terapkanBatchBalancing,
} from '../src/lib/rawMaterialBalanceStore';

test('deteksiKategoriRawMaterial memisahkan fabric & accessories dan mengabaikan jasa/CMT', () => {
  assert.equal(deteksiKategoriRawMaterial('KAIN'), 'fabric');
  assert.equal(deteksiKategoriRawMaterial('fabric'), 'fabric');
  assert.equal(deteksiKategoriRawMaterial('AKSESORIS'), 'accessories');
  assert.equal(deteksiKategoriRawMaterial('Accessories'), 'accessories');
  assert.equal(deteksiKategoriRawMaterial('PRODUCT FULFILLMENT'), null);
  assert.equal(deteksiKategoriRawMaterial('OPERATIONAL'), null);
});

test('hitungPosisiRawMaterial menggabungkan stok awal, PO datang, pemakaian, dan riwayat balancing secara akurat', () => {
  const posisi = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    RIWAYAT_BALANCING_AWAL,
    SEED_RAW_MATERIAL
  );

  // Jasa Jahit (MT-PF-003 / PRODUCT FULFILLMENT) tidak boleh muncul di raw material
  assert.equal(
    posisi.some((p) => p.kode === 'MT-PF-003'),
    false
  );

  // Kain Crepe Black: stokAwal 24 + PO-2026-0006 datang 120 - terpakai 45 + balancing (-4) = 95 m
  const crepe = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-KN-014', 'Kain Crepe', 'Black')
  );
  assert.ok(crepe);
  assert.equal(crepe.kategori, 'fabric');
  assert.equal(crepe.masukPoDatang, 120);
  assert.equal(crepe.penyesuaianBalancing, -4);
  assert.equal(crepe.stokTersedia, 95);
  assert.equal(crepe.nilaiStok, 95 * 92000);
  assert.equal(crepe.status, 'aman');

  // Kain Rayon Black: stokAwal 95 + datang 0 - terpakai 60 = 35 m (<= min 50 -> menipis), inbound PO-2026-0001 = 120 m
  const rayonBlack = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-KN-001', 'Kain Rayon', 'Black')
  );
  assert.ok(rayonBlack);
  assert.equal(rayonBlack.stokTersedia, 35);
  assert.equal(rayonBlack.inboundPoBelumDatang, 120);
  assert.equal(rayonBlack.status, 'menipis');

  // Kancing Kaca Merah: stokAwal 70 + PO-2026-0007 datang 260 - terpakai 150 + balancing (+10) = 190 pcs
  const kancing = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-AK-011', 'Kancing Kaca', 'Merah')
  );
  assert.ok(kancing);
  assert.equal(kancing.kategori, 'accessories');
  assert.equal(kancing.stokTersedia, 190);
  assert.equal(kancing.status, 'aman');

  // Resleting 20cm Cream: stokAwal 95 - terpakai 95 = 0 pcs -> habis, inbound 130 pcs
  const resletingCream = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-AK-007', 'Resleting 20cm', 'Cream')
  );
  assert.ok(resletingCream);
  assert.equal(resletingCream.stokTersedia, 0);
  assert.equal(resletingCream.inboundPoBelumDatang, 130);
  assert.equal(resletingCream.status, 'habis');
});

test('PO Material baru dari Approval Transactions otomatis menambah raw material baru atau stok masuk', () => {
  const poBaru: KartuApproval = {
    id: 'po-custom-99',
    stage: 'receive-confirmation',
    judul: 'PO-2026-0099',
    noPo: 'PO-2026-0099',
    tglPo: '2026-09-28',
    tanggal: '2026-09-28',
    type: 'Procurement',
    division: 'PRODUCT',
    mainCategory: 'MATERIAL',
    subCategory: 'KAIN',
    jenisMaterial: 'Roll',
    item: 'Kain Tencel',
    vendor: 'Toko Kain Makmur',
    amount: 5500000,
    paymentType: 'Transfer',
    notes: 'Material baru',
    pic: 'Jan Chun Siong',
    invoiceName: null,
    invoiceUrl: null,
    buktiBayarName: null,
    buktiBayarUrl: null,
    mutasiName: null,
    mutasiUrl: null,
    materialItems: [
      { kode: 'MT-KN-099', nama: 'Kain Tencel', varian: 'Olive', satuan: 'm', qty: 50, harga: 110000, datang: true },
    ],
    sumber: 'material',
    tervalidasi: false,
    createdAt: '2026-09-28',
  };

  const posisi = hitungPosisiRawMaterial(
    [poBaru, ...KARTU_APPROVAL_CONTOH],
    RIWAYAT_BALANCING_AWAL,
    SEED_RAW_MATERIAL
  );
  const tencel = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-KN-099', 'Kain Tencel', 'Olive')
  );
  assert.ok(tencel);
  assert.equal(tencel.stokTersedia, 50);
  assert.equal(tencel.nilaiStok, 5500000);
});

test('buatCatatanBalancing & terapkanBatchBalancing mendukung stock opname berkali-kali termasuk selisih 0 dan melacak tanggal & PIC', () => {
  const posisi = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    RIWAYAT_BALANCING_AWAL,
    SEED_RAW_MATERIAL
  );
  const crepe = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-KN-014', 'Kain Crepe', 'Black')
  )!;
  const kancing = posisi.find(
    (p) => p.materialKey === buatMaterialKey('MT-AK-011', 'Kancing Kaca', 'Merah')
  )!;

  assert.equal(crepe.jumlahOpname, 1);
  assert.equal(crepe.lastBalancedDate, '2026-09-25');
  assert.equal(crepe.lastBalancedBy, 'Jan Chun Siong');

  // Input negatif tetap ditolak, tetapi stok sama (selisih 0 / Seimbang) tetap tercatat
  assert.equal(buatCatatanBalancing(crepe, -5, 'Stock Opname', 'Siong'), null);
  const catatanSeimbang = buatCatatanBalancing(
    crepe,
    crepe.stokTersedia,
    'Stock Opname',
    'Lina Wijaya',
    'Sesuai rak',
    new Date('2026-09-29T09:15:00'),
    'bal-seimbang-1',
    '2026-09-29'
  );
  assert.ok(catatanSeimbang);
  assert.equal(catatanSeimbang.selisih, 0);
  assert.equal(catatanSeimbang.nilaiSelisih, 0);
  assert.equal(catatanSeimbang.tanggal, '2026-09-29');
  assert.equal(catatanSeimbang.pic, 'Lina Wijaya');

  const now = new Date('2026-10-01T10:30:00');
  const batch = terapkanBatchBalancing(
    posisi,
    {
      [crepe.materialKey]: {
        stokFisikStr: '88',
        alasan: 'Susut / Cutting Waste',
        catatan: 'Sisa roll menyusut',
      },
      [kancing.materialKey]: {
        stokFisikStr: '205',
        alasan: 'Stock Opname',
        catatan: 'Tambahan dari rak cadangan',
      },
    },
    'Samuel Hartono',
    now,
    '2026-10-01'
  );

  assert.equal(batch.length, 2);
  const recFabric = batch.find((b) => b.materialKey === crepe.materialKey)!;
  assert.equal(recFabric.selisih, -7);
  assert.equal(recFabric.nilaiSelisih, -7 * 92000);

  const recAcc = batch.find((b) => b.materialKey === kancing.materialKey)!;
  assert.equal(recAcc.selisih, 15);
  assert.equal(recAcc.nilaiSelisih, 15 * 800);

  // Setelah opname ke-2 dan ke-3 diterapkan, jumlahOpname bertambah & tanggal/PIC terbaru terupdate
  const posisiSesudah = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    [...batch, catatanSeimbang, ...RIWAYAT_BALANCING_AWAL],
    SEED_RAW_MATERIAL
  );
  const crepeSesudah = posisiSesudah.find((p) => p.materialKey === crepe.materialKey)!;
  const kancingSesudah = posisiSesudah.find((p) => p.materialKey === kancing.materialKey)!;
  assert.equal(crepeSesudah.stokTersedia, 88);
  assert.equal(crepeSesudah.jumlahOpname, 3);
  assert.equal(crepeSesudah.lastBalancedDate, '2026-10-01');
  assert.equal(crepeSesudah.lastBalancedBy, 'Samuel Hartono');
  assert.equal(kancingSesudah.stokTersedia, 205);
  assert.equal(kancingSesudah.jumlahOpname, 2);
  assert.equal(kancingSesudah.lastBalancedBy, 'Samuel Hartono');
});

test('hitungRingkasanDashboardRawMaterial & daftarInboundPoRawMaterial merangkum KPI dan mengurutkan alert habis di atas', () => {
  const posisi = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    RIWAYAT_BALANCING_AWAL,
    SEED_RAW_MATERIAL
  );
  const ringkasan = hitungRingkasanDashboardRawMaterial(posisi);
  const inbound = daftarInboundPoRawMaterial(KARTU_APPROVAL_CONTOH);

  assert.equal(ringkasan.totalSku, ringkasan.fabric.totalSku + ringkasan.accessories.totalSku);
  assert.equal(ringkasan.totalNilaiStok, ringkasan.fabric.nilaiStok + ringkasan.accessories.nilaiStok);
  assert.equal(
    ringkasan.totalPerluPerhatian,
    ringkasan.totalHabis + ringkasan.totalMenipis
  );
  assert.ok(ringkasan.daftarAlert.length > 0);
  // Item paling atas di alert harus berstatus 'habis'
  assert.equal(ringkasan.daftarAlert[0].status, 'habis');
  // PO inbound tidak boleh memasukkan Jasa Jahit
  assert.equal(
    inbound.some((i) => i.kode === 'MT-PF-003'),
    false
  );
  assert.ok(inbound.length >= 6);
});
