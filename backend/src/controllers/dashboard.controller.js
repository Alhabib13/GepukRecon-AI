import { query } from '../config/db.js';
import { todayISO, addDays } from '../utils/date.js';

/** Ringkasan untuk dashboard Kepala Toko. */
export async function summary(req, res) {
  const { days } = req.validatedQuery;
  const today = todayISO();
  const from = addDays(today, -(days - 1));

  const [todayStock, todayRevenue, todayRecon, trend, counts] = await Promise.all([
    query(
      `SELECT COALESCE(SUM(s.quantity), 0) AS portions, COALESCE(SUM(s.quantity * m.price), 0) AS expected
         FROM stock_outs s JOIN menus m ON m.id = s.menu_id WHERE s.date = $1`,
      [today],
    ),
    query('SELECT amount FROM daily_revenues WHERE date = $1', [today]),
    query('SELECT status, difference FROM reconciliations WHERE date = $1', [today]),
    query(
      // Hari tanpa input bernilai NULL (bukan 0) agar grafik tidak terlihat "anjlok"
      `SELECT d::date AS date,
              r.amount AS revenue,
              st.expected,
              st.portions,
              rc.status
         FROM generate_series($1::date, $2::date, '1 day') AS d
         LEFT JOIN daily_revenues r ON r.date = d::date
         LEFT JOIN (
           SELECT s.date, SUM(s.quantity) AS portions, SUM(s.quantity * m.price) AS expected
             FROM stock_outs s JOIN menus m ON m.id = s.menu_id
            GROUP BY s.date
         ) st ON st.date = d::date
         LEFT JOIN reconciliations rc ON rc.date = d::date
        ORDER BY d`,
      [from, today],
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE status = 'MATCH') AS match,
              COUNT(*) FILTER (WHERE status = 'DISCREPANCY') AS discrepancy,
              COALESCE(SUM(difference) FILTER (WHERE status = 'DISCREPANCY'), 0) AS "totalDifference"
         FROM reconciliations WHERE date BETWEEN $1 AND $2`,
      [from, today],
    ),
  ]);

  res.json({
    status: 'success',
    data: {
      date: today,
      periodDays: days,
      today: {
        portions: todayStock.rows[0].portions,
        expectedRevenue: todayStock.rows[0].expected,
        actualRevenue: todayRevenue.rows[0]?.amount ?? null,
        reconciliationStatus: todayRecon.rows[0]?.status ?? null,
        difference: todayRecon.rows[0]?.difference ?? null,
      },
      period: counts.rows[0],
      trend: trend.rows,
    },
  });
}
