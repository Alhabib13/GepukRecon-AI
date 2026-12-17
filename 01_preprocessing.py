import os
import pandas as pd
import numpy as np

# Batas aman: nilai numerik di bawah ini dianggap sebagai serial date Excel
# (bukan timestamp nanodetik). Dataset_gepuk menyimpan tanggal sebagai angka
# serial Excel (mis. 46235 = 2026-08-01) tanpa format tanggal.
_EXCEL_SERIAL_MAX = 100000


def parse_date_series(series: pd.Series) -> pd.Series:
    """
    Mengubah kolom tanggal menjadi datetime dengan aman.

    Menangani tiga bentuk yang muncul di dataset_gepuk:
    1. Serial date Excel berupa angka (int/float), mis. 46235 -> 2026-08-01.
    2. String tanggal, mis. "2026-08-01".
    3. Sudah berupa datetime.

    Tanpa penanganan khusus, pd.to_datetime(46235) dibaca sebagai
    46235 nanodetik sejak 1970 sehingga semua tanggal jatuh di 1970-01-01.
    """
    if series is None:
        return series

    s = series.copy()

    # Sudah datetime -> normalisasi
    if pd.api.types.is_datetime64_any_dtype(s):
        return pd.to_datetime(s, errors="coerce").dt.normalize()

    # Angka serial Excel -> konversi dengan origin Excel
    if pd.api.types.is_numeric_dtype(s):
        numeric = pd.to_numeric(s, errors="coerce")
        serial_like = numeric.where((numeric > 0) & (numeric < _EXCEL_SERIAL_MAX))
        if numeric.notna().any() and serial_like.notna().mean() >= 0.5:
            return pd.to_datetime(
                serial_like, unit="D", origin="1899-12-30", errors="coerce"
            ).dt.normalize()
        return pd.to_datetime(numeric, errors="coerce").dt.normalize()

    # String: parse biasa, fallback ke serial Excel bila semuanya angka
    parsed = pd.to_datetime(s, errors="coerce")
    if parsed.isna().all():
        numeric = pd.to_numeric(s, errors="coerce")
        if numeric.notna().any():
            serial_like = numeric.where((numeric > 0) & (numeric < _EXCEL_SERIAL_MAX))
            return pd.to_datetime(
                serial_like, unit="D", origin="1899-12-30", errors="coerce"
            ).dt.normalize()
    return parsed.dt.normalize()


def load_dataset_gepuk(raw_dir: str = "dataset_gepuk") -> dict:
    """
    Memuat 11 tabel dari folder dataset_gepuk ke dalam dictionary DataFrame.
    Mendukung satu file Excel multi-sheet (dataset_gepuk.xlsx),
    file Excel terpisah (<nama_tabel>.xlsx), maupun file CSV (<nama_tabel>.csv).
    """
    table_names = [
        "biaya_komponen_harian",
        "master_bahan",
        "master_menu",
        "penjualan_harian",
        "penjualan_harian_per_menu",
        "penjualan_item",
        "penjualan_per_jam",
        "penjualan_transaksi",
        "rekonsiliasi_kas_shift",
        "rekonsiliasi_stok_shift",
        "resep_per_porsi",
    ]
    tables = {}

    excel_path = os.path.join(raw_dir, "dataset_gepuk.xlsx")
    if os.path.exists(excel_path):
        print(f"[INFO] Membaca dari Excel: {excel_path}")
        xls = pd.ExcelFile(excel_path)
        for name in table_names:
            if name in xls.sheet_names:
                tables[name] = pd.read_excel(xls, sheet_name=name)
    else:
        for name in table_names:
            xlsx_path = os.path.join(raw_dir, f"{name}.xlsx")
            csv_path = os.path.join(raw_dir, f"{name}.csv")
            if os.path.exists(xlsx_path):
                print(f"[INFO] Membaca Excel: {xlsx_path}")
                tables[name] = pd.read_excel(xlsx_path)
            elif os.path.exists(csv_path):
                print(f"[INFO] Membaca CSV: {csv_path}")
                tables[name] = pd.read_csv(csv_path)
            else:
                print(f"[WARNING] File tidak ditemukan: {xlsx_path} / {csv_path}")

    return tables


