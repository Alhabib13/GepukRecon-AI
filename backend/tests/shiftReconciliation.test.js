import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateShiftReconciliation,
  calculateTheoreticalUsage,
  calculateCash,
} from '../src/services/shiftReconciliation.service.js';

const ayam = (over = {}) => ({
  ingredientId: 1, ingredientName: 'Ayam paha', unit: 'potong',
  openingStock: 300, stockIn: 0, physicalStock: 87,
  tolerancePercent: 2, toleranceMinUnit: 1, unitCost: 3100, ...over,
});
const menus = new Map([[1, { name: 'Paket Ayam Paha', price: 10000 }], [2, { name: 'Es Teh', price: 3000 }]]);
const recipes = [{ menuId: 1, ingredientId: 1, quantity: 1 }];
const run = (o = {}) =>
  calculateShiftReconciliation({
    stocks: [ayam(o.stock)], sales: o.sales ?? [{ menuId: 1, quantity: 200 }], recipes,
    adjustments: o.adjustments ?? [], menus, cash: o.cash ?? {},
  });

test('contoh toko: stok awal 300, terjual 200, fisik 87 → selisih -13', () => {
  const r = run().stocks[0];
  assert.equal(r.theoreticalUsed, 200);
  assert.equal(r.expectedStock, 100);
  assert.equal(r.difference, -13);
  assert.equal(r.differencePercent, -6.5);
  assert.equal(r.differenceValue, -40300);
  assert.equal(r.direction, 'KURANG');
  assert.equal(r.status, 'DISCREPANCY');
});

test('selisih kecil masih dalam toleransi (2% × 200 = 4)', () => {
  assert.equal(run({ stock: { physicalStock: 96 } }).stocks[0].status, 'MATCH'); // -4
  assert.equal(run({ stock: { physicalStock: 95 } }).stocks[0].status, 'DISCREPANCY'); // -5
});

test('penyesuaian beralasan mengurangi selisih', () => {
  const r = run({ stock: { physicalStock: 87 }, adjustments: [{ ingredientId: 1, quantity: 10 }] }).stocks[0];
  assert.equal(r.expectedStock, 90);
  assert.equal(r.difference, -3);
  assert.equal(r.status, 'MATCH');
});

test('stok masuk ikut dihitung', () => {
  const r = run({ stock: { stockIn: 50, physicalStock: 150 } }).stocks[0];
  assert.equal(r.expectedStock, 150);
  assert.equal(r.status, 'MATCH');
});

test('toleransi minimum satuan berlaku saat tidak ada penjualan', () => {
  const none = { sales: [], stock: { openingStock: 10 } };
  assert.equal(run({ ...none, stock: { openingStock: 10, physicalStock: 9 } }).stocks[0].status, 'MATCH');
  assert.equal(run({ ...none, stock: { openingStock: 10, physicalStock: 8 } }).stocks[0].status, 'DISCREPANCY');
});

test('stok lebih dari seharusnya → arah LEBIH', () => {
  const r = run({ stock: { physicalStock: 110 } }).stocks[0];
  assert.equal(r.direction, 'LEBIH');
  assert.equal(r.status, 'DISCREPANCY');
});

test('menu tanpa resep dilaporkan sebagai tidak terlacak', () => {
  const r = run({ sales: [{ menuId: 1, quantity: 200 }, { menuId: 2, quantity: 30 }] });
  assert.deepEqual(r.untrackedMenus, [{ menuId: 2, menuName: 'Es Teh', quantity: 30 }]);
  assert.equal(r.cash.salesTotalComputed, 2090000);
});

test('stok seharusnya negatif memunculkan peringatan', () => {
  const r = run({ stock: { openingStock: 100, physicalStock: 0 } });
  assert.equal(r.warnings.length, 1);
});

test('theoretical usage menjumlahkan beberapa menu', () => {
  const used = calculateTheoreticalUsage(
    [{ menuId: 1, quantity: 2 }, { menuId: 3, quantity: 4 }],
    [{ menuId: 1, ingredientId: 9, quantity: 0.5 }, { menuId: 3, ingredientId: 9, quantity: 0.25 }],
  );
  assert.equal(used.get(9), 2);
});

test('kas: validasi silang dan uang tunai dengan toleransi Rp10.000', () => {
  assert.equal(calculateCash({ salesTotalComputed: 2000000, cashierTotalReported: 2010000 }).status, 'MATCH');
  assert.equal(calculateCash({ salesTotalComputed: 2000000, cashierTotalReported: 2010001 }).status, 'DISCREPANCY');
  const c = calculateCash({ salesTotalComputed: 0, cashExpected: 1500000, cashCounted: 1440000 });
  assert.equal(c.cashDifference, -60000);
  assert.equal(c.status, 'DISCREPANCY');
  assert.equal(calculateCash({ salesTotalComputed: 0 }).status, null);
});

test('status keseluruhan DISCREPANCY bila stok atau kas bermasalah', () => {
  assert.equal(run({ stock: { physicalStock: 100 }, cash: { cashExpected: 100, cashCounted: 100 } }).summary.overallStatus, 'MATCH');
  assert.equal(run({ stock: { physicalStock: 100 }, cash: { cashExpected: 100000, cashCounted: 50000 } }).summary.overallStatus, 'DISCREPANCY');
  assert.equal(run().summary.overallStatus, 'DISCREPANCY');
});
