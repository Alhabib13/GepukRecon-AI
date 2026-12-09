import pandas as pd
import os

processed_files = [
    "data/processed/01_bom_audit_report.csv",
    "data/processed/01_daily_stock_cleaned.csv",
    "data/processed/02_latest_inference_features.csv",
    "data/processed/02_train_features_gepuk.csv"
]

raw_excel_files = [
    "dataset_gepuk/penjualan_harian.xlsx",
    "dataset_gepuk/penjualan_per_jam.xlsx",
    "dataset_gepuk/penjualan_harian_per_menu.xlsx",
    "dataset_gepuk/rekonsiliasi_stok_shift.xlsx",
    "dataset_gepuk/rekonsiliasi_kas_shift.xlsx"
]

print("=== 1. INSPEKSI FILE CSV (DATA PROCESSED) ===")
for file_path in processed_files:
    if os.path.exists(file_path):
        df = pd.read_csv(file_path)
        print(f"\nFile: {file_path} | Jumlah Baris: {df.shape[0]}, Kolom: {df.shape[1]}")
        print("Nama Kolom:", list(df.columns))
        print("Contoh 2 baris teratas:")
        print(df.head(2))
        print("-" * 60)

print("\n=== 2. INSPEKSI FILE EXCEL (DATASET PENDUKUNG) ===")
for file_path in raw_excel_files:
    if os.path.exists(file_path):
        df = pd.read_excel(file_path)
        print(f"\nFile: {file_path} | Jumlah Baris: {df.shape[0]}, Kolom: {df.shape[1]}")
        print("Nama Kolom:", list(df.columns))
        print("Contoh 2 baris teratas:")
        print(df.head(2))
        print("-" * 60)