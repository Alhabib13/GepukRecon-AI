import { query } from '../config/db.js';

export async function findAll({ includeInactive = false } = {}) {
  const where = includeInactive ? '' : 'WHERE is_active = TRUE';
  const { rows } = await query(
    `SELECT id, code, name, unit, tolerance_percent AS "tolerancePercent", tolerance_min_unit AS "toleranceMinUnit",
            unit_cost AS "unitCost", is_active AS "isActive"
       FROM ingredients ${where} ORDER BY id`,
  );
  return rows;
}
