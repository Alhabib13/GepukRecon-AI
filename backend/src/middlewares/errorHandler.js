const env = require("../config/env");
const AppError = require("../utils/AppError");

const notFound = (req, res, next) => {
  next(new AppError(`Rute ${req.method} ${req.originalUrl} tidak ditemukan`, 404));
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  const message =
    status >= 500 && env.nodeEnv === "production"
      ? "Terjadi kesalahan pada server"
      : err.message;
  res.status(status).json({ status: "error", message });
};

module.exports = { notFound, errorHandler };
