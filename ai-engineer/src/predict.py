"""Modul inferensi prediksi kebutuhan stok 2-3 hari ke depan untuk GepukRecon-AI.

Mendukung dua mode inferensi:
1. Prediksi langsung dari snapshot fitur terbaru (02_latest_inference_features.csv).
2. Prediksi dari input data historis harian (misal 30 hari terakhir) yang dikirim oleh Back-End.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parents[1]
BEST_MODEL_PATH = BASE_DIR / "models" / "best_model.joblib"
LATEST_FEATURES_PATH = (
    BASE_DIR.parent / "data" / "processed" / "02_latest_inference_features.csv"
)

_MODEL_CACHE: dict[str, Any] | None = None


def load_model_bundle() -> dict[str, Any]:
    """Muat model terbaik dari disk sekali saja (dengan cache di memori)."""
    global _MODEL_CACHE
    if _MODEL_CACHE is None:
        if not BEST_MODEL_PATH.exists():
            raise FileNotFoundError(
                f"Model belum ditemukan di {BEST_MODEL_PATH}. Jalankan src/train.py terlebih dahulu."
            )
        _MODEL_CACHE = joblib.load(BEST_MODEL_PATH)
    return _MODEL_CACHE


def _round_to_lot(value: float, lot_size: float | int | None) -> float:
    """Bulatkan rekomendasi stok ke atas sesuai kelipatan lot beli (minimal 1)."""
    clean_val = max(0.0, float(value))
    if not lot_size or lot_size <= 0:
        return round(clean_val, 2)
    return float(math.ceil(clean_val / lot_size) * lot_size)


def predict_from_latest_snapshot(
    kode_bahan_filter: list[str] | None = None,
    horizon: int = 3,
) -> list[dict[str, Any]]:
    """Hasilkan rekomendasi stok 2-3 hari ke depan dari file 02_latest_inference_features.csv."""
    bundle = load_model_bundle()
    pipeline = bundle["pipeline"]
    features = bundle["features"]

    if not LATEST_FEATURES_PATH.exists():
        raise FileNotFoundError(f"File fitur terbaru tidak ditemukan: {LATEST_FEATURES_PATH}")

    df = pd.read_csv(LATEST_FEATURES_PATH)
    if kode_bahan_filter:
        upper_filter = {k.strip().upper() for k in kode_bahan_filter}
        df = df[df["kode_bahan"].str.upper().isin(upper_filter)].copy()

    if df.empty:
        return []

    X = df[features]
    raw_preds = np.clip(pipeline.predict(X), 0, None)
    horizon = max(1, min(3, horizon))

    base_date = pd.to_datetime(df["tanggal_operasional"].iloc[0])
    results: list[dict[str, Any]] = []

    for idx, (_, row) in enumerate(df.iterrows()):
        lot = row.get("lot_beli_satuan_stok", 1)
        daily_forecasts = []
        for h in range(horizon):
            pred_val = float(raw_preds[idx, h])
            daily_forecasts.append(
                {
                    "hari_ke": h + 1,
                    "tanggal_prediksi": (base_date + pd.Timedelta(days=h + 1)).strftime("%Y-%m-%d"),
                    "prediksi_kebutuhan": round(pred_val, 2),
                    "rekomendasi_stok_lot": _round_to_lot(pred_val, lot),
                }
            )

        results.append(
            {
                "kode_bahan": str(row["kode_bahan"]),
                "nama_bahan": str(row["nama_bahan"]),
                "satuan_stok": str(row["satuan_stok"]),
                "lot_beli_satuan_stok": float(lot),
                "stok_terakhir": float(row["kebutuhan_stok_clean"]),
                "prediksi_harian": daily_forecasts,
            }
        )

    return results


def _build_features_from_history(history_df: pd.DataFrame) -> pd.DataFrame:
    """Bangun fitur lag, rolling, dan kalender dari input historis harian per bahan."""
    df = history_df.copy()
    df["tanggal_operasional"] = pd.to_datetime(df["tanggal_operasional"])
    df = df.sort_values(["kode_bahan", "tanggal_operasional"]).reset_index(drop=True)

    rows = []
    for kode_bahan, grp in df.groupby("kode_bahan", sort=False):
        grp = grp.sort_values("tanggal_operasional").reset_index(drop=True)
        last = grp.iloc[-1]
        stok = grp["kebutuhan_stok_harian"].astype(float)
        transaksi = grp["jumlah_transaksi"].astype(float) if "jumlah_transaksi" in grp.columns else pd.Series([180.0] * len(grp))
        rasio_tn = grp["rasio_tanpa_nasi"].astype(float) if "rasio_tanpa_nasi" in grp.columns else pd.Series([0.07] * len(grp))

        def _lag(series: pd.Series, step: int) -> float:
            if len(series) > step:
                return float(series.iloc[-(step + 1)])
            return float(series.mean())

        roll_3 = float(stok.tail(3).mean())
        roll_7 = float(stok.tail(7).mean())
        std_7 = float(stok.tail(7).std(ddof=0)) if len(stok) >= 2 else 0.0
        trend = roll_3 / roll_7 if roll_7 > 0 else 1.0

        dt = last["tanggal_operasional"]
        dow = int(dt.dayofweek)
        dom = int(dt.day)

        rows.append(
            {
                "tanggal_operasional": dt.strftime("%Y-%m-%d"),
                "kode_bahan": str(kode_bahan),
                "nama_bahan": str(last.get("nama_bahan", kode_bahan)),
                "satuan_stok": str(last.get("satuan_stok", "porsi")),
                "lot_beli_satuan_stok": float(last.get("lot_beli_satuan_stok", 1.0)),
                "harga_per_satuan_stok": float(last.get("harga_per_satuan_stok", 3000.0)),
                "day_of_week": dow,
                "day_of_month": dom,
                # Harus sama dengan 02_feature_engineering.py: akhir pekan = Jumat–Minggu, gajian = tgl 25–5
                "is_weekend": 1 if dow >= 4 else 0,
                "is_payday": 1 if (dom >= 25 or dom <= 5) else 0,
                "is_libur": int(last.get("is_libur", 0)),
                "dow_sin": float(np.sin(2 * np.pi * dow / 7.0)),
                "dow_cos": float(np.cos(2 * np.pi * dow / 7.0)),
                "kebutuhan_stok_clean": float(stok.iloc[-1]),
                "lag_1_stok": _lag(stok, 1),
                "lag_2_stok": _lag(stok, 2),
                "lag_3_stok": _lag(stok, 3),
                "lag_7_stok": _lag(stok, 7),
                "rolling_mean_3d": roll_3,
                "rolling_mean_7d": roll_7,
                "rolling_std_7d": std_7,
                "trend_ratio_3d_vs_7d": trend,
                "lag_1_transaksi": _lag(transaksi, 1),
                "lag_1_rasio_tanpa_nasi": _lag(rasio_tn, 1),
            }
        )

    return pd.DataFrame(rows)


def predict_from_history(
    records: list[dict[str, Any]],
    horizon: int = 3,
) -> list[dict[str, Any]]:
    """Prediksi kebutuhan stok 2-3 hari ke depan dari data historis harian (misal 30 hari)."""
    if not records:
        return []

    bundle = load_model_bundle()
    pipeline = bundle["pipeline"]
    features = bundle["features"]

    history_df = pd.DataFrame(records)
    feat_df = _build_features_from_history(history_df)

    X = feat_df[features]
    raw_preds = np.clip(pipeline.predict(X), 0, None)
    horizon = max(1, min(3, horizon))

    results: list[dict[str, Any]] = []
    for idx, (_, row) in enumerate(feat_df.iterrows()):
        base_date = pd.to_datetime(row["tanggal_operasional"])
        lot = row["lot_beli_satuan_stok"]
        daily_forecasts = []
        for h in range(horizon):
            pred_val = float(raw_preds[idx, h])
            daily_forecasts.append(
                {
                    "hari_ke": h + 1,
                    "tanggal_prediksi": (base_date + pd.Timedelta(days=h + 1)).strftime("%Y-%m-%d"),
                    "prediksi_kebutuhan": round(pred_val, 2),
                    "rekomendasi_stok_lot": _round_to_lot(pred_val, lot),
                }
            )

        results.append(
            {
                "kode_bahan": str(row["kode_bahan"]),
                "nama_bahan": str(row["nama_bahan"]),
                "satuan_stok": str(row["satuan_stok"]),
                "lot_beli_satuan_stok": float(lot),
                "stok_terakhir": float(row["kebutuhan_stok_clean"]),
                "prediksi_harian": daily_forecasts,
            }
        )

    return results


if __name__ == "__main__":
    sample = predict_from_latest_snapshot(kode_bahan_filter=["B01", "B02", "B03"], horizon=3)
    for item in sample:
        print(f"{item['kode_bahan']} ({item['nama_bahan']}): {item['prediksi_harian']}")
