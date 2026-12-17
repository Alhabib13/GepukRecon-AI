# Panduan Deploy GepukRecon (gratis)

| Bagian | Layanan | Catatan |
|---|---|---|
| Database PostgreSQL | **Neon** (free) | Tidak kedaluwarsa, beda dengan Postgres gratis Render (30 hari) |
| Backend Express | **Render** Web Service (free) | `render.yaml` → `gepukrecon-api` |
| AI service FastAPI | **Render** Web Service (free) | `render.yaml` → `gepukrecon-ai`, Swagger di `/docs` |
| Frontend React | **Render** Static Site (free) | `render.yaml` → `gepukrecon-web` |
| Dashboard Data Science | **Streamlit Community Cloud** | File utama `04_dashboard_gepuk.py` |

> Layanan gratis Render **tidur setelah 15 menit tanpa akses** dan butuh ±1 menit untuk bangun. Halaman login menampilkan pesan "Server sedang dinyalakan" selama menunggu. Saat AI service masih tidur, backend otomatis memakai prediksi cadangan (baseline).

## 1. Database (Neon)
1. Buat project di https://neon.tech (region Singapore), salin **connection string** (`postgresql://...?sslmode=require`).
2. Dari laptop, isi tabel dan data awal ke Neon (sekali saja). Connection string jangan ditulis ke file yang ikut di-commit; cukup jalankan di terminal:
   ```bash
   cd backend
   DATABASE_URL="<connection string Neon>" JWT_SECRET=x npm run db:migrate
   DATABASE_URL="<connection string Neon>" JWT_SECRET=x npm run db:seed
   DATABASE_URL="<connection string Neon>" JWT_SECRET=x npm run db:seed:shift
   ```
   Di PowerShell: `$env:DATABASE_URL="..."; $env:JWT_SECRET="x"; npm run db:migrate` (dst).

## 2. Render (backend, AI service, frontend sekaligus)
1. Masuk ke https://render.com dengan akun GitHub, pilih **New → Blueprint**, pilih repo `GepukRecon-AI` dan branch yang akan di-deploy.
2. Render membaca `render.yaml` dan membuat 3 layanan. Isi nilai yang diminta:

| Layanan | Variabel | Isi |
|---|---|---|
| gepukrecon-ai | `GEMINI_API_KEY` | API key Gemini |
| gepukrecon-api | `DATABASE_URL` | connection string Neon |
| gepukrecon-api | `AI_SERVICE_URL` | `https://gepukrecon-ai.onrender.com` (URL layanan AI) |
| gepukrecon-api | `CORS_ORIGIN` | `https://gepukrecon-web.onrender.com` (URL frontend) |
| gepukrecon-web | `VITE_API_BASE_URL` | `https://gepukrecon-api.onrender.com/api/v1` |
| gepukrecon-web | `VITE_STREAMLIT_URL` | URL dashboard Streamlit (langkah 3) |

   `JWT_SECRET` dan `AI_SERVICE_TOKEN` dibuat otomatis oleh Render (tidak perlu diisi). URL pasti tiap layanan terlihat di dashboard Render; bila berbeda dari contoh di atas, sesuaikan lalu **Manual Deploy** ulang frontend (variabel `VITE_*` dibaca saat build).
3. Cek: `https://gepukrecon-api.onrender.com/api/v1/health` dan `https://gepukrecon-ai.onrender.com/health`.

## 3. Dashboard Streamlit
1. Masuk ke https://share.streamlit.io dengan akun GitHub → **Create app** → repo `GepukRecon-AI`, branch yang sama, file `04_dashboard_gepuk.py`.
2. Salin URL-nya ke `VITE_STREAMLIT_URL` di `gepukrecon-web`, lalu deploy ulang frontend.

## Akun demo
Dari `npm run db:seed`: Kepala Toko `kepala` / `kepala123`, Crew `crew` / `crew123`. Ganti password atau bagikan hanya ke tim/penilai.
