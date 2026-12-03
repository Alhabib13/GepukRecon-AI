import { withTransaction } from '../config/db.js';

export async function saveMany(rows) {
  await withTransaction(async (client) => {
    for (const r of rows) {
      await client.query(
        `INSERT INTO forecasts (forecast_date, menu_id, predicted_quantity, method)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (forecast_date, menu_id) DO UPDATE SET
           predicted_quantity = EXCLUDED.predicted_quantity,
           method = EXCLUDED.method,
           generated_at = NOW()`,
        [r.date, r.menuId, r.quantity, r.method],
      );
    }
  });
}
