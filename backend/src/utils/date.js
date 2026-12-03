/** Tanggal lokal (WIB / zona waktu server) dalam format 'YYYY-MM-DD'. */
export function todayISO() {
  return toISODate(new Date());
}

export function toISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Menambah n hari ke tanggal 'YYYY-MM-DD'. */
export function addDays(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return toISODate(new Date(y, m - 1, d + n));
}

/** 0 = Minggu ... 6 = Sabtu */
export function dayOfWeek(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}
