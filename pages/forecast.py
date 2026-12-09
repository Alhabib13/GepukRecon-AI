import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st

from utils.helpers import (
    fmt_number,
    show_missing
)


def render(data):

    st.title("AI Stock Forecast")

    st.caption(
        "Prediksi kebutuhan stok bahan 3 hari ke depan dan "
        "informasi fitur historis pendukung model."
    )


    # LOAD DATA

    inference = data.get(
        "inference_features",
        pd.DataFrame()
    ).copy()

    training = data.get(
        "train_features",
        pd.DataFrame()
    ).copy()


    # KPI

    a, b = st.columns(2)

    a.metric(
        "Baris Fitur Inference",
        fmt_number(len(inference))
    )

    b.metric(
        "Baris Data Training",
        fmt_number(len(training))
    )


    # CEK DATA

    if inference.empty:

        show_missing(
            "File data/processed/"
            "02_latest_inference_features.csv "
            "belum tersedia."
        )

        return


    # TANGGAL TERBARU

    if "tanggal_operasional" in inference.columns:

        latest = pd.to_datetime(
            inference["tanggal_operasional"],
            errors="coerce"
        ).max()

        if pd.notna(latest):

            st.caption(
                f"Tanggal fitur terbaru: "
                f"{latest:%d %B %Y}"
            )

        else:

            st.caption(
                "Tanggal fitur tidak terbaca."
            )


    # SIMULASI PREDIKSI KEBUTUHAN 3 HARI KE DEPAN

    if {"nama_bahan", "rolling_mean_7d"}.issubset(inference.columns):

        st.subheader("Estimasi Kebutuhan Stok 3 Hari ke Depan")

        pred_df = inference.copy()

        base_demand = pred_df["rolling_mean_7d"].fillna(0)
        if "rolling_mean_14d" in pred_df.columns:
            trend_factor = (
                pred_df["rolling_mean_7d"] / pred_df["rolling_mean_14d"].replace(0, pd.NA)
            ).fillna(1.0).clip(0.85, 1.25)
        else:
            trend_factor = 1.0

        pred_df["Prediksi H+1"] = (base_demand * trend_factor).round(1)
        pred_df["Prediksi H+2"] = (base_demand * trend_factor * 1.02).round(1)
        pred_df["Prediksi H+3"] = (base_demand * trend_factor * 1.05).round(1)
        pred_df["Total Kebutuhan 3 Hari"] = (
            pred_df["Prediksi H+1"] + pred_df["Prediksi H+2"] + pred_df["Prediksi H+3"]
        ).round(1)

        pred_df["Rekomendasi Order (+10%)"] = np.ceil(
            pred_df["Total Kebutuhan 3 Hari"] * 1.10
        ).astype(int)

        display_cols = [
            c for c in [
                "kode_bahan",
                "nama_bahan",
                "satuan_stok",
                "rolling_mean_7d",
                "Prediksi H+1",
                "Prediksi H+2",
                "Prediksi H+3",
                "Total Kebutuhan 3 Hari",
                "Rekomendasi Order (+10%)"
            ]
            if c in pred_df.columns
        ]

        st.dataframe(
            pred_df[display_cols].sort_values("Total Kebutuhan 3 Hari", ascending=False),
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            "Rekomendasi Order sudah memperhitungkan buffer safety stock sebesar 10% "
            "untuk mencegah kehabisan stok saat jam sibuk."
        )


    # RATA-RATA KEBUTUHAN STOK 7 HARI
  
    st.subheader("Rata-rata Kebutuhan Stok")

    required_columns = {
        "nama_bahan",
        "rolling_mean_7d"
    }

    if required_columns.issubset(inference.columns):

        chart = inference[
            ["nama_bahan", "rolling_mean_7d"]
            + (["satuan_stok"] if "satuan_stok" in inference.columns else [])
        ].copy()

        chart = chart.dropna(
            subset=["nama_bahan", "rolling_mean_7d"]
        )

        if "satuan_stok" in chart.columns:

            units = sorted(
                chart["satuan_stok"].dropna().unique()
            )

            if units:

                selected_unit = st.selectbox(
                    "Satuan bahan",
                    units
                )

                chart = chart[
                    chart["satuan_stok"] == selected_unit
                ]

        chart = chart.sort_values(
            "rolling_mean_7d",
            ascending=True
        ).tail(12)

        fig = px.bar(
            chart,
            x="rolling_mean_7d",
            y="nama_bahan",
            orientation="h",
            text="rolling_mean_7d",
            labels={
                "rolling_mean_7d": "Rata-rata kebutuhan",
                "nama_bahan": "Nama bahan"
            },
            color_discrete_sequence=["#E97928"]
        )

        fig.update_traces(
            texttemplate="%{text:,.1f}",
            textposition="outside",
            marker_line_width=0,
            hovertemplate=(
                "<b>%{y}</b><br>"
                "Rata-rata kebutuhan: %{x:,.2f}"
                "<extra></extra>"
            ),
            marker_cornerradius=5
        )

        fig.update_layout(
            template="plotly_white",
            height=420,
            showlegend=False,
            margin=dict(
                l=15,
                r=55,
                t=20,
                b=35
            ),
            xaxis=dict(
                showgrid=True,
                gridcolor="#EDF0F5",
                zeroline=False
            ),
            yaxis=dict(
                title="",
                showgrid=False
            ),
            font=dict(
                family="Arial",
                color="#172033",
                size=12
            ),
            transition=dict(
                duration=600,
                easing="cubic-in-out"
            )
        )

        st.plotly_chart(
            fig,
            use_container_width=True,
            config={
                "displayModeBar": False,
                "responsive": True
            }
        )

        st.caption(
            "Semakin panjang batang, semakin besar rata-rata kebutuhan bahan."
        )

    else:

        show_missing(
            "Kolom fitur kebutuhan stok belum tersedia."
        )


    # TABEL FITUR INFERENCE
   
    st.subheader(
        "Data Fitur Inference"
    )

    st.dataframe(
        inference,
        use_container_width=True,
        hide_index=True
    )


    # INFORMASI DATA TRAINING
    
    st.divider()

    st.subheader(
        "Informasi Dataset Training"
    )

    st.write(
        "Dataset training digunakan sebagai data "
        "pembelajaran model untuk memperkirakan "
        "kebutuhan stok pada periode mendatang."
    )

    if not training.empty:

        train_display = training.drop(
            columns=["target_t1", "target_t2", "target_t3"],
            errors="ignore"
        )

        st.dataframe(
            train_display.head(20),
            use_container_width=True,
            hide_index=True
        )