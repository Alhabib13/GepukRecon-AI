/**
 * Seed data awal: akun demo, master menu, dan 30 hari data historis SINTETIS.
 * Daftar menu & harga diambil dari papan menu Ayam Gepuk Bandar (foto 27 Nov 2026).
 * Rata-rata porsi/hari masih perkiraan — ganti dengan data penjualan asli bila tersedia.
 */
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { todayISO, addDays, dayOfWeek } from '../utils/date.js';

const USERS = [
  { name: 'Kepala Toko', username: 'kepala', password: 'kepala123', role: 'kepala_toko' },
  { name: 'Crew Toko', username: 'crew', password: 'crew123', role: 'crew' },
];

// [nama, kategori, harga, perkiraan rata-rata porsi/hari]
const MENUS = [
  // Paket (dengan nasi)
  ['Paket Ayam Paha', 'Paket', 10000, 25],
  ['Paket Ayam Dada', 'Paket', 10000, 20],
  ['Paket Sayap', 'Paket', 10000, 8],
  ['Paket Ati Ampela', 'Paket', 10000, 8],
  ['Paket Telur', 'Paket', 10000, 10],
  ['Paket Kulit', 'Paket', 10000, 6],
  ['Paket Usus', 'Paket', 10000, 6],
  ['Paket Kepala', 'Paket', 10000, 4],
  ['Paket Ceker', 'Paket', 10000, 5],
  ['Paket T3', 'Paket', 8000, 8],
  ['Paket Nila', 'Paket', 12000, 4],
  ['Paket Gurami', 'Paket', 12000, 3],
  ['Paket Bandeng', 'Paket', 10000, 4],
  ['Paket Lele', 'Paket', 10000, 8],
  ['Paket Udang', 'Paket', 10000, 4],
  // Tanpa nasi
  ['Ayam Tanpa Nasi', 'Tanpa Nasi', 8000, 6],
  ['Lele Tanpa Nasi', 'Tanpa Nasi', 8000, 3],
  ['Bandeng Tanpa Nasi', 'Tanpa Nasi', 8000, 2],
  ['Gurami Tanpa Nasi', 'Tanpa Nasi', 9000, 1],
  ['Nila Tanpa Nasi', 'Tanpa Nasi', 9000, 1],
  // Menu tambahan
  ['Sambal', 'Tambahan', 1000, 15],
  ['Bumbu', 'Tambahan', 1000, 8],
  ['Srondeng', 'Tambahan', 1000, 6],
  ['Kol Goreng', 'Tambahan', 1000, 8],
  ['Lalapan', 'Tambahan', 1000, 5],
  ['Nasi Full', 'Tambahan', 3000, 10],
  ['Nasi Setengah', 'Tambahan', 2000, 4],
  ['Kerupuk Udang', 'Tambahan', 2000, 12],
  ['Ikan Asin', 'Tambahan', 2000, 3],
  ['Kepala Ayam', 'Tambahan', 2000, 3],
  ['Tahu', 'Tambahan', 1000, 15],
  ['Tempe', 'Tambahan', 1000, 15],
  ['Terong', 'Tambahan', 1000, 6],
  ['Ceker', 'Tambahan', 1000, 4],
  ['Usus', 'Tambahan', 3000, 4],
  ['Kulit', 'Tambahan', 3000, 4],
  ['Brutu', 'Tambahan', 3000, 2],
  ['Udang', 'Tambahan', 5000, 2],
  ['Ati Ampela', 'Tambahan', 5000, 4],
  ['Telur', 'Tambahan', 5000, 5],
  ['Sayap', 'Tambahan', 5000, 3],
  // Minuman instan (harga panas = dingin)
  ['Air Mineral', 'Minuman', 4000, 15],
  ['Kopi Hitam', 'Minuman', 4000, 4],
  ['Es Teh', 'Minuman', 3000, 40],
  ['Teh Hangat', 'Minuman', 3000, 10],
  ['Lemontea', 'Minuman', 5000, 5],
  ['Teh Tarik', 'Minuman', 5000, 3],
  ['Milo', 'Minuman', 5000, 4],
  ['Indomilk Putih', 'Minuman', 5000, 2],
  ['Indomilk Coklat', 'Minuman', 5000, 2],
  ['Drink Bengbeng', 'Minuman', 5000, 2],
  ['Chocolatos Matcha', 'Minuman', 5000, 2],
  ['Chocolatos Coklat', 'Minuman', 5000, 2],
  ['Good Day Cappuccino', 'Minuman', 5000, 3],
  ['Good Day Latte', 'Minuman', 5000, 2],
  ['Good Day Freeze', 'Minuman', 5000, 2],
  ['White Coffee', 'Minuman', 5000, 2],
];

const HISTORY_DAYS = 30;

function randomAround(mean, spread = 0.2) {
  const factor = 1 + (Math.random() * 2 - 1) * spread;
  return Math.max(0, Math.round(mean * factor));
}

async function seed() {
  await withTransaction(async (client) => {
    await client.query('TRUNCATE forecasts, reconciliations, daily_revenues, stock_outs, menus, users RESTART IDENTITY CASCADE');

    for (const u of USERS) {
      const hash = await bcrypt.hash(u.password, 10);
      await client.query(
        'INSERT INTO users (name, username, password_hash, role) VALUES ($1, $2, $3, $4)',
        [u.name, u.username, hash, u.role],
      );
    }

    const menuRows = [];
    for (const [name, category, price, avg] of MENUS) {
      const { rows } = await client.query(
        'INSERT INTO menus (name, category, price) VALUES ($1, $2, $3) RETURNING id',
        [name, category, price],
      );
      menuRows.push({ id: rows[0].id, price, avg });
    }

    // Histori sampai kemarin; hari ini dibiarkan kosong untuk dicoba input.
    const today = todayISO();
    for (let i = HISTORY_DAYS; i >= 1; i -= 1) {
      const date = addDays(today, -i);
      const dow = dayOfWeek(date);
      const weekendBoost = dow === 0 || dow === 6 ? 1.3 : 1;

      let expected = 0;
      for (const m of menuRows) {
        const qty = randomAround(m.avg * weekendBoost);
        expected += qty * m.price;
        await client.query(
          'INSERT INTO stock_outs (date, menu_id, quantity, created_by) VALUES ($1, $2, $3, 2)',
          [date, m.id, qty],
        );
      }

      // ~20% hari ada selisih kas (kurang/lebih)
      const hasDiscrepancy = Math.random() < 0.2;
      const diff = hasDiscrepancy ? (Math.random() < 0.7 ? -1 : 1) * (Math.floor(Math.random() * 10) + 2) * 1000 : 0;
      const actual = expected + diff;
      const status = Math.abs(diff) <= env.reconTolerance ? 'MATCH' : 'DISCREPANCY';

      await client.query(
        'INSERT INTO daily_revenues (date, amount, created_by) VALUES ($1, $2, 2)',
        [date, actual],
      );
      await client.query(
        `INSERT INTO reconciliations (date, expected_amount, actual_amount, difference, tolerance, status, reconciled_by)
         VALUES ($1, $2, $3, $4, $5, $6, 1)`,
        [date, expected, actual, diff, env.reconTolerance, status],
      );
    }
  });

  console.log('✅ Seed selesai.');
  console.log('   Akun demo → kepala / kepala123 (Kepala Toko), crew / crew123 (Crew)');
}

seed()
  .catch((err) => {
    console.error('❌ Seed gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
