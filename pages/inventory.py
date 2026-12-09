import pandas as pd
import plotly.express as px
import streamlit as st

from utils.helpers import (
    fmt_number,
    rupiah,
    filter_by_date,
    show_missing
)


def render(data):

    st.title("Stock Monitoring")

    st.caption(
        "Pemantauan pemakaian, kebutuhan, "
        "dan selisih stok bahan baku."
    )

    stock = data.get(
        "daily_stock", pd.DataFrame()
    ).copy()


    # CEK DATA

    if stock.empty:

        st.error(
            "File data/processed/01_daily_stock_cleaned.csv "
            "belum tersedia. Jalankan preprocessing terlebih dahulu."
        )

        return


    # FILTER TANGGAL

    if "tanggal_operasional" in stock.columns:

        stock = filter_by_date(
            stock,
            "tanggal_operasional",
            "inventory"
        )


    # KPI

    bahan_count = (
        stock["kode_bahan"].nunique()
        if "kode_bahan" in stock.columns
        else 0
    )

    kebutuhan = (
        stock["kebutuhan_stok_clean"].sum()
        if "kebutuhan_stok_clean" in stock.columns
        else 0
    )

    nilai_gap = (
        stock["total_nilai_selisih_rp"].abs().sum()
        if "total_nilai_selisih_rp" in stock.columns
        else 0
    )


    c1, c2, c3 = st.columns(3)

    c1.metric(
        "Jumlah Jenis Bahan",
        fmt_number(bahan_count)
    )

    c2.metric(
        "Akumulasi Kebutuhan Stok",
        fmt_number(kebutuhan, 2)
    )

    c3.metric(
        "Nilai Selisih Stok",
        rupiah(nilai_gap)
    )


    # PEMAKAIAN BAHAN

    st.subheader(
        "Pemakaian Fisik per Bahan"
    )

    if (
        {"nama_bahan", "pemakaian_fisik_aktual"}
        .issubset(stock.columns)
    ):

        usage = (
            stock.groupby(
                "nama_bahan",
                as_index=False
            )["pemakaian_fisik_aktual"].sum()
        )

        usage = (
            usage.nlargest(
                12,
                "pemakaian_fisik_aktual"
            )
            .sort_values("pemakaian_fisik_aktual")
        )

        fig = px.bar(
            usage,
            x="pemakaian_fisik_aktual",
            y="nama_bahan",
            orientation="h",
            labels={
                "pemakaian_fisik_aktual": "Pemakaian Fisik",
                "nama_bahan": "Bahan"
            },
            color_discrete_sequence=["#E86F25"]
        )

        fig.update_layout(
            template="plotly_white",
            height=420,
            yaxis_title=""
        )

        st.plotly_chart(
            fig,
            use_container_width=True
        )

    else:

        show_missing(
            "Kolom pemakaian fisik tidak ditemukan."
        )


    # TREN KEBUTUHAN BAHAN

    st.subheader(
        "Tren Kebutuhan Bahan"
    )

    required_columns = {
        "nama_bahan",
        "tanggal_operasional",
        "kebutuhan_stok_clean"
    }

    if required_columns.issubset(stock.columns):

        names = sorted(
            stock["nama_bahan"]
            .dropna()
            .unique()
        )

        if names:

            selected = st.selectbox(
                "Pilih bahan",
                names
            )

            selected_df = (
                stock[
                    stock["nama_bahan"] == selected
                ]
                .sort_values("tanggal_operasional")
            )

            fig = px.line(
                selected_df,
                x="tanggal_operasional",
                y="kebutuhan_stok_clean",
                markers=True,
                labels={
                    "tanggal_operasional": "Tanggal",
                    "kebutuhan_stok_clean": "Kebutuhan Stok"
                }
            )

            fig.update_traces(
                line=dict(
                    color="#E86F25",
                    width=3
                )
            )

            fig.update_layout(
                template="plotly_white",
                height=320,
                xaxis=dict(
                    type="date",
                    tickformat="%d %b"
                )
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

    else:

        show_missing(
            "Kolom tren kebutuhan bahan belum lengkap."
        )


    # TABEL STOK

    st.subheader(
        "Rincian Stok Harian"
    )

    columns = [
        "tanggal_operasional",
        "kode_bahan",
        "nama_bahan",
        "satuan_stok",
        "stok_awal_hari",
        "total_barang_masuk",
        "total_terjual_teoritis",
        "stok_fisik_akhir",
        "total_selisih",
        "kebutuhan_stok_clean"
    ]

    columns = [
        col for col in columns
        if col in stock.columns
    ]

    table = stock[columns].copy()

    if "tanggal_operasional" in table.columns:

        table = table.sort_values(
            "tanggal_operasional",
            ascending=False
        )

    st.dataframe(
        table,
        use_container_width=True,
        hide_index=True
    )