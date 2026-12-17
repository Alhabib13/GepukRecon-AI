-- GepukRecon-AI — tambahan skema: integrasi AI service (prediksi bahan & saran Gen AI).
-- Dijalankan setelah schema_shift.sql oleh `npm run db:migrate`. Aman dijalankan berulang.

-- Kode bahan di model AI (B01–B24, dari dataset tim Data Science) dan kemasan beli (lot)
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS ai_code      VARCHAR(10);
ALTER TABLE ingredients ADD COLUMN IF NOT EXISTS purchase_lot NUMERIC(10,3) NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ingredients_ai_code ON ingredients(ai_code) WHERE ai_code IS NOT NULL;

-- Riwayat saran Gen AI (Gemini) beserta angka prediksi yang dipakai
CREATE TABLE IF NOT EXISTS ai_insights (
  id               SERIAL PRIMARY KEY,
  horizon_days     INTEGER     NOT NULL CHECK (horizon_days BETWEEN 1 AND 3),
  store_note       TEXT,                                   -- catatan toko dari Kepala Toko
  provider         VARCHAR(40) NOT NULL,                   -- gemini / fallback-ai-service / fallback-backend
  model            VARCHAR(80),
  status           VARCHAR(20) NOT NULL,                   -- success / fallback
  warning          TEXT,
  insight          TEXT        NOT NULL,
  forecast_method  VARCHAR(40) NOT NULL,                   -- ai-service / moving-average-baseline
  forecast         JSONB       NOT NULL DEFAULT '[]'::jsonb,
  created_by       INTEGER     REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_insights_created ON ai_insights(created_at DESC);
