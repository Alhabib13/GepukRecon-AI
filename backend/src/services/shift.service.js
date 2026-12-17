import { withTransaction, query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { todayISO } from '../utils/date.js';
import * as shiftModel from '../models/shift.model.js';
import { calculateShiftReconciliation, CASH_TOLERANCE_DEFAULT } from './shiftReconciliation.service.js';

const KEPALA = 'kepala_toko';

/** Detail lengkap satu shift: info, stok per bahan, penjualan, penyesuaian, kas, dan ringkasan. */
export async function getDetail(id, db = { query }) {
  const shift = await shiftModel.findById(id, db);
  if (!shift) throw ApiError.notFound('Shift tidak ditemukan');

  const [stocks, sales, adjustments, cash] = await Promise.all([
    shiftModel.findStocks(id, db),
    shiftModel.findSales(id, db),
    shiftModel.findAdjustments(id, db),
    shiftModel.findCash(id, db),
  ]);

  const reconciled = stocks.some((s) => s.status);
  const stockDiscrepancies = stocks.filter((s) => s.status === 'DISCREPANCY').length;
  const summary = reconciled
    ? {
        stockMatch: stocks.length - stockDiscrepancies,
        stockDiscrepancies,
        cashStatus: cash?.status ?? null,
        overallStatus: stockDiscrepancies > 0 || cash?.status === 'DISCREPANCY' ? 'DISCREPANCY' : 'MATCH',
      }
    : null;

  return { ...shift, stocks, sales, adjustments, cash, summary };
}

export async function getCurrent() {
  const open = await shiftModel.findOpen();
  return open ? getDetail(open.id) : null;
}

/**
 * Buka shift. Stok awal otomatis = stok fisik shift terakhir yang sudah ditutup.
 * `openingStocks` hanya dipakai pada shift PERTAMA (belum ada riwayat).
 */
export async function openShift({ code, date, openingStocks }, user) {
  return withTransaction(async (client) => {
    const open = await shiftModel.findOpen(client);
    if (open) {
      throw ApiError.badRequest(`Masih ada shift yang terbuka (shift ${open.code}, ${open.date}). Tutup dulu sebelum membuka shift baru.`);
    }

    const ingredients = await shiftModel.findActiveIngredients(client);
    const opening = new Map();
    const previous = await shiftModel.findLastFinished(client);
    if (previous) {
      for (const r of await shiftModel.findPhysicalStocks(client, previous.id)) opening.set(r.ingredientId, r.physicalStock ?? 0);
    } else {
      const valid = new Set(ingredients.map((i) => i.id));
      for (const o of openingStocks ?? []) {
        if (!valid.has(o.ingredientId)) throw ApiError.badRequest(`Bahan dengan id ${o.ingredientId} tidak ditemukan`);
        opening.set(o.ingredientId, o.quantity);
      }
    }

    const { id } = await shiftModel.create(client, { date: date || todayISO(), code, userId: user.id });
    await shiftModel.insertOpeningStocks(
      client,
      id,
      ingredients.map((i) => ({ ingredientId: i.id, openingStock: opening.get(i.id) ?? 0 })),
    );
    return getDetail(id, client);
  });
}

/** Validasi isian tutup shift lalu hitung rekonsiliasinya (tanpa menyimpan). */
async function reconcilePayload(client, id, payload) {
  const openingRows = await shiftModel.findStocks(id, client);
  const byId = new Map(openingRows.map((r) => [r.ingredientId, r]));

  // Stok: semua bahan wajib diisi stok fisiknya
  const provided = new Map();
  for (const s of payload.stocks) {
    if (!byId.has(s.ingredientId)) throw ApiError.badRequest(`Bahan dengan id ${s.ingredientId} tidak termasuk dalam shift ini`);
    if (provided.has(s.ingredientId)) throw ApiError.badRequest(`Bahan ${byId.get(s.ingredientId).ingredientName} terisi lebih dari satu kali`);
    provided.set(s.ingredientId, s);
  }
  const missing = openingRows.filter((r) => !provided.has(r.ingredientId)).map((r) => r.ingredientName);
  if (missing.length) throw ApiError.badRequest(`Stok fisik belum diisi untuk: ${missing.join(', ')}`, { stocks: missing });

  for (const a of payload.adjustments) {
    if (!byId.has(a.ingredientId)) throw ApiError.badRequest(`Penyesuaian untuk bahan id ${a.ingredientId} tidak valid`);
  }

  // Penjualan
  const menuIds = payload.sales.map((s) => s.menuId);
  if (new Set(menuIds).size !== menuIds.length) throw ApiError.badRequest('Satu menu hanya boleh muncul sekali di daftar penjualan');
  const menuRows = await shiftModel.findMenusByIds(client, menuIds);
  const menus = new Map(menuRows.map((m) => [m.id, { name: m.name, price: m.price }]));
  const unknown = menuIds.filter((m) => !menus.has(m));
  if (unknown.length) throw ApiError.badRequest(`Menu tidak ditemukan: id ${unknown.join(', ')}`);
  const recipes = await shiftModel.findRecipes(client, menuIds);

  const result = calculateShiftReconciliation({
    stocks: openingRows.map((r) => ({
      ...r,
      stockIn: provided.get(r.ingredientId).stockIn,
      physicalStock: provided.get(r.ingredientId).physicalStock,
    })),
    sales: payload.sales,
    recipes,
    adjustments: payload.adjustments,
    menus,
    cash: payload.cash,
  });

  return result;
}

/**
 * Pratinjau tutup shift: hitung selisih dari isian sementara TANPA menyimpan apa pun,
 * agar crew bisa memeriksa angka yang janggal (salah ketik) sebelum shift dikunci.
 */
export async function previewClose(id, payload) {
  return withTransaction(async (client) => {
    const locked = await shiftModel.lockById(client, id);
    if (!locked) throw ApiError.notFound('Shift tidak ditemukan');
    if (locked.status !== 'OPEN') throw ApiError.badRequest('Shift ini sudah ditutup');

    const result = await reconcilePayload(client, id, payload);
    const discrepancies = result.stocks.filter((r) => r.status === 'DISCREPANCY');
    return {
      stocks: result.stocks,
      cash: result.cash,
      summary: {
        stockMatch: result.stocks.length - discrepancies.length,
        stockDiscrepancies: discrepancies.length,
        cashStatus: result.cash?.status ?? null,
        overallStatus: discrepancies.length > 0 || result.cash?.status === 'DISCREPANCY' ? 'DISCREPANCY' : 'MATCH',
      },
      untrackedMenus: result.untrackedMenus,
      warnings: result.warnings,
    };
  });
}

/** Tutup shift: simpan stok fisik, penyesuaian, penjualan, dan uang; lalu hitung rekonsiliasinya. */
export async function closeShift(id, payload, user) {
  return withTransaction(async (client) => {
    const locked = await shiftModel.lockById(client, id);
    if (!locked) throw ApiError.notFound('Shift tidak ditemukan');
    if (locked.status !== 'OPEN') throw ApiError.badRequest('Shift ini sudah ditutup');

    const result = await reconcilePayload(client, id, payload);

    for (const row of result.stocks) await shiftModel.saveStockResult(client, id, row);
    await shiftModel.replaceAdjustments(client, id, payload.adjustments, user.id);
    await shiftModel.replaceSales(client, id, payload.sales);
    await shiftModel.upsertCash(client, id, { ...result.cash, tolerance: result.cash.tolerance ?? CASH_TOLERANCE_DEFAULT }, user.id);
    await shiftModel.markClosed(client, id, user.id, payload.note);

    const detail = await getDetail(id, client);
    return { ...detail, untrackedMenus: result.untrackedMenus, warnings: result.warnings };
  });
}

/** Verifikasi serah terima: dilakukan crew shift berikutnya atau Kepala Toko (bukan orang yang menutup shift). */
export async function verifyShift(id, user) {
  return withTransaction(async (client) => {
    const locked = await shiftModel.lockById(client, id);
    if (!locked) throw ApiError.notFound('Shift tidak ditemukan');
    if (locked.status === 'OPEN') throw ApiError.badRequest('Shift masih terbuka, tutup dulu sebelum diverifikasi');
    if (locked.status === 'VERIFIED') throw ApiError.badRequest('Shift ini sudah diverifikasi');
    if (locked.closedBy === user.id && user.role !== KEPALA) {
      throw ApiError.forbidden('Shift harus diverifikasi oleh crew shift berikutnya atau Kepala Toko');
    }
    await shiftModel.markVerified(client, id, user.id);
    return getDetail(id, client);
  });
}

export const listShifts = (filters) => shiftModel.list(filters);
