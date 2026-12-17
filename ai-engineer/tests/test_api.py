"""Pengujian End-to-End REST API FastAPI GepukRecon-AI.

Skenario pengujian yang dijalankan:
1. /health dan /openapi.json (Swagger/OpenAPI aktif)
2. /api/v1/ai/model-metrics (tabel perbandingan metrik tersedia)
3. /api/v1/ai/predict-stock (24 bahan baku, prediksi 3 hari ke depan)
4. /api/v1/ai/predict-from-history (input historis 30 hari untuk Ayam, Sambal, Tahu/Tempe -> rasional tanpa HTTP Error 500)
5. /api/v1/ai/generate-insight (fitur Gen AI & fallback aman tanpa HTTP Error 500)
6. Validasi input tidak valid mengembalikan HTTP 422 (bukan 500)
"""

from __future__ import annotations

import json
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

import pandas as pd
import uvicorn

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from api.main import app  # noqa: E402

DATA_CLEAN_PATH = AI_ROOT.parent / "data" / "processed" / "01_daily_stock_cleaned.csv"
HOST = "127.0.0.1"
PORT = 8765
BASE_URL = f"http://{HOST}:{PORT}"


def _http_request(method: str, path: str, body: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read().decode("utf-8"))


def run_tests() -> None:
    config = uvicorn.Config(app, host=HOST, port=PORT, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    for _ in range(30):
        try:
            code, _ = _http_request("GET", "/health")
            if code == 200:
                break
        except Exception:
            time.sleep(0.2)
    else:
        raise RuntimeError("Server FastAPI gagal menyala untuk pengujian.")

    try:
        # 1. Health & OpenAPI
        code, health = _http_request("GET", "/health")
        assert code == 200 and health["status"] == "ok", f"Health gagal: {code} {health}"
        code, openapi = _http_request("GET", "/openapi.json")
        assert code == 200 and "paths" in openapi, "OpenAPI/Swagger gagal dimuat"
        print("[PASS] 1. GET /health & /openapi.json")

        # 2. Model metrics
        code, metrics = _http_request("GET", "/api/v1/ai/model-metrics")
        assert code == 200 and metrics["best_model"] == "HistGradientBoosting (Tuned)"
        assert len(metrics["comparison"]) >= 2
        print(f"[PASS] 2. GET /api/v1/ai/model-metrics (best={metrics['best_model']}, total={len(metrics['comparison'])} model)")

        # 3. Predict latest snapshot (24 bahan)
        code, pred = _http_request("GET", "/api/v1/ai/predict-stock?horizon=3")
        assert code == 200 and pred["total_bahan"] == 24
        for item in pred["data"]:
            assert len(item["prediksi_harian"]) == 3
            assert all(d["rekomendasi_stok_lot"] >= 0 for d in item["prediksi_harian"])
        print(f"[PASS] 3. GET /api/v1/ai/predict-stock ({pred['total_bahan']} bahan x 3 hari)")

        # 4. Pengujian input historis 30 hari (Ayam, Sambal, Tahu/Tempe)
        df = pd.read_csv(DATA_CLEAN_PATH)
        df["tanggal_operasional"] = pd.to_datetime(df["tanggal_operasional"])
        target_codes = ["B01", "B02", "B03", "B04", "B05"]  # Ayam, Sambal/Tahu/Tempe sesuai master
        available_codes = [c for c in target_codes if c in set(df["kode_bahan"])]
        sub = df[df["kode_bahan"].isin(available_codes)].sort_values("tanggal_operasional")
        last_30_dates = sorted(sub["tanggal_operasional"].unique())[-30:]
        sub_30 = sub[sub["tanggal_operasional"].isin(last_30_dates)]

        records = [
            {
                "tanggal_operasional": row["tanggal_operasional"].strftime("%Y-%m-%d"),
                "kode_bahan": str(row["kode_bahan"]),
                "nama_bahan": str(row["nama_bahan"]),
                "satuan_stok": str(row["satuan_stok"]),
                "lot_beli_satuan_stok": float(row["lot_beli_satuan_stok"]),
                "harga_per_satuan_stok": float(row["harga_per_satuan_stok"]),
                "kebutuhan_stok_harian": float(row["kebutuhan_stok_clean"]),
                "is_libur": int(row["is_libur"]),
                "jumlah_transaksi": float(row["jumlah_transaksi"]),
                "rasio_tanpa_nasi": 0.07,
            }
            for _, row in sub_30.iterrows()
        ]
        code, hist_pred = _http_request(
            "POST",
            "/api/v1/ai/predict-from-history",
            {"horizon": 3, "records": records},
        )
        assert code == 200, f"Predict from history gagal: HTTP {code} -> {hist_pred}"
        assert hist_pred["total_bahan"] == len(available_codes)
        for item in hist_pred["data"]:
            assert len(item["prediksi_harian"]) == 3
            assert all(d["rekomendasi_stok_lot"] > 0 for d in item["prediksi_harian"])
        print(
            f"[PASS] 4. POST /api/v1/ai/predict-from-history "
            f"(30 hari historis -> {hist_pred['total_bahan']} bahan x 3 hari, bebas HTTP 500)"
        )

        # 5. Gen AI Insight (termasuk fallback aman jika API key belum diisi)
        code, insight = _http_request(
            "POST",
            "/api/v1/ai/generate-insight",
            {"horizon": 3, "kode_bahan": ["B01", "B02", "B03"], "catatan_toko": "Besok weekend"},
        )
        assert code == 200 and insight["gen_ai"]["insight"]
        print(f"[PASS] 5. POST /api/v1/ai/generate-insight (status={insight['gen_ai']['status']})")

        # 6. Negative test: input tidak valid harus 422 (bukan 500)
        code, _ = _http_request("GET", "/api/v1/ai/predict-stock?horizon=10")
        assert code == 422, f"Seharusnya 422 untuk horizon=10, dapat {code}"
        print("[PASS] 6. Validasi input tidak valid -> HTTP 422 (bukan 500)")

        print("\nSEMUA 6 SKENARIO PENGUJIAN API LULUS!")
    finally:
        server.should_exit = True
        thread.join(timeout=3)


if __name__ == "__main__":
    run_tests()
