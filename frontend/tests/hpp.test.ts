import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRICING_PERSEN,
  hitungPricingHargaJual,
  normalisasiPricingPersen,
} from '../src/pages/production-fulfillment/hpp.ts';

test('hitungPricingHargaJual menghitung nominal otomatis dari HPP × persentase komponen bawaan', () => {
  const hasil = hitungPricingHargaJual(100000);
  assert.equal(hasil.hpp, 100000);
  assert.deepEqual(hasil.persen, DEFAULT_PRICING_PERSEN);
  assert.equal(hasil.baris.length, 5);

  const byId = Object.fromEntries(hasil.baris.map((b) => [b.id, b.nominal]));
  assert.equal(byId.operasional, 15000);
  assert.equal(byId.manpower, 10000);
  assert.equal(byId.marketing, 15000);
  assert.equal(byId.creative, 10000);
  assert.equal(byId.marketplaceFee, 15000);

  assert.equal(hasil.totalPersen, 65);
  assert.equal(hasil.totalKomponen, 65000);
  assert.equal(hasil.hargaJualFinal, 165000);
});

test('hitungPricingHargaJual menyesuaikan nominal dan harga jual final saat persentase diubah termasuk desimal dan nol', () => {
  const hasil = hitungPricingHargaJual(80000, {
    operasional: 20,
    manpower: 12.5,
    marketing: 0,
    creative: 7.5,
    marketplaceFee: 18,
  });

  const byId = Object.fromEntries(hasil.baris.map((b) => [b.id, b.nominal]));
  assert.equal(byId.operasional, 16000);
  assert.equal(byId.manpower, 10000);
  assert.equal(byId.marketing, 0);
  assert.equal(byId.creative, 6000);
  assert.equal(byId.marketplaceFee, 14400);

  assert.equal(hasil.totalPersen, 58);
  assert.equal(hasil.totalKomponen, 46400);
  assert.equal(hasil.hargaJualFinal, 126400);
});

test('hitungPricingHargaJual mengembalikan nominal null saat HPP belum tersedia tetapi persentase tetap terbaca', () => {
  const hasil = hitungPricingHargaJual(null, { marketing: 25 });
  assert.equal(hasil.hpp, null);
  assert.equal(hasil.persen.marketing, 25);
  assert.equal(hasil.totalPersen, 75);
  assert.equal(hasil.totalKomponen, null);
  assert.equal(hasil.hargaJualFinal, null);
  assert.ok(hasil.baris.every((b) => b.nominal === null));
});

test('normalisasiPricingPersen menolak angka negatif atau NaN dan kembali ke nilai bawaan', () => {
  const persen = normalisasiPricingPersen({
    operasional: -5,
    manpower: Number.NaN,
    marketing: 12.345,
    creative: 0,
    marketplaceFee: Infinity,
  });
  assert.equal(persen.operasional, DEFAULT_PRICING_PERSEN.operasional);
  assert.equal(persen.manpower, DEFAULT_PRICING_PERSEN.manpower);
  assert.equal(persen.marketing, 12.35);
  assert.equal(persen.creative, 0);
  assert.equal(persen.marketplaceFee, DEFAULT_PRICING_PERSEN.marketplaceFee);
});
