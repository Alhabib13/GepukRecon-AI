/**
 * Semua "hari ini" dihitung di zona waktu toko (default Asia/Jakarta / WIB),
 * BUKAN zona waktu server. Server hosting umumnya memakai UTC, sehingga tanpa ini
 * input antara 00.00–07.00 WIB tercatat ke tanggal kemarin.
 */
export const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Jakarta';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Tanggal di zona waktu toko dalam format 'YYYY-MM-DD'. */
export function todayISO(now = new Date()) {
  return toISODate(now);
}

/** Tanggal (zona waktu toko) dari sebuah Date dalam format 'YYYY-MM-DD'. */
export function toISODate(date) {
  return dateFormatter.format(date); // locale en-CA → 2026-12-17
}

/** Menambah n hari ke tanggal 'YYYY-MM-DD' (aritmetika kalender, tidak bergantung zona waktu). */
export function addDays(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Minggu ... 6 = Sabtu */
export function dayOfWeek(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
