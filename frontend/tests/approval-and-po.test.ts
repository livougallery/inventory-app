import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KARTU_APPROVAL_CONTOH,
  buatKartuApproval,
  cariApprovalUntukKartu,
  hitungAmountApproval,
  inisialApproval,
  prefillApprovalDariKartu,
  progressStageApproval,
  ringkasDatangApproval,
  selesaikanValidasiKartu,
  stageBerikutnyaApproval,
} from '../src/lib/approvalStore';
import { MASTER_MATERIAL, PIC } from '../src/lib/materialCatalog';
import {
  buatGrupMaterialKosong,
  daftarPicUnik,
  daftarVendorFallback,
  flattenGrupKeBarisItem,
  formatTanggalPo,
  generateNextNoPo,
  hitungRingkasanNota,
  tambahVariasiKeGrup,
  todayIsoDate,
} from '../src/lib/materialPoHelpers';
import { turunkanBarisMaterialDariApproval } from '../src/lib/materialFromApproval';

test('Approval stage progression and progress percentage match 4-column Kanban', () => {
  assert.equal(progressStageApproval('review-approval'), 25);
  assert.equal(progressStageApproval('awaiting-payment'), 50);
  assert.equal(progressStageApproval('receive-confirmation'), 75);
  assert.equal(progressStageApproval('data-verification-validation'), 100);

  assert.equal(stageBerikutnyaApproval('review-approval'), 'awaiting-payment');
  assert.equal(stageBerikutnyaApproval('awaiting-payment'), 'receive-confirmation');
  assert.equal(stageBerikutnyaApproval('receive-confirmation'), 'data-verification-validation');
  assert.equal(stageBerikutnyaApproval('data-verification-validation'), null);
});

test('All 8 Material Fulfillment POs are migrated into KARTU_APPROVAL_CONTOH alongside existing approvals', () => {
  const poCards = KARTU_APPROVAL_CONTOH.filter((k) => k.noPo?.startsWith('PO-2026-'));
  assert.equal(poCards.length, 8);
  assert.equal(KARTU_APPROVAL_CONTOH.length, 11);

  const po1 = KARTU_APPROVAL_CONTOH.find((k) => k.noPo === 'PO-2026-0001');
  assert.ok(po1);
  assert.equal(po1.vendor, 'Toko Kain Makmur');
  assert.equal(po1.amount, 17000000);
  assert.deepEqual(ringkasDatangApproval(po1), { sudah: 0, totalBaris: 2, lengkap: false });

  const po7 = KARTU_APPROVAL_CONTOH.find((k) => k.noPo === 'PO-2026-0007');
  assert.ok(po7);
  assert.equal(po7.tervalidasi, true);
  assert.deepEqual(ringkasDatangApproval(po7), { sudah: 1, totalBaris: 1, lengkap: true });
});

test('cariApprovalUntukKartu ignores Material POs that share a Production workcode', () => {
  // PO-2026-0005 shares PDFF_CSC-BLS-05_B-01_PRDN with Livia Blouse (p-07),
  // but is a Material PO — so Production Fulfillment lookup must NOT match it.
  const ketemu = cariApprovalUntukKartu(
    KARTU_APPROVAL_CONTOH,
    'p-07',
    'PDFF_CSC-BLS-05_B-01_PRDN'
  );
  assert.equal(ketemu, undefined);

  // Rowe Tee (p-10) must match its own Production approval (apr-seed-03), not PO-2026-0008.
  const rowe = cariApprovalUntukKartu(
    KARTU_APPROVAL_CONTOH,
    'p-10',
    'PDFF_CSC-TEE-11_B-00_PRDN'
  );
  assert.equal(rowe?.id, 'apr-seed-03');
  assert.equal(rowe?.tervalidasi, true);
});

