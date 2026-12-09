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

    st.title("Sales Analytics")

    st.caption(
        "Analisis omzet, transaksi, performa menu, "
        "dan aktivitas penjualan."
    )

    daily = data.get(
        "sales_daily", pd.DataFrame()
    ).copy()

    menu = data.get(
        "sales_menu", pd.DataFrame()
    ).copy()

    hourly = data.get(
        "sales_hourly", pd.DataFrame()
    ).copy()


    # FILTER TANGGAL 

    if not daily.empty and "tanggal" in daily.columns:

        daily = filter_by_date(
            daily,
            "tanggal",
            "sales_daily"
        )

        min_tgl = daily["tanggal"].min()
        max_tgl = daily["tanggal"].max()

        if not menu.empty and "tanggal" in menu.columns:
            menu = menu[
                (menu["tanggal"] >= min_tgl)
                & (menu["tanggal"] <= max_tgl)
            ]

        if not hourly.empty and "tanggal" in hourly.columns:
            hourly = hourly[
                (hourly["tanggal"] >= min_tgl)
                & (hourly["tanggal"] <= max_tgl)
            ]


    # KPI

    revenue = (
        daily["omset_total"].sum()
        if "omset_total" in daily.columns
        else 0
    )

    transactions = (
        daily["jumlah_transaksi"].sum()
        if "jumlah_transaksi" in daily.columns
        else 0
    )

    average = (
        revenue / transactions
        if transactions > 0
        else 0
    )


    c1, c2, c3 = st.columns(3)

    c1.metric(
        "Total Omzet",
        rupiah(revenue)
    )

    c2.metric(
        "Jumlah Transaksi",
        fmt_number(transactions)
    )

    c3.metric(
        "Rata-rata Omzet per Transaksi",
        rupiah(average)
    )


    # GRAFIK OMZET DAN SHIFT

    col1, col2 = st.columns(2)


    # TREN OMZET

    with col1:

        st.subheader("Tren Omzet Harian")

        if (
            not daily.empty
            and {"tanggal", "omset_total"}.issubset(daily.columns)
        ):

            trend = (
                daily.groupby("tanggal", as_index=False)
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
                )
            )

            fig.update_layout(
                template="plotly_white",
                height=320,
                xaxis=dict(
                    type="date",
                    tickformat="%d %b"
                ),
                yaxis=dict(
                    tickprefix="Rp ",
                    tickformat=",.0f"
                ),
                margin=dict(
                    l=10, r=10, t=15, b=10
                )
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

        else:

            show_missing(
                "Data penjualan harian tidak tersedia."
            )


    # OMZET PER SHIFT

    with col2:

        st.subheader("Omzet Berdasarkan Shift")

        shift_cols = [
            c for c in [
                "omset_shift_A",
                "omset_shift_B",
                "omset_shift_C"
            ]
            if c in daily.columns
        ]

        if shift_cols:

            shift_data = pd.DataFrame({

                "Shift": [
                    c.replace("omset_shift_", "Shift ")
                    for c in shift_cols
                ],

                "Omzet": [
                    daily[c].sum()
                    for c in shift_cols
                ]

            })

            fig = px.bar(
                shift_data,
                x="Shift",
                y="Omzet",
                color="Shift",
                color_discrete_sequence=[
                    "#172033",
                    "#E86F25",
                    "#94A3B8"
                ]
            )

            fig.update_layout(
                template="plotly_white",
                height=320,
                showlegend=False,
                yaxis=dict(
                    tickprefix="Rp ",
                    tickformat=",.0f"
                )
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )

        else:

            show_missing(
                "Kolom omzet per shift tidak ditemukan."
            )


    # MENU TERLARIS

    st.subheader(
        "Menu Berdasarkan Jumlah Terjual"
    )

    if (
        not menu.empty
        and {
            "nama_menu_di_struk",
            "qty"
        }.issubset(menu.columns)
    ):

        top = (
            menu.groupby(
                "nama_menu_di_struk",
                as_index=False
            )["qty"].sum()
        )

        top = (
            top.nlargest(10, "qty")
            .sort_values("qty")
        )

        fig = px.bar(
            top,
            x="qty",
            y="nama_menu_di_struk",
            orientation="h",
            labels={
                "qty": "Jumlah Terjual",
                "nama_menu_di_struk": "Menu"
            },
            color_discrete_sequence=["#E86F25"]
        )

        fig.update_layout(
            template="plotly_white",
            height=390,
            yaxis_title=""
        )

        st.plotly_chart(
            fig,
            use_container_width=True
        )

    else:

        show_missing(
            "Data penjualan per menu tidak tersedia."
        )


    # PENJUALAN PER JAM
    
    st.subheader(
        "Aktivitas Penjualan Berdasarkan Jam"
    )

    if (
        not hourly.empty
        and {"jam", "omset"}.issubset(hourly.columns)
    ):

        by_hour = (
            hourly.groupby("jam", as_index=False)
            .agg(
                omset=("omset", "sum"),
                transaksi=("jumlah_transaksi", "sum")
            )
            .sort_values("jam")
        )

        by_hour["jam_label"] = (
            by_hour["jam"]
            .astype(int)
            .astype(str)
            .str.zfill(2)
            + ":00"
        )

        fig = px.bar(
            by_hour,
            x="jam_label",
            y="omset",
            labels={
                "jam_label": "Jam",
                "omset": "Omzet (Rp)"
            },
            color_discrete_sequence=["#172033"]
        )

        fig.update_layout(
            template="plotly_white",
            height=320,
            yaxis=dict(
                tickprefix="Rp ",
                tickformat=",.0f"
            )
        )

        st.plotly_chart(
            fig,
            use_container_width=True
        )

    else:

        show_missing(
            "Data penjualan per jam tidak tersedia."
        )