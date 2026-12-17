import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { STREAMLIT_URL } from '../utils/format.js';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', roles: ['kepala_toko'] },
  { to: '/shift', label: 'Shift', end: true },
  { to: '/shift/riwayat', label: 'Riwayat Shift' },
  { to: '/input', label: 'Input Harian' },
  { to: '/rekonsiliasi', label: 'Rekonsiliasi Harian' },
  { to: '/prediksi', label: 'Prediksi Stok' },
  { to: '/menu', label: 'Master Menu', roles: ['kepala_toko'] },
  { to: '/cara-pakai', label: 'Cara Pakai' },
  { href: STREAMLIT_URL, label: 'Analisis Data ↗︎', roles: ['kepala_toko'] },
];

const ROLE_LABEL = { kepala_toko: 'Kepala Toko', crew: 'Crew Toko' };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const items = NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const linkClass = ({ isActive }) =>
    `block rounded-md px-3 py-2 text-sm font-medium ${
      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="" className="h-7 w-7" />
            <div className="leading-tight">
              <p className="text-sm font-bold text-slate-900">GepukRecon</p>
              <p className="text-[11px] text-slate-500">Ayam Gepuk Bandar</p>
            </div>
          </div>

          <div className="hidden items-center gap-3 md:flex">
            <span className="text-sm text-slate-600">
              {user.name} · <span className="text-slate-400">{ROLE_LABEL[user.role]}</span>
            </span>
            <button type="button" onClick={handleLogout} className="btn-secondary py-1.5">
              Keluar
            </button>
          </div>

          <button
            type="button"
            className="btn-secondary px-3 py-1.5 md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Buka menu"
          >
            ☰
          </button>
        </div>

        {/* Navigasi mobile */}
        {open && (
          <nav className="border-t border-slate-200 px-4 py-2 md:hidden">
            {items.map((item) => (
              <NavItem key={item.to || item.href} item={item} className={linkClass} onClick={() => setOpen(false)} />
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
              <span className="text-sm text-slate-600">{user.name}</span>
              <button type="button" onClick={handleLogout} className="text-sm font-medium text-red-600">
                Keluar
              </button>
            </div>
          </nav>
        )}
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6">
        <aside className="hidden w-48 shrink-0 md:block">
          <nav className="sticky top-20 space-y-1">
            {items.map((item) => (
              <NavItem key={item.to || item.href} item={item} className={linkClass} />
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function NavItem({ item, className, onClick }) {
  if (item.href) {
    return (
      <a href={item.href} target="_blank" rel="noreferrer" className={className({ isActive: false })} onClick={onClick}>
        {item.label}
      </a>
    );
  }
  return (
    <NavLink to={item.to} end={item.end} className={className} onClick={onClick}>
      {item.label}
    </NavLink>
  );
}
