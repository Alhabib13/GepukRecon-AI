import { ApiError } from '../utils/ApiError.js';

/**
 * Validasi req[source] dengan skema zod. Hasil yang sudah di-parse menggantikan nilai asli.
 * Error dikembalikan sebagai { field: pesan } agar mudah ditampilkan di form.
 */
export const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const errors = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!errors[key]) errors[key] = issue.message;
    }
    const firstMessage = Object.values(errors)[0];
    return next(ApiError.badRequest(firstMessage, errors));
  }
  if (source === 'query') {
    // req.query read-only di beberapa versi Express → simpan ke properti terpisah
    req.validatedQuery = result.data;
  } else {
    req[source] = result.data;
  }
  return next();
};
