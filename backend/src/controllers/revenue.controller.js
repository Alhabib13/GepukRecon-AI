import { withTransaction } from '../config/db.js';
import { todayISO } from '../utils/date.js';
import * as revenueModel from '../models/revenue.model.js';
import { refreshIfReconciled } from '../services/reconciliation.service.js';

export async function saveRevenue(req, res) {
  const { revenue, reconciliation } = await withTransaction(async (client) => {
    const saved = await revenueModel.upsert(req.body, req.user.id, client);
    return { revenue: saved, reconciliation: await refreshIfReconciled(client, req.body.date, req.user.id) };
  });
  const message = reconciliation
    ? 'Data omset disimpan dan rekonsiliasi tanggal ini dihitung ulang'
    : 'Data omset berhasil disimpan';
  res.status(201).json({ status: 'success', message, data: { revenue, reconciliation } });
}

export async function getRevenue(req, res) {
  const date = req.validatedQuery.date || todayISO();
  const revenue = await revenueModel.findByDate(date);
  res.json({ status: 'success', data: { date, revenue } });
}
