import { ApiError } from '../utils/ApiError.js';
import * as reconService from '../services/reconciliation.service.js';
import * as reconModel from '../models/reconciliation.model.js';

export async function reconcile(req, res) {
  const reconciliation = await reconService.reconcile(req.body.date, req.user.id);
  const message = reconciliation.status === 'MATCH'
    ? 'Rekonsiliasi selesai: stok dan omset sesuai'
    : 'Rekonsiliasi selesai: terdapat selisih';
  res.json({ status: 'success', message, data: { reconciliation } });
}

export async function history(req, res) {
  const items = await reconModel.findHistory(req.validatedQuery);
  res.json({ status: 'success', data: { items } });
}

export async function detail(req, res) {
  const reconciliation = await reconModel.findByDate(req.params.date);
  if (!reconciliation) throw ApiError.notFound('Belum ada rekonsiliasi pada tanggal tersebut');
  res.json({ status: 'success', data: { reconciliation } });
}
