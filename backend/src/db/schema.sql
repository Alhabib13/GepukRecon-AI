-- GepukRecon-AI — skema database PostgreSQL

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('crew', 'kepala_toko')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS menus (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL UNIQUE,
  category   VARCHAR(50)  NOT NULL,
  price      INTEGER      NOT NULL CHECK (price >= 0),
  is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Jumlah porsi keluar per menu per hari (1 baris per tanggal + menu)
CREATE TABLE IF NOT EXISTS stock_outs (
  id         SERIAL PRIMARY KEY,
  date       DATE        NOT NULL,
  menu_id    INTEGER     NOT NULL REFERENCES menus(id),
  quantity   INTEGER     NOT NULL CHECK (quantity >= 0),
  created_by INTEGER     REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (date, menu_id)
);
CREATE INDEX IF NOT EXISTS idx_stock_outs_date ON stock_outs(date);

-- Total omset kasir per hari
CREATE TABLE IF NOT EXISTS daily_revenues (
  id         SERIAL PRIMARY KEY,
  date       DATE        NOT NULL UNIQUE,
  amount     INTEGER     NOT NULL CHECK (amount >= 0),
  note       TEXT,
  created_by INTEGER     REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hasil rekonsiliasi closing toko
CREATE TABLE IF NOT EXISTS reconciliations (
  id              SERIAL PRIMARY KEY,
  date            DATE        NOT NULL UNIQUE,
  expected_amount INTEGER     NOT NULL,           -- Σ(porsi keluar × harga menu)
  actual_amount   INTEGER     NOT NULL,           -- omset kasir
  difference      INTEGER     NOT NULL,           -- actual - expected
  tolerance       INTEGER     NOT NULL DEFAULT 0,
  status          VARCHAR(20) NOT NULL CHECK (status IN ('MATCH', 'DISCREPANCY')),
  details         JSONB       NOT NULL DEFAULT '[]'::jsonb,
  reconciled_by   INTEGER     REFERENCES users(id),
  reconciled_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Hasil prediksi kebutuhan stok per menu
CREATE TABLE IF NOT EXISTS forecasts (
  id                 SERIAL PRIMARY KEY,
  forecast_date      DATE        NOT NULL,
  menu_id            INTEGER     NOT NULL REFERENCES menus(id),
  predicted_quantity INTEGER     NOT NULL CHECK (predicted_quantity >= 0),
  method             VARCHAR(50) NOT NULL,
  generated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (forecast_date, menu_id)
);
