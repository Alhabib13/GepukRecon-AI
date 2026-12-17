const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

export const formatRupiah = (value) => (value == null ? '-' : rupiahFormatter.format(value));

export const formatNumber = (value) => (value == null ? '-' : new Intl.NumberFormat('id-ID').format(value));

/** Selisih bertanda: +Rp5.000 / -Rp5.000 */
export const formatDifference = (value) => {
  if (value == null) return '-';
  if (value === 0) return formatRupiah(0);
  return `${value > 0 ? '+' : '-'}${formatRupiah(Math.abs(value))}`;
};

/** 'YYYY-MM-DD' → 'Sen, 3 Des 2026' */
export function formatDate(iso, options = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '-';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('id-ID', options);
}

export const formatShortDate = (iso) => formatDate(iso, { day: 'numeric', month: 'short' });

/** Kategori menu sesuai papan menu Ayam Gepuk Bandar. */
export const MENU_CATEGORIES = ['Paket', 'Tanpa Nasi', 'Tambahan', 'Minuman'];

/** Kelompokkan array item ber-`category` → [{ category, items }], urut sesuai MENU_CATEGORIES. */
export function groupByCategory(items) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  const rank = (c) => (MENU_CATEGORIES.includes(c) ? MENU_CATEGORIES.indexOf(c) : MENU_CATEGORIES.length);
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([category, list]) => ({ category, items: list }));
}

/** Tanggal lokal hari ini 'YYYY-MM-DD' */
export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Angka bahan: maksimal 1 desimal, format Indonesia (18,5). */
export const formatQty = (value) =>
  value == null ? '-' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(value);

/** Selisih bahan bertanda: +2 / −4 */
export const formatSignedQty = (value) => {
  if (value == null) return '-';
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '−'}${formatQty(Math.abs(value))}`;
};

/** ISO timestamp → '13:58' waktu lokal */
export function formatTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export const SHIFTS = [
  { code: 'A', time: '06:00 – 13:59', label: 'pagi' },
  { code: 'B', time: '14:00 – 21:59', label: 'siang–malam' },
  { code: 'C', time: '22:00 – 05:59', label: 'dini hari' },
];

/**
 * Shift dan tanggal operasional sesuai jam sekarang.
 * Shift C yang dimulai jam 22:00 tetap masuk tanggal saat ia dimulai, jadi jam 00:00–05:59 = tanggal kemarin.
 */
export function suggestShift(now = new Date()) {
  const h = now.getHours();
  if (h >= 6 && h < 14) return { code: 'A', date: todayISO() };
  if (h >= 14 && h < 22) return { code: 'B', date: todayISO() };
  if (h >= 22) return { code: 'C', date: todayISO() };
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  const iso = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  return { code: 'C', date: iso };
}

export const ADJUSTMENT_REASONS = [
  { value: 'rusak', label: 'Rusak / basi' },
  { value: 'tumpah', label: 'Tumpah / jatuh' },
  { value: 'dikonsumsi_crew', label: 'Dimakan crew' },
  { value: 'retur', label: 'Retur ke pemasok' },
  { value: 'lainnya', label: 'Lainnya' },
];

/** Tautan dashboard analisis data (Streamlit) milik tim Data Science. */
export const STREAMLIT_URL =
  import.meta.env.VITE_STREAMLIT_URL || 'https://gepukrecon-ai-8ueuqwcc7jbtjvf4rccbkg.streamlit.app/';

/** ISO timestamp → 'Kam, 17 Des 13:58' waktu lokal */
export function formatDateTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Kelompok bahan untuk filter cepat di form stok (berdasarkan kode bahan). */
const GROUP_BY_CODE = {
  Ayam: ['ayam_dada', 'ayam_paha', 'sayap', 'ati_ampela', 'ceker', 'kulit', 'brutu', 'kepala', 'usus'],
  Ikan: ['udang', 'nila', 'gurami', 'lele', 'bandeng', 'ikan_asin'],
  Lauk: ['telur', 'telur_puyuh', 'tahu', 'tempe', 'terong'],
  Pokok: ['beras', 'minyak', 'lalapan'],
};
export const INGREDIENT_GROUPS = Object.keys(GROUP_BY_CODE);
export function ingredientGroup(code) {
  for (const [group, codes] of Object.entries(GROUP_BY_CODE)) if (codes.includes(code)) return group;
  return 'Lainnya';
}

/** Rupiah ringkas: 4.200.000 → 'Rp 4,2 jt', 48.300 → 'Rp 48 rb' */
export function formatRupiahShort(value) {
  if (value == null) return '-';
  const abs = Math.abs(value);
  const sign = value < 0 ? '−' : '';
  if (abs >= 1e6) return `${sign}Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(abs / 1e6)} jt`;
  if (abs >= 1e3) return `${sign}Rp ${Math.round(abs / 1e3)} rb`;
  return `${sign}Rp ${abs}`;
}
