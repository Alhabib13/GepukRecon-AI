"""REST API Server (FastAPI) untuk Modul AI Prediksi Stok & Insight Gen AI GepukRecon-AI.

Dokumentasi interaktif Swagger/OpenAPI tersedia otomatis di:
- /docs (Swagger UI)
- /redoc (ReDoc)
- /openapi.json (Spesifikasi OpenAPI JSON)
"""

from __future__ import annotations

import hmac
import json
import os
import sys
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

from api.schemas import (  # noqa: E402
    GenerateInsightRequest,
    GenerateInsightResponse,
    PredictFromHistoryRequest,
    PredictStockResponse,
)
from src.genai_insight import generate_stock_insight  # noqa: E402
from src.predict import (  # noqa: E402
    load_model_bundle,
    predict_from_history,
    predict_from_latest_snapshot,
)

METRICS_PATH = AI_ROOT / "models" / "model_comparison.json"

app = FastAPI(
    title="GepukRecon-AI Stock Forecasting & Gen AI API",
    description=(
        "REST API layanan prediksi kebutuhan stok harian 2-3 hari ke depan dan "
        "ringkasan operasional berbasis Generatif AI untuk UMKM Ayam Gepuk Bandar (Tim A26-CS192)."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Bila AI_SERVICE_TOKEN diisi (wajib saat online), endpoint /api/* hanya bisa dipanggil
# oleh backend yang mengirim header X-Service-Token yang sama. Mencegah orang lain
# menghabiskan kuota Gemini. /health dan /docs tetap terbuka.
_SERVICE_TOKEN = os.getenv("AI_SERVICE_TOKEN", "").strip()


@app.middleware("http")
async def require_service_token(request: Request, call_next):
    if _SERVICE_TOKEN and request.url.path.startswith("/api/") and request.method != "OPTIONS":
        sent = request.headers.get("x-service-token", "")
        if not hmac.compare_digest(sent, _SERVICE_TOKEN):
            return JSONResponse(status_code=401, content={"detail": "Token layanan tidak valid"})
    return await call_next(request)


@app.get("/health", tags=["System"])
def health_check() -> dict[str, Any]:
    """Cek kesehatan layanan AI dan informasi model aktif."""
    bundle = load_model_bundle()
    return {
        "status": "ok",
        "service": "GepukRecon-AI",
        "model_active": bundle["model_name"],
        "split_date": bundle["split_date"],
        "metrics": bundle["metrics"],
    }


@app.get("/api/v1/ai/model-metrics", tags=["Evaluation"])
def get_model_metrics() -> dict[str, Any]:
    """Mengembalikan tabel perbandingan metrik MAE/RMSE seluruh model dan baseline."""
    if not METRICS_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail="File perbandingan metrik belum ditemukan. Jalankan src/train.py terlebih dahulu.",
        )
    data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    bundle = load_model_bundle()
    return {
        "status": "success",
        "best_model": bundle["model_name"],
        "comparison": data,
    }


@app.get(
    "/api/v1/ai/predict-stock",
    response_model=PredictStockResponse,
    tags=["Forecasting"],
)
def get_predict_stock(
    horizon: int = Query(default=3, ge=1, le=3, description="Jumlah hari prediksi (1-3 hari)"),
    kode_bahan: str | None = Query(
        default=None,
        description="Filter kode bahan dipisahkan koma (contoh: B01,B02,B03). Kosongkan untuk semua 24 bahan.",
    ),
) -> PredictStockResponse:
    """Prediksi kebutuhan stok 2-3 hari ke depan dari snapshot fitur terbaru (24 bahan)."""
    bundle = load_model_bundle()
    kode_list = [k.strip() for k in kode_bahan.split(",") if k.strip()] if kode_bahan else None
    predictions = predict_from_latest_snapshot(kode_bahan_filter=kode_list, horizon=horizon)

    if kode_list and not predictions:
        raise HTTPException(
            status_code=404,
            detail=f"Kode bahan tidak ditemukan: {', '.join(kode_list)}",
        )

    return PredictStockResponse(
        model_used=bundle["model_name"],
        horizon_hari=horizon,
        total_bahan=len(predictions),
        data=predictions,
    )


@app.post(
    "/api/v1/ai/predict-from-history",
    response_model=PredictStockResponse,
    tags=["Forecasting"],
)
def post_predict_from_history(payload: PredictFromHistoryRequest) -> PredictStockResponse:
    """Prediksi kebutuhan stok 2-3 hari ke depan dari input historis harian (misal 30 hari terakhir)."""
    bundle = load_model_bundle()
    records = [r.model_dump() for r in payload.records]
    predictions = predict_from_history(records=records, horizon=payload.horizon)
    return PredictStockResponse(
        model_used=bundle["model_name"],
        horizon_hari=payload.horizon,
        total_bahan=len(predictions),
        data=predictions,
    )


@app.post(
    "/api/v1/ai/generate-insight",
    response_model=GenerateInsightResponse,
    tags=["Generative AI"],
)
def post_generate_insight(payload: GenerateInsightRequest) -> GenerateInsightResponse:
    """Hasilkan prediksi stok sekaligus ringkasan rekomendasi operasional via Gemini API (dengan fallback aman)."""
    bundle = load_model_bundle()
    if payload.records:
        predictions = predict_from_history(
            records=[r.model_dump() for r in payload.records],
            horizon=payload.horizon,
        )
        if payload.kode_bahan:
            wanted = {k.strip().upper() for k in payload.kode_bahan}
            predictions = [p for p in predictions if p["kode_bahan"].upper() in wanted]
    else:
        predictions = predict_from_latest_snapshot(
            kode_bahan_filter=payload.kode_bahan,
            horizon=payload.horizon,
        )
    if payload.kode_bahan and not predictions:
        raise HTTPException(
            status_code=404,
            detail=f"Kode bahan tidak ditemukan: {', '.join(payload.kode_bahan)}",
        )

    insight = generate_stock_insight(predictions=predictions, catatan_toko=payload.catatan_toko)
    return GenerateInsightResponse(
        model_used=bundle["model_name"],
        horizon_hari=payload.horizon,
        total_bahan=len(predictions),
        gen_ai=insight,
        data=predictions,
    )
