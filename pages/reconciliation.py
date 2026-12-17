import pandas as pd
import plotly.express as px
import streamlit as st

from utils.helpers import (
    rupiah,
    fmt_number,
    filter_by_date,
    rupiah_compact,
    show_missing
)

def render(data):

    st.title("Reconciliation")

    st.caption(
        "Pemeriksaan kesesuaian stok fisik "
        "dan pencatatan kas per shift."
    )


    # LOAD DATA

    stock = data.get(
        "stock_recon", pd.DataFrame()
    ).copy()

    cash = data.get(
        "cash_recon", pd.DataFrame()
    ).copy()


    # FILTER TANGGAL 

    if (
        not stock.empty
        and "tanggal_operasional" in stock.columns
    ):

        stock = filter_by_date(
            stock,
            "tanggal_operasional",
            "recon_global"
        )

        if (
            not cash.empty
            and "tanggal_operasional" in cash.columns
        ):

            min_tgl = stock["tanggal_operasional"].min()
            max_tgl = stock["tanggal_operasional"].max()

            cash = cash[
                (cash["tanggal_operasional"] >= min_tgl)
                & (cash["tanggal_operasional"] <= max_tgl)
            ]

    elif (
        not cash.empty
        and "tanggal_operasional" in cash.columns
    ):

        cash = filter_by_date(
            cash,
            "tanggal_operasional",
            "recon_global"
        )


    # REKONSILIASI STOK

    st.subheader(
        "Rekonsiliasi Stok per Shift"
    )

    if not stock.empty:

        if "status" in stock.columns:

            status = (
                stock["status"]
                .fillna("Tidak diketahui")
                .value_counts()
            )

        else:

            status = pd.Series(dtype=int)


        total_rows = len(stock)

        over = int(
            status.get(
                "MELEBIHI_TOLERANSI",
                0
            )
        )

        total_value = (
            stock["nilai_selisih_rp"].abs().sum()
            if "nilai_selisih_rp" in stock.columns
            else 0
        )


        a, b, c = st.columns(3)

        a.metric(
            "Catatan Rekonsiliasi",
            fmt_number(total_rows)
        )

        b.metric(
            "Melebihi Toleransi",
            fmt_number(over)
        )

        c.metric(
            "Nilai Selisih Absolut",
            rupiah_compact(total_value)
        )


        # STATUS REKONSILIASI

        if not status.empty:

            status_df = (
                status.rename_axis("Status")
                .reset_index(name="Jumlah")
            )

            fig = px.pie(
                status_df,
                names="Status",
                values="Jumlah",
                hole=0.65,
                color_discrete_sequence=[
                    "#E86F25",
                    "#172033",
                    "#94A3B8",
                    "#CBD5E1"
                ]
            )

            fig.update_layout(
                template="plotly_white",
                height=300,
                legend_title_text=""
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )


        # TABEL STOK

        st.subheader(
            "Detail Rekonsiliasi Stok"
        )

        show_cols = [
            "tanggal_operasional",
            "shift",
            "kode_bahan",
            "nama_bahan",
            "stok_seharusnya",
            "stok_fisik",
            "selisih",
            "nilai_selisih_rp",
            "status",
            "arah"
        ]

        show_cols = [
            col for col in show_cols
            if col in stock.columns
        ]

        stock_table = stock[show_cols].copy()

        if "tanggal_operasional" in stock_table.columns:

            stock_table = stock_table.sort_values(
                "tanggal_operasional",
                ascending=False
            )

        st.dataframe(
            stock_table,
            use_container_width=True,
            hide_index=True
        )

    else:

        show_missing(
            "File rekonsiliasi_stok_shift.xlsx belum ditemukan."
        )


    # REKONSILIASI KAS

    st.divider()

    st.subheader(
        "Rekonsiliasi Kas per Shift"
    )

    if not cash.empty:

        total_diff = (
            cash["selisih_rp"].abs().sum()
            if "selisih_rp" in cash.columns
            else 0
        )


        a, b = st.columns(2)

        a.metric(
            "Jumlah Shift",
            fmt_number(len(cash))
        )

        b.metric(
            "Akumulasi Selisih Kas Absolut",
            rupiah(total_diff)
        )


        # GRAFIK SELISIH KAS

        if {
            "tanggal_operasional",
            "selisih_rp"
        }.issubset(cash.columns):

            daily = (
                cash.groupby(
                    "tanggal_operasional",
                    as_index=False
                )["selisih_rp"].sum()
            )

            fig = px.bar(
                daily,
                x="tanggal_operasional",
                y="selisih_rp",
                labels={
                    "tanggal_operasional": "Tanggal",
                    "selisih_rp": "Selisih Kas (Rp)"
                },
                color_discrete_sequence=["#172033"]
            )

            fig.update_layout(
                template="plotly_white",
                height=300,
                xaxis=dict(
                    type="date",
                    tickformat="%d %b"
                ),
                yaxis=dict(
                    tickprefix="Rp ",
                    tickformat=",.0f"
                )
            )

            st.plotly_chart(
                fig,
                use_container_width=True
            )


        # TABEL KAS

        st.subheader(
            "Detail Rekonsiliasi Kas"
        )

        st.dataframe(
            cash,
            use_container_width=True,
            hide_index=True
        )

    else:

        show_missing(
            "File rekonsiliasi_kas_shift.xlsx belum ditemukan."
        )