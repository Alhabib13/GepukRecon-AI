import { query } from '../config/db.js';

const SHIFT_SELECT = `
  SELECT s.id, s.shift_date AS date, s.code, s.status,
         s.opened_by AS "openedBy", uo.name AS "openedByName", s.opened_at AS "openedAt",
         s.closed_by AS "closedBy", uc.name AS "closedByName", s.closed_at AS "closedAt",
         s.verified_by AS "verifiedBy", uv.name AS "verifiedByName", s.verified_at AS "verifiedAt",
         s.note
    FROM shifts s
    LEFT JOIN users uo ON uo.id = s.opened_by
    LEFT JOIN users uc ON uc.id = s.closed_by
    LEFT JOIN users uv ON uv.id = s.verified_by`;

export async function findById(id, db = { query }) {
  const { rows } = await db.query(`${SHIFT_SELECT} WHERE s.id = $1`, [id]);
  return rows[0] || null;
}

export async function findOpen(db = { query }) {
  const { rows } = await db.query(`${SHIFT_SELECT} WHERE s.status = 'OPEN' LIMIT 1`);
  return rows[0] || null;
}

export async function list({ status, from, to, limit }) {
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`s.status = $${params.length}`); }
  if (from) { params.push(from); conditions.push(`s.shift_date >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`s.shift_date <= $${params.length}`); }
  params.push(limit);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT s.id, s.shift_date AS date, s.code, s.status, s.opened_at AS "openedAt", s.closed_at AS "closedAt",
            s.closed_by AS "closedBy", uc.name AS "closedByName",
            (SELECT COUNT(*) FROM shift_stocks ss WHERE ss.shift_id = s.id AND ss.status = 'DISCREPANCY') AS "stockDiscrepancies",
            (SELECT COALESCE(SUM(ss.difference_value), 0) FROM shift_stocks ss
              WHERE ss.shift_id = s.id AND ss.status = 'DISCREPANCY') AS "discrepancyValue",
            sc.status AS "cashStatus", sc.sales_total_computed AS "salesTotal"
       FROM shifts s
       LEFT JOIN users uc ON uc.id = s.closed_by
       LEFT JOIN shift_cash sc ON sc.shift_id = s.id
       ${where}
      ORDER BY s.shift_date DESC, s.code DESC
      LIMIT $${params.length}`,
    params,
  );
  return rows;
}

export async function lockById(client, id) {
  const { rows } = await client.query('SELECT id, status, closed_by AS "closedBy" FROM shifts WHERE id = $1 FOR UPDATE', [id]);
  return rows[0] || null;
}

/** Shift terakhir yang sudah ditutup — sumber stok awal untuk shift berikutnya. */
export async function findLastFinished(client) {
  const { rows } = await client.query(
    `SELECT id FROM shifts WHERE status IN ('CLOSED', 'VERIFIED') ORDER BY shift_date DESC, code DESC LIMIT 1`,
  );
  return rows[0] || null;
}

export async function create(client, { date, code, userId }) {
  const { rows } = await client.query(
    'INSERT INTO shifts (shift_date, code, opened_by) VALUES ($1, $2, $3) RETURNING id',
    [date, code, userId],
  );
  return rows[0];
}

export async function markClosed(client, id, userId, note) {
  await client.query(
    `UPDATE shifts SET status = 'CLOSED', closed_by = $2, closed_at = NOW(), note = COALESCE($3, note) WHERE id = $1`,
    [id, userId, note ?? null],
  );
}

export async function markVerified(client, id, userId) {
  await client.query(`UPDATE shifts SET status = 'VERIFIED', verified_by = $2, verified_at = NOW() WHERE id = $1`, [id, userId]);
}

// ---------- stok ----------
export async function findActiveIngredients(client) {
  const { rows } = await client.query('SELECT id, name FROM ingredients WHERE is_active = TRUE ORDER BY id');
  return rows;
}

export async function findPhysicalStocks(client, shiftId) {
  const { rows } = await client.query(
    'SELECT ingredient_id AS "ingredientId", physical_stock AS "physicalStock" FROM shift_stocks WHERE shift_id = $1',
    [shiftId],
  );
  return rows;
}

export async function insertOpeningStocks(client, shiftId, rows) {
  for (const r of rows) {
    await client.query(
      'INSERT INTO shift_stocks (shift_id, ingredient_id, opening_stock) VALUES ($1, $2, $3)',
      [shiftId, r.ingredientId, r.openingStock],
    );
  }
}

