"""Skema Pydantic (Request & Response) untuk kontrak OpenAPI/Swagger GepukRecon-AI."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class DailyForecastItem(BaseModel):
    hari_ke: int = Field(..., ge=1, le=3, description="Hari ke-1, ke-2, atau ke-3 ke depan")
    tanggal_prediksi: str = Field(..., description="Tanggal target prediksi (YYYY-MM-DD)")
    prediksi_kebutuhan: float = Field(..., ge=0, description="Angka prediksi mentah dari model ML")
    rekomendasi_stok_lot: float = Field(
        ..., ge=0, description="Rekomendasi stok dibulatkan ke atas sesuai lot beli"
    )


class ItemForecastResponse(BaseModel):
    kode_bahan: str
    nama_bahan: str
    satuan_stok: str
    lot_beli_satuan_stok: float
    stok_terakhir: float
    prediksi_harian: list[DailyForecastItem]


class PredictStockResponse(BaseModel):
    status: Literal["success"] = "success"
    model_used: str
    horizon_hari: int
    total_bahan: int
    data: list[ItemForecastResponse]


class HistoryRecordInput(BaseModel):
    tanggal_operasional: str = Field(..., examples=["2026-10-01"])
    kode_bahan: str = Field(..., examples=["B01"])
    nama_bahan: str = Field(default="Ayam dada", examples=["Ayam dada"])
    satuan_stok: str = Field(default="potong", examples=["potong"])
    lot_beli_satuan_stok: float = Field(default=2.0, gt=0, examples=[2.0])
    harga_per_satuan_stok: float = Field(default=3500.0, ge=0, examples=[3500.0])
    kebutuhan_stok_harian: float = Field(..., ge=0, examples=[65.0])
    is_libur: int = Field(default=0, ge=0, le=1, examples=[0])
    jumlah_transaksi: float = Field(default=180.0, ge=0, examples=[185.0])
    rasio_tanpa_nasi: float = Field(default=0.07, ge=0, le=1, examples=[0.07])


class PredictFromHistoryRequest(BaseModel):
    horizon: int = Field(default=3, ge=1, le=3, description="Jumlah hari prediksi (1-3 hari)")
    records: list[HistoryRecordInput] = Field(
        ..., min_length=1, description="Daftar data historis stok harian (disarankan 30 hari terakhir)"
    )


class GenerateInsightRequest(BaseModel):
    horizon: int = Field(default=3, ge=1, le=3)
    kode_bahan: list[str] | None = Field(
        default=None,
        examples=[["B01", "B02", "B03"]],
        description="Opsional: filter kode bahan tertentu; kosongkan untuk semua bahan",
    )
    catatan_toko: str | None = Field(
        default=None,
        examples=["Besok ada pesanan katering 30 paket ayam gepuk"],
        description="Opsional: catatan operasional Kepala Toko",
    )
    records: list[HistoryRecordInput] | None = Field(
        default=None,
        description=(
            "Opsional: data historis harian dari back-end (format sama dengan predict-from-history). "
            "Jika diisi, prediksi dihitung dari data ini; jika kosong, dari snapshot fitur terbaru."
        ),
    )


class InsightPayload(BaseModel):
    provider: str
    model: str
    status: str
    warning: str | None = None
    insight: str


class GenerateInsightResponse(BaseModel):
    status: Literal["success"] = "success"
    model_used: str
    horizon_hari: int
    total_bahan: int
    gen_ai: InsightPayload
    data: list[ItemForecastResponse]
