import * as aiData from '../models/aiData.model.js';
import { aiApi, isAiConfigured, AiServiceError } from './aiClient.service.js';
import { todayISO, addDays, dayOfWeek } from '../utils/date.js';

export const HISTORY_DAYS = 30;
/** Model AI memakai fitur lag 7 hari; dengan data lebih sedikit dari ini backend memakai baseline. */
export const MIN_AI_HISTORY_DAYS = 7;
const MA_WINDOW = 7;

const round1 = (v) => Math.round(v * 10) / 10;

/** Bulatkan ke atas ke kelipatan kemasan beli (mis. tahu per 20 potong). */
export function roundUpToLot(value, lot) {
  const v = Math.max(0, value);
  if (!lot || lot <= 0) return round1(v);
  // toleransi kecil agar 40.0000001 (galat desimal) tidak menjadi 60
  return round1(Math.ceil(v / lot - 1e-6) * lot) || 0; // || 0: hindari -0
}

/**
 * Susun deret pemakaian harian per bahan. Setiap tanggal yang punya data dianggap lengkap:
 * bahan yang tidak muncul di tanggal itu berarti 0 terpakai.
 * @returns {{ dates: string[], series: Map<number, number[]>, sources: Map<string, string> }}
 */
export function buildUsageSeries(ingredients, usageRows) {
  const dates = [...new Set(usageRows.map((r) => r.date))].sort();
  const index = new Map(dates.map((d, i) => [d, i]));
  const series = new Map(ingredients.map((ing) => [ing.id, new Array(dates.length).fill(0)]));
  const sources = new Map();
  for (const r of usageRows) {
    sources.set(r.date, r.source);
    if (r.ingredientId == null) continue;
    const s = series.get(r.ingredientId);
    if (s) s[index.get(r.date)] += Number(r.quantity) || 0;
  }
  for (const s of series.values()) for (let i = 0; i < s.length; i += 1) s[i] = round1(s[i]);
  return { dates, series, sources };
}

/** Records untuk `POST /api/v1/ai/predict-from-history` (format HistoryRecordInput milik AI service). */
export function buildAiRecords(ingredients, { dates, series }, salesMix = []) {
  const mix = new Map(salesMix.map((m) => [m.date, m]));
  const records = [];
  for (const ing of ingredients) {
    const values = series.get(ing.id);
    dates.forEach((date, i) => {
      const m = mix.get(date);
      const porsi = m ? Number(m.paket) + Number(m.tanpaNasi) : 0;
      records.push({
        tanggal_operasional: date,
        kode_bahan: ing.aiCode,
        nama_bahan: ing.name,
        satuan_stok: ing.unit,
        lot_beli_satuan_stok: Number(ing.purchaseLot) || 1,
        harga_per_satuan_stok: Number(ing.unitCost) || 0,
        kebutuhan_stok_harian: values[i],
        is_libur: 0,
        // jumlah_transaksi tidak dicatat aplikasi → memakai nilai bawaan AI service
        rasio_tanpa_nasi: porsi > 0 ? Math.round((Number(m.tanpaNasi) / porsi) * 1000) / 1000 : 0,
      });
    });
  }
  return records;
}

/** Baseline: rata-rata 7 hari data terakhir × faktor hari (rata-rata hari yang sama ÷ rata-rata keseluruhan). */
export function baselineForecast(ingredients, { dates, series }, startDate, horizon) {
  const result = new Map();
  for (const ing of ingredients) {
    const values = series.get(ing.id) || [];
    const recent = values.slice(-MA_WINDOW);
    const ma = average(recent);
    const overall = average(values);
    const days = [];
    for (let h = 0; h < horizon; h += 1) {
      const date = addDays(startDate, h);
      const dow = dayOfWeek(date);
      const sameDow = average(values.filter((_, i) => dayOfWeek(dates[i]) === dow));
      const factor = overall > 0 && sameDow > 0 ? sameDow / overall : 1;
      days.push({ date, quantity: round1(ma * factor) });
    }
    result.set(ing.id, days);
  }
  return result;
}

/** Ubah respons AI service (per kode_bahan) menjadi Map(ingredientId → [{ date, quantity }]). */
export function mapAiPredictions(body, ingredients, horizon) {
  if (!Array.isArray(body?.data)) throw new AiServiceError('Format respons AI service tidak valid');
  const byCode = new Map(ingredients.map((i) => [i.aiCode, i]));
  const result = new Map();
  for (const item of body.data) {
    const ing = byCode.get(String(item.kode_bahan).toUpperCase());
    if (!ing || !Array.isArray(item.prediksi_harian)) continue;
    const days = item.prediksi_harian
      .slice()
      .sort((a, b) => a.hari_ke - b.hari_ke)
      .slice(0, horizon)
      .map((d) => ({ date: String(d.tanggal_prediksi).slice(0, 10), quantity: round1(Math.max(0, Number(d.prediksi_kebutuhan) || 0)) }));
    result.set(ing.id, days);
  }
  return result;
}

