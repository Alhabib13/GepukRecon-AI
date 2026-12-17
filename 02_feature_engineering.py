import os
import pandas as pd
import numpy as np


def add_calendar_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Menambahkan fitur kalender, akhir pekan, dan periode tanggal gajian (payday).
    """
    df = df.copy()
    dt = pd.to_datetime(df["tanggal_operasional"])

    df["day_of_week"] = dt.dt.dayofweek  # 0=Senin, 6=Minggu
    df["day_of_month"] = dt.dt.day
    df["is_weekend"] = (df["day_of_week"] >= 4).astype(int)  # Jumat, Sabtu, Minggu
    df["is_payday"] = ((df["day_of_month"] >= 25) | (df["day_of_month"] <= 5)).astype(int)

    # Encoding siklikal agar model paham Minggu (6) berdekatan dengan Senin (0)
    df["dow_sin"] = np.sin(2 * np.pi * df["day_of_week"] / 7.0)
    df["dow_cos"] = np.cos(2 * np.pi * df["day_of_week"] / 7.0)

    if "is_libur" not in df.columns:
        df["is_libur"] = 0

    return df


def add_lag_and_rolling_features(
    df: pd.DataFrame, target_col: str = "kebutuhan_stok_clean"
) -> pd.DataFrame:
    """
    Membuat fitur historis (lag) dan statistik bergerak (rolling window) per kode_bahan.
    Menggunakan shift(1) sebelum rolling untuk mencegah data leakage.
    """
    df = df.sort_values(["kode_bahan", "tanggal_operasional"]).copy()
    grp = df.groupby("kode_bahan")[target_col]

    # 1. Lag features kebutuhan stok (t-1, t-2, t-3, t-7)
    for lag in [1, 2, 3, 7]:
        df[f"lag_{lag}_stok"] = grp.shift(lag)

    # 2. Rolling statistics (rata-rata & standar deviasi 3 hari dan 7 hari terakhir)
    shifted_series = grp.shift(1)
    df["rolling_mean_3d"] = (
        shifted_series.groupby(df["kode_bahan"])
        .rolling(window=3, min_periods=1)
        .mean()
        .reset_index(level=0, drop=True)
    )
    df["rolling_mean_7d"] = (
        shifted_series.groupby(df["kode_bahan"])
        .rolling(window=7, min_periods=1)
        .mean()
        .reset_index(level=0, drop=True)
    )
    df["rolling_std_7d"] = (
        shifted_series.groupby(df["kode_bahan"])
        .rolling(window=7, min_periods=2)
        .std()
        .reset_index(level=0, drop=True)
        .fillna(0)
    )

    # Rasio tren jangka pendek vs mingguan (>1 artinya permintaan sedang naik)
    df["trend_ratio_3d_vs_7d"] = np.where(
        df["rolling_mean_7d"] > 0,
        df["rolling_mean_3d"] / df["rolling_mean_7d"],
        1.0,
    )

    return df


def add_sales_context_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Menambahkan fitur konteks penjualan harian (menggunakan lag_1 agar tidak bocor
    saat memprediksi hari ke depan).
    """
    df = df.sort_values(["kode_bahan", "tanggal_operasional"]).copy()

    if "jumlah_transaksi" in df.columns:
        df["lag_1_transaksi"] = (
            df.groupby("kode_bahan")["jumlah_transaksi"].shift(1).fillna(0)
        )

    if "qty_paket" in df.columns and "qty_tanpa_nasi" in df.columns:
        total_porsi = df["qty_paket"] + df["qty_tanpa_nasi"]
        rasio_tanpa_nasi = np.where(
            total_porsi > 0, df["qty_tanpa_nasi"] / total_porsi, 0.0
        )
        df["rasio_tanpa_nasi_raw"] = rasio_tanpa_nasi
        df["lag_1_rasio_tanpa_nasi"] = (
            df.groupby("kode_bahan")["rasio_tanpa_nasi_raw"].shift(1).fillna(0.0)
        )
        df.drop(columns=["rasio_tanpa_nasi_raw"], inplace=True)

    return df


