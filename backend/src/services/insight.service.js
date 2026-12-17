import * as insightModel from '../models/aiInsight.model.js';
import { aiApi, isAiConfigured } from './aiClient.service.js';
import { forecastIngredients } from './ingredientForecast.service.js';

const fmt = (v) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(v);

/**
 * Ringkasan cadangan berbasis aturan (dipakai bila AI service / Gemini tidak tersedia).
 * Hanya memakai angka dari hasil prediksi, tidak mengarang.
 */
export function buildFallbackInsight(forecast) {
  const items = forecast.items.filter((i) => i.predictions.length > 0);
  if (items.length === 0) return 'Belum ada data prediksi yang bisa diringkas. Isi input harian atau tutup shift terlebih dahulu.';

  const first = items[0].predictions[0]?.date;
  const lines = [`Ringkasan kebutuhan bahan mulai ${first} (${forecast.horizonDays} hari):`];

  const toBuy = items.filter((i) => i.toBuy > 0).sort((a, b) => b.totalNeed - a.totalNeed);
  for (const i of toBuy.slice(0, 5)) {
    lines.push(`- Beli ${i.name} ${fmt(i.toBuy)} ${i.unit} (kebutuhan ${fmt(i.totalNeed)}, stok ${fmt(i.currentStock)}).`);
  }
  if (toBuy.length === 0) {
    const top = [...items].sort((a, b) => b.totalNeed - a.totalNeed).slice(0, 5);
    for (const i of top) lines.push(`- ${i.name}: perkiraan terpakai ${fmt(i.totalNeed)} ${i.unit}.`);
  }

  const enough = items.filter((i) => i.toBuy === 0 && i.totalNeed > 0).map((i) => i.name);
  if (enough.length) lines.push(`Stok masih cukup: ${enough.slice(0, 6).join(', ')}${enough.length > 6 ? ', dan lainnya' : ''}.`);
  if (items.some((i) => i.toBuy == null)) lines.push('Stok saat ini belum tercatat, jadi angka di atas adalah perkiraan pemakaian, bukan jumlah beli.');
  return lines.join('\n');
}

/** Ringkasan tanpa `records` (tidak perlu disimpan berulang di database). */
const forecastSnapshot = (forecast) =>
  forecast.items.map(({ ingredientId, name, unit, currentStock, predictions, totalNeed, toBuy }) => ({
    ingredientId, name, unit, currentStock, predictions, totalNeed, toBuy,
  }));

/**
 * Buat saran harian untuk Kepala Toko lalu simpan ke riwayat.
 * Urutan: Gemini lewat AI service → ringkasan cadangan dari AI service → ringkasan cadangan backend.
 */
export async function generateInsight({ horizon, note }, user) {
  const forecast = await forecastIngredients(horizon);

  let result = null;
  let warning = null;

  if (forecast.method === 'ai-service' && isAiConfigured()) {
    try {
      const body = await aiApi.generateInsight({ horizon, catatan_toko: note || null, records: forecast.records });
      // AI service versi lama mengabaikan `records` dan meringkas data CSV statisnya sendiri → angkanya tidak cocok.
      const expected = forecast.items.find((i) => i.method === 'ai-service')?.predictions[0]?.date;
      const got = body?.data?.[0]?.prediksi_harian?.[0]?.tanggal_prediksi;
      if (!body?.gen_ai?.insight) {
        warning = 'Respons AI service tidak berisi saran';
      } else if (expected && got && String(got).slice(0, 10) !== expected) {
        warning = 'AI service belum mendukung data dari aplikasi (versi lama)';
      } else {
        result = {
          provider: body.gen_ai.provider,
          model: body.gen_ai.model,
          status: body.gen_ai.status === 'success' ? 'success' : 'fallback',
          warning: body.gen_ai.warning ?? null,
          insight: body.gen_ai.insight,
        };
      }
    } catch (err) {
      warning = err.message;
    }
  } else {
    warning = forecast.notes.find((n) => /AI service|model AI/i.test(n)) || 'Prediksi tidak memakai model AI';
  }

  if (!result) {
    result = {
      provider: 'fallback-backend',
      model: 'rule-based',
      status: 'fallback',
      warning: `${warning.replace(/[.,]?\s*memakai baseline.*$/i, '')}. Menampilkan ringkasan otomatis.`,
      insight: buildFallbackInsight(forecast),
    };
  }

  const saved = await insightModel.create({
    horizonDays: horizon,
    storeNote: note,
    ...result,
    forecastMethod: forecast.method,
    forecast: forecastSnapshot(forecast),
    userId: user?.id,
  });

  const { records, ...publicForecast } = forecast;
  return { insight: saved, forecast: publicForecast };
}

export const listInsights = (limit) => insightModel.findRecent(limit);
