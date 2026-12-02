# Dataset DUMMY v3 (sintetis) - Aplikasi Rekonsiliasi Stok vs Omset, Ayam Gepuk Bandar

PENTING: semua angka dibangkitkan secara sintetis. Yang berasal dari pemilik data: menu dan harga jual, toko buka 24 jam (3 shift A/B/C),
rata-rata omset per shift per bulan, stok yang disiapkan per hari (Oktober), biaya komponen harian (sambal, bumbu, srondeng).
Selebihnya (resep per porsi, harga beli bahan, jam pasti shift, metode bayar, toleransi, jumlah akun) = ASUMSI.
Periode: 2026-08-01 s/d 2026-10-31. Mata uang: Rupiah.

## Tanggal operasional
Shift C (22:00-05:59) dimasukkan ke tanggal operasional hari ia dimulai. Kolom `tanggal` di penjualan_transaksi adalah tanggal kalender
(struk jam 00:00-05:59 bertanggal H+1), sedangkan `tanggal_operasional` dipakai untuk semua agregat.

## File
| File | Isi | Granularitas |
|---|---|---|
| master_menu | semua item jual (varian dipisah), harga jual, HPP bahan langsung | 1 baris/item |
| master_bahan | 24 bahan: satuan, harga, toleransi, stok siap Oktober + sumbernya | 1 baris/bahan |
| resep_per_porsi | pemakaian bahan per 1 porsi menu (status_data) | menu x bahan |
| stok_disiapkan_harian | target stok siap awal hari per bahan (dari pemilik atau asumsi) | hari x bahan |
| penjualan_transaksi | struk pembeli: waktu, shift, total, metode bayar, qty struk dapur vs pembeli | 1 baris/struk |
| penjualan_item | rincian item per struk | 1 baris/item |
| penjualan_harian | omset total dan per shift, cash/qris, qty, jam puncak, laba kotor estimasi | 1 baris/hari |
| penjualan_harian_per_menu | qty dan omset per menu per hari | hari x menu |
| penjualan_per_jam | transaksi, qty, omset per jam (24 jam) | hari x shift x jam |
| biaya_komponen_harian | sambal/bumbu/srondeng harga jadi per hari | 1 baris/hari |
| rekonsiliasi_stok_shift | stok awal, masuk (siap/tambahan), terjual teoritis, seharusnya, fisik, selisih, status | shift x bahan |
| rekonsiliasi_kas_shift | total struk cash vs uang cash dihitung crew | shift |
| akun_pengguna, konfigurasi_operasional | akun dummy dan parameter | - |

## Rekonsiliasi stok
stok_seharusnya = stok_awal + barang_masuk - terjual_teoritis_dari_struk - penyesuaian_tercatat
selisih = stok_fisik - stok_seharusnya (negatif = kurang)
status = MELEBIHI_TOLERANSI jika |selisih| > max(toleransi_persen x terjual_teoritis, toleransi_unit_min)
barang_masuk_siap hanya terjadi di shift A (mengisi stok sampai target harian); barang_masuk_tambahan = belanja susulan saat stok tidak cukup.

## Sumber selisih yang disuntik (ground truth sintetis)
- pemakaian_dapur_tanpa_struk: ~1,2% transaksi ada 1 paket yang dibuat dapur tapi tidak ada di struk pembeli.
- is_anomali_sintetis = 1: pemakaian bahan digelembungkan 10-22% pada ~5% shift (1-2 bahan). Di data asli kolom ini tidak ada.
- Selisih kas: ~3% shift uang cash kurang 3-8%. Noise susut normal membuat sebagian baris melebihi toleransi secara alami.

## Catatan
- Rata-rata omset per shift per bulan mengikuti angka pemilik; total harian Agustus (rata-rata Rp2,9 juta) dan Oktober (Rp4,1 juta)
  berada di/atas batas atas rentang harian yang diberikan sebelumnya (Agu 2,2-2,8 juta; Okt 3,6-4,1 juta).
- Jika aplikasi kasir tidak punya ekspor, tabel level struk (transaksi, item, per jam) dan perbandingan struk dapur vs pembeli tidak akan ada di data asli.
- Stok awal 1 Agustus = 0; stok siap Agu/Sep adalah skala dari Oktober (asumsi).