test('prefillApprovalDariKartu maps Production and White Label cards accurately', () => {
  const prefillProd = prefillApprovalDariKartu(
    {
      id: 'p-07',
      productName: 'Livia Blouse',
      workcode: 'PDFF_CSC-BLS-05_B-01_PRDN',
      kategoriVendor: 'Inhouse',
      namaVendor: 'Livou',
      pic: 'Jan Chun Siong',
      tahapAkhir: {
        dateInvoiceProduct: '2026-09-15',
        flowTransaction: 'livou_transfer',
        totalPaymentProduct: 18500000,
      },
    },
    'production',
    'INV-LIVIA.pdf',
    null
  );
  assert.equal(prefillProd.mainCategory, 'PRODUCTION');
  assert.equal(prefillProd.subCategory, 'INHOUSE');
  assert.equal(prefillProd.vendor, 'Livou');
  assert.equal(prefillProd.amount, 18500000);
  assert.equal(prefillProd.paymentType, 'Transfer');
  assert.equal(prefillProd.invoiceName, 'INV-LIVIA.pdf');

  const prefillWl = prefillApprovalDariKartu(
    {
      id: 'w-05',
      productName: 'Iris Blouse',
      workcode: 'PDFF_CSC-BLS-22_B-02_WHLB',
      kategoriVendor: 'China',
      namaVendor: 'Haining Silk Co',
      pic: 'Jan Chun Siong',
      tahapAkhir: {
        dateInvoiceProduct: '2026-09-17',
        flowTransaction: 'reimbursement',
        totalPaymentProduct: 21000000,
      },
    },
    'whitelabel',
    null,
    null
  );
  assert.equal(prefillWl.mainCategory, 'WHITE LABEL');
  assert.equal(prefillWl.subCategory, 'CHINA');
  assert.equal(prefillWl.paymentType, 'Reimbursement');
  assert.equal(prefillWl.amount, 21000000);
});

test('buatKartuApproval & selesaikanValidasiKartu sync Finance Validate lookup', () => {
  const baru = buatKartuApproval(
    {
      tanggal: '2026-12-17',
      type: 'Procurement',
      division: 'PRODUCT',
      mainCategory: 'PRODUCTION',
      subCategory: 'INHOUSE',
      item: 'Livia Blouse',
      vendor: 'Livou',
      amount: 15000000,
      paymentType: 'Transfer',
      notes: 'Test approval',
      kartuId: 'p-07',
      workcode: 'PDFF_CSC-BLS-05_B-01_PRDN',
      sumber: 'production',
    },
    'apr-test-1'
  );

  assert.equal(baru.stage, 'review-approval');
  assert.equal(baru.tervalidasi, false);

  const divalidasi = selesaikanValidasiKartu(baru, {
    validatedBy: 'Finance Test',
    validatedAt: '2026-12-17',
    mutasiName: 'mutasi-livia.png',
  });
  assert.equal(divalidasi.stage, 'data-verification-validation');
  assert.equal(divalidasi.tervalidasi, true);
  assert.equal(divalidasi.mutasiName, 'mutasi-livia.png');

  const ketemu = cariApprovalUntukKartu(
    [...KARTU_APPROVAL_CONTOH, divalidasi],
    'p-07',
    'PDFF_CSC-BLS-05_B-01_PRDN'
  );
  assert.equal(ketemu?.id, 'apr-test-1');
  assert.equal(ketemu?.tervalidasi, true);
});

test('generateNextNoPo auto-increments sequential PO numbers from Approval Transactions', () => {
  const existing = KARTU_APPROVAL_CONTOH.map((k) => k.noPo).filter((n): n is string => Boolean(n));
  assert.equal(generateNextNoPo(existing, 2026), 'PO-2026-0009');
  assert.equal(generateNextNoPo([...existing, 'PO-2026-0009'], 2026), 'PO-2026-0010');
  assert.equal(generateNextNoPo([], 2026), 'PO-2026-0001');
});

test('todayIsoDate & formatTanggalPo handle today default and backdating', () => {
  const d = new Date(2026, 11, 17);
  assert.equal(todayIsoDate(d), '2026-12-17');
  assert.equal(formatTanggalPo('2026-12-17'), '17 Des 2026');
  assert.equal(formatTanggalPo('2026-08-05'), '5 Agu 2026');
});

test('daftarVendorFallback & daftarPicUnik produce clean deduplicated dropdown options', () => {
  const vendors = daftarVendorFallback(KARTU_APPROVAL_CONTOH, null);
  assert.ok(vendors.length >= 8);
  assert.ok(vendors.some((v) => v.nama === 'Toko Kain Makmur'));

  const pics = daftarPicUnik(PIC);
  assert.deepEqual(pics, ['Jan Chun Siong', 'Lina Wijaya', 'Samuel Hartono']);
});

test('1-nota multi-variation builder creates detailed BarisItem rows and exact totals', () => {
  const rayon = MASTER_MATERIAL[0];
  let grup = buatGrupMaterialKosong(1, 'kain', 101, rayon);
  grup.variasi[0] = { ...grup.variasi[0], varian: 'Black', qty: 50, harga: 80000 };
  grup = tambahVariasiKeGrup(grup, 102, rayon.varian_list);
  assert.equal(grup.variasi.length, 2);
  assert.equal(grup.variasi[1].varian, 'Ivory');
  assert.equal(grup.variasi[1].harga, 80000);
  grup.variasi[1].qty = 40;

  const ringkasan = hitungRingkasanNota([grup]);
  assert.equal(ringkasan.jumlahMaterial, 1);
  assert.equal(ringkasan.jumlahVariasi, 2);
  assert.equal(ringkasan.totalQty, 90);
  assert.equal(ringkasan.grandTotal, 7200000);

  const flat = flattenGrupKeBarisItem([grup]);
  assert.equal(flat.length, 2);
  assert.equal(flat[0].nama, 'Kain Rayon');
  assert.equal(flat[0].varian, 'Black');
  assert.equal(flat[1].nama, 'Kain Rayon');
  assert.equal(flat[1].varian, 'Ivory');
  assert.equal(flat[1].qty, 40);
});

