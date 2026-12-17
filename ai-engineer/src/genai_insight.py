"""Modul Fitur Tambahan Generatif AI (Google Gemini API)

Menghasilkan ringkasan operasional & rekomendasi persiapan stok berbahasa Indonesia
untuk Kepala Toko UMKM Ayam Gepuk Bandar berdasarkan angka prediksi ML.

Dilengkapi fallback deterministik jika GEMINI_API_KEY belum diatur, koneksi lambat,
atau API mencapai batas kuota gratis (HTTP 429) sehingga sistem bebas HTTP Error 500.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from typing import Any

from dotenv import load_dotenv

load_dotenv()

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-lite-latest")
GEMINI_TIMEOUT_SECONDS = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "15"))


def _build_structured_prompt(predictions: list[dict[str, Any]], catatan_toko: str | None) -> str:
    """Susun prompt terstruktur agar LLM tidak berhalusinasi di luar data prediksi."""
    ringkas_data = []
    for item in predictions[:10]:  # batasi 10 bahan teratas agar prompt ringkas & hemat token
        total_3d = sum(d["rekomendasi_stok_lot"] for d in item["prediksi_harian"])
        ringkas_data.append(
            {
                "kode": item["kode_bahan"],
                "bahan": item["nama_bahan"],
                "satuan": item["satuan_stok"],
                # nilai ini adalah PEMAKAIAN hari terakhir, bukan sisa stok di gudang
                "pemakaian_hari_terakhir": item["stok_terakhir"],
                "prediksi_harian": [
                    {
                        "tanggal": d["tanggal_prediksi"],
                        "rekomendasi": d["rekomendasi_stok_lot"],
                    }
                    for d in item["prediksi_harian"]
                ],
                "total_kebutuhan": round(total_3d, 2),
            }
        )

    catatan = catatan_toko.strip() if catatan_toko else "Tidak ada catatan tambahan."
    return (
        "Kamu adalah asisten operasional untuk Kepala Toko UMKM Ayam Gepuk Bandar.\n"
        "ATURAN KETAT:\n"
        "1. Gunakan HANYA angka dari data JSON di bawah ini. Jangan mengarang angka baru.\n"
        "2. Tulis jawaban ringkas dalam Bahasa Indonesia yang mudah dipahami pelaku UMKM (maksimal 5 poin).\n"
        "3. Soroti bahan utama yang perlu diprioritaskan stoknya untuk 2-3 hari ke depan dan berikan 1 saran praktis.\n"
        "4. Jangan membahas topik di luar operasional stok UMKM Ayam Gepuk Bandar.\n\n"
        f"Catatan Kepala Toko: {catatan}\n"
        f"Data Prediksi Stok (JSON):\n{json.dumps(ringkas_data, ensure_ascii=False)}"
    )


def _fallback_summary(predictions: list[dict[str, Any]], reason: str) -> dict[str, Any]:
    """Ringkasan cadangan berbasis aturan jika API Gen AI belum aktif / limit / timeout."""
    lines = ["Ringkasan Rekomendasi Stok Otomatis (Mode Cadangan):"]
    for item in predictions[:5]:
        harian = ", ".join(
            f"{d['tanggal_prediksi']}: {d['rekomendasi_stok_lot']:g} {item['satuan_stok']}"
            for d in item["prediksi_harian"]
        )
        lines.append(f"- {item['nama_bahan']} ({item['kode_bahan']}): {harian}")

    lines.append(
        "Saran: Prioritaskan pengecekan stok bahan utama (ayam, sambal, tahu/tempe) sebelum jam buka."
    )
    return {
        "provider": "fallback-rule-based",
        "model": "deterministic",
        "status": "fallback",
        "warning": reason,
        "insight": "\n".join(lines),
    }


def generate_stock_insight(
    predictions: list[dict[str, Any]],
    catatan_toko: str | None = None,
) -> dict[str, Any]:
    """Panggil Gemini API untuk membuat ringkasan rekomendasi stok dengan fallback aman."""
    if not predictions:
        return {
            "provider": "none",
            "model": "none",
            "status": "empty",
            "warning": "Data prediksi kosong.",
            "insight": "Belum ada data prediksi stok yang dapat diringkas.",
        }

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return _fallback_summary(
            predictions,
            "GEMINI_API_KEY belum dikonfigurasi, menampilkan ringkasan cadangan otomatis.",
        )

    prompt = _build_structured_prompt(predictions, catatan_toko)
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        # Model Gemini baru menghitung token "berpikir" ke dalam batas ini; 400 membuat jawaban terpotong.
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2048},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=GEMINI_TIMEOUT_SECONDS) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        candidate = body["candidates"][0]
        # Gabungkan semua bagian teks jawaban (lewati bagian "thought" bila ada)
        text = "".join(
            part.get("text", "") for part in candidate["content"]["parts"] if not part.get("thought")
        ).strip()
        if not text or candidate.get("finishReason") == "MAX_TOKENS":
            return _fallback_summary(
                predictions,
                "Jawaban Gemini kosong atau terpotong, menampilkan ringkasan cadangan.",
            )
        return {
            "provider": "google-gemini",
            "model": GEMINI_MODEL,
            "status": "success",
            "warning": None,
            "insight": text,
        }
    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            msg = "Batas kuota gratis Gemini API tercapai (HTTP 429), menampilkan ringkasan cadangan."
        else:
            msg = f"Layanan Gemini API mengembalikan HTTP {exc.code}, menampilkan ringkasan cadangan."
        return _fallback_summary(predictions, msg)
    except Exception as exc:
        return _fallback_summary(
            predictions,
            f"Layanan Gemini API tidak dapat dijangkau/timeout ({type(exc).__name__}), menampilkan ringkasan cadangan.",
        )