/** Gabungkan prediksi, stok saat ini, dan kemasan beli menjadi baris siap tampil. */
export function assembleItems(ingredients, predictions, currentStocks, methodById = new Map()) {
  return ingredients.map((ing) => {
    const days = predictions.get(ing.id) || [];
    const totalNeed = round1(days.reduce((s, d) => s + d.quantity, 0));
    const lot = Number(ing.purchaseLot) || 1;
    const stock = currentStocks.has(ing.id) ? Number(currentStocks.get(ing.id)) : null;
    return {
      ingredientId: ing.id,
      code: ing.code,
      aiCode: ing.aiCode,
      name: ing.name,
      unit: ing.unit,
      purchaseLot: lot,
      method: methodById.get(ing.id) || null,
      currentStock: stock,
      predictions: days,
      totalNeed,
      // stok belum diketahui → tidak bisa dihitung kekurangannya
      toBuy: stock == null ? null : roundUpToLot(totalNeed - stock, lot),
    };
  });
}

/**
 * Prediksi kebutuhan bahan `horizon` hari setelah data terakhir.
 * AI service dipakai bila diatur dan data ≥ 7 hari; selain itu (atau bila gagal) baseline Moving Average.
 * Juga mengembalikan `records` agar fitur saran Gen AI memakai data yang sama persis.
 */
export async function forecastIngredients(horizon, { today = todayISO() } = {}) {
  const from = addDays(today, -HISTORY_DAYS);
  const [ingredients, usageRows, salesMix, current] = await Promise.all([
    aiData.findAiIngredients(),
    aiData.findDailyUsage(from, today),
    aiData.findDailySalesMix(from, today),
    aiData.findCurrentStocks(),
  ]);

  const usage = buildUsageSeries(ingredients, usageRows);
  const lastDataDate = usage.dates.at(-1) ?? null;
  const notes = [];
  const base = {
    horizonDays: horizon,
    historyDays: usage.dates.length,
    lastDataDate,
    stockSource: current.source,
    stockShift: current.shift,
    generatedAt: new Date().toISOString(),
  };

  if (!lastDataDate) {
    return {
      ...base,
      method: 'none',
      model: null,
      notes: ['Belum ada data penjualan 30 hari terakhir. Isi input harian atau tutup shift agar prediksi bisa dihitung.'],
      items: assembleItems(ingredients, new Map(), current.stocks),
      records: [],
    };
  }

  const startDate = addDays(lastDataDate, 1);
  if (startDate < today) {
    notes.push(`Data terakhir tanggal ${lastDataDate}, jadi prediksi dimulai ${startDate}. Tutup shift (atau isi input harian) setiap hari agar prediksi mulai dari hari ini; data hari ini baru dipakai mulai besok.`);
  }
  if (!current.source) notes.push('Stok saat ini belum diketahui (belum ada shift), jadi jumlah yang perlu dibeli belum bisa dihitung.');

  const records = buildAiRecords(ingredients, usage, salesMix);
  let method = 'moving-average-baseline';
  let model = null;
  let predictions = null;

  if (!isAiConfigured()) {
    notes.push('AI service belum diatur, memakai baseline Moving Average 7 hari.');
  } else if (usage.dates.length < MIN_AI_HISTORY_DAYS) {
    notes.push(`Data baru ${usage.dates.length} hari (model AI butuh minimal ${MIN_AI_HISTORY_DAYS}), memakai baseline Moving Average.`);
  } else {
    try {
      const body = await aiApi.predictFromHistory({ horizon, records });
      predictions = mapAiPredictions(body, ingredients, horizon);
      method = 'ai-service';
      model = body.model_used ?? null;
    } catch (err) {
      notes.push(`${err.message}, memakai baseline Moving Average 7 hari.`);
    }
  }

  const baseline = baselineForecast(ingredients, usage, startDate, horizon);
  const methodById = new Map();
  if (predictions) {
    // bahan yang tidak dikembalikan AI service tetap diisi baseline
    const missing = ingredients.filter((i) => !predictions.has(i.id));
    for (const ing of ingredients) methodById.set(ing.id, predictions.has(ing.id) ? 'ai-service' : 'moving-average-baseline');
    for (const ing of missing) predictions.set(ing.id, baseline.get(ing.id));
    if (missing.length) notes.push(`${missing.length} bahan tidak diprediksi AI service, memakai baseline: ${missing.map((i) => i.name).join(', ')}.`);
  } else {
    predictions = baseline;
    for (const ing of ingredients) methodById.set(ing.id, 'moving-average-baseline');
  }

  return {
    ...base,
    method,
    model,
    notes,
    items: assembleItems(ingredients, predictions, current.stocks, methodById),
    records,
  };
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
