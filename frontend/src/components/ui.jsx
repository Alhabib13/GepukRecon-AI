/** Komponen UI dasar yang dipakai di semua halaman. */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Halaman yang ada di menu utama tidak butuh tombol kembali. */
const MAIN_PAGES = ["/beranda", "/shift", "/prediksi", "/lainnya"];

/** Tujuan kembali bila halaman dibuka langsung (tanpa riwayat di aplikasi). */
function fallbackFor(pathname) {
  if (pathname.startsWith("/shift/")) return "/shift/riwayat";
  return "/lainnya";
}

export function BackButton({ to, label = "Kembali", onClick }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const handle = () => {
    if (onClick) return onClick();
    if (to) return navigate(to);
    // idx > 0 berarti ada halaman sebelumnya di aplikasi ini
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(fallbackFor(pathname), { replace: true });
  };
  return (
    <button
      type="button"
      onClick={handle}
      className="mb-3 inline-flex h-9 items-center gap-1 rounded-lg pl-1 pr-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
    >
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {label}
    </button>
  );
}

/**
 * Membagi daftar panjang menjadi beberapa halaman.
 * Halaman kembali ke 1 setiap jumlah data berganti (ganti filter, periode, dll).
 */
export function usePaged(items, pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  useEffect(() => setPage(1), [items.length, pageSize]);
  const current = Math.min(page, totalPages);
  return {
    page: current,
    setPage,
    totalPages,
    total: items.length,
    start: (current - 1) * pageSize,
    pageItems: items.slice((current - 1) * pageSize, current * pageSize),
  };
}

export function Pagination({ page, setPage, totalPages, total, start, pageItems, unit = "data" }) {
  if (totalPages <= 1) return null;
  const go = (p) => setPage(Math.min(totalPages, Math.max(1, p)));
  return (
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
      <p className="text-xs text-slate-500">
        {start + 1} sampai {start + pageItems.length} dari {total} {unit}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" className="btn-secondary px-3 py-1.5" onClick={() => go(page - 1)} disabled={page === 1} aria-label="Halaman sebelumnya">
          ‹
        </button>
        <span className="min-w-[4rem] px-2 text-center text-sm font-medium text-slate-700">
          {page} / {totalPages}
        </span>
        <button type="button" className="btn-secondary px-3 py-1.5" onClick={() => go(page + 1)} disabled={page === totalPages} aria-label="Halaman berikutnya">
          ›
        </button>
      </div>
    </div>
  );
}

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`min-w-0 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-slate-800">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, action, back }) {
  const { pathname } = useLocation();
  // back: undefined = otomatis (muncul di halaman selain menu utama), false = sembunyikan, objek = props BackButton
  const showBack = back === undefined ? !MAIN_PAGES.includes(pathname) : Boolean(back);
  return (
    <>
    {showBack && <BackButton {...(typeof back === "object" ? back : {})} />}
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
    </>
  );
}

export function StatCard({ label, value, hint, tone = 'default' }) {
  const tones = {
    default: 'text-slate-900',
    success: 'text-green-700',
    danger: 'text-red-700',
    muted: 'text-slate-400',
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tones[tone]}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function StatusBadge({ status }) {
  if (!status) return <span className="text-xs text-slate-400">Belum direkonsiliasi</span>;
  const match = status === 'MATCH';
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        match ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
      }`}
    >
      {match ? 'MATCH' : 'SELISIH'}
    </span>
  );
}

export function Alert({ type = 'error', children, onClose }) {
  if (!children) return null;
  const styles = {
    error: 'border-red-200 bg-red-50 text-red-700',
    success: 'border-green-200 bg-green-50 text-green-700',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
  };
  return (
    <div className={`mb-4 flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${styles[type]}`}>
      <span>{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="font-bold opacity-60 hover:opacity-100" aria-label="Tutup">
          ×
        </button>
      )}
    </div>
  );
}

export function Spinner({ label = 'Memuat...' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      {label}
    </div>
  );
}

export function EmptyState({ children }) {
  return <p className="py-8 text-center text-sm text-slate-400">{children}</p>;
}

export function FieldError({ message }) {
  if (!message) return null;
  return <p className="mt-1 text-xs text-red-600">{message}</p>;
}

/**
 * Pilihan kategori berbentuk tombol yang bisa digeser, supaya daftar menu
 * tidak tampil sekaligus dan halaman tidak terlalu panjang.
 * badge: angka kecil per kategori, misalnya jumlah menu yang sudah diisi.
 */
export function CategoryTabs({ categories, value, onChange, badge = {} }) {
  return (
    <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist">
      {categories.map((c) => {
        const active = c === value;
        return (
          <button
            key={c}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(c)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${
              active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {c}
            {badge[c] > 0 && (
              <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-white/25' : 'bg-brand-50 text-brand-700'}`}>{badge[c]}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Status shift: OPEN / CLOSED / VERIFIED */
export function ShiftStatusBadge({ status }) {
  const map = {
    OPEN: ['Berjalan', 'bg-blue-100 text-blue-700'],
    CLOSED: ['Menunggu verifikasi', 'bg-amber-100 text-amber-800'],
    VERIFIED: ['Terverifikasi', 'bg-green-100 text-green-700'],
  };
  const [label, cls] = map[status] || [status, 'bg-slate-100 text-slate-600'];
  return <span className={`inline-flex w-fit whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

/** Pil hasil: sesuai (hijau), kurang (merah), lebih (kuning). */
export function DiffPill({ status, difference, children }) {
  let cls = 'bg-green-100 text-green-700';
  let label = 'Sesuai';
  if (status === 'DISCREPANCY') {
    const less = difference < 0;
    cls = less ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800';
    label = less ? 'Kurang' : 'Lebih';
  }
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{children ?? label}</span>;
}