export async function findStocks(shiftId, db = { query }) {
  const { rows } = await db.query(
    `SELECT ss.ingredient_id AS "ingredientId", i.code AS "ingredientCode", i.name AS "ingredientName", i.unit,
            i.tolerance_percent AS "tolerancePercent", i.tolerance_min_unit AS "toleranceMinUnit", i.unit_cost AS "unitCost",
            ss.opening_stock AS "openingStock", ss.stock_in AS "stockIn", ss.physical_stock AS "physicalStock",
            ss.theoretical_used AS "theoreticalUsed", ss.adjustments, ss.expected_stock AS "expectedStock",
            ss.difference, ss.difference_percent AS "differencePercent", ss.difference_value AS "differenceValue",
            ss.status
       FROM shift_stocks ss
       JOIN ingredients i ON i.id = ss.ingredient_id
      WHERE ss.shift_id = $1
      ORDER BY i.id`,
    [shiftId],
  );
  return rows;
}

export async function saveStockResult(client, shiftId, r) {
  await client.query(
    `UPDATE shift_stocks
        SET stock_in = $3, physical_stock = $4, theoretical_used = $5, adjustments = $6, expected_stock = $7,
            difference = $8, difference_percent = $9, difference_value = $10, status = $11, reconciled_at = NOW()
      WHERE shift_id = $1 AND ingredient_id = $2`,
    [shiftId, r.ingredientId, r.stockIn, r.physicalStock, r.theoreticalUsed, r.adjustments, r.expectedStock,
      r.difference, r.differencePercent, r.differenceValue, r.status],
  );
}

// ---------- penyesuaian ----------
export async function replaceAdjustments(client, shiftId, items, userId) {
  await client.query('DELETE FROM stock_adjustments WHERE shift_id = $1', [shiftId]);
  for (const a of items) {
    await client.query(
      `INSERT INTO stock_adjustments (shift_id, ingredient_id, quantity, reason, note, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [shiftId, a.ingredientId, a.quantity, a.reason, a.note ?? null, userId],
    );
  }
}

export async function findAdjustments(shiftId, db = { query }) {
  const { rows } = await db.query(
    `SELECT a.id, a.ingredient_id AS "ingredientId", i.name AS "ingredientName", i.unit,
            a.quantity, a.reason, a.note
       FROM stock_adjustments a JOIN ingredients i ON i.id = a.ingredient_id
      WHERE a.shift_id = $1 ORDER BY a.id`,
    [shiftId],
  );
  return rows;
}

// ---------- penjualan ----------
export async function replaceSales(client, shiftId, items) {
  await client.query('DELETE FROM shift_sales WHERE shift_id = $1', [shiftId]);
  for (const s of items) {
    await client.query('INSERT INTO shift_sales (shift_id, menu_id, quantity) VALUES ($1, $2, $3)', [shiftId, s.menuId, s.quantity]);
  }
}

export async function findSales(shiftId, db = { query }) {
  const { rows } = await db.query(
    `SELECT ss.menu_id AS "menuId", m.name AS "menuName", m.price, ss.quantity, (ss.quantity * m.price) AS subtotal
       FROM shift_sales ss JOIN menus m ON m.id = ss.menu_id
      WHERE ss.shift_id = $1 ORDER BY ss.menu_id`,
    [shiftId],
  );
  return rows;
}

export async function findMenusByIds(client, ids) {
  if (ids.length === 0) return [];
  const { rows } = await client.query('SELECT id, name, price FROM menus WHERE id = ANY($1::int[])', [ids]);
  return rows;
}

export async function findRecipes(client, menuIds) {
  if (menuIds.length === 0) return [];
  const { rows } = await client.query(
    'SELECT menu_id AS "menuId", ingredient_id AS "ingredientId", quantity FROM menu_recipes WHERE menu_id = ANY($1::int[])',
    [menuIds],
  );
  return rows;
}

// ---------- kas ----------
export async function upsertCash(client, shiftId, c, userId) {
  await client.query(
    `INSERT INTO shift_cash (shift_id, sales_total_computed, cashier_total_reported, cash_expected, cash_counted,
                             sales_difference, cash_difference, tolerance, status, counted_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (shift_id) DO UPDATE SET
       sales_total_computed = EXCLUDED.sales_total_computed, cashier_total_reported = EXCLUDED.cashier_total_reported,
       cash_expected = EXCLUDED.cash_expected, cash_counted = EXCLUDED.cash_counted,
       sales_difference = EXCLUDED.sales_difference, cash_difference = EXCLUDED.cash_difference,
       tolerance = EXCLUDED.tolerance, status = EXCLUDED.status, counted_by = EXCLUDED.counted_by, updated_at = NOW()`,
    [shiftId, c.salesTotalComputed, c.cashierTotalReported, c.cashExpected, c.cashCounted,
      c.salesDifference, c.cashDifference, c.tolerance, c.status, userId],
  );
}

export async function findCash(shiftId, db = { query }) {
  const { rows } = await db.query(
    `SELECT sales_total_computed AS "salesTotalComputed", cashier_total_reported AS "cashierTotalReported",
            cash_expected AS "cashExpected", cash_counted AS "cashCounted",
            sales_difference AS "salesDifference", cash_difference AS "cashDifference", tolerance, status
       FROM shift_cash WHERE shift_id = $1`,
    [shiftId],
  );
  return rows[0] || null;
}
