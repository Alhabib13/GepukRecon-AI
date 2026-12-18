import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dashboardApi, getErrorMessage } from '../services/api.js';
import { Alert, Card, PageHeader, Pagination, Spinner, StatCard, StatusBadge, usePaged } from '../components/ui.jsx';
import { formatDate, formatDifference, formatNumber, formatRupiah, formatShortDate } from '../utils/format.js';

const compactRupiah = (v) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}jt` : `${Math.round(v / 1000)}rb`);

export default function DashboardPage() {
  const [days, setDays] = useState(14);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    dashboardApi
      .summary(days)
      .then(setData)
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [days]);

  if (loading && !data) return <Spinner />;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={data ? `Ringkasan operasional · ${formatDate(data.date)}` : undefined}
        action={
          <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Periode">
            <option value={7}>7 hari terakhir</option>
            <option value={14}>14 hari terakhir</option>
            <option value={30}>30 hari terakhir</option>
          </select>
        }
      />

      <Alert onClose={() => setError('')}>{error}</Alert>

      {data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Porsi keluar hari ini" value={formatNumber(data.today.portions)} />
            <StatCard
              label="Omset hari ini"
              value={formatRupiah(data.today.actualRevenue)}
              hint={`Seharusnya ${formatRupiah(data.today.expectedRevenue)}`}
              tone={data.today.actualRevenue == null ? 'muted' : 'default'}
            />
            <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Status hari ini</p>
              <div className="mt-2"><StatusBadge status={data.today.reconciliationStatus} /></div>
              {data.today.difference != null && (
                <p className="mt-1 text-xs text-slate-500">Selisih {formatDifference(data.today.difference)}</p>
              )}
            </div>
            <StatCard
              label={`Hari selisih (${days} hari)`}
              value={`${data.period.discrepancy} / ${data.period.match + data.period.discrepancy}`}
              hint={`Total selisih ${formatDifference(data.period.totalDifference)}`}
              tone={data.period.discrepancy > 0 ? 'danger' : 'success'}
            />
          </div>

          <Card title="Tren Omset Aktual vs Seharusnya">
            <div className="h-72 w-full">
              <ResponsiveContainer>
                <LineChart data={data.trend} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={compactRupiah} tick={{ fontSize: 11 }} width={45} />
                  <Tooltip formatter={(v) => formatRupiah(v)} labelFormatter={formatDate} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="revenue" name="Omset aktual" stroke="#ea580c" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="expected" name="Omset seharusnya" stroke="#64748b" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card
            title="Hari dengan Selisih"
            action={<Link to="/rekonsiliasi" className="text-sm font-medium text-brand-700 hover:underline">Semua riwayat →</Link>}
          >
            <DiscrepancyList trend={data.trend} />
          </Card>
        </div>
      )}
    </div>
  );
}

function DiscrepancyList({ trend }) {
  const rows = trend.filter((t) => t.status === 'DISCREPANCY').reverse();
  const paged = usePaged(rows, 7);
  if (rows.length === 0) return <p className="text-sm text-slate-500">Tidak ada selisih pada periode ini. 👍</p>;
  return (
    <div className="overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th>Tanggal</th>
            <th className="text-right">Seharusnya</th>
            <th className="text-right">Aktual</th>
            <th className="text-right">Selisih</th>
          </tr>
        </thead>
        <tbody>
          {paged.pageItems.map((r) => (
            <tr key={r.date}>
              <td className="whitespace-nowrap">{formatDate(r.date)}</td>
              <td className="text-right">{formatRupiah(r.expected)}</td>
              <td className="text-right">{formatRupiah(r.revenue)}</td>
              <td className="text-right font-medium text-red-600">{formatDifference(r.revenue - r.expected)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination {...paged} unit="hari" />
    </div>
  );
}
