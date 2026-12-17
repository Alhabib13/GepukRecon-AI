import { query } from '../config/db.js';

const COLUMNS = `a.id, a.horizon_days AS "horizonDays", a.store_note AS "storeNote", a.provider, a.model, a.status,
  a.warning, a.insight, a.forecast_method AS "forecastMethod", a.forecast, a.created_at AS "createdAt",
  u.name AS "createdByName"`;

export async function create(data) {
  const { rows } = await query(
    `INSERT INTO ai_insights (horizon_days, store_note, provider, model, status, warning, insight, forecast_method, forecast, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id`,
    [
      data.horizonDays,
      data.storeNote ?? null,
      data.provider,
      data.model ?? null,
      data.status,
      data.warning ?? null,
      data.insight,
      data.forecastMethod,
      JSON.stringify(data.forecast ?? []),
      data.userId ?? null,
    ],
  );
  return findById(rows[0].id);
}

export async function findById(id) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM ai_insights a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = $1`,
    [id],
  );
  return rows[0] || null;
}

/** Riwayat saran terbaru; `forecast` tidak ikut agar daftar tetap ringan. */
export async function findRecent(limit) {
  const { rows } = await query(
    `SELECT a.id, a.horizon_days AS "horizonDays", a.store_note AS "storeNote", a.provider, a.model, a.status,
            a.warning, a.insight, a.forecast_method AS "forecastMethod", a.created_at AS "createdAt",
            u.name AS "createdByName"
       FROM ai_insights a LEFT JOIN users u ON u.id = a.created_by
      ORDER BY a.created_at DESC
      LIMIT $1`,
    [limit],
  );
  return rows;
}
