import test from 'node:test';
import assert from 'node:assert/strict';

// Env diatur sebelum modul dimuat (env.js membaca saat import). Tes ini tidak butuh database.
process.env.JWT_SECRET ??= 'test-secret';
process.env.AI_SERVICE_URL = 'http://ai.test/';

const {
  roundUpToLot, buildUsageSeries, buildAiRecords, baselineForecast, mapAiPredictions, assembleItems,
} = await import('../src/services/ingredientForecast.service.js');
const { callAi, AiServiceError } = await import('../src/services/aiClient.service.js');
const { buildFallbackInsight } = await import('../src/services/insight.service.js');

const ayam = { id: 1, code: 'ayam_paha', aiCode: 'B02', name: 'Ayam paha', unit: 'potong', unitCost: 3100, purchaseLot: 2 };
const tahu = { id: 2, code: 'tahu', aiCode: 'B19', name: 'Tahu', unit: 'potong', unitCost: 900, purchaseLot: 20 };
const ingredients = [ayam, tahu];

test('roundUpToLot membulatkan ke atas sesuai kemasan, tidak pernah negatif', () => {
  assert.equal(roundUpToLot(41, 20), 60);
  assert.equal(roundUpToLot(40, 20), 40);
  assert.equal(roundUpToLot(40.0000001, 20), 40); // galat desimal tidak menambah satu kemasan
  assert.equal(roundUpToLot(-5, 2), 0);
  assert.equal(roundUpToLot(2.34, 0), 2.3);
});

test('buildUsageSeries: tanggal yang ada datanya dianggap lengkap, bahan yang tidak muncul = 0', () => {
  const rows = [
    { date: '2026-12-01', ingredientId: 1, quantity: 30, source: 'harian' },
    { date: '2026-12-01', ingredientId: 1, quantity: 2.25, source: 'harian' },
    { date: '2026-12-02', ingredientId: 2, quantity: 50, source: 'shift' },
    { date: '2026-12-03', ingredientId: null, quantity: 0, source: 'shift' }, // hari tanpa pemakaian
  ];
  const { dates, series, sources } = buildUsageSeries(ingredients, rows);
  assert.deepEqual(dates, ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(series.get(1), [32.3, 0, 0]);
  assert.deepEqual(series.get(2), [0, 50, 0]);
  assert.equal(sources.get('2026-12-02'), 'shift');
});

test('buildAiRecords mengikuti format HistoryRecordInput AI service', () => {
  const usage = buildUsageSeries(ingredients, [{ date: '2026-12-01', ingredientId: 1, quantity: 30, source: 'harian' }]);
  const records = buildAiRecords(ingredients, usage, [{ date: '2026-12-01', paket: 90, tanpaNasi: 10 }]);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], {
    tanggal_operasional: '2026-12-01',
    kode_bahan: 'B02',
    nama_bahan: 'Ayam paha',
    satuan_stok: 'potong',
    lot_beli_satuan_stok: 2,
    harga_per_satuan_stok: 3100,
    kebutuhan_stok_harian: 30,
    is_libur: 0,
    rasio_tanpa_nasi: 0.1,
  });
  assert.equal(records[1].kode_bahan, 'B19');
  assert.equal(records[1].kebutuhan_stok_harian, 0);
});

test('baselineForecast: rata-rata 7 hari × faktor hari', () => {
  // 14 hari: Sabtu & Minggu 40, hari lain 20 (2026-11-16 = Senin)
  const dates = Array.from({ length: 14 }, (_, i) => `2026-11-${String(16 + i).padStart(2, '0')}`);
  const values = dates.map((d) => ([0, 6].includes(new Date(`${d}T00:00:00`).getDay()) ? 40 : 20));
  const usage = { dates, series: new Map([[1, values]]) };
  const result = baselineForecast([ayam], usage, '2026-11-30', 2).get(1); // Senin, Selasa
  const ma = (20 * 5 + 40 * 2) / 7;
  const factor = 20 / ((20 * 10 + 40 * 4) / 14);
  assert.equal(result[0].date, '2026-11-30');
  assert.equal(result[0].quantity, Math.round(ma * factor * 10) / 10);
});

