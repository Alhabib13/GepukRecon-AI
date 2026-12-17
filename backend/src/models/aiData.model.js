import { query } from '../config/db.js';

/** Bahan aktif yang dikenal model AI (punya kode B01–B24). */
export async function findAiIngredients(db = { query }) {
  const { rows } = await db.query(
    `SELECT id, code, ai_code AS "aiCode", name, unit, unit_cost AS "unitCost", purchase_lot AS "purchaseLot"
       FROM ingredients
      WHERE is_active = TRUE AND ai_code IS NOT NULL
      ORDER BY ai_code`,
  );
  return rows;
}

/**
 * Pemakaian bahan per hari pada rentang [from, to).
 * - Tanggal yang punya shift ditutup: pemakaian fisik = Σ(stok awal + masuk − stok fisik) semua shift hari itu
 *   (sama dengan target `kebutuhan_stok_clean` yang dipakai tim Data Science untuk melatih model).
 * - Tanggal tanpa shift: pemakaian teoritis = Σ(porsi keluar harian × resep) dari input harian (stock_outs).
 * Hanya tanggal yang punya data yang dikembalikan; bahan tanpa pemakaian di tanggal itu tidak muncul (berarti 0).
 */
export async function findDailyUsage(from, to, db = { query }) {
  const { rows } = await db.query(
    `WITH shift_days AS (
       SELECT DISTINCT shift_date AS date
         FROM shifts
        WHERE status IN ('CLOSED', 'VERIFIED') AND shift_date >= $1 AND shift_date < $2
     ),
     shift_usage AS (
       SELECT s.shift_date AS date, ss.ingredient_id,
              SUM(GREATEST(ss.opening_stock + ss.stock_in - ss.physical_stock, 0)) AS quantity
         FROM shifts s
         JOIN shift_stocks ss ON ss.shift_id = s.id
        WHERE s.status IN ('CLOSED', 'VERIFIED') AND ss.physical_stock IS NOT NULL
          AND s.shift_date >= $1 AND s.shift_date < $2
        GROUP BY s.shift_date, ss.ingredient_id
     ),
     daily_days AS (
       SELECT DISTINCT so.date
         FROM stock_outs so
        WHERE so.date >= $1 AND so.date < $2
          AND so.date NOT IN (SELECT date FROM shift_days)
     ),
     daily_usage AS (
       SELECT so.date, r.ingredient_id, SUM(so.quantity * r.quantity) AS quantity
         FROM stock_outs so
         JOIN menu_recipes r ON r.menu_id = so.menu_id
        WHERE so.date IN (SELECT date FROM daily_days)
        GROUP BY so.date, r.ingredient_id
     )
     SELECT date, ingredient_id AS "ingredientId", quantity, 'shift' AS source FROM shift_usage
     UNION ALL
     SELECT date, ingredient_id AS "ingredientId", quantity, 'harian' AS source FROM daily_usage
     UNION ALL
     -- tanggal yang punya data tetapi tidak ada bahan terpakai tetap dikembalikan
     SELECT date, NULL, 0, 'shift' FROM shift_days
     UNION ALL
     SELECT date, NULL, 0, 'harian' FROM daily_days
     ORDER BY date`,
    [from, to],
  );
  return rows;
}

/** Komposisi penjualan per hari (paket vs tanpa nasi), untuk fitur `rasio_tanpa_nasi` model AI. */
export async function findDailySalesMix(from, to, db = { query }) {
  const { rows } = await db.query(
    `WITH shift_days AS (
       SELECT DISTINCT shift_date AS date FROM shifts
        WHERE status IN ('CLOSED', 'VERIFIED') AND shift_date >= $1 AND shift_date < $2
     ),
     sales AS (
       SELECT s.shift_date AS date, ssl.menu_id, ssl.quantity
         FROM shifts s JOIN shift_sales ssl ON ssl.shift_id = s.id
        WHERE s.status IN ('CLOSED', 'VERIFIED') AND s.shift_date >= $1 AND s.shift_date < $2
       UNION ALL
       SELECT so.date, so.menu_id, so.quantity
         FROM stock_outs so
        WHERE so.date >= $1 AND so.date < $2 AND so.date NOT IN (SELECT date FROM shift_days)
     )
     SELECT sales.date,
            COALESCE(SUM(sales.quantity) FILTER (WHERE m.category = 'Paket'), 0) AS paket,
            COALESCE(SUM(sales.quantity) FILTER (WHERE m.category = 'Tanpa Nasi'), 0) AS "tanpaNasi"
       FROM sales JOIN menus m ON m.id = sales.menu_id
      GROUP BY sales.date
      ORDER BY sales.date`,
    [from, to],
  );
  return rows;
}

/**
 * Stok bahan saat ini: stok awal shift yang sedang terbuka, atau stok fisik shift terakhir yang ditutup.
 * Mengembalikan { source, shift, stocks: Map(ingredientId → jumlah) }, atau stocks kosong bila belum ada shift.
 */
export async function findCurrentStocks(db = { query }) {
  const { rows: open } = await db.query(
    `SELECT id, shift_date AS date, code FROM shifts WHERE status = 'OPEN' LIMIT 1`,
  );
  const { rows: last } = open.length
    ? { rows: [] }
    : await db.query(
        `SELECT id, shift_date AS date, code FROM shifts
          WHERE status IN ('CLOSED', 'VERIFIED') ORDER BY shift_date DESC, code DESC LIMIT 1`,
      );
  const shift = open[0] || last[0];
  if (!shift) return { source: null, shift: null, stocks: new Map() };

  const column = open.length ? 'opening_stock' : 'physical_stock';
  const { rows } = await db.query(
    `SELECT ingredient_id AS "ingredientId", ${column} AS quantity FROM shift_stocks WHERE shift_id = $1`,
    [shift.id],
  );
  return {
    source: open.length ? 'open-shift' : 'last-closed-shift',
    shift,
    stocks: new Map(rows.filter((r) => r.quantity != null).map((r) => [r.ingredientId, r.quantity])),
  };
}
