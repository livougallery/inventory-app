import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLOW_TRANSAKSI_APPROVAL,
  KARTU_APPROVAL_CONTOH,
  aksiLabelUntukKartu,
  buatKartuApproval,
  flowMetaApproval,
  inferFlowDariPaymentType,
  progressUntukKartu,
  stageBerikutnyaUntukKartu,
  stagesUntukFlow,
} from '../src/lib/approvalStore';
import {
  RIWAYAT_BALANCING_AWAL,
  SEED_RAW_MATERIAL,
  buatCatatanBalancing,
  buatMaterialKey,
  filterBarisBalancing,
  filterRiwayatBalancing,
  hitungHariSejakOpname,
  hitungJumlahStatusBalancing,
  hitungPosisiRawMaterial,
} from '../src/lib/rawMaterialBalanceStore';

test('Dynamic transaction flow: all 5 flows define exact steps and skip logic', () => {
  assert.equal(FLOW_TRANSAKSI_APPROVAL.length, 5);

  // Livou Transfer: full 4 steps
  assert.deepEqual(stagesUntukFlow('livou_transfer'), [
    'review-approval',
    'awaiting-payment',
    'receive-confirmation',
    'data-verification-validation',
  ]);
  assert.equal(
    stageBerikutnyaUntukKartu('review-approval', 'livou_transfer'),
    'awaiting-payment'
  );
  assert.equal(progressUntukKartu('review-approval', 'livou_transfer'), 25);

  // Saldo Shopee: skips Awaiting Payment (3 steps)
  assert.deepEqual(stagesUntukFlow('saldo_shopee'), [
    'review-approval',
    'receive-confirmation',
    'data-verification-validation',
  ]);
  assert.equal(
    stageBerikutnyaUntukKartu('review-approval', 'saldo_shopee'),
    'receive-confirmation'
  );
  assert.equal(
    aksiLabelUntukKartu('review-approval', 'saldo_shopee'),
    'Approve → Receive Confirmation'
  );
  assert.equal(progressUntukKartu('review-approval', 'saldo_shopee'), 33);
  assert.equal(progressUntukKartu('receive-confirmation', 'saldo_shopee'), 67);
  assert.equal(progressUntukKartu('data-verification-validation', 'saldo_shopee'), 100);

  // Reimbursement: skips Receive Confirmation (3 steps)
  assert.deepEqual(stagesUntukFlow('reimbursement'), [
    'review-approval',
    'awaiting-payment',
    'data-verification-validation',
  ]);
  assert.equal(
    stageBerikutnyaUntukKartu('awaiting-payment', 'reimbursement'),
    'data-verification-validation'
  );
  assert.equal(
    aksiLabelUntukKartu('awaiting-payment', 'reimbursement'),
    'Konfirmasi Bayar → Data Verification & Validation'
  );

  // Deposit Cash: skips Awaiting Payment (3 steps)
  assert.deepEqual(stagesUntukFlow('deposit_cash'), [
    'review-approval',
    'receive-confirmation',
    'data-verification-validation',
  ]);
  assert.equal(
    stageBerikutnyaUntukKartu('review-approval', 'deposit_cash'),
    'receive-confirmation'
  );

  // Saldo Lalamove: skips Awaiting Payment & Receive Confirmation (2 steps)
  assert.deepEqual(stagesUntukFlow('saldo_lalamove'), [
    'review-approval',
    'data-verification-validation',
  ]);
  assert.equal(
    stageBerikutnyaUntukKartu('review-approval', 'saldo_lalamove'),
    'data-verification-validation'
  );
  assert.equal(
    aksiLabelUntukKartu('review-approval', 'saldo_lalamove'),
    'Approve → Data Verification & Validation'
  );
  assert.equal(progressUntukKartu('review-approval', 'saldo_lalamove'), 50);
  assert.equal(
    stageBerikutnyaUntukKartu('data-verification-validation', 'saldo_lalamove'),
    null
  );
});