def clean_tables(tables: dict) -> dict:
    """
    Tahap 2: Standardisasi tipe data tanggal, pembersihan missing values,
    penyeragaman string ID, dan pemisahan anomali sintetis.
    """
    cleaned = {k: v.copy() for k, v in tables.items()}

    # 1. Standardisasi kolom tanggal ke datetime
    date_cols_map = {
        "biaya_komponen_harian": ["tanggal"],
        "penjualan_harian": ["tanggal"],
        "penjualan_harian_per_menu": ["tanggal"],
        "penjualan_per_jam": ["tanggal"],
        "penjualan_item": ["tanggal_operasional"],
        "penjualan_transaksi": ["tanggal", "tanggal_operasional"],
        "rekonsiliasi_kas_shift": ["tanggal_operasional"],
        "rekonsiliasi_stok_shift": ["tanggal_operasional"],
    }

    for tbl_name, cols in date_cols_map.items():
        if tbl_name in cleaned:
            for col in cols:
                if col in cleaned[tbl_name].columns:
                    cleaned[tbl_name][col] = parse_date_series(
                        cleaned[tbl_name][col]
                    )

    # 2. Bersihkan spasi & kapitalisasi pada kode_bahan dan kode_menu
    for tbl_name, df in cleaned.items():
        for key_col in ["kode_bahan", "kode_menu", "shift"]:
            if key_col in df.columns:
                df[key_col] = df[key_col].astype(str).str.strip().str.upper()

    # 3. Tangani missing values di penjualan_harian
    if "penjualan_harian" in cleaned:
        ph = cleaned["penjualan_harian"]
        # Cek jika kolom tanggal belum ada (misal dari index atau perlu digabung dari penjualan_harian_per_menu)
        if "tanggal" not in ph.columns and "tanggal_operasional" not in ph.columns:
            if "penjualan_harian_per_menu" in cleaned:
                unique_dates = (
                    cleaned["penjualan_harian_per_menu"]["tanggal"]
                    .dropna()
                    .sort_values()
                    .unique()
                )
                if len(unique_dates) == len(ph):
                    ph.insert(0, "tanggal_operasional", unique_dates)
                else:
                    print("[WARNING] Jumlah baris penjualan_harian tidak sama dengan tanggal unik di penjualan_harian_per_menu.")
        elif "tanggal" in ph.columns:
            ph["tanggal_operasional"] = parse_date_series(ph["tanggal"])

        if "nama_libur" in ph.columns:
            ph["nama_libur"] = ph["nama_libur"].fillna("Hari Biasa").astype(str).str.strip()
            ph["is_libur"] = (ph["nama_libur"].str.lower() != "hari biasa").astype(int)

        num_cols_ph = [
            "jumlah_transaksi", "qty_paket", "qty_tanpa_nasi", "qty_tambahan",
            "omset_total", "omset_shift_A", "omset_shift_B", "omset_shift_C",
            "omset_cash", "omset_qris", "biaya_bahan_langsung_teoritis",
            "biaya_komponen_harian", "laba_kotor_estimasi"
        ]
        for col in num_cols_ph:
            if col in ph.columns:
                ph[col] = pd.to_numeric(ph[col], errors="coerce").fillna(0)

    # 4. Tangani missing values & tipe boolean di rekonsiliasi_stok_shift
    if "rekonsiliasi_stok_shift" in cleaned:
        rss = cleaned["rekonsiliasi_stok_shift"]
        rss["alasan_penyesuaian"] = rss["alasan_penyesuaian"].fillna("Tidak Ada")

        num_cols_rss = [
            "stok_awal", "barang_masuk_siap", "barang_masuk_tambahan",
            "barang_masuk", "terjual_teoritis_dari_struk", "penyesuaian_tercatat",
            "stok_seharusnya", "stok_fisik", "selisih",
            "nilai_selisih_rp", "pemakaian_dapur_tanpa_struk"
        ]
        for col in num_cols_rss:
            if col in rss.columns:
                rss[col] = pd.to_numeric(rss[col], errors="coerce").fillna(0)

        if "is_anomali_sintetis" in rss.columns:
            rss["is_anomali_sintetis"] = (
                rss["is_anomali_sintetis"]
                .replace({"True": 1, "true": 1, "False": 0, "false": 0})
                .pipe(pd.to_numeric, errors="coerce")
                .fillna(0)
                .astype(bool)
            )

        # Hapus duplikasi persis pada primary key (tanggal_operasional, shift, kode_bahan)
        rss.drop_duplicates(
            subset=["tanggal_operasional", "shift", "kode_bahan"],
            keep="last",
            inplace=True,
        )

    return cleaned