def add_multistep_targets(
    df: pd.DataFrame, target_col: str = "kebutuhan_stok_clean"
) -> pd.DataFrame:
    """
    Membuat variabel target prediksi kebutuhan stok untuk 1, 2, dan 3 hari ke depan
    (sesuai kebutuhan Project Plan: prediksi stok menu harian 2-3 hari ke depan).
    """
    df = df.sort_values(["kode_bahan", "tanggal_operasional"]).copy()
    grp = df.groupby("kode_bahan")[target_col]

    df["target_t1"] = grp.shift(-1)  # Besok (H+1)
    df["target_t2"] = grp.shift(-2)  # Lusa (H+2)
    df["target_t3"] = grp.shift(-3)  # 3 hari ke depan (H+3)

    return df


def build_features(
    df_daily: pd.DataFrame, is_inference: bool = False
) -> pd.DataFrame:
    """
    Fungsi modular utama yang bisa dipanggil baik saat training maupun
    saat endpoint FastAPI melakukan prediksi real-time.
    """
    df = add_calendar_features(df_daily)
    df = add_lag_and_rolling_features(df, target_col="kebutuhan_stok_clean")
    df = add_sales_context_features(df)

    if not is_inference:
        df = add_multistep_targets(df, target_col="kebutuhan_stok_clean")

    return df


def run_feature_engineering(
    input_path: str = "data/processed/01_daily_stock_cleaned.csv",
    output_dir: str = "data/processed",
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """
    Pipeline utama Tahap 02: Load data bersih -> Buat fitur & target ->
    Pisahkan dataset training dan dataset inferensi terbaru -> Simpan CSV.
    """
    if not os.path.exists(input_path):
        raise FileNotFoundError(
            f"File input tidak ditemukan: {input_path}. "
            "Jalankan 01_preprocessing.py terlebih dahulu untuk menghasilkan data harian bersih."
        )

    os.makedirs(output_dir, exist_ok=True)
    df_daily = pd.read_csv(input_path)
    df_daily["tanggal_operasional"] = pd.to_datetime(df_daily["tanggal_operasional"])

    df_full = build_features(df_daily, is_inference=False)

    # Pilih kolom fitur & metadata yang bersih untuk diserahkan ke tim AI (Varel & Mila)
    meta_cols = [
        "tanggal_operasional",
        "kode_bahan",
        "nama_bahan",
        "satuan_stok",
        "lot_beli_satuan_stok",
        "harga_per_satuan_stok",
        "stok_siap_oktober_per_hari",
    ]
    feature_cols = [
        "day_of_week",
        "day_of_month",
        "is_weekend",
        "is_payday",
        "is_libur",
        "dow_sin",
        "dow_cos",
        "kebutuhan_stok_clean",
        "lag_1_stok",
        "lag_2_stok",
        "lag_3_stok",
        "lag_7_stok",
        "rolling_mean_3d",
        "rolling_mean_7d",
        "rolling_std_7d",
        "trend_ratio_3d_vs_7d",
        "lag_1_transaksi",
        "lag_1_rasio_tanpa_nasi",
    ]
    target_cols = ["target_t1", "target_t2", "target_t3"]

    avail_meta = [c for c in meta_cols if c in df_full.columns]
    avail_feat = [c for c in feature_cols if c in df_full.columns]

    # 1. Dataset Training: Hapus baris awal (NaN akibat lag_7) dan 3 baris akhir (NaN akibat target_t3)
    train_df = df_full[avail_meta + avail_feat + target_cols].dropna(
        subset=["lag_7_stok", "target_t1", "target_t2", "target_t3"]
    ).reset_index(drop=True)

    # 2. Dataset Inferensi Terbaru: Ambil tanggal paling akhir per kode_bahan
    # (untuk langsung dipakai demo memprediksi 3 hari ke depan)
    latest_date = df_full["tanggal_operasional"].max()
    inference_df = (
        df_full[df_full["tanggal_operasional"] == latest_date][avail_meta + avail_feat]
        .dropna(subset=["lag_7_stok"])
        .reset_index(drop=True)
    )

    train_out_path = os.path.join(output_dir, "02_train_features_gepuk.csv")
    infer_out_path = os.path.join(output_dir, "02_latest_inference_features.csv")

    train_df.to_csv(train_out_path, index=False)
    inference_df.to_csv(infer_out_path, index=False)

    print(f"[SUCCESS] Dataset training siap latih: {train_out_path} ({train_df.shape})")
    print(f"[SUCCESS] Dataset inferensi terbaru ({latest_date.date()}): {infer_out_path} ({inference_df.shape})")

    return train_df, inference_df


if __name__ == "__main__":
    run_feature_engineering()