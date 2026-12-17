import { aiApi, isAiConfigured } from '../services/aiClient.service.js';
import * as forecastService from '../services/ingredientForecast.service.js';
import * as insightService from '../services/insight.service.js';

/** Status AI service + metrik model, untuk badge "Model AI aktif" di frontend. Tidak pernah gagal 500. */
export async function status(_req, res) {
  if (!isAiConfigured()) {
    return res.json({ status: 'success', data: { configured: false, online: false, message: 'AI service belum diatur' } });
  }
  try {
    // { best_model, comparison: { "<nama model>": { mae_avg, rmse_avg, ... } } }
    const body = await aiApi.modelMetrics({ timeoutMs: 4000 });
    const best = body.best_model ?? null;
    const m = best ? body.comparison?.[best] : null;
    return res.json({
      status: 'success',
      data: {
        configured: true,
        online: true,
        model: best,
        metrics: m ? { mae: m.mae_avg, rmse: m.rmse_avg } : null,
      },
    });
  } catch (err) {
    return res.json({ status: 'success', data: { configured: true, online: false, message: err.message } });
  }
}

export async function ingredientForecast(req, res) {
  const { records, ...result } = await forecastService.forecastIngredients(req.validatedQuery.days);
  res.json({ status: 'success', data: result });
}

export async function createInsight(req, res) {
  const result = await insightService.generateInsight({ horizon: req.body.days, note: req.body.note }, req.user);
  const message = result.insight.status === 'success'
    ? 'Saran AI berhasil dibuat'
    : `Saran dibuat dengan ringkasan otomatis (${result.insight.warning || 'Gen AI tidak tersedia'})`;
  res.status(201).json({ status: 'success', message, data: result });
}

export async function listInsights(req, res) {
  const items = await insightService.listInsights(req.validatedQuery.limit);
  res.json({ status: 'success', data: { items } });
}
