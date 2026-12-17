import 'dotenv/config';

const required = ['JWT_SECRET'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Environment variable ${key} belum diisi. Salin .env.example menjadi .env lalu isi nilainya.`);
  }
}

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  // Hosting (Neon, Render, Supabase) memberi satu DATABASE_URL; lokal memakai DB_HOST dst.
  db: process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
        max: Number(process.env.DB_POOL_MAX) || 5,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 5432,
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'gepukrecon',
      },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  },
  reconTolerance: Number(process.env.RECON_TOLERANCE ?? 1000),
  ai: {
    // AI service tim AI Engineering (folder ai-engineer/, FastAPI). Kosong → backend memakai baseline Moving Average.
    serviceUrl: (process.env.AI_SERVICE_URL || '').replace(/\/+$/, ''),
    serviceToken: process.env.AI_SERVICE_TOKEN || '',
    forecastTimeoutMs: Number(process.env.AI_FORECAST_TIMEOUT_MS) || 8000,
    // Gemini bisa lambat; AI service sendiri memberi batas 15 detik sebelum memakai ringkasan cadangan.
    insightTimeoutMs: Number(process.env.AI_INSIGHT_TIMEOUT_MS) || 25000,
  },
};