test('buatKartuApproval persists Material PO fields, deduplicates multiple workcodes, and connects to Master Data Material', () => {
  const kartu = buatKartuApproval(
    {
      tanggal: '2026-12-17',
      type: 'Procurement',
      division: 'PRODUCT',
      mainCategory: 'MATERIAL',
      subCategory: 'KAIN',
      jenisMaterial: 'Roll',
      item: 'Kain Rayon',
      vendor: 'Toko Kain Makmur',
      amount: 7650000,
      paymentType: 'Transfer',
      notes: 'Order kain 1 nota',
      pic: 'Lina Wijaya',
      noPo: 'PO-2026-0009',
      tglPo: '2026-11-10',
      workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
      workcodes: [
        'PDFF_CSC-TOP-17_B-00_PRDN',
        'PDFF_CSC-TOP-09_B-00_PRDN',
        'PDFF_CSC-TOP-17_B-00_PRDN',
      ],
      materialItems: [
        { kode: 'MT-KN-001', nama: 'Kain Rayon', varian: 'Black', qty: 50, satuan: 'm', harga: 85000, datang: false },
        { kode: 'MT-KN-001', nama: 'Kain Rayon', varian: 'Ivory', qty: 40, satuan: 'm', harga: 85000, datang: true },
      ],
    },
    'apr-mat-1'
  );

  assert.equal(kartu.noPo, 'PO-2026-0009');
  assert.equal(kartu.tglPo, '2026-11-10');
  assert.equal(kartu.sumber, 'material');
  assert.deepEqual(kartu.workcodes, [
    'PDFF_CSC-TOP-17_B-00_PRDN',
    'PDFF_CSC-TOP-09_B-00_PRDN',
  ]);
  assert.equal(kartu.materialItems?.length, 2);
  assert.equal(inisialApproval('Lina Wijaya'), 'LW');
  assert.equal(inisialApproval('Siong'), 'SI');

  const divalidasi = selesaikanValidasiKartu(kartu, { validatedAt: '2026-11-12' });
  const masterRows = turunkanBarisMaterialDariApproval([divalidasi]);
  assert.equal(masterRows.length, 2);
  assert.equal(masterRows[0].kategori, 'fabric');
  assert.equal(masterRows[0].jenis, 'roll');
  assert.equal(masterRows[0].unit, 'meter');
  assert.equal(masterRows[0].supplier, 'Toko Kain Makmur');
  assert.equal(masterRows[0].workcode, 'PDFF_CSC-TOP-17_B-00_PRDN, PDFF_CSC-TOP-09_B-00_PRDN');
  assert.equal(masterRows[0].financeValidation, '2026-11-12');
  assert.equal(masterRows[0].lokasi, 'Livou HQ Office');
});

test('hitungAmountApproval & prefillApprovalDariKartu menghitung Amount otomatis dari Qty x Price / Qty', () => {
  assert.equal(hitungAmountApproval(96, 85000), 8160000);
  assert.equal(hitungAmountApproval(0, 85000), 0);
  assert.equal(hitungAmountApproval(96, -1000), 0);

  const prefill = prefillApprovalDariKartu(
    {
      id: 'p-07',
      productName: 'Livia Blouse',
      workcode: 'PDFF_CSC-BLS-05_B-01_PRDN',
      kategoriVendor: 'Inhouse',
      namaVendor: 'Livou',
      pic: 'Jan Chun Siong',
      detail: {
        warna: [
          {
            pcs: [
              { qty: 24 },
              { qty: 24 },
              { qty: 24 },
              { qty: 24 },
            ],
          },
        ],
        ongkosJahit: 45000,
      },
    },
    'production'
  );

  assert.equal(prefill.qty, 96);
  assert.equal(prefill.pricePerQty, 45000);
  assert.equal(prefill.amount, 4320000);

  const kartu = buatKartuApproval(
    {
      ...prefill,
      qty: 96,
      pricePerQty: 50000,
      amount: 0,
    },
    'apr-qty-test'
  );
  assert.equal(kartu.qty, 96);
  assert.equal(kartu.pricePerQty, 50000);
  assert.equal(kartu.amount, 4800000);
});
