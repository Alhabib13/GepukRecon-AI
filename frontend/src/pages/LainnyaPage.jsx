import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { STREAMLIT_URL } from '../utils/format.js';

const ROLE_LABEL = { kepala_toko: 'Kepala Toko', crew: 'Crew Toko' };

/** Fitur yang jarang dipakai dikumpulkan di sini agar menu utama tetap 4. */
const GROUPS = [
  {
    title: 'Shift',
    items: [{ to: '/shift/riwayat', label: 'Riwayat shift', hint: 'Semua shift, selisih, dan verifikasi' }],
  },
  {
    title: 'Data harian',
    items: [
      { to: '/input', label: 'Input harian', hint: 'Catat stok keluar & omset per hari (cara lama)' },
      { to: '/rekonsiliasi', label: 'Rekonsiliasi harian', hint: 'Bandingkan omset harian dengan penjualan' },
      { to: '/dashboard', label: 'Dashboard lengkap', hint: 'Grafik omset & rekonsiliasi 14 hari', role: 'kepala_toko' },
      { to: '/menu', label: 'Master menu', hint: 'Tambah atau ubah menu dan harga', role: 'kepala_toko' },
    ],
  },
  {
    title: 'Bantuan',
    items: [
      { to: '/cara-pakai', label: 'Cara pakai', hint: 'Langkah singkat & pertanyaan umum' },
      { href: STREAMLIT_URL, label: 'Analisis data', hint: 'Dashboard analisis tim data (tab baru)', role: 'kepala_toko' },
    ],
  },
];

function Chevron() {
  return (
    <svg className="h-5 w-5 shrink-0 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export default function LainnyaPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-700">
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-slate-900">{user.name}</p>
          <p className="text-sm text-slate-500">{ROLE_LABEL[user.role]}</p>
        </div>
      </div>

      {GROUPS.map((g) => {
        const items = g.items.filter((i) => !i.role || i.role === user.role);
        if (!items.length) return null;
        return (
          <section key={g.title}>
            <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {items.map((i) => {
                const body = (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{i.label}</span>
                      <span className="block text-sm text-slate-500">{i.hint}</span>
                    </span>
                    <Chevron />
                  </>
                );
                const cls = 'flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-slate-50';
                return (
                  <li key={i.label}>
                    {i.href ? (
                      <a href={i.href} target="_blank" rel="noreferrer" className={cls}>{body}</a>
                    ) : (
                      <Link to={i.to} className={cls}>{body}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <button
        type="button"
        className="btn-secondary h-12 w-full text-red-600"
        onClick={() => {
          logout();
          navigate('/login', { replace: true });
        }}
      >
        Keluar
      </button>
    </div>
  );
}
