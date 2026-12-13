/**
 * Mesin rekonsiliasi per shift — FUNGSI MURNI (tanpa database), mudah diuji.
 *
 *   terpakai teoritis = Σ(porsi terjual × resep)
 *   stok seharusnya   = stok awal + stok masuk − terpakai teoritis − penyesuaian beralasan
 *   selisih           = stok fisik − stok seharusnya      (negatif = barang kurang)
 *   toleransi         = max(toleransi% × terpakai teoritis, toleransi minimum satuan)
 *   status            = MATCH bila |selisih| ≤ toleransi, selain itu DISCREPANCY
 */
export const CASH_TOLERANCE_DEFAULT = 10000;

const EPS = 1e-9;
const round = (n, digits = 3) => {
  const f = 10 ** digits;
  return Math.round((n + Number.EPSILON) * f) / f;
};

/** Σ(porsi terjual × resep) per bahan. Mengembalikan Map<ingredientId, jumlah>. */
export function calculateTheoreticalUsage(sales, recipes) {
  const recipesByMenu = new Map();
  for (const r of recipes) {
    if (!recipesByMenu.has(r.menuId)) recipesByMenu.set(r.menuId, []);
    recipesByMenu.get(r.menuId).push(r);
  }
  const used = new Map();
  for (const sale of sales) {
    for (const r of recipesByMenu.get(sale.menuId) ?? []) {
      used.set(r.ingredientId, (used.get(r.ingredientId) ?? 0) + sale.quantity * r.quantity);
    }
  }
  return used;
}

export function calculateCash({ salesTotalComputed, cashierTotalReported, cashExpected, cashCounted, tolerance = CASH_TOLERANCE_DEFAULT }) {
  const salesDifference = cashierTotalReported == null ? null : cashierTotalReported - salesTotalComputed;
  const cashDifference = cashExpected == null || cashCounted == null ? null : cashCounted - cashExpected;
  const checks = [salesDifference, cashDifference].filter((d) => d !== null);
  const status = checks.length === 0 ? null : checks.every((d) => Math.abs(d) <= tolerance) ? 'MATCH' : 'DISCREPANCY';
  return { salesTotalComputed, cashierTotalReported, cashExpected, cashCounted, salesDifference, cashDifference, tolerance, status };
}

/**
 * @param {object} input
 * @param {Array}  input.stocks      [{ ingredientId, ingredientName, unit, openingStock, stockIn, physicalStock, tolerancePercent, toleranceMinUnit, unitCost }]
 * @param {Array}  input.sales       [{ menuId, quantity }]
 * @param {Array}  input.recipes     [{ menuId, ingredientId, quantity }]
 * @param {Array}  input.adjustments [{ ingredientId, quantity }]
 * @param {Map}    input.menus       Map<menuId, { name, price }>
 * @param {object} input.cash        { cashierTotalReported, cashExpected, cashCounted }
 */
export function calculateShiftReconciliation({ stocks, sales, recipes, adjustments = [], menus, cash = {} }) {
  const usage = calculateTheoreticalUsage(sales, recipes);

  const adjustedBy = new Map();
  for (const a of adjustments) adjustedBy.set(a.ingredientId, (adjustedBy.get(a.ingredientId) ?? 0) + a.quantity);

  const warnings = [];
  const rows = stocks.map((s) => {
    const theoreticalUsed = usage.get(s.ingredientId) ?? 0;
    const adjusted = adjustedBy.get(s.ingredientId) ?? 0;
    const expectedStock = s.openingStock + s.stockIn - theoreticalUsed - adjusted;
    const difference = s.physicalStock - expectedStock;
    const threshold = Math.max((s.tolerancePercent / 100) * theoreticalUsed, s.toleranceMinUnit);
    const status = Math.abs(difference) <= threshold + EPS ? 'MATCH' : 'DISCREPANCY';
    const direction = Math.abs(difference) < EPS ? 'SESUAI' : difference < 0 ? 'KURANG' : 'LEBIH';

    if (expectedStock < -EPS) {
      warnings.push(`Stok seharusnya ${s.ingredientName} negatif (${round(expectedStock)} ${s.unit}): periksa stok awal, stok masuk, atau jumlah terjual.`);
    }
    return {
      ingredientId: s.ingredientId,
      ingredientName: s.ingredientName,
      unit: s.unit,
      openingStock: round(s.openingStock),
      stockIn: round(s.stockIn),
      theoreticalUsed: round(theoreticalUsed),
      adjustments: round(adjusted),
      expectedStock: round(expectedStock),
      physicalStock: round(s.physicalStock),
      difference: round(difference),
      differencePercent: theoreticalUsed > 0 ? round((difference / theoreticalUsed) * 100, 2) : 0,
      differenceValue: round(difference * (s.unitCost ?? 0), 2),
      tolerance: round(threshold),
      status,
      direction,
    };
  });

  // Menu yang terjual tetapi tidak punya resep → stoknya tidak terlacak (mis. minuman, sambal)
  const recipeMenus = new Set(recipes.map((r) => r.menuId));
  const untrackedMenus = sales
    .filter((s) => s.quantity > 0 && !recipeMenus.has(s.menuId))
    .map((s) => ({ menuId: s.menuId, menuName: menus.get(s.menuId)?.name ?? `#${s.menuId}`, quantity: s.quantity }));

  const salesTotalComputed = sales.reduce((sum, s) => sum + s.quantity * (menus.get(s.menuId)?.price ?? 0), 0);
  const cashResult = calculateCash({ salesTotalComputed, ...cash });

  const stockDiscrepancies = rows.filter((r) => r.status === 'DISCREPANCY').length;
  const summary = {
    stockMatch: rows.length - stockDiscrepancies,
    stockDiscrepancies,
    cashStatus: cashResult.status,
    overallStatus: stockDiscrepancies > 0 || cashResult.status === 'DISCREPANCY' ? 'DISCREPANCY' : 'MATCH',
  };

  return { stocks: rows, cash: cashResult, summary, untrackedMenus, warnings };
}