def validate_bom_consistency(cleaned: dict) -> pd.DataFrame:
    """
    Validasi silang: membandingkan pemakaian bahan teoritis hasil perkalian
    (penjualan_harian_per_menu x resep_per_porsi) dengan kolom terjual_teoritis_dari_struk.
    """
    menu_sales = cleaned["penjualan_harian_per_menu"]
    resep = cleaned["resep_per_porsi"]
    stok_shift = cleaned["rekonsiliasi_stok_shift"]

    # Hitung kebutuhan teoritis dari penjualan menu x resep
    bom_calc = menu_sales.merge(
        resep[["kode_menu", "kode_bahan", "jumlah_per_porsi"]],
        on="kode_menu",
        how="inner",
    )
    bom_calc["pemakaian_bom"] = bom_calc["qty"] * bom_calc["jumlah_per_porsi"]
    bom_daily = (
        bom_calc.groupby(["tanggal", "kode_bahan"], as_index=False)["pemakaian_bom"]
        .sum()
        .rename(columns={"tanggal": "tanggal_operasional"})
    )

    # Bandingkan dengan agregat harian dari rekonsiliasi_stok_shift
    stok_daily = (
        stok_shift.groupby(["tanggal_operasional", "kode_bahan"], as_index=False)[
            "terjual_teoritis_dari_struk"
        ]
        .sum()
    )

    audit_df = stok_daily.merge(
        bom_daily, on=["tanggal_operasional", "kode_bahan"], how="left"
    )
    audit_df["pemakaian_bom"] = audit_df["pemakaian_bom"].fillna(0)
    audit_df["selisih_audit_bom"] = (
        audit_df["terjual_teoritis_dari_struk"] - audit_df["pemakaian_bom"]
    )

    mismatch_count = (audit_df["selisih_audit_bom"].abs() > 1e-3).sum()
    print(f"[AUDIT BOM] Jumlah baris dengan selisih teoritis vs resep: {mismatch_count}")
    return audit_df


