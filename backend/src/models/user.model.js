import { query } from '../config/db.js';

export async function findByUsername(username) {
  const { rows } = await query('SELECT * FROM users WHERE username = $1', [username]);
  return rows[0] || null;
}

export async function findById(id) {
  const { rows } = await query('SELECT id, name, username, role FROM users WHERE id = $1', [id]);
  return rows[0] || null;
}
