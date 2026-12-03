import { query } from '../config/db.js';

const COLUMNS = `r.id, r.date, r.expected_amount AS "expectedAmount", r.actual_amount AS "actualAmount",
  r.difference, r.tolerance, r.status, r.details, r.reconciled_at AS "reconciledAt",
  u.name AS "reconciledBy"`;

export async function upsert(client, data) {
  await client.query(
    `INSERT INTO reconciliations (date, expected_amount, actual_amount, difference, tolerance, status, details, reconciled_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (date) DO UPDATE SET
       expected_amount = EXCLUDED.expected_amount,
       actual_amount   = EXCLUDED.actual_amount,
       difference      = EXCLUDED.difference,
       tolerance       = EXCLUDED.tolerance,
       status          = EXCLUDED.status,
       details         = EXCLUDED.details,
       reconciled_by   = EXCLUDED.reconciled_by,
       reconciled_at   = NOW()`,
    [
      data.date,
      data.expectedAmount,
      data.actualAmount,
      data.difference,
      data.tolerance,
      data.status,
      JSON.stringify(data.details),
      data.userId,
    ],
  );
}

export async function findByDate(date, db = { query }) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM reconciliations r LEFT JOIN users u ON u.id = r.reconciled_by WHERE r.date = $1`,
    [date],
  );
  return rows[0] || null;
}

export async function findHistory({ from, to, status, limit }) {
  const conditions = [];
  const params = [];
  if (from) { params.push(from); conditions.push(`r.date >= $${params.length}`); }
  if (to) { params.push(to); conditions.push(`r.date <= $${params.length}`); }
  if (status) { params.push(status); conditions.push(`r.status = $${params.length}`); }
  params.push(limit);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await query(
    `SELECT ${COLUMNS} FROM reconciliations r LEFT JOIN users u ON u.id = r.reconciled_by
     ${where} ORDER BY r.date DESC LIMIT $${params.length}`,
    params,
  );
  return rows;
}
