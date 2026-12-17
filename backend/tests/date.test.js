import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayOfWeek, todayISO } from '../src/utils/date.js';

test('todayISO memakai WIB, bukan zona waktu server', () => {
  // 17 Des 2026 23.30 UTC = 18 Des 2026 06.30 WIB
  assert.equal(todayISO(new Date('2026-12-17T23:30:00Z')), '2026-12-18');
  // 17 Des 2026 16.59 UTC = 17 Des 2026 23.59 WIB
  assert.equal(todayISO(new Date('2026-12-17T16:59:00Z')), '2026-12-17');
});

test('addDays melewati batas bulan dan tahun', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-12-17', 0), '2026-12-17');
});

test('dayOfWeek: 0 = Minggu', () => {
  assert.equal(dayOfWeek('2026-12-20'), 0); // Minggu
  assert.equal(dayOfWeek('2026-12-17'), 4); // Kamis
});
