import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { aiApi, getErrorMessage } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, BackButton, Card, EmptyState, PageHeader, Pagination, Spinner, usePaged } from '../components/ui.jsx';
import MenuForecast from '../components/MenuForecast.jsx';
import { formatDate, formatDateTime, formatQty, formatShortDate } from '../utils/format.js';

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

const RANGE = [
  [1, 'Untuk besok'],
  [3, '3 hari'],
];

export default function PrediksiPage() {
  const [view, setView] = useState('belanja');
  if (view === 'menu') {
    return (
      <div>
        <BackButton label="Kembali ke daftar belanja" onClick={() => setView('belanja')} />
        <PageHeader title="Prediksi per menu" subtitle="Perkiraan porsi tiap menu dari riwayat penjualan." />
        <MenuForecast />
      </div>
    );
  }
  return <ShoppingList onShowMenu={() => setView('menu')} />;
}

function ShoppingList({ onShowMenu }) {
  const { user } = useAuth();
  const [days, setDays] = useState(1);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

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

  const items = useMemo(() => [...(data?.items ?? [])].sort((a, b) => (b.toBuy ?? 0) - (a.toBuy ?? 0) || b.totalNeed - a.totalNeed), [data]);
  const toBuy = items.filter((i) => i.toBuy > 0);
  const enough = items.filter((i) => i.toBuy != null && i.toBuy <= 0);
  const stockKnown = Boolean(data?.stockSource);
  const rangeLabel = days === 1 ? 'besok' : `${days} hari ke depan`;
  const firstDate = items[0]?.predictions?.[0]?.date;

  const shareText = () =>
    [
      `Belanja ${rangeLabel}${firstDate ? ` (mulai ${formatDate(firstDate, { weekday: 'long', day: 'numeric', month: 'short' })})` : ''}:`,
      ...toBuy.map((i) => `- ${i.name}: ${formatQty(i.toBuy)} ${i.unit}`),
      '',
      'Dari GepukRecon',
    ].join('\n');

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Belanja {rangeLabel}</h1>
          <p className="text-sm text-slate-500">
            {loading ? 'Menghitung…' : stockKnown ? `${toBuy.length} bahan perlu dibeli · ${enough.length} cukup` : 'Stok sekarang belum diketahui'}
          </p>
        </div>
        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Rentang">
          {RANGE.map(([d, label]) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={days === d}
              onClick={() => setDays(d)}
              className={`h-10 rounded-lg px-4 text-sm font-semibold ${days === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <Alert onClose={() => setError('')}>{error}</Alert>
      {loading ? (
        <Spinner label="Menghitung prediksi..." />
      ) : !data || data.method === 'none' ? (
        <EmptyState>Belum ada data prediksi.</EmptyState>
      ) : (
        <>
          {!stockKnown ? (
            <Alert type="warning">Tutup shift dulu supaya stok sekarang diketahui. Sementara ini yang tampil hanya perkiraan kebutuhan.</Alert>
          ) : toBuy.length === 0 ? (
            <div className="rounded-2xl border border-green-200 bg-green-50 p-5 text-center font-semibold text-green-800">Stok cukup untuk {rangeLabel}. Tidak ada yang perlu dibeli.</div>
          ) : (
            <ul className="space-y-2">
              {toBuy.map((i) => (
                <li key={i.ingredientId} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-bold text-slate-900">{i.name}</p>
                    <p className="text-sm text-slate-500">
                      Butuh {formatQty(i.totalNeed)} · sisa {formatQty(i.currentStock)} {i.unit}
                      {i.purchaseLot > 1 && ` · kemasan ${formatQty(i.purchaseLot)}`}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-extrabold leading-none text-red-700">{formatQty(i.toBuy)}</p>
                    <p className="text-xs text-slate-500">{i.unit}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {stockKnown && toBuy.length > 0 && (
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText())}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-green-600 text-base font-bold text-white hover:bg-green-700"
            >
              Kirim daftar ke WhatsApp
            </a>
          )}

          {user.role === 'kepala_toko' && <InsightCard days={days} />}

          {data.notes?.map((n) => (
            <Alert key={n} type="warning">{n}</Alert>
          ))}

          <button
            type="button"
            className="flex h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700"
            aria-expanded={showAll}
            onClick={() => setShowAll((v) => !v)}
          >
            <span>{showAll ? 'Sembunyikan' : 'Lihat semua bahan'} ({items.length})</span>
            <span aria-hidden="true">{showAll ? '▴' : '▾'}</span>
          </button>
          {showAll && <AllIngredients data={data} items={items} status={status} />}

          <button type="button" className="w-full text-center text-sm font-semibold text-brand-700" onClick={onShowMenu}>
            Lihat prediksi per menu
          </button>
        </>
      )}
    </div>
  );
}

function AllIngredients({ data, items, status }) {
  const dates = items[0]?.predictions.map((p) => p.date) ?? [];
  const chartData = [...items]
    .sort((a, b) => b.totalNeed - a.totalNeed)
    .slice(0, TOP_N)
    .map((i) => {
      const row = { name: i.name, unit: i.unit };
      for (const p of i.predictions) row[p.date] = p.quantity;
      return row;
    });
  return (
    <div className="space-y-4">
      <ModelBadge status={status} method={data.method} />
      <Card title={`${TOP_N} bahan dengan kebutuhan terbesar`}>
        <div className="h-64 w-full">
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v, _n, entry) => `${formatQty(v)} ${entry.payload.unit}`} labelStyle={{ fontWeight: 600 }} />
              {dates.length > 1 && <Legend formatter={(value) => formatShortDate(value)} wrapperStyle={{ fontSize: 12 }} />}
              {dates.map((d, i) => (
                <Bar key={d} dataKey={d} name={d} fill={DAY_COLORS[i % DAY_COLORS.length]} radius={[3, 3, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card title="Semua bahan">
        <p className="-mt-2 mb-3 text-xs text-slate-500">
          {data.stockSource ? `Stok sekarang = ${STOCK_SOURCE_LABEL[data.stockSource]}. ` : 'Stok sekarang belum diketahui. '}
          Jumlah beli dibulatkan ke atas sesuai kemasan.
        </p>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Bahan</th>
                <th className="text-right">Sisa</th>
                {dates.map((d) => (
                  <th key={d} className="whitespace-nowrap text-right">{formatDate(d, { weekday: 'short', day: 'numeric' })}</th>
                ))}
                <th className="whitespace-nowrap text-right">Perlu beli</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.ingredientId}>
                  <td>{i.name} <span className="text-xs text-slate-400">· {i.unit}</span></td>
                  <td className="text-right">{formatQty(i.currentStock)}</td>
                  {i.predictions.map((p) => (
                    <td key={p.date} className="text-right">{formatQty(p.quantity)}</td>
                  ))}
                  <td className="whitespace-nowrap text-right">
                    {i.toBuy == null ? <span className="text-slate-400">-</span> : i.toBuy > 0 ? <span className="font-semibold text-red-700">{formatQty(i.toBuy)}</span> : <span className="text-green-700">Cukup</span>}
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
  const [expanded, setExpanded] = useState(false);
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    aiApi.insights(5).then(setHistory).catch(() => setHistory([]));
  }, []);

  const latest = history[0];
  const older = useMemo(() => history.slice(1), [history]);
  const olderPaged = usePaged(older, 3);

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await aiApi.createInsight({ days, note: note.trim() || undefined });
      setHistory((h) => [res.data.insight, ...h].slice(0, 5));
      setNote('');
      setComposing(false);
      setExpanded(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Saran AI" action={latest && <InsightSource insight={latest} />}>
      <Alert onClose={() => setError('')}>{error}</Alert>
      {busy ? (
        <Spinner label="AI sedang menyusun saran..." />
      ) : latest ? (
        <div>
          <p className={`whitespace-pre-line text-sm leading-relaxed text-slate-800 ${expanded ? '' : 'line-clamp-3'}`}><InsightText text={latest.insight} /></p>
          <div className="mt-1 flex items-center gap-4 text-sm font-semibold">
            <button type="button" className="text-brand-700" onClick={() => setExpanded((v) => !v)}>
              {expanded ? 'Ringkas' : 'Baca selengkapnya'}
            </button>
            {!composing && !busy && (
              <button type="button" className="text-slate-600" onClick={() => setComposing(true)}>Buat saran baru</button>
            )}
          </div>
          {expanded && <p className="mt-2 text-xs text-slate-500">
            Dibuat {formatDateTime(latest.createdAt)} untuk {latest.horizonDays} hari
            {latest.storeNote && ` · catatan: "${latest.storeNote}"`}
          </p>}
          {latest.status !== 'success' && latest.warning && <p className="mt-1 text-xs text-amber-700">{latest.warning}</p>}
        </div>
      ) : (
        <p className="text-sm text-slate-500">Belum ada saran. Tekan tombol di bawah untuk membuat saran dari angka prediksi.</p>
      )}

      {!latest && !composing && !busy && (
        <button type="button" className="btn-secondary mt-3 h-11 w-full sm:w-auto" onClick={() => setComposing(true)}>
          {latest ? 'Buat saran baru' : 'Buat saran'}
        </button>
      )}
      {composing && (
      <>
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
          Buat saran
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Jika AI sedang tidak tersedia, saran dibuat otomatis dari angka prediksi dan diberi tanda.
      </p>
      </>
      )}

      {expanded && history.length > 1 && (
        <div className="mt-3">
          <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? 'Sembunyikan riwayat' : `Lihat ${history.length - 1} saran sebelumnya`}
          </button>
          {showHistory && (
            <ul className="mt-2 space-y-3">
              {olderPaged.pageItems.map((h) => (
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
          {showHistory && <Pagination {...olderPaged} unit="saran" />}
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
