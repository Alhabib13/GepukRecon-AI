import { ApiError } from '../utils/ApiError.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      status: 'fail',
      message: err.message,
      ...(err.errors && { errors: err.errors }),
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ status: 'fail', message: 'Format JSON tidak valid' });
  }

  // Pelanggaran foreign key PostgreSQL, mis. menu_id tidak ada
  if (err.code === '23503') {
    return res.status(400).json({ status: 'fail', message: 'Data referensi tidak ditemukan' });
  }
  if (err.code === '23505') {
    return res.status(409).json({ status: 'fail', message: 'Data sudah ada' });
  }

  console.error(err);
  return res.status(500).json({
    status: 'error',
    message: 'Terjadi kesalahan pada server',
    ...(env.nodeEnv === 'development' && { detail: err.message }),
  });
}
