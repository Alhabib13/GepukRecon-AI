import { withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import * as stockModel from '../models/stock.model.js';
import * as revenueModel from '../models/revenue.model.js';
import * as reconModel from '../models/reconciliation.model.js';

/**
 * Inti logika rekonsiliasi (fungsi murni, mudah diuji).
 * expected = Σ(porsi keluar × harga menu), difference = omset kasir − expected.
 * difference < 0 → uang kurang dari seharusnya; > 0 → uang lebih.
 */
export function calculateReconciliation(stockItems, actualAmount, tolerance = env.reconTolerance) {
  const details = stockItems.map((s) => ({
    menuId: s.menuId,
    menuName: s.menuName,
    quantity: s.quantity,
    price: s.price,
    subtotal: s.quantity * s.price,
  }));
  const expectedAmount = details.reduce((sum, d) => sum + d.subtotal, 0);
  const difference = actualAmount - expectedAmount;
  const status = Math.abs(difference) <= tolerance ? 'MATCH' : 'DISCREPANCY';
  return { expectedAmount, actualAmount, difference, tolerance, status, details };
}

export async function reconcile(date, userId) {
  return withTransaction(async (client) => {
    const stockItems = await stockModel.findByDate(date, client);
    if (stockItems.length === 0) {
      throw ApiError.badRequest(`Data stok keluar tanggal ${date} belum diinput`);
    }
    const revenue = await revenueModel.findByDate(date, client);
    if (!revenue) {
      throw ApiError.badRequest(`Data omset tanggal ${date} belum diinput`);
    }

    const result = calculateReconciliation(stockItems, revenue.amount);
    await reconModel.upsert(client, { date, userId, ...result });
    return reconModel.findByDate(date, client);
  });
}

/**
 * Bila tanggal ini sudah pernah direkonsiliasi, hitung ulang dengan data terbaru.
 * Dipanggil setiap kali stok keluar atau omset tanggal tsb. disimpan, agar hasil
 * rekonsiliasi tidak basi (status/selisih lama masih tampil padahal data sudah diubah).
 * Mengembalikan rekonsiliasi baru, atau null bila belum pernah direkonsiliasi.
 */
export async function refreshIfReconciled(client, date, userId) {
  const existing = await reconModel.findByDate(date, client);
  if (!existing) return null;
  const stockItems = await stockModel.findByDate(date, client);
  const revenue = await revenueModel.findByDate(date, client);
  if (stockItems.length === 0 || !revenue) return null;
  const result = calculateReconciliation(stockItems, revenue.amount);
  await reconModel.upsert(client, { date, userId, ...result });
  return reconModel.findByDate(date, client);
}
