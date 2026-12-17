import { query } from '../config/db.js';

const COLUMNS = 'id, date, amount, note, updated_at AS "updatedAt"';

export async function upsert({ date, amount, note }, userId, db = { query }) {
  const { rows } = await db.query(
    `INSERT INTO daily_revenues (date, amount, note, created_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (date)
     DO UPDATE SET amount = EXCLUDED.amount, note = EXCLUDED.note, created_by = EXCLUDED.created_by, updated_at = NOW()
     RETURNING ${COLUMNS}`,
    [date, amount, note ?? null, userId],
  );
  return rows[0];
}

export async function findByDate(date, db = { query }) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM daily_revenues WHERE date = $1`, [date]);
  return rows[0] || null;
}
