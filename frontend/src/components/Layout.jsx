import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

/** Empat menu utama. Fitur lain ada di halaman "Lainnya". */
const NAV_ITEMS = [
  { to: '/beranda', label: 'Beranda', icon: 'home' },
  { to: '/shift', label: 'Shift', icon: 'clock' },
  { to: '/prediksi', label: 'Prediksi', icon: 'chart' },
  { to: '/lainnya', label: 'Lainnya', icon: 'more' },
];

const ROLE_LABEL = { kepala_toko: 'Kepala Toko', crew: 'Crew Toko' };

export function NavIcon({ name, className = 'h-6 w-6' }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'home') return <svg {...common}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>;
  if (name === 'clock') return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
  if (name === 'chart') return <svg {...common}><path d="M5 20V11M12 20V5M19 20v-6" /></svg>;
  return <svg {...common}><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  // Mode fokus: dipakai form Tutup Shift agar layar hanya berisi langkah yang sedang dikerjakan
  const [focus, setFocus] = useState(false);
  const { pathname } = useLocation();

  // Pindah halaman selalu mulai dari atas, bukan dari posisi scroll halaman sebelumnya
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen">
      {!focus && (
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
            <div className="flex items-center gap-2">
              <img src="/logo.svg" alt="" className="h-7 w-7" />
              <p className="text-base font-bold text-slate-900">GepukRecon</p>
            </div>
            <nav aria-label="Menu utama" className="hidden flex-1 gap-1 md:flex">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex h-10 items-center rounded-lg px-3.5 text-sm font-semibold ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-3">
              <span className="text-sm text-slate-600">
                {user.name}
                {user.name !== ROLE_LABEL[user.role] && <span className="hidden text-slate-400 sm:inline"> · {ROLE_LABEL[user.role]}</span>}
              </span>
              <button type="button" onClick={handleLogout} className="btn-secondary hidden py-1.5 md:inline-flex">
                Keluar
              </button>
            </div>
          </div>
        </header>
      )}

      <main className={`mx-auto max-w-6xl ${focus ? '' : 'px-4 pb-24 pt-5 md:pb-10'}`}>
        <Outlet context={{ setFocus }} />
      </main>

      {!focus && (
        <nav
          aria-label="Menu utama"
          className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  isActive ? 'text-brand-700' : 'text-slate-500'
                }`
              }
            >
              <NavIcon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
