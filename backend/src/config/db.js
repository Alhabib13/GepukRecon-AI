import pg from 'pg';
import { env } from './env.js';

// Kolom DATE dikembalikan sebagai string 'YYYY-MM-DD' (bukan Date) agar tidak bergeser zona waktu.
pg.types.setTypeParser(1082, (value) => value);
// BIGINT (hasil SUM/COUNT) dikonversi ke Number — nilai omset UMKM aman di rentang ini.
pg.types.setTypeParser(20, (value) => Number(value));
pg.types.setTypeParser(1700, (value) => Number(value));

export const pool = new pg.Pool(env.db);

export const query = (text, params) => pool.query(text, params);

/** Menjalankan beberapa query dalam satu transaksi. */
export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
