import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { aiApi, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Card, EmptyState, PageHeader, Spinner } from '../components/ui.jsx';
import MenuForecast from '../components/MenuForecast.jsx';
import { STREAMLIT_URL, formatDate, formatDateTime, formatQty, formatShortDate } from '../utils/format.js';

const DAY_COLORS = ['#ea580c', '#64748b', '#0ea5e9'];
const TOP_N = 8;

const METHOD_LABEL = {
  'ai-service': 'Model AI',
  'moving-average-baseline': 'Baseline Moving Average 7 hari',
  none: 'Belum ada data',
};

const STOCK_SOURCE_LABEL = {
  'open-shift': 'stok awal shift yang sedang berjalan',
  'last-closed-shift': 'stok fisik shift terakhir',
};

export default function PrediksiPage() {
  const [tab, setTab] = useState('bahan');
  return (
    <div>
      <PageHeader
        title="Prediksi Kebutuhan Stok"
        subtitle="Perkiraan bahan yang perlu disiapkan beberapa hari ke depan, dari riwayat 30 hari terakhir."
        action={
          <a href={STREAMLIT_URL} target="_blank" rel="noreferrer" className="btn-secondary">
            Analisis data lengkap ↗︎
          </a>
        }
      />
      <div className="mb-5 inline-flex rounded-lg border border-slate-200 bg-white p-1" role="tablist">
        {[
          ['bahan', 'Per bahan (AI)'],
          ['menu', 'Per menu'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-md px-4 py-1.5 text-sm font-medium ${tab === key ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'bahan' ? <IngredientForecast /> : <MenuForecast />}
    </div>
  );
}

function IngredientForecast() {
  const { user } = useAuth();
  const [days, setDays] = useState(3);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    aiApi
      .ingredientForecast(days)
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(load, [load]);
  useEffect(() => {
    aiApi.status().then(setStatus).catch(() => setStatus(null));
  }, []);

  const dates = data?.items?.[0]?.predictions.map((p) => p.date) ?? [];
  const items = useMemo(() => [...(data?.items ?? [])].sort((a, b) => b.totalNeed - a.totalNeed), [data]);
  const chartData = useMemo(
    () =>
      items.slice(0, TOP_N).map((i) => {
        const row = { name: i.name, unit: i.unit };
        for (const p of i.predictions) row[p.date] = p.quantity;
        return row;
      }),
    [items],
  );
  const toBuyCount = items.filter((i) => i.toBuy > 0).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ModelBadge status={status} method={data?.method} />
        <div className="flex items-end gap-2">
          <div>
            <label htmlFor="days" className="label">Rentang</label>
            <select id="days" className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={1}>1 hari</option>
              <option value={2}>2 hari</option>
              <option value={3}>3 hari</option>
            </select>
          </div>
          <button type="button" className="btn-secondary" onClick={load} disabled={loading}>
            Muat ulang
          </button>
        </div>
      </div>

      <Alert onClose={() => setError('')}>{error}</Alert>
      {data?.notes?.map((n) => (
        <Alert key={n} type="warning">{n}</Alert>
      ))}

      {user.role === 'kepala_toko' && <InsightCard days={days} />}

      {loading ? (
        <Spinner label="Menghitung prediksi..." />
      ) : !data || data.method === 'none' ? (
        <EmptyState>Belum ada data prediksi.</EmptyState>
      ) : (
        <>
          <Card title={`${TOP_N} bahan dengan kebutuhan terbesar`}>
            <div className="h-72 w-full">
              <ResponsiveContainer>
                <BarChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(v, _n, entry) => `${formatQty(v)} ${entry.payload.unit}`}
                    labelStyle={{ fontWeight: 600 }}
                  />
                  <Legend formatter={(value) => formatShortDate(value)} wrapperStyle={{ fontSize: 12 }} />
                  {dates.map((d, i) => (
                    <Bar key={d} dataKey={d} name={d} fill={DAY_COLORS[i % DAY_COLORS.length]} radius={[3, 3, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card
            title="Kebutuhan & yang perlu dibeli"
            action={toBuyCount > 0 && <span className="text-xs font-semibold text-red-700">{toBuyCount} bahan perlu dibeli</span>}
          >
            <p className="-mt-2 mb-3 text-xs text-slate-500">
              {data.stockSource
                ? `Stok sekarang = ${STOCK_SOURCE_LABEL[data.stockSource]}. `
                : 'Stok sekarang belum diketahui. '}
              Jumlah beli dibulatkan ke atas sesuai kemasan.
            </p>
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Bahan</th>
                    <th className="text-right">Stok sekarang</th>
                    {dates.map((d) => (
                      <th key={d} className="whitespace-nowrap text-right">{formatDate(d, { weekday: 'short', day: 'numeric' })}</th>
                    ))}
                    <th className="text-right">Total</th>
                    <th className="whitespace-nowrap text-right">Perlu beli</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.ingredientId} className={i.toBuy > 0 ? 'bg-red-50/40' : ''}>
                      <td>
                        {i.name} <span className="text-xs text-slate-400">· {i.unit}</span>
                        {i.method === 'moving-average-baseline' && data.method === 'ai-service' && (
                          <span className="ml-1 text-[10px] text-slate-400" title="Bahan ini memakai baseline">(baseline)</span>
                        )}
                      </td>
                      <td className="text-right">{formatQty(i.currentStock)}</td>
                      {i.predictions.map((p) => (
                        <td key={p.date} className="text-right">{formatQty(p.quantity)}</td>
                      ))}
                      <td className="text-right font-medium">{formatQty(i.totalNeed)}</td>
                      <td className="whitespace-nowrap text-right">
                        {i.toBuy == null ? (
                          <span className="text-slate-400">-</span>
                        ) : i.toBuy > 0 ? (
                          <span className="font-semibold text-red-700">{formatQty(i.toBuy)} {i.unit}</span>
                        ) : (
                          <span className="text-green-700">Cukup</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Metode: <span className="font-medium text-slate-700">{METHOD_LABEL[data.method] || data.method}</span>
              {data.model && ` (${data.model})`} · {data.historyDays} hari data, terakhir {formatDate(data.lastDataDate)}
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

function ModelBadge({ status, method }) {
  if (!status) return <span />;
  const on = status.online && method === 'ai-service';
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${on ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-600'}`}>
      <span className={`h-2 w-2 rounded-full ${on ? 'bg-green-600' : 'bg-slate-400'}`} />
      {on
        ? `Model AI: ${status.model}${status.metrics ? ` · rata-rata meleset ±${formatQty(status.metrics.mae)} unit` : ''}`
        : status.configured
          ? 'Model AI sedang tidak aktif, memakai perhitungan cadangan'
          : 'Model AI belum dihubungkan, memakai perhitungan cadangan'}
    </span>
  );
}

function InsightCard({ days }) {
  const [history, setHistory] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    aiApi.insights(5).then(setHistory).catch(() => setHistory([]));
  }, []);

  const latest = history[0];

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await aiApi.createInsight({ days, note: note.trim() || undefined });
      setHistory((h) => [res.data.insight, ...h].slice(0, 5));
      setNote('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Saran untuk Kepala Toko"
      action={latest && <InsightSource insight={latest} />}
    >
      <Alert onClose={() => setError('')}>{error}</Alert>
      {busy ? (
        <Spinner label="AI sedang menyusun saran..." />
      ) : latest ? (
        <div>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800"><InsightText text={latest.insight} /></p>
          <p className="mt-2 text-xs text-slate-500">
            Dibuat {formatDateTime(latest.createdAt)} untuk {latest.horizonDays} hari
            {latest.storeNote && ` · catatan: "${latest.storeNote}"`}
          </p>
          {latest.status !== 'success' && latest.warning && <p className="mt-1 text-xs text-amber-700">{latest.warning}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-500">Belum ada saran. Tekan tombol di bawah untuk membuat saran dari angka prediksi.</p>
      )}

      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="store-note" className="label">Catatan toko <span className="font-normal text-slate-400">(opsional)</span></label>
          <input
            id="store-note"
            className="input"
            maxLength={300}
            placeholder="Mis. besok ada pesanan katering 30 paket"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <button type="button" className="btn-primary" onClick={generate} disabled={busy}>
          {latest ? 'Buat ulang saran' : 'Buat saran'}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Jika AI sedang tidak tersedia, saran dibuat otomatis dari angka prediksi dan diberi tanda.
      </p>

      {history.length > 1 && (
        <div className="mt-3">
          <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? 'Sembunyikan riwayat' : `Lihat ${history.length - 1} saran sebelumnya`}
          </button>
          {showHistory && (
            <ul className="mt-2 space-y-3">
              {history.slice(1).map((h) => (
                <li key={h.id} className="rounded-md bg-slate-50 p-3">
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{formatDateTime(h.createdAt)}{h.createdByName && ` · ${h.createdByName}`}</span>
                    <InsightSource insight={h} />
                  </div>
                  <p className="whitespace-pre-line text-sm text-slate-700"><InsightText text={h.insight} /></p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

function InsightSource({ insight }) {
  const ai = insight.status === 'success';
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${ai ? 'bg-purple-100 text-purple-700' : 'bg-slate-200 text-slate-600'}`}>
      {ai ? 'dibuat AI (Gemini)' : 'ringkasan otomatis'}
    </span>
  );
}

/** Teks saran Gemini: **tebal** ditampilkan tebal (tanpa merender HTML apa pun dari AI). */
function InsightText({ text }) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}
