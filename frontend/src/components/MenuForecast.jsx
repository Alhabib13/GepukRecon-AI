import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { forecastApi, getErrorMessage } from '../services/api.js';
import { Alert, CategoryTabs, Card, EmptyState, Spinner } from './ui.jsx';
import { formatDate, formatNumber, formatShortDate, groupByCategory } from '../utils/format.js';

const DAY_COLORS = ['#ea580c', '#64748b', '#0ea5e9', '#16a34a', '#a855f7', '#eab308', '#ef4444'];

const TOP_N = 10;

const METHOD_LABEL = {
  'moving-average-baseline': 'Baseline Moving Average 7 hari',
};

/** Prediksi porsi per menu (baseline Moving Average). Ditampilkan sebagai tab di halaman Prediksi. */
export default function MenuForecast() {
  const [days, setDays] = useState(3);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    forecastApi
      .predict(days)
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [days]);

  useEffect(load, [load]);

  // 1 baris per menu, 1 kolom per tanggal
  const rows = useMemo(() => {
    if (!data?.predictions?.length) return [];
    return data.predictions[0].items.map((item) => {
      const row = { menuId: item.menuId, menu: item.menuName, category: item.category, total: 0 };
      for (const p of data.predictions) {
        const qty = p.items.find((i) => i.menuId === item.menuId)?.quantity ?? 0;
        row[p.date] = qty;
        row.total += qty;
      }
      return row;
    });
  }, [data]);

  // Grafik hanya menampilkan menu paling laris agar tetap terbaca
  const chartData = useMemo(() => [...rows].sort((a, b) => b.total - a.total).slice(0, TOP_N), [rows]);
  // Tabel ditampilkan per kategori supaya tidak terlalu panjang
  const groups = useMemo(() => groupByCategory(rows), [rows]);
  const activeGroup = groups.find((g) => g.category === category) ?? groups[0];

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <p className="text-sm text-slate-500">Estimasi porsi yang perlu disiapkan per menu.</p>
        <div className="flex items-end gap-2">
          <div>
            <label htmlFor="menu-days" className="label">Rentang</label>
            <select id="menu-days" className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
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
      {data?.note && <Alert type="warning">{data.note}</Alert>}

      {loading ? (
        <Spinner label="Menghitung prediksi..." />
      ) : !data?.predictions?.length ? (
        <EmptyState>Belum ada data prediksi.</EmptyState>
      ) : (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">
            Metode: <span className="font-medium text-slate-700">{METHOD_LABEL[data.method] || data.method}</span> ·
            berdasarkan {data.historyDays} hari data terakhir
          </p>

          <Card title={`Grafik ${TOP_N} Menu Teratas`}>
            <div className="h-72 w-full">
              <ResponsiveContainer>
                <BarChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="menu" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => `${formatNumber(v)} porsi`} labelStyle={{ fontWeight: 600 }} />
                  <Legend formatter={(value) => formatShortDate(value)} wrapperStyle={{ fontSize: 12 }} />
                  {data.predictions.map((p, i) => (
                    <Bar key={p.date} dataKey={p.date} name={p.date} fill={DAY_COLORS[i % DAY_COLORS.length]} radius={[3, 3, 0, 0]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card title="Tabel Rekomendasi">
            <CategoryTabs categories={groups.map((g) => g.category)} value={activeGroup?.category} onChange={setCategory} />
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Menu</th>
                    {data.predictions.map((p) => (
                      <th key={p.date} className="whitespace-nowrap text-right">{formatDate(p.date)}</th>
                    ))}
                    <th className="text-right">Total</th>
                  </tr>
                </thead>
                {activeGroup && [activeGroup].map((group) => (
                  <tbody key={group.category}>
                    {group.items.map((row) => (
                      <tr key={row.menuId}>
                        <td>{row.menu}</td>
                        {data.predictions.map((p) => (
                          <td key={p.date} className="text-right">{formatNumber(row[p.date])}</td>
                        ))}
                        <td className="text-right font-semibold">{formatNumber(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
