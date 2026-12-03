import { todayISO } from '../utils/date.js';
import * as revenueModel from '../models/revenue.model.js';

export async function saveRevenue(req, res) {
  const revenue = await revenueModel.upsert(req.body, req.user.id);
  res.status(201).json({ status: 'success', message: 'Data omset berhasil disimpan', data: { revenue } });
}

export async function getRevenue(req, res) {
  const date = req.validatedQuery.date || todayISO();
  const revenue = await revenueModel.findByDate(date);
  res.json({ status: 'success', data: { date, revenue } });
}
