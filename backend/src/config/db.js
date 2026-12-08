const { Pool } = require("pg");
const env = require("./env");

const pool = new Pool({ connectionString: env.databaseUrl });

pool.on("error", (err) => {
  console.error("Kesalahan tak terduga pada koneksi database:", err.message);
});

module.exports = pool;
