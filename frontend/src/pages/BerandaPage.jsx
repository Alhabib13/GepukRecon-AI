import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { aiApi, dashboardApi, getErrorMessage, shiftApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, ShiftStatusBadge, Spinner } from '../components/ui.jsx';
import {
  SHIFTS, formatDate, formatQty, formatRupiahShort, formatShortDate, formatTime, todayISO,
} from '../utils/format.js';

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 19) return 'Selamat sore';
  return 'Selamat malam';
}

/** Progres isian Tutup Shift yang tersimpan di perangkat ini. */
function draftProgress(shift) {
  try {
    const d = JSON.parse(localStorage.getItem(`gepukrecon_shift_draft_${shift.id}`)) || {};
    const filled = shift.stocks.filter((s) => (d.stocks?.[s.ingredientId]?.physicalStock ?? '') !== '').length;
    const sold = Object.values(d.sales || {}).filter((v) => Number(v) > 0).length;
    const cash = Object.values(d.cash || {}).some((v) => v !== '' && v != null);
    return { filled, total: shift.stocks.length, sold, cash, started: filled > 0 || sold > 0 };
  } catch {
    return { filled: 0, total: shift.stocks.length, sold: 0, cash: false, started: false };
  }
}

const hasIssue = (s) => Number(s.stockDiscrepancies) > 0 || s.cashStatus === 'DISCREPANCY';

