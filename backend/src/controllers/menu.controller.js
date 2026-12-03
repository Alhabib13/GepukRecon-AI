import { ApiError } from '../utils/ApiError.js';
import * as menuModel from '../models/menu.model.js';

export async function list(req, res) {
  const includeInactive = req.query.all === 'true' && req.user.role === 'kepala_toko';
  const menus = await menuModel.findAll({ includeInactive });
  res.json({ status: 'success', data: { menus } });
}

export async function create(req, res) {
  const menu = await menuModel.create(req.body);
  res.status(201).json({ status: 'success', message: 'Menu berhasil ditambahkan', data: { menu } });
}

export async function update(req, res) {
  const menu = await menuModel.update(Number(req.params.id), req.body);
  if (!menu) throw ApiError.notFound('Menu tidak ditemukan');
  res.json({ status: 'success', message: 'Menu berhasil diperbarui', data: { menu } });
}

export async function remove(req, res) {
  const menu = await menuModel.deactivate(Number(req.params.id));
  if (!menu) throw ApiError.notFound('Menu tidak ditemukan');
  res.json({ status: 'success', message: 'Menu dinonaktifkan', data: { menu } });
}
