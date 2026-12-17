/** Komponen UI dasar yang dipakai di semua halaman. */

export function Card({ title, action, children, className = '' }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:p-5 ${className}`}>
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

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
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
