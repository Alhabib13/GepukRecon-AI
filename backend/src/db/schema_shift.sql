-- GepukRecon-AI — tambahan skema: rekonsiliasi per shift, stok bahan, dan resep.
-- Dijalankan setelah schema.sql oleh `npm run db:migrate`. Aman dijalankan berulang (IF NOT EXISTS).

-- Master bahan yang dihitung stoknya (ayam, ikan, tahu, beras, dll.)
CREATE TABLE IF NOT EXISTS ingredients (
  id                 SERIAL PRIMARY KEY,
  code               VARCHAR(40)  NOT NULL UNIQUE,
  name               VARCHAR(100) NOT NULL,
  unit               VARCHAR(20)  NOT NULL,                 -- potong, ekor, butir, kg, liter, porsi, ...
  tolerance_percent  NUMERIC(6,2) NOT NULL DEFAULT 3 CHECK (tolerance_percent >= 0),
  tolerance_min_unit NUMERIC(10,3) NOT NULL DEFAULT 1 CHECK (tolerance_min_unit >= 0),
  unit_cost          NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),  -- untuk nilai rupiah selisih
  is_active          BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Resep: berapa bahan terpakai untuk 1 porsi menu
CREATE TABLE IF NOT EXISTS menu_recipes (
  id            SERIAL PRIMARY KEY,
  menu_id       INTEGER       NOT NULL REFERENCES menus(id) ON DELETE CASCADE,
  ingredient_id INTEGER       NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  quantity      NUMERIC(10,3) NOT NULL CHECK (quantity > 0),
  source        VARCHAR(20)   NOT NULL DEFAULT 'assumption' CHECK (source IN ('owner', 'assumption')),
  UNIQUE (menu_id, ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_menu_recipes_menu ON menu_recipes(menu_id);

-- Shift kerja (A/B/C), dibuka dan ditutup manual oleh crew
CREATE TABLE IF NOT EXISTS shifts (
  id           SERIAL PRIMARY KEY,
  shift_date   DATE        NOT NULL,                      -- tanggal operasional (shift C masuk ke tanggal ia dimulai)
  code         CHAR(1)     NOT NULL CHECK (code IN ('A', 'B', 'C')),
  status       VARCHAR(10) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'VERIFIED')),
  opened_by    INTEGER     REFERENCES users(id),
  opened_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_by    INTEGER     REFERENCES users(id),
  closed_at    TIMESTAMPTZ,
  verified_by  INTEGER     REFERENCES users(id),           -- crew shift berikutnya / kepala toko
  verified_at  TIMESTAMPTZ,
  note         TEXT,
  UNIQUE (shift_date, code)
);
-- Hanya boleh ada satu shift berstatus OPEN dalam satu waktu
CREATE UNIQUE INDEX IF NOT EXISTS uq_shifts_single_open ON shifts (status) WHERE status = 'OPEN';

-- Jumlah terjual per menu per shift (dari laporan kasir)
CREATE TABLE IF NOT EXISTS shift_sales (
  id       SERIAL PRIMARY KEY,
  shift_id INTEGER     NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  menu_id  INTEGER     NOT NULL REFERENCES menus(id),
  quantity INTEGER     NOT NULL CHECK (quantity >= 0),
  source   VARCHAR(20) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'import', 'ocr')),
  UNIQUE (shift_id, menu_id)
);

-- Stok bahan per shift. opening/stock_in/physical adalah input; kolom sisanya diisi saat rekonsiliasi.
CREATE TABLE IF NOT EXISTS shift_stocks (
  id                 SERIAL PRIMARY KEY,
  shift_id           INTEGER       NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  ingredient_id      INTEGER       NOT NULL REFERENCES ingredients(id),
  opening_stock      NUMERIC(12,3) NOT NULL CHECK (opening_stock >= 0),
  stock_in           NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (stock_in >= 0),
  physical_stock     NUMERIC(12,3) CHECK (physical_stock >= 0),
  theoretical_used   NUMERIC(12,3),                         -- Σ(porsi terjual × resep)
  adjustments        NUMERIC(12,3),                         -- Σ penyesuaian beralasan
  expected_stock     NUMERIC(12,3),                         -- awal + masuk - teoritis - penyesuaian
  difference         NUMERIC(12,3),                         -- fisik - seharusnya (negatif = kurang)
  difference_percent NUMERIC(8,2),
  difference_value   NUMERIC(14,2),                         -- nilai rupiah selisih
  status             VARCHAR(20) CHECK (status IN ('MATCH', 'DISCREPANCY')),
  reconciled_at      TIMESTAMPTZ,
  UNIQUE (shift_id, ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_shift_stocks_shift ON shift_stocks(shift_id);

-- Penyesuaian stok beralasan (mengurangi selisih yang sudah dijelaskan)
CREATE TABLE IF NOT EXISTS stock_adjustments (
  id            SERIAL PRIMARY KEY,
  shift_id      INTEGER       NOT NULL REFERENCES shifts(id) ON DELETE CASCADE,
  ingredient_id INTEGER       NOT NULL REFERENCES ingredients(id),
  quantity      NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  reason        VARCHAR(30)   NOT NULL CHECK (reason IN ('rusak', 'retur', 'dikonsumsi_crew', 'tumpah', 'lainnya')),
  note          TEXT,
  created_by    INTEGER       REFERENCES users(id),
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_adjustments_shift ON stock_adjustments(shift_id);

-- Rekonsiliasi uang per shift
CREATE TABLE IF NOT EXISTS shift_cash (
  id                     SERIAL PRIMARY KEY,
  shift_id               INTEGER     NOT NULL UNIQUE REFERENCES shifts(id) ON DELETE CASCADE,
  sales_total_computed   INTEGER,                           -- Σ(terjual × harga menu)
  cashier_total_reported INTEGER,                           -- total omset menurut laporan kasir
  cash_expected          INTEGER,                           -- total tunai menurut laporan kasir
  cash_counted           INTEGER,                           -- uang tunai yang dihitung crew
  sales_difference       INTEGER,                           -- reported - computed (validasi silang input)
  cash_difference        INTEGER,                           -- counted - expected
  tolerance              INTEGER     NOT NULL DEFAULT 10000,
  status                 VARCHAR(20) CHECK (status IN ('MATCH', 'DISCREPANCY')),
  counted_by             INTEGER     REFERENCES users(id),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
