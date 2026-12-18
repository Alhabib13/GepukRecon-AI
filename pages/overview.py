import pandas as pd
import plotly.express as px
import streamlit as st

from utils.helpers import (
    rupiah,
    fmt_number,
    filter_by_date,
    show_missing
)


def render(data):

    st.title("Overview")

    st.caption(
        "Ringkasan performa penjualan, stok bahan, "
        "dan rekonsiliasi operasional."
    )

    sales = data.get(
        "sales_daily", pd.DataFrame()
    ).copy()

    stock = data.get(
        "daily_stock", pd.DataFrame()
    ).copy()

    cash = data.get(
        "cash_recon", pd.DataFrame()
    ).copy()


    # FILTER TANGGAL

    if not sales.empty and "tanggal" in sales.columns:

        sales = filter_by_date(
            sales,
            "tanggal",
            "overview"
        )

        if not sales.empty:
            start_date = pd.to_datetime(sales["tanggal"]).min().date()
            end_date = pd.to_datetime(sales["tanggal"]).max().date()

            if not stock.empty and "tanggal_operasional" in stock.columns:
                stock_dates = pd.to_datetime(stock["tanggal_operasional"], errors="coerce").dt.date
                stock = stock[(stock_dates >= start_date) & (stock_dates <= end_date)]

            if not cash.empty and "tanggal_operasional" in cash.columns:
                cash_dates = pd.to_datetime(cash["tanggal_operasional"], errors="coerce").dt.date
                cash = cash[(cash_dates >= start_date) & (cash_dates <= end_date)]
        else:
            stock = stock.iloc[0:0]
            cash = cash.iloc[0:0]


    # KPI

    revenue = (
        sales["omset_total"].sum()
        if "omset_total" in sales.columns
        else 0
    )

    transactions = (
        sales["jumlah_transaksi"].sum()
        if "jumlah_transaksi" in sales.columns
        else 0
    )

    stock_gap = (
        stock["total_nilai_selisih_rp"].abs().sum()
        if "total_nilai_selisih_rp" in stock.columns
        else 0
    )

    cash_gap = (
        cash["selisih_rp"].abs().sum()
        if "selisih_rp" in cash.columns
        else 0
    )

    st.markdown(
        """
        <style>
        div[data-testid="stMetricValue"] {
            font-size: 1.45rem !important;
        }
        </style>
        """,
        unsafe_allow_html=True
    )

    col1, col2, col3, col4 = st.columns(4)

    col1.metric(
        "Total Omzet",
        rupiah(revenue)
    )

    col2.metric(
        "Jumlah Transaksi",
        fmt_number(transactions)
    )

    col3.metric(
        "Nilai Selisih Stok",
        rupiah(stock_gap)
    )

    col4.metric(
        "Nilai Selisih Kas",
        rupiah(cash_gap)
    )


    # GRAFIK UTAMA

    left, right = st.columns([1.55, 1])


    # TREND OMZET

    with left:

        st.subheader("Tren Omzet Harian")

        if (
            not sales.empty
            and {"tanggal", "omset_total"}.issubset(sales.columns)
        ):

            trend = (
                sales.groupby("tanggal", as_index=False)
                ["omset_total"].sum()
                .sort_values("tanggal")
            )

            fig = px.line(
                trend,
                x="tanggal",
                y="omset_total",
                markers=True,
                labels={
                    "tanggal": "Tanggal",
                    "omset_total": "Omzet (Rp)"
                }
            )

            fig.update_traces(
                line=dict(
                    color="#E86F25",
                    width=3
                ),
                marker=dict(size=5)
            )

            fig.update_layout(
                template="plotly_white",
                height=340,
                margin=dict(
                    l=60, r=20, t=30, b=30
                ),
                hovermode="x unified",
                xaxis=dict(
                    type="date",
                    tickformat="%d %b"
                ),
                yaxis=dict(
                    tickprefix="Rp ",
                    tickformat=",.0f",
                    gridcolor="#E8EDF3"
                )
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

        else:

            show_missing(
                "Data penjualan harian belum tersedia."
            )


    # METODE PEMBAYARAN

    with right:

        st.subheader("Metode Pembayaran")

        if (
            not sales.empty
            and {"omset_cash", "omset_qris"}.issubset(sales.columns)
        ):

            payment = pd.DataFrame({

                "Metode": [
                    "Cash",
                    "QRIS"
                ],

                "Omzet": [
                    sales["omset_cash"].sum(),
                    sales["omset_qris"].sum()
                ]

            })

            fig = px.pie(
                payment,
                names="Metode",
                values="Omzet",
                hole=0.68,
                color="Metode",
                color_discrete_map={
                    "Cash": "#172033",
                    "QRIS": "#E86F25"
                }
            )

            fig.update_traces(
                textposition="inside",
                textinfo="percent"
            )

            fig.update_layout(
                template="plotly_white",
                height=340,
                margin=dict(
                    l=10, r=10, t=18, b=10
                ),
                legend_title_text=""
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

        else:

            show_missing(
                "Kolom omzet cash dan QRIS belum tersedia."
            )


    # SELISIH STOK TERBESAR

    st.subheader(
        "Bahan dengan Nilai Selisih Stok Terbesar"
    )

    if (
        not stock.empty
        and {
            "nama_bahan",
            "total_nilai_selisih_rp"
        }.issubset(stock.columns)
    ):

        top = (
            stock.groupby("nama_bahan", as_index=False)
            ["total_nilai_selisih_rp"].sum()
        )

        top["nilai_absolut"] = (
            top["total_nilai_selisih_rp"].abs()
        )

        top = (
            top.nlargest(8, "nilai_absolut")
            .sort_values("nilai_absolut")
        )

        fig = px.bar(
            top,
            x="nilai_absolut",
            y="nama_bahan",
            orientation="h",
            labels={
                "nilai_absolut": "Nilai Selisih Absolut (Rp)",
                "nama_bahan": "Bahan"
            },
            color_discrete_sequence=["#E86F25"]
        )

        fig.update_layout(
            template="plotly_white",
            height=340,
            margin=dict(
                l=12, r=12, t=12, b=12
            ),
            xaxis=dict(
                tickprefix="Rp ",
                tickformat=",.0f",
                gridcolor="#E8EDF3"
            ),
            yaxis_title=""
        )

        st.plotly_chart(
            fig,
            use_container_width=True
        )

    else:

        show_missing(
            "Data daily stock hasil preprocessing belum tersedia."
        )
