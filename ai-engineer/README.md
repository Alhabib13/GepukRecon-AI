# Modul AI Engineering (GepukRecon-AI - Tim A26-CS192)

Folder ini berisi kode pelatihan model prediksi stok, layanan REST API dengan FastAPI, dan integrasi Gemini API untuk membantu operasional harian UMKM Ayam Gepuk Bandar.

* PIC AI Engineering: Muhammad Varel Al Khatran Savero & Mila Cahaya Rani
* Fitur utama: prediksi kebutuhan stok 2-3 hari ke depan (24 bahan baku seperti ayam, sambal, tahu, tempe) dan ringkasan rekomendasi harian lewat Gemini API.

## 1. Masalah yang Diselesaikan

Di Ayam Gepuk Bandar, penentuan jumlah stok bahan baku harian masih mengandalkan perkiraan manual. Akibatnya stok bahan utama sering habis duluan saat hari ramai (akhir pekan atau tanggal gajian), atau malah sisa terlalu banyak di hari sepi.

Model di folder ini dipakai untuk menebak kebutuhan stok 1, 2, dan 3 hari ke depan (`target_t1`, `target_t2`, `target_t3`) berdasarkan riwayat pemakaian harian, rata-rata bergerak, dan pola kalender. Hasil angkanya lalu dibulatkan ke kelipatan lot beli dan dirangkum menjadi saran singkat untuk Kepala Toko.

## 2. Dataset dan Preprocessing

Data yang dipakai berasal dari hasil olahan tim Data Science di folder `../data/processed/`:

* `01_daily_stock_cleaned.csv`: 2.208 baris data harian bersih (92 hari x 24 bahan, 2026-08-01 sampai 2026-10-31).
* `02_train_features_gepuk.csv`: 1.968 baris data siap latih (82 hari x 24 bahan, 2026-08-08 sampai 2026-10-28) yang sudah memuat fitur kalender, lag, rolling statistics, dan target `target_t1` sampai `target_t3`.
* `02_latest_inference_features.csv`: 24 baris data hari terakhir (2026-10-31) untuk simulasi prediksi.

Tahapan preprocessing yang dijalankan di `src/train.py`:

1. Membuang kolom identitas dan teks yang bukan fitur angka (`tanggal_operasional`, `nama_bahan`, `satuan_stok`, `stok_siap_oktober_per_hari`).
2. Membagi data berdasarkan urutan waktu (time-based split) supaya data masa depan tidak bocor ke proses latihan:
   * Train Set: 1.632 baris (2026-08-08 sampai 2026-10-14, 68 hari pertama).
   * Test Set: 336 baris (2026-10-15 sampai 2026-10-28, 14 hari terakhir).
3. Menyiapkan `ColumnTransformer` untuk 20 fitur numerik (`SimpleImputer` median, plus `StandardScaler` khusus untuk `Ridge`) dan 1 fitur kategori `kode_bahan` (`SimpleImputer` modus + `OrdinalEncoder`).
4. Memastikan hasil prediksi tidak pernah bernilai negatif (`np.clip(..., 0, None)`) dan menyediakan pembulatan ke atas sesuai `lot_beli_satuan_stok`.

## 3. Perbandingan Model dan Hasil Tuning

Semua model diuji pada Test Set yang sama (336 baris) dengan metrik MAE dan RMSE rata-rata dari `t+1`, `t+2`, dan `t+3`:

| Model / Konfigurasi | MAE Avg | RMSE Avg | MAE t+1 | MAE t+2 | MAE t+3 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **HistGradientBoosting (Tuned - Terpilih)** | **7.04** | **11.89** | **7.05** | **7.00** | **7.07** |
| Random Forest (`n_estimators=200, max_depth=10`) | 7.16 | 12.52 | 7.08 | 7.16 | 7.23 |
| LightGBM (`n_estimators=200, lr=0.05`) | 7.25 | 12.49 | 7.18 | 7.11 | 7.47 |
| HistGradientBoosting (Default) | 7.36 | 12.10 | 7.43 | 7.24 | 7.41 |
| Ridge Regression (`alpha=10.0`) | 7.40 | 12.91 | 7.40 | 7.38 | 7.41 |
| Moving Average 7 Hari (Baseline) | 7.68 | 13.26 | 7.27 | 7.70 | 8.07 |
| Exponential Smoothing `alpha=0.3` (Baseline) | 7.78 | 13.57 | 7.52 | 7.77 | 8.05 |
| Moving Average 3 Hari (Baseline) | 8.52 | 15.03 | 8.35 | 8.58 | 8.62 |

### Pengaruh Penyetelan Hyperparameter

