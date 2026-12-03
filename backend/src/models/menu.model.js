import { query } from '../config/db.js';

const COLUMNS = 'id, name, category, price, is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"';

/** Urutan kategori mengikuti papan menu toko; menu baru di kategori lain muncul paling akhir. */
export const CATEGORY_ORDER_SQL = (col = 'category') => `CASE ${col}
  WHEN 'Paket' THEN 1 WHEN 'Tanpa Nasi' THEN 2 WHEN 'Tambahan' THEN 3 WHEN 'Minuman' THEN 4 ELSE 5 END`;

export async function findAll({ includeInactive = false } = {}) {
  const where = includeInactive ? '' : 'WHERE is_active = TRUE';
  const { rows } = await query(`SELECT ${COLUMNS} FROM menus ${where} ORDER BY ${CATEGORY_ORDER_SQL()}, id`);
  return rows;
}

export async function findById(id) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM menus WHERE id = $1`, [id]);
  return rows[0] || null;
}

export async function create({ name, category, price }) {
  const { rows } = await query(
    `INSERT INTO menus (name, category, price) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
    [name, category, price],
  );
  return rows[0];
}

export async function update(id, { name, category, price, isActive }) {
  const { rows } = await query(
    `UPDATE menus
        SET name = $2, category = $3, price = $4, is_active = COALESCE($5, is_active), updated_at = NOW()
      WHERE id = $1
      RETURNING ${COLUMNS}`,
    [id, name, category, price, isActive ?? null],
  );
  return rows[0] || null;
}

/** Soft delete — menu lama tetap dibutuhkan untuk histori stok & rekonsiliasi. */
export async function deactivate(id) {
  const { rows } = await query(
    `UPDATE menus SET is_active = FALSE, updated_at = NOW() WHERE id = $1 RETURNING ${COLUMNS}`,
    [id],
  );
  return rows[0] || null;
}