def aggregate_daily_stock(cleaned: dict, exclude_synthetic_anomaly: bool = True) -> pd.DataFrame:
    """
    Tahap 3: Mengagregasi rekonsiliasi_stok_shift dari level shift ke level harian
    per kode_bahan, menghitung target kebutuhan stok aktual, dan mengisi gap tanggal.
    """
    rss = cleaned["rekonsiliasi_stok_shift"].copy()

    # Urutkan shift agar 'first' mengambil shift paling pagi (A) dan 'last' mengambil shift paling malam (C)
    shift_order = {"SHIFT A": 1, "A": 1, "SHIFT B": 2, "B": 2, "SHIFT C": 3, "C": 3}
    rss["shift_rank"] = rss["shift"].map(shift_order).fillna(99)
    rss = rss.sort_values(["kode_bahan", "tanggal_operasional", "shift_rank"])

    # Tandai hari yang memiliki anomali sintetis
    anomaly_days = (
        rss.groupby(["tanggal_operasional", "kode_bahan"], as_index=False)["is_anomali_sintetis"]
        .max()
        .rename(columns={"is_anomali_sintetis": "has_anomali_sintetis"})
    )

    # Agregasi per (tanggal_operasional, kode_bahan)
    daily_df = rss.groupby(["tanggal_operasional", "kode_bahan"], as_index=False).agg(
        nama_bahan=("nama_bahan", "first"),
        satuan_stok=("satuan_stok", "first"),
        stok_awal_hari=("stok_awal", "first"),
        barang_masuk_siap=("barang_masuk_siap", "sum"),
        barang_masuk_tambahan=("barang_masuk_tambahan", "sum"),
        total_barang_masuk=("barang_masuk", "sum"),
        total_terjual_teoritis=("terjual_teoritis_dari_struk", "sum"),
        total_penyesuaian=("penyesuaian_tercatat", "sum"),
        total_pemakaian_tanpa_struk=("pemakaian_dapur_tanpa_struk", "sum"),
        stok_fisik_akhir=("stok_fisik", "last"),
        total_selisih=("selisih", "sum"),
        total_nilai_selisih_rp=("nilai_selisih_rp", "sum"),
    )

    daily_df = daily_df.merge(
        anomaly_days, on=["tanggal_operasional", "kode_bahan"], how="left"
    )

    # Hitung pemakaian stok aktual harian (ground truth untuk prediksi)
    # Pemakaian fisik nyata = stok_awal + total_barang_masuk - stok_fisik_akhir
    daily_df["pemakaian_fisik_aktual"] = (
        daily_df["stok_awal_hari"]
        + daily_df["total_barang_masuk"]
        - daily_df["stok_fisik_akhir"]
    ).clip(lower=0)

    # Pemakaian operasional bersih (teoritis struk + pemakaian dapur tanpa struk)
    daily_df["kebutuhan_stok_harian"] = (
        daily_df["total_terjual_teoritis"] + daily_df["total_pemakaian_tanpa_struk"]
    ).clip(lower=0)

    # Jika diaktifkan, nilai target pada hari anomali sintetis diganti ke kebutuhan operasional normal
    # agar model AI tidak belajar dari spike anomali buatan
    if exclude_synthetic_anomaly:
        daily_df["kebutuhan_stok_clean"] = np.where(
            daily_df["has_anomali_sintetis"],
            daily_df["kebutuhan_stok_harian"],
            daily_df["pemakaian_fisik_aktual"],
        )
    else:
        daily_df["kebutuhan_stok_clean"] = daily_df["pemakaian_fisik_aktual"]

    # Lengkapi tanggal yang hilang (reindexing) agar setiap kode_bahan punya deret tanggal utuh
    all_dates = pd.date_range(
        daily_df["tanggal_operasional"].min(),
        daily_df["tanggal_operasional"].max(),
        freq="D",
    )
    all_bahan = daily_df[["kode_bahan", "nama_bahan", "satuan_stok"]].drop_duplicates()

    full_grid = (
        all_bahan.assign(_tmp=1)
        .merge(pd.DataFrame({"tanggal_operasional": all_dates, "_tmp": 1}), on="_tmp")
        .drop(columns=["_tmp"])
    )

    daily_complete = full_grid.merge(
        daily_df,
        on=["tanggal_operasional", "kode_bahan", "nama_bahan", "satuan_stok"],
        how="left",
    )

    # Isi hari tutup/kosong dengan 0 pada kolom pergerakan stok
    zero_fill_cols = [
        "barang_masuk_siap", "barang_masuk_tambahan", "total_barang_masuk",
        "total_terjual_teoritis", "total_penyesuaian", "total_pemakaian_tanpa_struk",
        "total_selisih", "total_nilai_selisih_rp", "pemakaian_fisik_aktual",
        "kebutuhan_stok_harian", "kebutuhan_stok_clean"
    ]
    for col in zero_fill_cols:
        daily_complete[col] = daily_complete[col].fillna(0)

    daily_complete["has_anomali_sintetis"] = (
        daily_complete["has_anomali_sintetis"].fillna(False).astype(bool)
    )
    daily_complete["stok_fisik_akhir"] = daily_complete.groupby("kode_bahan")[
        "stok_fisik_akhir"
    ].ffill().fillna(0)
    daily_complete["stok_awal_hari"] = daily_complete["stok_awal_hari"].fillna(
        daily_complete["stok_fisik_akhir"]
    )

    # Gabungkan konteks penjualan harian & master_bahan
    if "penjualan_harian" in cleaned and "tanggal_operasional" in cleaned["penjualan_harian"].columns:
        ph_cols = [
            "tanggal_operasional", "nama_libur", "is_libur", "jumlah_transaksi",
            "qty_paket", "qty_tanpa_nasi", "qty_tambahan", "omset_total"
        ]
        avail_ph_cols = [c for c in ph_cols if c in cleaned["penjualan_harian"].columns]
        daily_complete = daily_complete.merge(
            cleaned["penjualan_harian"][avail_ph_cols],
            on="tanggal_operasional",
            how="left",
        )
        daily_complete["nama_libur"] = daily_complete["nama_libur"].fillna("Hari Biasa")
        daily_complete["is_libur"] = daily_complete["is_libur"].fillna(0).astype(int)

    if "master_bahan" in cleaned:
        mb_cols = [
            "kode_bahan", "lot_beli_satuan_stok", "harga_per_satuan_stok",
            "toleransi_persen", "toleransi_unit_min", "stok_siap_oktober_per_hari"
        ]
        avail_mb_cols = [c for c in mb_cols if c in cleaned["master_bahan"].columns]
        daily_complete = daily_complete.merge(
            cleaned["master_bahan"][avail_mb_cols],
            on="kode_bahan",
            how="left",
        )

    daily_complete = daily_complete.sort_values(
        ["kode_bahan", "tanggal_operasional"]
    ).reset_index(drop=True)

    return daily_complete


def run_preprocessing(raw_dir: str = "dataset_gepuk", output_dir: str = "data/processed") -> pd.DataFrame:
    """
    Pipeline utama Tahap 01: Load -> Clean -> Audit BOM -> Agregasi Harian -> Simpan.
    """
    os.makedirs(output_dir, exist_ok=True)

    tables = load_dataset_gepuk(raw_dir)
    cleaned = clean_tables(tables)
    audit_bom = validate_bom_consistency(cleaned)
    daily_stock = aggregate_daily_stock(cleaned, exclude_synthetic_anomaly=True)

    out_stock_path = os.path.join(output_dir, "01_daily_stock_cleaned.csv")
    out_audit_path = os.path.join(output_dir, "01_bom_audit_report.csv")

    daily_stock.to_csv(out_stock_path, index=False)
    audit_bom.to_csv(out_audit_path, index=False)

    print(f"[SUCCESS] Data harian bersih disimpan ke: {out_stock_path} ({daily_stock.shape})")
    print(f"[SUCCESS] Laporan audit BOM disimpan ke: {out_audit_path}")
    return daily_stock


if __name__ == "__main__":
    run_preprocessing()