Mengubah parameter `HistGradientBoostingRegressor` dari setelan bawaan menjadi `max_iter=200`, `max_depth=6`, `learning_rate=0.05`, `min_samples_leaf=15`, dan `l2_regularization=1.0` menurunkan MAE Avg dari `7.36` ke `7.04` (turun sekitar 4,3%) dan RMSE Avg dari `12.10` ke `11.89`. Error dari `t+1` (7.05) sampai `t+3` (7.07) juga jadi lebih merata.

### Pengecekan Distribusi Data

Karena kasus ini adalah regresi (bukan klasifikasi kelas), pengecekan keseimbangan dilihat dari jumlah data per bahan (`kode_bahan`). Seluruh 24 bahan baku punya jumlah baris yang sama persis, yaitu 82 hari per bahan (total 1.968 baris), jadi tidak perlu oversampling atau undersampling.

### Alasan Memilih HistGradientBoosting (Tuned)

Model ini disimpan ke `models/best_model.joblib` dan dipakai di FastAPI karena:

1. Error rata-rata (MAE Avg `7.04`) paling rendah di antara semua kandidat, lebih baik sekitar 8,3% dibanding baseline terbaik (Moving Average 7 Hari `7.68`).
2. RMSE Avg (`11.89`) juga paling rendah, artinya tebakan model lebih aman saat permintaan naik di hari ramai dibanding rata-rata biasa (`13.26`).
3. Sudah bawaan `scikit-learn` dan proses training-nya cepat, jadi praktis saat nanti di-deploy.

## 4. Fitur Generatif AI (`src/genai_insight.py`)

Endpoint `POST /api/v1/ai/generate-insight` memakai Google Gemini API (`gemini-flash-lite-latest`, bisa diganti lewat `GEMINI_MODEL`) untuk merangkum angka prediksi stok menjadi saran harian berbahasa Indonesia. Prompt-nya dibatasi supaya hanya memakai angka dari output model ML dan tidak mengarang angka baru.

Kalau `GEMINI_API_KEY` belum diisi, koneksi timeout, atau kuota gratis habis (HTTP 429), layanan akan otomatis beralih ke ringkasan cadangan berbasis aturan beserta pesan peringatan tanpa mengembalikan HTTP Error 500.

## 5. Sumber Dataset, API, dan Library

* Dataset: data sintetis operasional UMKM Ayam Gepuk Bandar dari tim Data Science A26-CS192 (`dataset_gepuk/` dan `data/processed/`).
* API Generatif AI: Google Gemini API (`https://generativelanguage.googleapis.com`, model `gemini-flash-lite-latest`).
* Library Python:
  * `pandas`, `numpy`: pengolahan tabel dan hitungan numerik
  * `scikit-learn`: preprocessing (`ColumnTransformer`, `Pipeline`), model (`HistGradientBoostingRegressor`, `RandomForestRegressor`, `Ridge`), dan metrik MAE/RMSE
  * `lightgbm`: model pembanding `LGBMRegressor`
  * `joblib`: menyimpan dan memuat model `best_model.joblib`
  * `fastapi`, `uvicorn`, `pydantic`: server REST API, validasi JSON, dan dokumentasi Swagger/OpenAPI
  * `python-dotenv`: membaca variabel environment dari `.env`

## 6. Cara Menjalankan dan Menguji

### Setup Environment
```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r ai-engineer/requirements.txt
```

### 1. Jalankan Baseline dan Training Model
```powershell
python ai-engineer/src/baseline.py
python ai-engineer/src/train.py
```

### 2. Jalankan Server FastAPI
Salin `ai-engineer/.env.example` menjadi `ai-engineer/.env`, lalu isi `GEMINI_API_KEY` (opsional; tanpa key tetap jalan dengan mode cadangan).
```powershell
uvicorn api.main:app --app-dir ai-engineer --reload --port 8000
```
Dokumentasi interaktif Swagger bisa dibuka di `http://127.0.0.1:8000/docs`.

### 3. Daftar Endpoint
* `GET /health`: cek status server dan model aktif
* `GET /api/v1/ai/model-metrics`: lihat hasil perbandingan 8 model
* `GET /api/v1/ai/predict-stock?horizon=3&kode_bahan=B01,B02,B03`: prediksi 2-3 hari dari data terbaru
* `POST /api/v1/ai/predict-from-history`: prediksi 2-3 hari dari input historis harian (misal 30 hari terakhir)
* `POST /api/v1/ai/generate-insight`: prediksi stok plus ringkasan rekomendasi Gen AI

### 4. Jalankan Pengujian Otomatis
```powershell
python ai-engineer/tests/test_api.py
```
