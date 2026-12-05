import { withTransaction } from '../config/db.js';
import { todayISO } from '../utils/date.js';
import * as stockModel from '../models/stock.model.js';

export async function saveStockOut(req, res) {
  const { date, items } = req.body;
  await withTransaction((client) => stockModel.replaceForDate(client, date, items, req.user.id));
  const saved = await stockModel.findByDate(date);
  res.status(201).json({ status: 'success', message: 'Data stok keluar berhasil disimpan', data: { date, items: saved } });
}

export async function getStockOut(req, res) {
  const date = req.validatedQuery.date || todayISO();
  const items = await stockModel.findByDate(date);
  res.json({ status: 'success', data: { date, items } });
}
