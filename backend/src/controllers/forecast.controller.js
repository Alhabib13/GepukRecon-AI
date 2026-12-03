import * as forecastService from '../services/forecast.service.js';

export async function predictStock(req, res) {
  const result = await forecastService.predictStock(req.validatedQuery.days);
  res.json({ status: 'success', data: result });
}
