"""Evaluasi Baseline Model (Moving Average & Exponential Smoothing)

Menggunakan Time-Based Split yang konsisten dengan Model Utama:
- Train Set: < 2026-10-15 (68 hari pertama)
- Test Set : >= 2026-10-15 (14 hari terakhir, 336 baris)
Metrik: MAE dan RMSE untuk target_t1, target_t2, dan target_t3.
"""

import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, root_mean_squared_error

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_PATH = BASE_DIR.parent / "data" / "processed" / "02_train_features_gepuk.csv"
METRICS_OUT = BASE_DIR / "models" / "baseline_metrics.json"

SPLIT_DATE = "2026-10-15"
TARGETS = ["target_t1", "target_t2", "target_t3"]


def add_exponential_smoothing(df: pd.DataFrame, alpha: float = 0.3) -> pd.DataFrame:
    """Hitung Simple Exponential Smoothing (SES) per bahan secara kronologis."""
    df = df.sort_values(["kode_bahan", "tanggal_operasional"]).copy()
    df["ewm_alpha_03"] = df.groupby("kode_bahan")["kebutuhan_stok_clean"].transform(
        lambda s: s.ewm(alpha=alpha, adjust=False).mean()
    )
    return df


def evaluate_predictions(df_test: pd.DataFrame, pred_col: str) -> dict[str, float]:
    """Hitung nilai MAE dan RMSE pada tiap (t+1) sampai (t+3) serta rata-ratanya."""
    maes, rmses = [], []
    for target in TARGETS:
        y_true = df_test[target]
        y_pred = df_test[pred_col]
        maes.append(float(mean_absolute_error(y_true, y_pred)))
        rmses.append(float(root_mean_squared_error(y_true, y_pred)))

    return {
        "mae_avg": round(float(np.mean(maes)), 4),
        "rmse_avg": round(float(np.mean(rmses)), 4),
        "mae_t1": round(maes[0], 4),
        "mae_t2": round(maes[1], 4),
        "mae_t3": round(maes[2], 4),
        "rmse_t1": round(rmses[0], 4),
        "rmse_t2": round(rmses[1], 4),
        "rmse_t3": round(rmses[2], 4),
    }


def main() -> None:
    df = pd.read_csv(DATA_PATH)
    df["tanggal_operasional"] = pd.to_datetime(df["tanggal_operasional"])
    df = add_exponential_smoothing(df, alpha=0.3)

    df_test = df[df["tanggal_operasional"] >= SPLIT_DATE].copy()

    baselines = [
        ("Moving Average (3 Hari)", "rolling_mean_3d"),
        ("Moving Average (7 Hari)", "rolling_mean_7d"),
        ("Exponential Smoothing (alpha=0.3)", "ewm_alpha_03"),
    ]

    results = {}
    print(
        f"Evaluasi Baseline | Test Set: {len(df_test)} baris "
        f"({df_test['tanggal_operasional'].min().date()} s/d {df_test['tanggal_operasional'].max().date()})"
    )
    print("-" * 82)
    print(f"{'Model Baseline':<35} | {'MAE Avg':>8} | {'RMSE Avg':>8} | {'t+1':>6} | {'t+2':>6} | {'t+3':>6}")
    print("-" * 82)

    for label, col in baselines:
        metrics = evaluate_predictions(df_test, col)
        results[label] = metrics
        print(
            f"{label:<35} | {metrics['mae_avg']:>8.2f} | {metrics['rmse_avg']:>8.2f} | "
            f"{metrics['mae_t1']:>6.2f} | {metrics['mae_t2']:>6.2f} | {metrics['mae_t3']:>6.2f}"
        )

    METRICS_OUT.parent.mkdir(parents=True, exist_ok=True)
    METRICS_OUT.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print("-" * 82)
    print(f"Hasil benchmark tersimpan ke: {METRICS_OUT}")


if __name__ == "__main__":
    main()
