import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEED_ACTIVITY_LOGS,
  filterActivityLogs,
  formatDateGroupLabel,
  getActorInitials,
  groupActivityByDate,
  paginateActivityLogs,
} from '../src/lib/activityLogStore';
import {
  buatPayloadQrReceive,
  parsePayloadQrReceive,
  prosesScanQrReceive,
  type BarisQrTarget,
} from '../src/lib/qrReceive';

test('getActorInitials produces 2-letter uppercase monograms', () => {
  assert.equal(getActorInitials('Sistem / tanpa sesi'), 'ST');
  assert.equal(getActorInitials('Admin Lokal'), 'AL');
  assert.equal(getActorInitials('Jan Chun Siong'), 'JC');
  assert.equal(getActorInitials('Siong'), 'SI');
  assert.equal(getActorInitials(''), 'SY');
});

test('formatDateGroupLabel labels today, yesterday, and older dates in Indonesian', () => {
  assert.equal(formatDateGroupLabel('2026-12-22', '2026-12-22'), 'Hari ini · 22 Des 2026');
  assert.equal(formatDateGroupLabel('2026-12-21', '2026-12-22'), 'Kemarin · 21 Des 2026');
  assert.equal(formatDateGroupLabel('2026-12-19', '2026-12-22'), '19 Des 2026');
});

test('filterActivityLogs filters by pageKey, actionType, and search keyword', () => {
  const aprLogs = filterActivityLogs(SEED_ACTIVITY_LOGS, {
    pageKey: '/modul/approval-transactions',
  });
  assert.ok(aprLogs.length >= 2);
  assert.ok(aprLogs.every((l) => l.pageKey === '/modul/approval-transactions'));

  const deleteOnly = filterActivityLogs(aprLogs, { actionType: 'delete' });
  assert.equal(deleteOnly.length, 1);
  assert.equal(deleteOnly[0].actor, 'Sistem / tanpa sesi');

  const searchPo = filterActivityLogs(aprLogs, { search: 'PO-2026-0009' });
  assert.equal(searchPo.length, 1);
  assert.equal(searchPo[0].actionType, 'create');
});

test('groupActivityByDate groups newest dates first and paginateActivityLogs slices safely', () => {
  const aprLogs = filterActivityLogs(SEED_ACTIVITY_LOGS, {
    pageKey: '/modul/approval-transactions',
  });
  const groups = groupActivityByDate(aprLogs);
  assert.ok(groups.length >= 1);
  for (let i = 1; i < groups.length; i += 1) {
    assert.ok(groups[i - 1].dateKey >= groups[i].dateKey);
  }

  const page1 = paginateActivityLogs(SEED_ACTIVITY_LOGS, 1, 5);
  assert.equal(page1.items.length, 5);
  assert.equal(page1.page, 1);
  assert.ok(page1.totalPages >= 3);

  const clamped = paginateActivityLogs(SEED_ACTIVITY_LOGS, 999, 5);
  assert.equal(clamped.page, clamped.totalPages);
});

test('buatPayloadQrReceive and parsePayloadQrReceive round-trip compact and JSON formats', () => {
  const payload = buatPayloadQrReceive('PDFF_CSC-TOP-17_B-00_PRDN', 'Black|M');
  assert.equal(payload, 'LVQR|PDFF_CSC-TOP-17_B-00_PRDN|Black|M');
  assert.deepEqual(parsePayloadQrReceive(payload), {
    workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
    kunci: 'Black|M',
  });

  assert.deepEqual(
    parsePayloadQrReceive('{"workcode":"PDFF_CSC-TOP-17_B-00_PRDN","kunci":"White|S"}'),
    {
      workcode: 'PDFF_CSC-TOP-17_B-00_PRDN',
      kunci: 'White|S',
    }
  );

  assert.equal(parsePayloadQrReceive('random-text'), null);
  assert.equal(parsePayloadQrReceive('LVQR|ONLYONE'), null);
});

const SAMPLE_BARIS: BarisQrTarget[] = [
  {
    kunci: 'Black|M',
    warna: 'Black',
    ukuran: 'M',
    plan: 20,
    sudahDatang: 8,
    datang: 0,
    masuk: 8,
    sisa: 12,
  },
  {
    kunci: 'White|L',
    warna: 'White',
    ukuran: 'L',
    plan: 10,
    sudahDatang: 10,
    datang: 0,
    masuk: 10,
    sisa: 0,
  },
];

test('prosesScanQrReceive increments matched variant and flags over-plan scans', () => {
  const payload = buatPayloadQrReceive('PDFF_CSC-TOP-17_B-00_PRDN', 'Black|M');
  const first = prosesScanQrReceive(
    payload,
    'PDFF_CSC-TOP-17_B-00_PRDN',
    SAMPLE_BARIS,
    {},
    5
  );
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.nilaiSebelum, 0);
    assert.equal(first.nilaiBaru, 5);
    assert.equal(first.sisaSetelah, 7);
    assert.equal(first.melebihiPlan, false);
  }

  const second = prosesScanQrReceive(
    payload,
    'PDFF_CSC-TOP-17_B-00_PRDN',
    SAMPLE_BARIS,
    { 'Black|M': 10 },
    4
  );
  assert.equal(second.ok, true);
  if (second.ok) {
    assert.equal(second.nilaiSebelum, 10);
    assert.equal(second.nilaiBaru, 14);
    assert.equal(second.sisaSetelah, 0);
    assert.equal(second.melebihiPlan, true);
  }
});

test('prosesScanQrReceive rejects empty, malformed, mismatched workcode, and unknown variant', () => {
  const empty = prosesScanQrReceive('', 'PDFF_CSC-TOP-17_B-00_PRDN', SAMPLE_BARIS, {});
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.kodeError, 'kosong');

  const malformed = prosesScanQrReceive('BAD-CODE', 'PDFF_CSC-TOP-17_B-00_PRDN', SAMPLE_BARIS, {});
  assert.equal(malformed.ok, false);
  if (!malformed.ok) assert.equal(malformed.kodeError, 'format');

  const wrongWc = prosesScanQrReceive(
    'LVQR|PDFF_OTHER_WORKCODE|Black|M',
    'PDFF_CSC-TOP-17_B-00_PRDN',
    SAMPLE_BARIS,
    {}
  );
  assert.equal(wrongWc.ok, false);
  if (!wrongWc.ok) assert.equal(wrongWc.kodeError, 'workcode_beda');

  const unknownVar = prosesScanQrReceive(
    'LVQR|PDFF_CSC-TOP-17_B-00_PRDN|Red|XL',
    'PDFF_CSC-TOP-17_B-00_PRDN',
    SAMPLE_BARIS,
    {}
  );
  assert.equal(unknownVar.ok, false);
  if (!unknownVar.ok) assert.equal(unknownVar.kodeError, 'varian_tidak_ada');
});
