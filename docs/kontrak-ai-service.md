# Kontrak Integrasi: Backend ↔ AI Service

Disepakati bersama tim AI Engineering (Varel & Mila) dan Full-stack. AI service = FastAPI di folder `ai-engineer/` (model HistGradientBoosting + Gemini). Frontend **tidak** memanggil AI service langsung; semua lewat backend Express.

```
Frontend ──► Backend Express (/api/v1/ai/...) ──► AI service (FastAPI)
                 │                                   ├─ POST /api/v1/ai/predict-from-history
                 │                                   ├─ POST /api/v1/ai/generate-insight
                 │                                   └─ GET  /api/v1/ai/model-metrics
                 └─► PostgreSQL (riwayat pemakaian bahan, riwayat saran AI)
```

## Menjalankan

```bash
# AI service (sekali: python -m venv .venv && pip install -r ai-engineer/requirements.txt)
uvicorn api.main:app --app-dir ai-engineer --port 8000

# backend/.env
AI_SERVICE_URL=http://localhost:8000
```

Jika `AI_SERVICE_URL` kosong, AI service mati, lambat (> 8 detik prediksi, > 25 detik saran), atau datanya kurang dari 7 hari, backend **tidak error**: prediksi memakai baseline Moving Average 7 hari × faktor hari, saran memakai ringkasan otomatis, dan alasannya dikirim di `notes` / `warning` agar bisa ditampilkan ke pengguna.

## Data yang dikirim backend ke AI service

Backend menyusun pemakaian bahan per hari dari 30 hari terakhir:

| Tanggal yang punya… | Pemakaian bahan hari itu |
|---|---|
| shift yang sudah ditutup | Σ (stok awal + stok masuk − stok fisik) semua shift hari itu → sama dengan target `kebutuhan_stok_clean` tim Data Science |
| hanya input harian | Σ (porsi keluar × resep per porsi) |

Bahan yang tidak terpakai di tanggal yang punya data dihitung 0. Tanggal tanpa data sama sekali dilewati.

Bahan dicocokkan lewat kolom `ingredients.ai_code` (B01–B24 dari `dataset_gepuk/master_bahan.xlsx`). Model memisah paha atas (B02) dan paha bawah (B03); aplikasi menggabungkan keduanya sebagai **Ayam paha → B02**.

### `POST /api/v1/ai/predict-from-history`

```json
{
  "horizon": 3,
  "records": [
    {
      "tanggal_operasional": "2026-11-17",
      "kode_bahan": "B01",
      "nama_bahan": "Ayam dada",
      "satuan_stok": "potong",
      "lot_beli_satuan_stok": 2,
      "harga_per_satuan_stok": 3500,
      "kebutuhan_stok_harian": 25.4,
      "is_libur": 0,
      "rasio_tanpa_nasi": 0.105
    }
  ]
}
```

`jumlah_transaksi` tidak dicatat aplikasi, jadi memakai nilai bawaan AI service. Respons: format `PredictStockResponse` (lihat Swagger `http://localhost:8000/docs`). Prediksi dimulai sehari setelah tanggal data terakhir.

### `POST /api/v1/ai/generate-insight`

Sama seperti di atas ditambah `catatan_toko`. Field **`records`** (baru, opsional) membuat Gemini meringkas prediksi dari data aplikasi; tanpa `records` AI service memakai snapshot CSV lamanya. Backend memeriksa tanggal prediksi di respons; jika tidak cocok (AI service versi lama), backend memakai ringkasan otomatisnya sendiri.

## Endpoint backend untuk frontend

Semua butuh login (`Authorization: Bearer <token>`).

| Method | Path | Peran | Fungsi |
|---|---|---|---|
| GET | `/api/v1/ai/status` | semua | `{ configured, online, model, metrics: { mae, rmse } }` — tidak pernah 500 |
| GET | `/api/v1/ai/ingredient-forecast?days=1..3` | semua | Prediksi kebutuhan per bahan + jumlah yang perlu dibeli |
| POST | `/api/v1/ai/insights` | Kepala Toko | Buat saran Gen AI `{ days, note? }` dan simpan ke riwayat |
| GET | `/api/v1/ai/insights?limit=1..50` | Kepala Toko | Riwayat saran (terbaru dulu) |

`GET /api/v1/ai/predict-stock` (prediksi per **menu**) tetap ada dan selalu memakai baseline.

### Contoh respons `GET /api/v1/ai/ingredient-forecast?days=3` (dipangkas)

```json
{
  "status": "success",
  "data": {
    "method": "ai-service",
    "model": "HistGradientBoosting (Tuned)",
    "horizonDays": 3,
    "historyDays": 16,
    "lastDataDate": "2026-12-16",
    "stockSource": "last-closed-shift",
    "notes": [],
    "items": [
      {
        "ingredientId": 2,
        "code": "ayam_paha",
        "aiCode": "B02",
        "name": "Ayam paha",
        "unit": "potong",
        "purchaseLot": 2,
        "method": "ai-service",
        "currentStock": 87,
        "predictions": [
          { "date": "2026-12-17", "quantity": 80.4 },
          { "date": "2026-12-18", "quantity": 86.1 },
          { "date": "2026-12-19", "quantity": 84 }
        ],
        "totalNeed": 250.5,
        "toBuy": 164
      }
    ]
  }
}
```

- `method`: `ai-service` | `moving-average-baseline` | `none` (belum ada data).
- `stockSource`: `open-shift` (stok awal shift berjalan) | `last-closed-shift` (stok fisik shift terakhir) | `null`.
- `toBuy` = kebutuhan total − stok saat ini, dibulatkan ke atas ke kemasan beli; `null` bila stok belum diketahui.
- `notes`: kalimat siap tampil (data terlambat, stok belum diketahui, AI service mati, dll.).

### Respons `POST /api/v1/ai/insights` (201)

```json
{
  "status": "success",
  "message": "Saran AI berhasil dibuat",
  "data": {
    "insight": {
      "id": 7,
      "horizonDays": 3,
      "storeNote": "Besok ada pesanan katering 30 paket",
      "provider": "google-gemini",
      "model": "gemini-flash-lite-latest",
      "status": "success",
      "warning": null,
      "insight": "- Siapkan ayam paha 80 potong ...",
      "forecastMethod": "ai-service",
      "forecast": [ { "ingredientId": 2, "name": "Ayam paha", "predictions": [], "totalNeed": 250.5, "toBuy": 164 } ],
      "createdAt": "2026-12-17T03:12:00.000Z",
      "createdByName": "Kepala Toko"
    },
    "forecast": { "method": "ai-service", "items": [] }
  }
}
```

`status` = `fallback` (dengan `warning` berisi alasannya) bila Gemini/AI service tidak tersedia; pesan respons ikut menjelaskannya.
