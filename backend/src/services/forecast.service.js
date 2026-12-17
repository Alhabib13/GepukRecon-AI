import * as menuModel from '../models/menu.model.js';
import * as stockModel from '../models/stock.model.js';
import * as forecastModel from '../models/forecast.model.js';
import { todayISO, addDays, dayOfWeek } from '../utils/date.js';

const HISTORY_DAYS = 30;

/**
 * Prediksi porsi per MENU N hari ke depan: baseline Moving Average 7 hari × faktor hari.
 * Model AI tim AI Engineering memprediksi per BAHAN — lihat ingredientForecast.service.js.
 */
export async function predictStock(days) {
  const startDate = todayISO();
  const menus = await menuModel.findAll();
  const history = await stockModel.findHistory(startDate, HISTORY_DAYS);
  const method = 'moving-average-baseline';
  const predictions = movingAverageBaseline({ startDate, days, menus, history });

  await forecastModel.saveMany(
    predictions.flatMap((p) => p.items.map((i) => ({ date: p.date, menuId: i.menuId, quantity: i.quantity, method }))),
  );

  return { method, note: null, horizonDays: days, historyDays: HISTORY_DAYS, generatedAt: new Date().toISOString(), predictions };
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
