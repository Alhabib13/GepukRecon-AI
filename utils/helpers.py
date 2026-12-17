import pandas as pd
import streamlit as st


# FORMAT RUPIAH

def rupiah(value):

    if value is None or pd.isna(value):
        return "—"

    return "Rp " + f"{float(value):,.0f}".replace(",", ".")


# FORMAT ANGKA

def fmt_number(value, decimals=0):

    if value is None or pd.isna(value):
        return "—"

    return (
        f"{float(value):,.{decimals}f}"
        .replace(",", "_")
        .replace(".", ",")
        .replace("_", ".")
    )


# FILTER TANGGAL

def filter_by_date(df, date_col, key):

    if df.empty or date_col not in df.columns:
        return df

    dates = pd.to_datetime(
        df[date_col], errors="coerce"
    ).dropna()

    if dates.empty:
        return df

    min_date = dates.min().date()
    max_date = dates.max().date()

    col1, col2 = st.columns(2)

    with col1:

        start = st.date_input(
            "Tanggal mulai",
            value=min_date,
            min_value=min_date,
            max_value=max_date,
            key=f"{key}_start"
        )

    with col2:

        end = st.date_input(
            "Tanggal akhir",
            value=max_date,
            min_value=min_date,
            max_value=max_date,
            key=f"{key}_end"
        )

    if start > end:

        st.warning(
            "Tanggal mulai tidak boleh melebihi tanggal akhir."
        )

        return df.iloc[0:0]

    dt = pd.to_datetime(
        df[date_col], errors="coerce"
    )

    return df.loc[
        dt.dt.date.between(start, end)
    ].copy()


# PESAN DATA KOSONG

def show_missing(message):

    st.info(message)


def rupiah_compact(value):

    if value is None or pd.isna(value):
        return "—"

    value = float(value)

    if abs(value) >= 1_000_000_000:
        return f"Rp {value / 1_000_000_000:.2f} M"

    elif abs(value) >= 1_000_000:
        return f"Rp {value / 1_000_000:.2f} jt"

    elif abs(value) >= 1_000:
        return f"Rp {value / 1_000:.1f} rb"

    return rupiah(value)