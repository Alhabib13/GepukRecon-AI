const express = require("express");
const pool = require("../config/db");
const { success } = require("../utils/response");

const router = express.Router();

// GET /api/v1/health -> cek server dan koneksi PostgreSQL
router.get("/", async (req, res) => {
  const { rows } = await pool.query("SELECT NOW() AS waktu_server");
  success(
    res,
    { server: "ok", database: "terhubung", waktuServer: rows[0].waktu_server },
    "Backend GepukRecon berjalan"
  );
});

module.exports = router;
