import { readFile } from 'node:fs/promises';
import { pool } from '../config/db.js';

const reset = process.argv.includes('--reset');

// Urutan penting: schema.sql dulu (users, menus, ...), lalu schema_shift.sql dan schema_ai.sql yang bergantung padanya.
const SCHEMA_FILES = ['./schema.sql', './schema_shift.sql', './schema_ai.sql'];

async function migrate() {
  if (reset) {
    console.log('⚠️  Menghapus semua tabel (--reset)...');
    await pool.query(`
      DROP TABLE IF EXISTS
        ai_insights, shift_cash, stock_adjustments, shift_stocks, shift_sales, shifts, menu_recipes, ingredients,
        forecasts, reconciliations, daily_revenues, stock_outs, menus, users
      CASCADE;
    `);
  }
  for (const file of SCHEMA_FILES) {
    const sql = await readFile(new URL(file, import.meta.url), 'utf8');
    await pool.query(sql);
    console.log(`✅ ${file.replace('./', '')} dijalankan.`);
  }
  console.log('✅ Migrasi skema selesai.');
}

migrate()
  .catch((err) => {
    console.error('❌ Migrasi gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