test('mapAiPredictions memetakan kode B ke bahan dan mengabaikan kode asing', () => {
  const body = {
    model_used: 'HistGradientBoosting (Tuned)',
    data: [
      { kode_bahan: 'B02', prediksi_harian: [{ hari_ke: 2, tanggal_prediksi: '2026-12-04', prediksi_kebutuhan: 31.26 }, { hari_ke: 1, tanggal_prediksi: '2026-12-03', prediksi_kebutuhan: -1 }] },
      { kode_bahan: 'B99', prediksi_harian: [] },
    ],
  };
  const result = mapAiPredictions(body, ingredients, 3);
  assert.deepEqual(result.get(1), [{ date: '2026-12-03', quantity: 0 }, { date: '2026-12-04', quantity: 31.3 }]);
  assert.equal(result.has(2), false);
  assert.throws(() => mapAiPredictions({ foo: 1 }, ingredients, 3), AiServiceError);
});

test('assembleItems: jumlah beli = kebutuhan − stok, dibulatkan ke kemasan; stok tidak diketahui → null', () => {
  const predictions = new Map([
    [1, [{ date: 'a', quantity: 30 }, { date: 'b', quantity: 31 }]],
    [2, [{ date: 'a', quantity: 10 }]],
  ]);
  const [a, t] = assembleItems(ingredients, predictions, new Map([[1, 50]]));
  assert.equal(a.totalNeed, 61);
  assert.equal(a.toBuy, 12); // 11 → kemasan 2
  assert.equal(t.currentStock, null);
  assert.equal(t.toBuy, null);
});

test('callAi: sukses, HTTP error, dan server mati menjadi pesan yang jelas', async () => {
  const ok = await callAi('/x', { fetchImpl: async (url) => {
    assert.equal(url, 'http://ai.test/x'); // garis miring di akhir AI_SERVICE_URL dibuang
    return new Response(JSON.stringify({ hello: 1 }), { status: 200 });
  } });
  assert.deepEqual(ok, { hello: 1 });

  await assert.rejects(
    callAi('/x', { fetchImpl: async () => new Response(JSON.stringify({ detail: 'Model belum ada' }), { status: 503 }) }),
    { name: 'AiServiceError', message: 'AI service mengembalikan HTTP 503: Model belum ada' },
  );
  await assert.rejects(
    callAi('/x', { fetchImpl: async () => { throw new TypeError('fetch failed'); } }),
    { name: 'AiServiceError', message: 'AI service tidak dapat dihubungi' },
  );
  await assert.rejects(
    callAi('/x', {
      timeoutMs: 20,
      // timer AbortSignal.timeout tidak menahan event loop; timer ini menjaga tes tetap hidup sampai abort
      fetchImpl: (_u, { signal }) => new Promise((_, rej) => {
        const keepAlive = setTimeout(() => {}, 1000);
        signal.addEventListener('abort', () => { clearTimeout(keepAlive); rej(signal.reason); });
      }),
    }),
    { name: 'AiServiceError', message: 'AI service tidak merespons dalam 1 detik' },
  );
  await assert.rejects(
    callAi('/x', { fetchImpl: async () => new Response('<html>', { status: 200 }) }),
    { message: 'Format respons AI service tidak valid' },
  );
});

test('buildFallbackInsight hanya memakai angka dari prediksi', () => {
  const forecast = {
    horizonDays: 3,
    items: [
      { name: 'Tahu', unit: 'potong', predictions: [{ date: '2026-12-18', quantity: 64 }], totalNeed: 200, currentStock: 52, toBuy: 160 },
      { name: 'Ikan gurami', unit: 'ekor', predictions: [{ date: '2026-12-18', quantity: 3 }], totalNeed: 10, currentStock: 12, toBuy: 0 },
    ],
  };
  const text = buildFallbackInsight(forecast);
  assert.match(text, /mulai 2026-12-18 \(3 hari\)/);
  assert.match(text, /Beli Tahu 160 potong \(kebutuhan 200, stok 52\)/);
  assert.match(text, /Stok masih cukup: Ikan gurami/);
  assert.match(buildFallbackInsight({ horizonDays: 3, items: [] }), /Belum ada data prediksi/);
});
