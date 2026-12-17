import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PRICING_PERSEN,
  hitungPricingHargaJual,
  normalisasiPricingPersen,
  terapkanRoundingHarga,
} from '../src/pages/production-fulfillment/hpp';

test('hitungPricingHargaJual menghitung 6 komponen termasuk Margin dan rounding bawaan', () => {
  const hasil = hitungPricingHargaJual(100000);
  assert.equal(hasil.hpp, 100000);
  assert.deepEqual(hasil.persen, DEFAULT_PRICING_PERSEN);
  assert.equal(hasil.baris.length, 6);

  const byId = Object.fromEntries(hasil.baris.map((b) => [b.id, b.nominal]));
  assert.equal(byId.operasional, 15000);
  assert.equal(byId.manpower, 10000);
  assert.equal(byId.marketing, 15000);
  assert.equal(byId.creative, 10000);
  assert.equal(byId.marketplaceFee, 15000);
  assert.equal(byId.margin, 30000);

  assert.equal(hasil.totalPersen, 95);
  assert.equal(hasil.totalKomponen, 95000);
  assert.equal(hasil.hargaSebelumRounding, 195000);
  assert.equal(hasil.nominalRounding, 0);
  assert.equal(hasil.hargaJualFinal, 195000);
  assert.equal(hasil.persenEfektif, 195);
});

test('hitungPricingHargaJual menyesuaikan Margin, komponen desimal/nol, dan rounding ke atas Rp 1.000', () => {
  const hasil = hitungPricingHargaJual(108508, {
    operasional: 15,
    manpower: 10,
    marketing: 15,
    creative: 10,
    marketplaceFee: 15,
    margin: 30,
    roundingMode: 'ceil-1000',
  });

  assert.equal(hasil.totalPersen, 95);
  assert.equal(hasil.hargaSebelumRounding, 211590.6);
  assert.equal(hasil.hargaJualFinal, 212000);
  assert.equal(hasil.nominalRounding, 409.4);
  assert.equal(hasil.persenEfektif, 195.38);
});

test('terapkanRoundingHarga menangani semua mode rounding secara akurat', () => {
  assert.deepEqual(terapkanRoundingHarga(211590.6, 'none', 0), {
    hargaJualFinal: 211590.6,
    nominalRounding: 0,
  });
  assert.deepEqual(terapkanRoundingHarga(211590.6, 'ceil-1000', 0), {
    hargaJualFinal: 212000,
    nominalRounding: 409.4,
  });
  assert.deepEqual(terapkanRoundingHarga(211590.6, 'ceil-5000', 0), {
    hargaJualFinal: 215000,
    nominalRounding: 3409.4,
  });
  assert.deepEqual(terapkanRoundingHarga(211590.6, 'ceil-10000', 0), {
    hargaJualFinal: 220000,
    nominalRounding: 8409.4,
  });
  // Psikologis akhir 9.000
  assert.deepEqual(terapkanRoundingHarga(211590.6, 'psikologis-9000', 0), {
    hargaJualFinal: 219000,
    nominalRounding: 7409.4,
  });
  assert.deepEqual(terapkanRoundingHarga(189000, 'psikologis-9000', 0), {
    hargaJualFinal: 189000,
    nominalRounding: 0,
  });
  assert.deepEqual(terapkanRoundingHarga(189001, 'psikologis-9000', 0), {
    hargaJualFinal: 199000,
    nominalRounding: 9999,
  });
  assert.deepEqual(terapkanRoundingHarga(5000, 'psikologis-9000', 0), {
    hargaJualFinal: 9000,
    nominalRounding: 4000,
  });
  // Manual positif, negatif, dan clamp minimal 0
  assert.deepEqual(terapkanRoundingHarga(150200, 'manual', 1800), {
    hargaJualFinal: 152000,
    nominalRounding: 1800,
  });
  assert.deepEqual(terapkanRoundingHarga(150200, 'manual', -200), {
    hargaJualFinal: 150000,
    nominalRounding: -200,
  });
  assert.deepEqual(terapkanRoundingHarga(500, 'manual', -1000), {
    hargaJualFinal: 0,
    nominalRounding: -500,
  });
});

test('hitungPricingHargaJual mengembalikan nominal null saat HPP belum tersedia tetapi persentase dan rounding tetap terbaca', () => {
  const hasil = hitungPricingHargaJual(null, {
    marketing: 25,
    margin: 40,
    roundingMode: 'psikologis-9000',
  });
  assert.equal(hasil.hpp, null);
  assert.equal(hasil.persen.marketing, 25);
  assert.equal(hasil.persen.margin, 40);
  assert.equal(hasil.roundingMode, 'psikologis-9000');
  assert.equal(hasil.totalPersen, 115);
  assert.equal(hasil.totalKomponen, null);
  assert.equal(hasil.hargaSebelumRounding, null);
  assert.equal(hasil.nominalRounding, null);
  assert.equal(hasil.hargaJualFinal, null);
  assert.equal(hasil.persenEfektif, 215);
  assert.ok(hasil.baris.every((b) => b.nominal === null));
});

test('normalisasiPricingPersen menolak angka negatif/NaN dan mode rounding tidak dikenal', () => {
  const persen = normalisasiPricingPersen({
    operasional: -5,
    manpower: Number.NaN,
    marketing: 12.345,
    creative: 0,
    marketplaceFee: Infinity,
    margin: -10,
    roundingMode: 'tidak-ada' as never,
    roundingManual: Number.NaN,
  });
  assert.equal(persen.operasional, DEFAULT_PRICING_PERSEN.operasional);
  assert.equal(persen.manpower, DEFAULT_PRICING_PERSEN.manpower);
  assert.equal(persen.marketing, 12.35);
  assert.equal(persen.creative, 0);
  assert.equal(persen.marketplaceFee, DEFAULT_PRICING_PERSEN.marketplaceFee);
  assert.equal(persen.margin, DEFAULT_PRICING_PERSEN.margin);
  assert.equal(persen.roundingMode, DEFAULT_PRICING_PERSEN.roundingMode);
  assert.equal(persen.roundingManual, DEFAULT_PRICING_PERSEN.roundingManual);
});
