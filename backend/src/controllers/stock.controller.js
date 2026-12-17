import { withTransaction } from '../config/db.js';
import { todayISO } from '../utils/date.js';
import * as stockModel from '../models/stock.model.js';
import { refreshIfReconciled } from '../services/reconciliation.service.js';

export async function saveStockOut(req, res) {
  const { date, items } = req.body;
  const reconciliation = await withTransaction(async (client) => {
    await stockModel.replaceForDate(client, date, items, req.user.id);
    return refreshIfReconciled(client, date, req.user.id);
  });
  const saved = await stockModel.findByDate(date);
  const message = reconciliation
    ? 'Data stok keluar disimpan dan rekonsiliasi tanggal ini dihitung ulang'
    : 'Data stok keluar berhasil disimpan';
  res.status(201).json({ status: 'success', message, data: { date, items: saved, reconciliation } });
}

export async function getStockOut(req, res) {
  const date = req.validatedQuery.date || todayISO();
  const items = await stockModel.findByDate(date);
  res.json({ status: 'success', data: { date, items } });
}
