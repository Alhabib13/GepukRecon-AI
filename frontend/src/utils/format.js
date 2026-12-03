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
