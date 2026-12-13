import * as ingredientModel from '../models/ingredient.model.js';

export async function list(_req, res) {
  const items = await ingredientModel.findAll();
  res.json({ status: 'success', data: { items } });
}
