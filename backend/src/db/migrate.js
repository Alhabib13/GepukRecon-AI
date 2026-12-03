import { readFile } from 'node:fs/promises';
import { pool } from '../config/db.js';

const reset = process.argv.includes('--reset');

async function migrate() {
  if (reset) {
    console.log('⚠️  Menghapus semua tabel (--reset)...');
    await pool.query(`
      DROP TABLE IF EXISTS forecasts, reconciliations, daily_revenues, stock_outs, menus, users CASCADE;
    `);
  }
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
  console.log('✅ Migrasi skema selesai.');
}

migrate()
  .catch((err) => {
    console.error('❌ Migrasi gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