test('inferFlowDariPaymentType & buatKartuApproval assign and preserve flowTransaksi', () => {
  assert.equal(inferFlowDariPaymentType('Saldo Shopee'), 'saldo_shopee');
  assert.equal(inferFlowDariPaymentType('CO Shopee'), 'saldo_shopee');
  assert.equal(inferFlowDariPaymentType('Saldo Lalamove'), 'saldo_lalamove');
  assert.equal(inferFlowDariPaymentType('Reimbursement'), 'reimbursement');
  assert.equal(inferFlowDariPaymentType('Deposit Cash'), 'deposit_cash');
  assert.equal(inferFlowDariPaymentType('Cash'), 'deposit_cash');
  assert.equal(inferFlowDariPaymentType('Transfer'), 'livou_transfer');
  assert.equal(inferFlowDariPaymentType('Transfer', 'saldo_shopee'), 'saldo_shopee');

  const shopeeCard = buatKartuApproval(
    {
      tanggal: '2026-12-23',
      type: 'Procurement',
      division: 'PRODUCT',
      mainCategory: 'MATERIAL',
      subCategory: 'AKSESORIS',
      item: 'Pita Satin',
      vendor: 'Shopee Official',
      amount: 150000,
      paymentType: 'Saldo Shopee',
      notes: 'Checkout via saldo shopee',
    },
    'apr-shopee-1'
  );
  assert.equal(shopeeCard.flowTransaksi, 'saldo_shopee');
  assert.deepEqual(flowMetaApproval(shopeeCard.flowTransaksi).skippedLabels, [
    'Awaiting Payment',
  ]);

  // Seed data keeps 11 items and showcases multiple flows
  assert.equal(KARTU_APPROVAL_CONTOH.length, 11);
  assert.equal(
    KARTU_APPROVAL_CONTOH.find((k) => k.id === 'po-02')?.flowTransaksi,
    'saldo_shopee'
  );
  assert.equal(
    KARTU_APPROVAL_CONTOH.find((k) => k.id === 'po-05')?.flowTransaksi,
    'deposit_cash'
  );
  assert.equal(
    KARTU_APPROVAL_CONTOH.find((k) => k.id === 'po-08')?.flowTransaksi,
    'reimbursement'
  );
});

test('Balancing Raw Material status filters classify belum-opname, sudah-opname, ada-selisih, seimbang, >30 hari, and stock condition', () => {
  const posisiAwal = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    RIWAYAT_BALANCING_AWAL,
    SEED_RAW_MATERIAL
  );
  const rayonBlack = posisiAwal.find(
    (p) => p.materialKey === buatMaterialKey('MT-KN-001', 'Kain Rayon', 'Black')
  )!;
  const seimbangLog = buatCatatanBalancing(
    rayonBlack,
    rayonBlack.stokTersedia,
    'Stock Opname',
    'Lina Wijaya',
    'Cocok',
    new Date('2026-12-20T10:00:00'),
    'bal-eq-1',
    '2026-12-20'
  )!;

  const posisi = hitungPosisiRawMaterial(
    KARTU_APPROVAL_CONTOH,
    [seimbangLog, ...RIWAYAT_BALANCING_AWAL],
    SEED_RAW_MATERIAL
  );
  const todayIso = '2026-12-23';

  assert.equal(hitungHariSejakOpname('2026-12-20', todayIso), 3);
  assert.equal(hitungHariSejakOpname('2026-09-25', todayIso), 89);
  assert.equal(hitungHariSejakOpname(null, todayIso), null);

  const drafts = {
    [rayonBlack.materialKey]: { stokFisikStr: '35', alasan: 'Stock Opname', catatan: '' },
  };
  const counts = hitungJumlahStatusBalancing(posisi, drafts, todayIso);
  assert.equal(counts.semua, posisi.length);
  assert.equal(counts['sudah-opname'], 3);
  assert.equal(counts['belum-opname'], posisi.length - 3);
  assert.equal(counts['ada-selisih'], 2);
  assert.equal(counts.seimbang, 1);
  assert.equal(counts['kadaluarsa-30'], 2);
  assert.equal(counts.diubah, 1);

  const onlySelisih = filterBarisBalancing(posisi, {
    kategori: 'semua',
    statusOpname: 'ada-selisih',
    search: '',
    drafts,
    todayIso,
  });
  assert.equal(onlySelisih.length, 2);
  assert.ok(onlySelisih.every((i) => i.lastBalancedSelisih !== 0));

  const onlySeimbang = filterBarisBalancing(posisi, {
    kategori: 'semua',
    statusOpname: 'seimbang',
    search: '',
    drafts,
    todayIso,
  });
  assert.equal(onlySeimbang.length, 1);
  assert.equal(onlySeimbang[0].materialKey, rayonBlack.materialKey);

  const onlyOver30 = filterBarisBalancing(posisi, {
    kategori: 'semua',
    statusOpname: 'kadaluarsa-30',
    search: '',
    drafts,
    todayIso,
  });
  assert.equal(onlyOver30.length, 2);

  const onlyHabis = filterBarisBalancing(posisi, {
    kategori: 'semua',
    statusOpname: 'semua',
    statusStok: 'habis',
    search: '',
    drafts,
    todayIso,
  });
  assert.ok(onlyHabis.length >= 1);
  assert.ok(onlyHabis.every((i) => i.status === 'habis'));

  // Riwayat filter
  const riwayat = [seimbangLog, ...RIWAYAT_BALANCING_AWAL];
  assert.equal(
    filterRiwayatBalancing(riwayat, {
      kategori: 'semua',
      statusRiwayat: 'surplus',
      search: '',
    }).length,
    1
  );
  assert.equal(
    filterRiwayatBalancing(riwayat, {
      kategori: 'semua',
      statusRiwayat: 'kurang',
      search: '',
    }).length,
    1
  );
  assert.equal(
    filterRiwayatBalancing(riwayat, {
      kategori: 'semua',
      statusRiwayat: 'seimbang',
      search: '',
    }).length,
    1
  );
});