export default function BerandaPage() {
  const { user } = useAuth();
  const [current, setCurrent] = useState(undefined);
  const [today, setToday] = useState([]);
  const [pending, setPending] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([shiftApi.current(), shiftApi.list({ from: todayISO(), to: todayISO() }), shiftApi.list({ status: 'CLOSED', limit: 50 })])
      .then(([cur, t, p]) => {
        setCurrent(cur);
        setToday(t);
        setPending(p);
      })
      .catch((err) => {
        setError(getErrorMessage(err));
        setCurrent(null);
      });
  }, []);

  if (current === undefined) return <Spinner />;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">
          {formatDate(todayISO(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {current && ` · Shift ${current.code} sedang berjalan`}
        </p>
        <h1 className="mt-0.5 text-2xl font-extrabold text-slate-900 md:text-3xl">{greeting()}, {user.name}</h1>
      </div>
      <Alert onClose={() => setError('')}>{error}</Alert>
      {user.role === 'kepala_toko' ? (
        <KepalaHome current={current} pending={pending} />
      ) : (
        <CrewHome current={current} today={today} pending={pending.filter((s) => s.closedBy !== user.id)} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Crew

function CrewHome({ current, today, pending }) {
  const byCode = Object.fromEntries(today.map((s) => [s.code, s]));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ShiftHero current={current} />

      <div className="space-y-4">
        {pending.length > 0 && (
          <section className="rounded-2xl border border-amber-200 bg-white p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Perlu kamu lakukan
            </p>
            <ul className="mt-2 space-y-3">
              {pending.slice(0, 3).map((s) => (
                <li key={s.id}>
                  <p className="font-bold text-slate-900">Verifikasi serah terima Shift {s.code}</p>
                  <p className="text-sm text-slate-600">
                    {formatShortDate(s.date)} · ditutup {s.closedByName ?? '-'} ·{' '}
                    {Number(s.stockDiscrepancies) > 0 ? `${s.stockDiscrepancies} bahan selisih` : 'stok sesuai'} ·{' '}
                    {s.cashStatus === 'DISCREPANCY' ? 'uang tidak sesuai' : 'uang sesuai'}
                  </p>
                  <Link to={`/shift/${s.id}`} className="btn-secondary mt-2 h-11 w-full">Cek &amp; verifikasi</Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="mb-3 text-sm font-semibold text-slate-700">Shift hari ini</p>
          <ul className="space-y-2.5">
            {SHIFTS.map((def) => {
              const s = byCode[def.code];
              const running = s?.status === 'OPEN';
              return (
                <li key={def.code} className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg font-bold ${running ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{def.code}</span>
                  <span className={`flex-1 text-sm ${s ? 'text-slate-800' : 'text-slate-500'}`}>
                    {def.time}{s?.closedByName ? ` · ${s.closedByName}` : ''}
                  </span>
                  {s ? <ShiftStatusBadge status={s.status} /> : <span className="text-xs text-slate-500">belum</span>}
                </li>
              );
            })}
          </ul>
        </section>
        <Link to="/cara-pakai" className="block text-center text-sm font-medium text-brand-700">Lihat cara pakai</Link>
      </div>
    </div>
  );
}

function ShiftHero({ current }) {
  if (!current) {
    return (
      <section className="flex flex-col gap-4 rounded-2xl bg-slate-900 p-5 text-white">
        <p className="font-semibold text-slate-300">Belum ada shift berjalan</p>
        <p className="text-3xl font-extrabold leading-tight">Mulai shift<br />sekarang</p>
        <p className="text-sm text-slate-300">Stok awal terisi otomatis dari shift sebelumnya.</p>
        <Link to="/shift" className="flex h-13 min-h-[52px] items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white hover:bg-brand-700">Buka shift</Link>
      </section>
    );
  }
  const p = draftProgress(current);
  const end = { A: '13:59', B: '21:59', C: '05:59' }[current.code];
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-brand-600 p-5 text-white">
      <div className="flex items-center justify-between">
        <p className="font-semibold">Shift {current.code} sedang berjalan</p>
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs">sejak {formatTime(current.openedAt)}</span>
      </div>
      <p className="text-3xl font-extrabold leading-tight">Tutup shift<br />jam {end}</p>
      <div className="grid grid-cols-3 gap-2">
        {[
          ['1 Stok', `${p.filled}/${p.total}`],
          ['2 Terjual', p.sold ? `${p.sold} menu` : 'belum'],
          ['3 Uang', p.cash ? 'terisi' : 'belum'],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl bg-white/15 px-3 py-2">
            <p className="text-[11px] opacity-90">{k}</p>
            <p className="font-bold">{v}</p>
          </div>
        ))}
      </div>
      <Link to="/shift" className="flex min-h-[52px] items-center justify-center rounded-xl bg-white text-base font-bold text-brand-700 hover:bg-brand-50">
        {p.started ? 'Lanjutkan tutup shift' : 'Mulai tutup shift'}
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------- Kepala Toko

function KepalaHome({ current, pending }) {
  const [week, setWeek] = useState([]);
  const [trend, setTrend] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [insight, setInsight] = useState(undefined);

  useEffect(() => {
    shiftApi.list({ from: daysAgo(6), to: todayISO(), limit: 200 }).then(setWeek).catch(() => setWeek([]));
    dashboardApi.summary(7).then((d) => setTrend(d.trend)).catch(() => setTrend([]));
    aiApi.ingredientForecast(3).then(setForecast).catch(() => setForecast(null));
    aiApi.insights(1).then((i) => setInsight(i[0] ?? null)).catch(() => setInsight(null));
  }, []);

  // Omset per hari: total penjualan shift; hari tanpa shift memakai input harian
  const revenue = Array.from({ length: 7 }, (_, i) => {
    const date = daysAgo(6 - i);
    const shifts = week.filter((s) => s.date === date && s.salesTotal != null);
    const t = trend.find((r) => r.date === date);
    const value = shifts.length ? shifts.reduce((a, s) => a + Number(s.salesTotal), 0) : t?.revenue ?? t?.expected ?? null;
    return { date, value: value == null ? null : Number(value) };
  });
  const known = revenue.filter((r) => r.value != null);
  const yesterday = revenue[5];
  const avg = known.length ? known.reduce((a, r) => a + r.value, 0) / known.length : null;
  const max = Math.max(1, ...known.map((r) => r.value));
  const lossValue = week.reduce((a, s) => a + Number(s.discrepancyValue || 0), 0);
  const issues = pending.filter(hasIssue);
  const toBuy = forecast?.items?.filter((i) => i.toBuy > 0).sort((a, b) => b.toBuy - a.toBuy) ?? [];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatLink to="/shift/riwayat" tone="amber" label="Perlu dicek" value={`${pending.length} shift`} hint={issues.length ? `${issues.length} ada selisih` : 'menunggu verifikasi'} />
        <StatLink to="/prediksi" tone="red" label="Perlu dibeli" value={!forecast ? '…' : forecast.stockSource ? `${toBuy.length} bahan` : '-'} hint={forecast?.stockSource ? 'untuk 3 hari ke depan' : 'stok belum diketahui'} />
        <StatLink
          to="/dashboard"
          label="Omset kemarin"
          value={formatRupiahShort(yesterday?.value)}
          hint={yesterday?.value != null && avg ? `${yesterday.value >= avg ? 'di atas' : 'di bawah'} rata-rata 7 hari` : 'belum ada data'}
        />
        <StatLink to="/shift/riwayat" label="Nilai selisih 7 hari" value={formatRupiahShort(Math.round(lossValue))} hint="dari stok bahan" valueClass={lossValue < 0 ? 'text-red-700' : ''} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg font-bold text-slate-900">Shift yang perlu dicek</h2>
            <Link to="/shift/riwayat" className="text-sm font-semibold text-brand-700">Riwayat lengkap</Link>
          </div>
          {pending.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Semua shift sudah diverifikasi.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pending.slice(0, 5).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900">Shift {s.code} · {formatDate(s.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                    <p className="text-sm text-slate-500">ditutup {s.closedByName ?? '-'}</p>
                  </div>
                  <div className="text-sm">
                    {Number(s.stockDiscrepancies) > 0 ? (
                      <span className="font-semibold text-red-700">{s.stockDiscrepancies} bahan · {formatRupiahShort(Math.round(Number(s.discrepancyValue)))}</span>
                    ) : (
                      <span className="text-green-700">stok sesuai</span>
                    )}
                    <span className="text-slate-300"> · </span>
                    {s.cashStatus === 'DISCREPANCY' ? <span className="font-semibold text-red-700">uang tidak sesuai</span> : <span className="text-green-700">uang sesuai</span>}
                  </div>
                  <Link to={`/shift/${s.id}`} className="btn-primary h-10 px-4">Cek &amp; verifikasi</Link>
                </li>
              ))}
            </ul>
          )}
          {current && (
            <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
              Shift {current.code} sedang berjalan sejak {formatTime(current.openedAt)} (dibuka {current.openedByName ?? '-'}).
            </p>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-purple-200 bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Saran AI</h2>
              {insight && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${insight.status === 'success' ? 'bg-purple-100 text-purple-700' : 'bg-slate-200 text-slate-600'}`}>
                  {insight.status === 'success' ? 'dibuat AI' : 'ringkasan otomatis'}
                </span>
              )}
            </div>
            {insight === undefined ? (
              <Spinner label="Memuat..." />
            ) : insight ? (
              <>
                <p className="mt-2 line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-slate-700">{insight.insight.replace(/\*\*/g, '')}</p>
                <p className="mt-1 text-xs text-slate-500">dibuat {formatShortDate(insight.createdAt.slice(0, 10))} {formatTime(insight.createdAt)}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Belum ada saran.</p>
            )}
            <Link to="/prediksi" className="mt-2 inline-block text-sm font-semibold text-brand-700">{insight ? 'Buat saran baru' : 'Buat saran'}</Link>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="mb-1 flex items-baseline justify-between">
              <h2 className="text-lg font-bold text-slate-900">Belanja 3 hari</h2>
              <Link to="/prediksi" className="text-sm font-semibold text-brand-700">Semua</Link>
            </div>
            {!forecast ? (
              <p className="py-3 text-sm text-slate-500">Prediksi belum tersedia.</p>
            ) : toBuy.length === 0 ? (
              <p className="py-3 text-sm text-slate-500">{forecast.stockSource ? 'Stok cukup, tidak ada yang perlu dibeli.' : 'Tutup shift dulu agar stok sekarang diketahui.'}</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {toBuy.slice(0, 5).map((i) => (
                  <li key={i.ingredientId} className="flex justify-between py-2 text-sm">
                    <span>{i.name}</span>
                    <b className="text-red-700">{formatQty(i.toBuy)} {i.unit}</b>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-slate-900">Omset 7 hari</h2>
          {avg != null && <span className="text-sm text-slate-500">rata-rata {formatRupiahShort(Math.round(avg))}</span>}
        </div>
        <div className="grid h-40 grid-cols-7 items-end gap-2 sm:gap-3">
          {revenue.map((r, i) => (
            <div key={r.date} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="text-[11px] text-slate-600">{r.value == null ? '-' : formatRupiahShort(r.value).replace('Rp ', '')}</span>
              <div
                className={`w-full max-w-[56px] rounded-t-md ${i === 6 ? 'bg-brand-300' : 'bg-brand-600'}`}
                style={{ height: r.value == null ? 2 : `${Math.max(4, Math.round((r.value / max) * 100))}px` }}
              />
              <span className="text-xs text-slate-500">{formatDate(r.date, { weekday: 'short' })}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">Hari ini masih berjalan. Omset dari shift; hari tanpa shift memakai input harian.</p>
      </section>
    </div>
  );
}

function StatLink({ to, label, value, hint, tone, valueClass = '' }) {
  const border = tone === 'amber' ? 'border-amber-200' : tone === 'red' ? 'border-red-200' : 'border-slate-200';
  const labelCls = tone === 'amber' ? 'text-amber-800' : tone === 'red' ? 'text-red-700' : 'text-slate-600';
  return (
    <Link to={to} className={`flex flex-col gap-0.5 rounded-2xl border bg-white p-4 hover:shadow-sm ${border}`}>
      <span className={`text-sm font-semibold ${labelCls}`}>{label}</span>
      <span className={`text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl ${valueClass}`}>{value}</span>
      <span className="text-xs text-slate-500">{hint}</span>
    </Link>
  );
}
