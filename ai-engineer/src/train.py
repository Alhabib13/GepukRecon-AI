"""Pipeline Preprocessing, Training, dan Perbandingan Model ML untuk GepukRecon-AI.

Tahapan yang dijalankan:
1. Preprocessing data sebelum masuk ke model AI (ColumnTransformer: encoder + imputer).
2. Melatih & membandingkan beberapa model (Ridge, Random Forest, HistGradientBoosting, LightGBM)
   terhadap Baseline (Moving Average & Exponential Smoothing) menggunakan metrik MAE dan RMSE.
3. Menyimpan model terbaik (best_model.joblib) dan laporan metrik perbandingan (model_comparison.json).
"""

import json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OrdinalEncoder, StandardScaler

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_PATH = BASE_DIR.parent / "data" / "processed" / "02_train_features_gepuk.csv"
BASELINE_METRICS_PATH = BASE_DIR / "models" / "baseline_metrics.json"
BEST_MODEL_PATH = BASE_DIR / "models" / "best_model.joblib"
COMPARISON_OUT = BASE_DIR / "models" / "model_comparison.json"

SPLIT_DATE = "2026-10-15"
TARGETS = ["target_t1", "target_t2", "target_t3"]
CAT_FEATURES = ["kode_bahan"]
DROP_COLS = [
    "tanggal_operasional",
    "nama_bahan",
    "satuan_stok",
    "stok_siap_oktober_per_hari",
    *TARGETS,
]


def build_preprocessor(num_features: list[str], scale_numeric: bool = False) -> ColumnTransformer:
    """Bangun pipeline preprocessing untuk fitur numerik dan kategorikal."""
    num_steps = [("imputer", SimpleImputer(strategy="median"))]
    if scale_numeric:
        num_steps.append(("scaler", StandardScaler()))

    cat_pipeline = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)),
    ])

    return ColumnTransformer(
        transformers=[
            ("num", Pipeline(num_steps), num_features),
            ("cat", cat_pipeline, CAT_FEATURES),
        ]
    )


def evaluate_multi_output(y_true: pd.DataFrame, y_pred: np.ndarray) -> dict[str, float]:
    """Hitung MAE dan RMSE untuk t+1, t+2, t+3 serta rata-ratanya."""
    maes, rmses = [], []
    for idx in range(len(TARGETS)):
        yt = y_true.iloc[:, idx]
        yp = np.clip(y_pred[:, idx], 0, None)  # stok tidak boleh negatif
        maes.append(float(mean_absolute_error(yt, yp)))
        rmses.append(float(root_mean_squared_error(yt, yp)))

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
    df = df.sort_values(["tanggal_operasional", "kode_bahan"]).reset_index(drop=True)

    num_features = [c for c in df.columns if c not in DROP_COLS and c not in CAT_FEATURES]

    train_df = df[df["tanggal_operasional"] < SPLIT_DATE].copy()
    test_df = df[df["tanggal_operasional"] >= SPLIT_DATE].copy()

    X_train = train_df[num_features + CAT_FEATURES]
    y_train = train_df[TARGETS]
    X_test = test_df[num_features + CAT_FEATURES]
    y_test = test_df[TARGETS]

    print(
        f"Train: {len(train_df)} baris (< {SPLIT_DATE}) | "
        f"Test: {len(test_df)} baris (>= {SPLIT_DATE}) | "
        f"Fitur: {len(num_features)} numerik + {len(CAT_FEATURES)} kategori"
    )

    candidates = [
        ("Ridge Regression", Ridge(alpha=10.0), True),
        (
            "Random Forest",
            RandomForestRegressor(n_estimators=200, max_depth=10, random_state=42, n_jobs=-1),
            False,
        ),
        (
            "HistGradientBoosting (Default)",
            HistGradientBoostingRegressor(random_state=42),
            False,
        ),
        (
            "HistGradientBoosting (Tuned)",
            HistGradientBoostingRegressor(
                max_iter=200,
                max_depth=6,
                learning_rate=0.05,
                min_samples_leaf=15,
                l2_regularization=1.0,
                random_state=42,
            ),
            False,
        ),
        (
            "LightGBM",
            LGBMRegressor(
                n_estimators=200,
                learning_rate=0.05,
                max_depth=6,
                num_leaves=31,
                random_state=42,
                verbosity=-1,
            ),
            False,
        ),
    ]

    all_results: dict[str, dict[str, float]] = {}
    if BASELINE_METRICS_PATH.exists():
        all_results.update(json.loads(BASELINE_METRICS_PATH.read_text(encoding="utf-8")))

    best_name = None
    best_mae = float("inf")
    best_pipeline = None

    for name, estimator, scale_num in candidates:
        pipe = Pipeline([
            ("preprocessor", build_preprocessor(num_features, scale_numeric=scale_num)),
            ("model", MultiOutputRegressor(estimator)),
        ])
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        metrics = evaluate_multi_output(y_test, preds)
        all_results[name] = metrics

        if metrics["mae_avg"] < best_mae:
            best_mae = metrics["mae_avg"]
            best_name = name
            best_pipeline = pipe

    print("\n" + "=" * 86)
    print(f"{'Model':<35} | {'MAE Avg':>8} | {'RMSE Avg':>8} | {'t+1':>6} | {'t+2':>6} | {'t+3':>6}")
    print("-" * 86)
    for model_name, m in sorted(all_results.items(), key=lambda x: x[1]["mae_avg"]):
        marker = " *" if model_name == best_name else ""
        print(
            f"{(model_name + marker):<35} | {m['mae_avg']:>8.2f} | {m['rmse_avg']:>8.2f} | "
            f"{m['mae_t1']:>6.2f} | {m['mae_t2']:>6.2f} | {m['mae_t3']:>6.2f}"
        )
    print("=" * 86)

    BEST_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "model_name": best_name,
            "pipeline": best_pipeline,
            "features": num_features + CAT_FEATURES,
            "targets": TARGETS,
            "split_date": SPLIT_DATE,
            "metrics": all_results[best_name],
        },
        BEST_MODEL_PATH,
    )
    COMPARISON_OUT.write_text(json.dumps(all_results, indent=2), encoding="utf-8")

    print(f"\nModel terbaik (*): {best_name} (MAE Avg = {best_mae:.2f})")
    print(f"Disimpan ke      : {BEST_MODEL_PATH}")
    print(f"Laporan metrik   : {COMPARISON_OUT}")


if __name__ == "__main__":
    main()
