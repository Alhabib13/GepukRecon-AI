import { query } from '../config/db.js';
import { CATEGORY_ORDER_SQL } from './menu.model.js';

/**
 * Simpan porsi keluar satu tanggal. `items` adalah isian lengkap hari itu:
 * menu aktif yang tidak dikirim (dikosongkan di form) dihapus agar angka lama tidak tertinggal.
 * Baris menu nonaktif tidak disentuh karena tidak tampil di form input.
 */
export async function replaceForDate(client, date, items, userId) {
  await client.query(
    `DELETE FROM stock_outs s
      USING menus m
      WHERE m.id = s.menu_id
        AND m.is_active = TRUE
        AND s.date = $1
        AND s.menu_id <> ALL($2::int[])`,
    [date, items.map((i) => i.menuId)],
  );
  for (const item of items) {
    await client.query(
      `INSERT INTO stock_outs (date, menu_id, quantity, created_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (date, menu_id)
       DO UPDATE SET quantity = EXCLUDED.quantity, created_by = EXCLUDED.created_by, updated_at = NOW()`,
      [date, item.menuId, item.quantity, userId],
    );
  }
}

export async function findByDate(date, db = { query }) {
  const { rows } = await db.query(
    `SELECT s.id, s.date, s.menu_id AS "menuId", m.name AS "menuName", m.category,
            s.quantity, m.price, (s.quantity * m.price) AS subtotal
       FROM stock_outs s
       JOIN menus m ON m.id = s.menu_id
      WHERE s.date = $1
      ORDER BY ${CATEGORY_ORDER_SQL('m.category')}, m.id`,
    [date],
  );
  return rows;
}

/** Histori porsi per menu dalam N hari terakhir sebelum `untilDate` — dipakai modul prediksi. */
export async function findHistory(untilDate, days) {
  const { rows } = await query(
    `SELECT s.date, s.menu_id AS "menuId", s.quantity
       FROM stock_outs s
      WHERE s.date < $1 AND s.date >= ($1::date - $2::int)
      ORDER BY s.date`,
    [untilDate, days],
  );
  return rows;
}
