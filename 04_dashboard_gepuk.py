import os
import inspect
import streamlit as st

import utils.data_loader as data_loader
from pages import overview, sales, inventory, reconciliation, forecast


# KONFIGURASI HALAMAN

st.set_page_config(
    page_title="GepukRecon — Operational Intelligence",
    page_icon=":material/analytics:",
    layout="wide",
    initial_sidebar_state="expanded"
)


# LOAD CUSTOM CSS

def load_css():
    css_path = os.path.join("assets", "style.css")
    if os.path.exists(css_path):
        with open(css_path, "r", encoding="utf-8") as f:
            st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)

    st.markdown(
        """
        <style>
        footer {visibility: hidden;}

        /* Hilangkan jarak antar tombol navigasi sidebar */
        section[data-testid="stSidebar"] div[data-testid="stVerticalBlock"] > div:has(button[kind="secondary"]),
        section[data-testid="stSidebar"] div[data-testid="stVerticalBlock"] > div:has(button[kind="primary"]) {
            margin-bottom: -10px !important;
        }

        /* Styling tombol navigasi sidebar (Inaktif: transparan tanpa kotak) */
        section[data-testid="stSidebar"] button[kind="secondary"] {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
            color: #3F3F46 !important;
            font-size: 13.5px !important;
            font-weight: 500 !important;
            padding: 10px 16px !important;
            border-radius: 999px !important;
            justify-content: flex-start !important;
            text-align: left !important;
            transition: background-color 0.2s ease, color 0.2s ease !important;
        }

        section[data-testid="stSidebar"] button[kind="secondary"]:hover {
            background: rgba(24, 24, 27, 0.06) !important;
            color: #18181B !important;
            transform: none !important;
        }

        /* Styling tombol navigasi sidebar (Aktif: pill hitam pekat) */
        section[data-testid="stSidebar"] button[kind="primary"] {
            background: #18181B !important;
            border: none !important;
            box-shadow: 0 4px 12px rgba(24, 24, 27, 0.14) !important;
            color: #FFFFFF !important;
            font-size: 13.5px !important;
            font-weight: 600 !important;
            padding: 10px 16px !important;
            border-radius: 999px !important;
            justify-content: flex-start !important;
            text-align: left !important;
        }

        section[data-testid="stSidebar"] button[kind="primary"]:hover {
            background: #27272A !important;
            transform: none !important;
        }

        section[data-testid="stSidebar"] button[kind="secondary"] p,
        section[data-testid="stSidebar"] button[kind="primary"] p {
            color: inherit !important;
            font-size: 13.5px !important;
            margin: 0 !important;
        }
        </style>
        """,
        unsafe_allow_html=True
    )


load_css()


# LOAD DATASET

@st.cache_data(show_spinner="Memuat data operasional...")
def get_data():
    funcs = [
        fn for name, fn in inspect.getmembers(data_loader, inspect.isfunction)
        if fn.__module__ == data_loader.__name__ and not name.startswith("_")
    ]
    for fn in sorted(funcs, key=lambda f: ("load" not in f.__name__, f.__name__)):
        sig = inspect.signature(fn)
        required_params = [
            p for p in sig.parameters.values()
            if p.default is inspect.Parameter.empty
            and p.kind in (inspect.Parameter.POSITIONAL_ONLY, inspect.Parameter.POSITIONAL_OR_KEYWORD)
        ]
        if not required_params:
            res = fn()
            if isinstance(res, dict):
                return res
            if isinstance(res, tuple):
                for item in res:
                    if isinstance(item, dict):
                        return item
    raise RuntimeError("Data dictionary tidak ditemukan dari utils/data_loader.py")


data = get_data()


# STATE NAVIGASI

MENU_ITEMS = [
    ("Overview", ":material/grid_view:"),
    ("Sales Analytics", ":material/trending_up:"),
    ("Stock Monitoring", ":material/inventory_2:"),
    ("Reconciliation", ":material/fact_check:"),
    ("AI Stock Forecast", ":material/memory:")
]

if "active_page" not in st.session_state:
    st.session_state.active_page = "Overview"


# SIDEBAR NAVIGASI

with st.sidebar:
    st.markdown(
        """
        <div style="
            padding: 10px 8px 22px 8px;
            margin-bottom: 6px;
        ">
            <div style="display: flex; align-items: center; gap: 12px;">
                <div style="
                    background: #18181B;
                    width: 38px;
                    height: 38px;
                    border-radius: 12px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    flex-shrink: 0;
                ">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
                        <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                        <line x1="12" y1="22.08" x2="12" y2="12"></line>
                    </svg>
                </div>
                <div>
                    <div style="color: #18181B; font-size: 1.25rem; font-weight: 800; line-height: 1.05; letter-spacing: -0.03em;">
                        GepukRecon
                    </div>
                    <div style="color: #71717A; font-size: 0.68rem; font-weight: 500; margin-top: 3px;">
                        Operational Intelligence
                    </div>
                </div>
            </div>
        </div>
        """,
        unsafe_allow_html=True
    )

    for label, icon in MENU_ITEMS:
        is_active = st.session_state.active_page == label
        if st.button(
            label,
            icon=icon,
            key=f"nav_{label}",
            type="primary" if is_active else "secondary",
            use_container_width=True
        ):
            st.session_state.active_page = label
            st.rerun()

    st.markdown("<div style='height: 28px;'></div>", unsafe_allow_html=True)

    st.markdown(
        """
        <div style="padding: 0 8px;">
            <div style="
                color: #A1A1AA;
                font-size: 0.68rem;
                font-weight: 700;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                margin-bottom: 10px;
            ">
                OUTLET & SHIFT
            </div>
            <div style="display: flex; flex-direction: column; gap: 10px; font-size: 0.82rem; color: #27272A;">
                <div style="display: flex; align-items: center; gap: 9px; font-weight: 600;">
                    <span style="width: 8px; height: 8px; border-radius: 50%; background: #18181B; display: inline-block;"></span>
                    <span>Ayam Gepuk Bandar</span>
                </div>
                <div style="display: flex; align-items: center; gap: 9px; color: #71717A; font-size: 0.78rem;">
                    <span style="width: 8px; height: 8px; border-radius: 50%; background: #A1A1AA; display: inline-block;"></span>
                    <span>Agu – Okt 2026 (Shift A–C)</span>
                </div>
            </div>
        </div>
        """,
        unsafe_allow_html=True
    )


# ROUTING HALAMAN

selected = st.session_state.active_page

if selected == "Overview":
    overview.render(data)
elif selected == "Sales Analytics":
    sales.render(data)
elif selected == "Stock Monitoring":
    inventory.render(data)
elif selected == "Reconciliation":
    reconciliation.render(data)
elif selected == "AI Stock Forecast":
    forecast.render(data)