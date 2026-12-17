# Kontrak API Shift (rekonsiliasi per shift)

Prefix: `/api/v1`. Semua endpoint wajib login (`Authorization: Bearer <token>`). Peran: `crew` dan `kepala_toko` boleh semuanya, kecuali yang ditandai.
Format respons sama dengan API lain: `{ "status": "success" | "fail", "message": "...", "data": {...} }`; error validasi menyertakan `errors`.

## Alur
1. Crew **buka shift** (A/B/C). Stok awal otomatis = stok fisik shift sebelumnya yang sudah ditutup (shift pertama: isi `openingStocks`).
2. Selama shift berjalan, `GET /shifts/current` memberi daftar bahan beserta stok awal untuk form.
3. Akhir shift, crew **tutup shift**: kirim stok masuk dan stok fisik semua bahan, penyesuaian beralasan, jumlah terjual per menu, dan uang. Sistem langsung menghitung rekonsiliasi.
4. Crew shift berikutnya atau Kepala Toko **memverifikasi** serah terima (pembuat penutupan tidak boleh memverifikasi sendiri, kecuali Kepala Toko).

## Endpoint
| Method | Path | Fungsi |
|---|---|---|
| GET | `/ingredients` | Daftar bahan aktif (id, nama, satuan, toleransi) |
| GET | `/shifts/current` | Detail shift yang sedang terbuka, atau `{ "shift": null }` |
| POST | `/shifts/open` | Buka shift |
| POST | `/shifts/:id/preview` | Hitung selisih dari isian sementara **tanpa menyimpan** (untuk layar cek ulang) |
| POST | `/shifts/:id/close` | Tutup shift dan hitung rekonsiliasi |
| POST | `/shifts/:id/verify` | Verifikasi serah terima |
| GET | `/shifts?status=&from=&to=&limit=` | Riwayat (limit default 30), memuat jumlah bahan selisih dan status kas |
| GET | `/shifts/:id` | Detail lengkap satu shift |

## POST /shifts/open
```json
{ "code": "A", "date": "2026-12-12", "openingStocks": [{ "ingredientId": 2, "quantity": 300 }] }
```
- `code`: `A` | `B` | `C` (wajib). `date`: opsional, default hari ini (shift C masuk ke tanggal ia dimulai).
- `openingStocks`: hanya dipakai bila belum ada shift sebelumnya.
- 400 bila masih ada shift terbuka. 409 bila kombinasi tanggal + kode sudah ada.

## POST /shifts/:id/close
```json
{
  "stocks": [{ "ingredientId": 2, "stockIn": 0, "physicalStock": 87 }],
  "adjustments": [{ "ingredientId": 2, "quantity": 3, "reason": "rusak", "note": "jatuh" }],
  "sales": [{ "menuId": 1, "quantity": 200 }],
  "cash": { "cashierTotalReported": 2000000, "cashExpected": 1500000, "cashCounted": 1440000 },
  "note": "opsional"
}
```
- `stocks`: **semua bahan di shift wajib ada** dan `physicalStock` wajib diisi (kosong ditolak, tidak dianggap 0). `stockIn` default 0.
- `adjustments.reason`: `rusak` | `retur` | `dikonsumsi_crew` | `tumpah` | `lainnya`.
- `sales`: satu menu hanya sekali. Menu tanpa resep (minuman, sambal, dll.) diterima dan dilaporkan di `untrackedMenus`.
- `cash`: ketiganya opsional (`null` bila tidak diisi). `cashierTotalReported` = total omset menurut kasir (validasi silang dengan Σ terjual × harga), `cashExpected` = total tunai menurut kasir, `cashCounted` = uang tunai yang dihitung.

## POST /shifts/:id/preview
Body sama persis dengan `/close`, aturan validasinya juga sama (400 bila ada stok fisik yang kosong atau shift sudah ditutup). Tidak ada data yang disimpan dan shift tetap terbuka.

