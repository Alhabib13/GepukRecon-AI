import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage, shiftApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Card, EmptyState, PageHeader, Pagination, ShiftStatusBadge, Spinner, StatCard, usePaged } from '../components/ui.jsx';
import { formatDate, todayISO } from '../utils/format.js';

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function RiwayatShiftPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [period, setPeriod] = useState(7);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [message, setMessage] = useState(null);
  const paged = usePaged(items, 10);

  const load = useCallback(() => {
    setLoading(true);
    shiftApi
      .list({ status: status || undefined, from: daysAgo(period - 1), to: todayISO(), limit: 200 })
      .then(setItems)
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [status, period]);

  useEffect(load, [load]);

  const handleVerify = async (shift) => {
    setBusyId(shift.id);
    setMessage(null);
    try {
      const res = await shiftApi.verify(shift.id);
      setItems((prev) => prev.map((s) => (s.id === shift.id ? { ...s, status: res.data.shift.status } : s)));
      setMessage({ type: 'success', text: `Shift ${shift.code} ${formatDate(shift.date)}: ${res.message.toLowerCase()}` });
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const finished = items.filter((s) => s.status !== 'OPEN');
  const hasIssue = (s) => Number(s.stockDiscrepancies) > 0 || s.cashStatus === 'DISCREPANCY';
  const pending = items.filter((s) => s.status === 'CLOSED').length;

  return (
    <div>
      <PageHeader
        title="Riwayat Shift"
        subtitle="Cek selisih stok dan uang setiap shift, lalu verifikasi serah terima."
        action={
          <div className="flex items-end gap-2">
            <div>
              <label htmlFor="status" className="label">Status</label>
              <select id="status" className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Semua</option>
                <option value="CLOSED">Menunggu verifikasi</option>
                <option value="VERIFIED">Terverifikasi</option>
                <option value="OPEN">Berjalan</option>
              </select>
            </div>
            <div>
              <label htmlFor="period" className="label">Periode</label>
              <select id="period" className="input" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
                <option value={7}>7 hari terakhir</option>
                <option value={30}>30 hari terakhir</option>
                <option value={90}>90 hari terakhir</option>
              </select>
            </div>
          </div>
        }
      />

      {message && <Alert type={message.type} onClose={() => setMessage(null)}>{message.text}</Alert>}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label={`Shift selesai (${period} hari)`} value={finished.length} />
        <StatCard label="Ada selisih" value={finished.filter(hasIssue).length} tone={finished.some(hasIssue) ? 'danger' : 'muted'} />
        <StatCard label="Menunggu verifikasi" value={pending} tone={pending ? 'default' : 'muted'} />
      </div>

      <Card>
        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState>Belum ada shift pada periode ini.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th>Shift</th>
                  <th>Ditutup oleh</th>
                  <th className="text-center">Bahan selisih</th>
                  <th>Uang</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {paged.pageItems.map((s) => {
                  const diff = Number(s.stockDiscrepancies) || 0;
                  return (
                    <tr key={s.id} className={hasIssue(s) && s.status !== 'OPEN' ? 'bg-red-50/40' : ''}>
                      <td className="whitespace-nowrap">{formatDate(s.date)}</td>
                      <td className="font-semibold">{s.code}</td>
                      <td>{s.closedByName ?? '-'}</td>
                      <td className="text-center">
                        {s.status === 'OPEN' ? '-' : diff > 0 ? <span className="font-semibold text-red-700">{diff}</span> : <span className="text-green-700">0</span>}
                      </td>
                      <td>
                        {s.cashStatus === 'DISCREPANCY' ? (
                          <span className="font-medium text-red-700">Tidak sesuai</span>
                        ) : s.cashStatus === 'MATCH' ? (
                          <span className="text-green-700">Sesuai</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td><ShiftStatusBadge status={s.status} /></td>
                      <td className="whitespace-nowrap text-right">
                        {s.status === 'CLOSED' && (
                          <button
                            type="button"
                            className="btn-primary mr-2 px-3 py-1.5"
                            onClick={() => handleVerify(s)}
                            disabled={busyId === s.id}
                          >
                            {busyId === s.id ? '...' : 'Verifikasi'}
                          </button>
                        )}
                        <Link to={s.status === 'OPEN' ? '/shift' : `/shift/${s.id}`} className="btn-secondary px-3 py-1.5">
                          {s.status === 'OPEN' ? 'Buka' : 'Detail'}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination {...paged} unit="shift" />
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">
          {user.role === 'kepala_toko'
            ? 'Kepala Toko bisa memverifikasi semua shift.'
            : 'Crew yang menutup shift tidak bisa memverifikasi shift-nya sendiri.'}
        </p>
      </Card>
    </div>
  );
}
