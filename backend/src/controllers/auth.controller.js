import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import * as userModel from '../models/user.model.js';

export async function login(req, res) {
  const { username, password } = req.body;
  const user = await userModel.findByUsername(username);
  const valid = user && (await bcrypt.compare(password, user.password_hash));
  if (!valid) throw ApiError.unauthorized('Username atau password salah');

  const token = jwt.sign(
    { sub: user.id, name: user.name, username: user.username, role: user.role },
    env.jwt.secret,
    { expiresIn: env.jwt.expiresIn },
  );

  res.json({
    status: 'success',
    data: {
      token,
      user: { id: user.id, name: user.name, username: user.username, role: user.role },
    },
  });
}

export async function me(req, res) {
  const user = await userModel.findById(req.user.id);
  if (!user) throw ApiError.unauthorized();
  res.json({ status: 'success', data: { user } });
}
