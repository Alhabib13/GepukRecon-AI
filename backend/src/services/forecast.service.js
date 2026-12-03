import { env } from '../config/env.js';
import * as menuModel from '../models/menu.model.js';
import * as stockModel from '../models/stock.model.js';
import * as forecastModel from '../models/forecast.model.js';
import { todayISO, addDays, dayOfWeek } from '../utils/date.js';

const HISTORY_DAYS = 30;
const ML_TIMEOUT_MS = 5000;

/**
 * Prediksi kebutuhan stok N hari ke depan.
 * 1. Jika ML_SERVICE_URL diisi → minta prediksi ke AI service (Python FastAPI).
 * 2. Jika kosong / gagal → baseline Moving Average 7 hari × faktor hari (rencana cadangan di Project Plan).
 */
export async function predictStock(days) {
  const startDate = todayISO();
  const menus = await menuModel.findAll();
  const history = await stockModel.findHistory(startDate, HISTORY_DAYS);

  let predictions = null;
  let method = 'moving-average-baseline';
  let note = null;

  if (env.mlServiceUrl) {
    try {
      predictions = await predictFromMlService({ startDate, days, menus, history });
      method = 'ml-service';
    } catch (err) {
      note = `AI service tidak dapat dihubungi (${err.message}), memakai baseline.`;
    }
  }
  if (!predictions) {
    predictions = movingAverageBaseline({ startDate, days, menus, history });
  }

  await forecastModel.saveMany(
    predictions.flatMap((p) => p.items.map((i) => ({ date: p.date, menuId: i.menuId, quantity: i.quantity, method }))),
  );

  return { method, note, horizonDays: days, historyDays: HISTORY_DAYS, generatedAt: new Date().toISOString(), predictions };
}

/**
 * Kontrak usulan ke AI service (silakan disepakati dengan tim AI):
 *   POST {ML_SERVICE_URL}/predict
 *   body:     { startDate, horizon, menus: [{ id, name }], history: [{ date, menuId, quantity }] }
 *   response: { predictions: [{ date, menuId, quantity }] }
 */
async function predictFromMlService({ startDate, days, menus, history }) {
  const res = await fetch(`${env.mlServiceUrl.replace(/\/$/, '')}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, horizon: days, menus: menus.map((m) => ({ id: m.id, name: m.name })), history }),
    signal: AbortSignal.timeout(ML_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body.predictions)) throw new Error('format respons tidak valid');

  const menuById = new Map(menus.map((m) => [m.id, m]));
  const byDate = new Map();
  for (const p of body.predictions) {
    const menu = menuById.get(p.menuId);
    if (!menu) continue;
    if (!byDate.has(p.date)) byDate.set(p.date, []);
    byDate.get(p.date).push({ menuId: menu.id, menuName: menu.name, category: menu.category, quantity: Math.max(0, Math.round(p.quantity)) });
  }
  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, items]) => ({ date, items }));
}

export function movingAverageBaseline({ startDate, days, menus, history, window = 7 }) {
  // Kelompokkan histori per menu
  const perMenu = new Map(menus.map((m) => [m.id, []]));
  for (const h of history) perMenu.get(h.menuId)?.push(h);

  const predictions = [];
  for (let i = 0; i < days; i += 1) {
    const date = addDays(startDate, i);
    const dow = dayOfWeek(date);
    const items = menus.map((menu) => {
      const rows = perMenu.get(menu.id) || [];
      const recent = rows.slice(-window);
      const ma = average(recent.map((r) => r.quantity));
      // Faktor hari: rata-rata hari yang sama ÷ rata-rata keseluruhan (mis. weekend lebih ramai)
      const overall = average(rows.map((r) => r.quantity));
      const sameDow = average(rows.filter((r) => dayOfWeek(r.date) === dow).map((r) => r.quantity));
      const factor = overall > 0 && sameDow > 0 ? sameDow / overall : 1;
      return { menuId: menu.id, menuName: menu.name, category: menu.category, quantity: Math.round(ma * factor) };
    });
    predictions.push({ date, items });
  }
  return predictions;
}

function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}
