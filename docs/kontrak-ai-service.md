# Kontrak Usulan: Backend ↔ AI Service

Dokumen ini untuk disepakati bersama tim AI Engineering (Varel & Mila). Selama AI service belum siap, backend otomatis memakai **baseline Moving Average 7 hari × faktor hari** (lihat `backend/src/services/forecast.service.js`), sehingga halaman Prediksi Stok tetap berjalan.

## Cara menghubungkan

Isi `ML_SERVICE_URL` di `backend/.env`, misalnya `ML_SERVICE_URL=http://localhost:8000`.
Jika service gagal merespons dalam 5 detik atau formatnya salah, backend kembali ke baseline dan menampilkan peringatan di dashboard.

## Endpoint yang dipanggil backend

`POST {ML_SERVICE_URL}/predict`

### Request

```json
{
  "startDate": "2026-12-03",
  "horizon": 3,
  "menus": [
    { "id": 1, "name": "Ayam Gepuk Dada" },
    { "id": 2, "name": "Ayam Gepuk Paha" }
  ],
  "history": [
    { "date": "2026-11-03", "menuId": 1, "quantity": 44 },
    { "date": "2026-11-03", "menuId": 2, "quantity": 57 }
  ]
}
```

- `history` berisi data porsi keluar 30 hari terakhir sebelum `startDate`.
- `horizon` adalah jumlah hari yang diprediksi, mulai dari `startDate` (1–7, default 3).

### Response (200)

```json
{
  "predictions": [
    { "date": "2026-12-03", "menuId": 1, "quantity": 46 },
    { "date": "2026-12-03", "menuId": 2, "quantity": 55 }
  ]
}
```

- `quantity` boleh desimal; backend membulatkannya dan mengubah nilai negatif menjadi 0.
- Field lain (mis. `model`, `mae`) boleh ditambahkan dan akan diabaikan.
