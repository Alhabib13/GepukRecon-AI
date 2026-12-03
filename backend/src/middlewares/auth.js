import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(ApiError.unauthorized());

  try {
    const payload = jwt.verify(token, env.jwt.secret);
    req.user = { id: payload.sub, name: payload.name, username: payload.username, role: payload.role };
    return next();
  } catch {
    return next(ApiError.unauthorized('Sesi berakhir, silakan login ulang'));
  }
}

/** Batasi endpoint untuk role tertentu, mis. authorize('kepala_toko') */
export const authorize = (...roles) => (req, _res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(ApiError.forbidden());
  return next();
};
