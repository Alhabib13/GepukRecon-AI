
from pathlib import Path
import pandas as pd
import streamlit as st


# PATH PROJECT

BASE_DIR = Path(__file__).resolve().parent.parent

DATASET_DIR = BASE_DIR / "dataset_gepuk"
PROCESSED_DIR = BASE_DIR / "data" / "processed"


# DAFTAR FILE EXCEL

EXCEL_FILES = {
    "sales_daily": "penjualan_harian.xlsx",
    "sales_menu": "penjualan_harian_per_menu.xlsx",
    "sales_hourly": "penjualan_per_jam.xlsx",
    "sales_items": "penjualan_item.xlsx",
    "sales_transactions": "penjualan_transaksi.xlsx",
    "cash_recon": "rekonsiliasi_kas_shift.xlsx",
    "stock_recon": "rekonsiliasi_stok_shift.xlsx",
    "master_materials": "master_bahan.xlsx",
    "master_menu": "master_menu.xlsx",
    "recipes": "resep_per_porsi.xlsx",
    "component_cost": "biaya_komponen_harian.xlsx",
}


# DAFTAR FILE CSV

PROCESSED_FILES = {
    "daily_stock": "01_daily_stock_cleaned.csv",
    "bom_audit": "01_bom_audit_report.csv",
    "train_features": "02_train_features_gepuk.csv",
    "inference_features": "02_latest_inference_features.csv",
}


# NORMALISASI TANGGAL

def normalize_dates(df):

    df = df.copy()

    for col in ["tanggal", "tanggal_operasional"]:

        if col not in df.columns:
            continue

        if pd.api.types.is_numeric_dtype(df[col]):

            values = pd.to_numeric(
                df[col], errors="coerce"
            )

            valid = values.dropna()

            if not valid.empty and valid.between(1, 100000).mean() >= 0.5:

                df[col] = pd.to_datetime(
                    values,
                    unit="D",
                    origin="1899-12-30",
                    errors="coerce"
                )

                continue

        df[col] = pd.to_datetime(
            df[col],
            errors="coerce"
        )

    return df


# LOAD EXCEL

@st.cache_data(show_spinner=False)
def load_excel(filename):

    path = DATASET_DIR / filename

    if not path.exists():
        raise FileNotFoundError(
            f"File Excel tidak ditemukan: {path}"
        )

    df = pd.read_excel(path)

    return normalize_dates(df)


# LOAD CSV

@st.cache_data(show_spinner=False)
def load_csv(filename):

    path = PROCESSED_DIR / filename

    if not path.exists():
        raise FileNotFoundError(
            f"File CSV tidak ditemukan: {path}"
        )

    df = pd.read_csv(path)

    return normalize_dates(df)


# LOAD SEMUA DATA DASHBOARD

def load_dashboard_data():

    data = {}
    errors = {}

    for key, filename in EXCEL_FILES.items():

        try:
            data[key] = load_excel(filename)

        except Exception as e:
            errors[key] = str(e)

    for key, filename in PROCESSED_FILES.items():

        try:
            data[key] = load_csv(filename)

        except Exception as e:
            errors[key] = str(e)

    return data, errors