Respons `data.preview`: `stocks` (baris rekonsiliasi per bahan, format sama dengan detail shift), `cash`, `summary` (`stockMatch`, `stockDiscrepancies`, `cashStatus`, `overallStatus`), `untrackedMenus`, `warnings`. Frontend memakainya di langkah 3 Tutup Shift untuk menandai angka yang kemungkinan salah ketik.

`GET /shifts` kini juga mengembalikan `closedBy`, `discrepancyValue` (total nilai rupiah selisih stok) dan `salesTotal` per shift; `GET /shifts/:id` memuat `ingredientCode` di setiap baris stok.

### Rumus
```
terpakai teoritis = Σ(porsi terjual × resep)
stok seharusnya   = stok awal + stok masuk − terpakai teoritis − penyesuaian
selisih           = stok fisik − stok seharusnya        (negatif = kurang)
toleransi         = max(toleransi% × terpakai teoritis, toleransi minimum satuan)
status            = MATCH jika |selisih| ≤ toleransi, selain itu DISCREPANCY
kas               = MATCH jika |selisih| ≤ Rp10.000 pada kedua pemeriksaan (omset dan tunai)
```

### Contoh respons (dipangkas): stok awal 300, terjual 200, fisik 87
```json
{
  "status": "success",
  "message": "Shift ditutup: terdapat selisih yang perlu dicek",
  "data": {
    "shift": {
      "id": 1,
      "date": "2026-12-12",
      "code": "A",
      "status": "CLOSED",
      "openedByName": "Crew Toko",
      "closedByName": "Crew Toko",
      "stocks": [
        {
          "ingredientId": 2,
          "ingredientName": "Ayam paha",
          "unit": "potong",
          "tolerancePercent": 2,
          "toleranceMinUnit": 1,
          "unitCost": 3100,
          "openingStock": 300,
          "stockIn": 0,
          "physicalStock": 87,
          "theoreticalUsed": 200,
          "adjustments": 0,
          "expectedStock": 100,
          "difference": -13,
          "differencePercent": -6.5,
          "differenceValue": -40300,
          "status": "DISCREPANCY"
        },
        {
          "ingredientId": 21,
          "ingredientName": "Beras",
          "unit": "kg",
          "tolerancePercent": 3,
          "toleranceMinUnit": 0.5,
          "unitCost": 14000,
          "openingStock": 50,
          "stockIn": 0,
          "physicalStock": 30,
          "theoreticalUsed": 20,
          "adjustments": 0,
          "expectedStock": 30,
          "difference": 0,
          "differencePercent": 0,
          "differenceValue": 0,
          "status": "MATCH"
        },
        "... (23 bahan)"
      ],
      "sales": [
        {
          "menuId": 1,
          "menuName": "Paket Ayam Paha",
          "price": 10000,
          "quantity": 200,
          "subtotal": 2000000
        }
      ],
      "adjustments": [],
      "cash": {
        "salesTotalComputed": 2000000,
        "cashierTotalReported": 2000000,
        "cashExpected": 1500000,
        "cashCounted": 1440000,
        "salesDifference": 0,
        "cashDifference": -60000,
        "tolerance": 10000,
        "status": "DISCREPANCY"
      },
      "summary": {
        "stockMatch": 22,
        "stockDiscrepancies": 1,
        "cashStatus": "DISCREPANCY",
        "overallStatus": "DISCREPANCY"
      },
      "untrackedMenus": [],
      "warnings": []
    }
  }
}
```

## Kode error umum
| Kode | Arti |
|---|---|
| 400 | Validasi gagal, shift sudah ditutup, masih ada shift terbuka, stok fisik belum lengkap |
| 401 | Belum login |
| 403 | Verifikasi oleh orang yang menutup shift (selain Kepala Toko) |
| 404 | Shift tidak ditemukan |
| 409 | Shift dengan tanggal dan kode yang sama sudah ada |

## Catatan
- Pilihan tambahan paket sayap dan ati ampela (tahu/tempe/cakar) belum terwakili di menu, jadi stok tahu, tempe, dan ceker akan terlihat sedikit kurang.
- Resep, harga bahan, dan toleransi masih perkiraan (kolom `source` di `menu_recipes`). Ganti lewat `backend/src/db/seed_shift.js`.
