import { Fragment, useCallback, useEffect, useState } from 'react';
import { reconcileApi, getErrorMessage } from '../services/api.js';
import { Alert, Card, EmptyState, PageHeader, Pagination, Spinner, StatusBadge, usePaged } from '../components/ui.jsx';
import { formatDate, formatDifference, formatNumber, formatRupiah, todayISO } from '../utils/format.js';

export default function RekonsiliasiPage() {
  const [date, setDate] = useState(todayISO());
  const [filters, setFilters] = useState({ status: '', limit: 30 });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [expanded, setExpanded] = useState(null);
  const paged = usePaged(items, 10);

  const loadHistory = useCallback(() => {
    setLoading(true);
    const params = { limit: filters.limit, ...(filters.status && { status: filters.status }) };
    reconcileApi
      .history(params)
      .then(setItems)
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [filters]);

  useEffect(loadHistory, [loadHistory]);

  const handleRun = async () => {
    setRunning(true);
    setMessage({ type: '', text: '' });
    try {
      const res = await reconcileApi.run(date);
      const r = res.data.reconciliation;
      setMessage({
        type: r.status === 'MATCH' ? 'success' : 'warning',
        text: `${res.message} (${formatDate(r.date)}, selisih ${formatDifference(r.difference)})`,
      });
      loadHistory();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader title="Rekonsiliasi" subtitle="Cocokkan porsi keluar × harga menu dengan omset kasir." />

      <Alert type={message.type} onClose={() => setMessage({ type: '', text: '' })}>{message.text}</Alert>

      <Card title="Jalankan Rekonsiliasi" className="mb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label htmlFor="recon-date" className="label">Tanggal</label>
            <input id="recon-date" type="date" className="input" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </div>
          <button type="button" className="btn-primary" onClick={handleRun} disabled={running}>
            {running ? 'Memproses...' : 'Rekonsiliasi Sekarang'}
          </button>
        </div>
      </Card>

      <Card
        title="Riwayat Rekonsiliasi"
        action={
          <div className="flex gap-2">
            <select
              className="input w-auto py-1.5"
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              aria-label="Filter status"
            >
              <option value="">Semua status</option>
              <option value="MATCH">Match</option>
              <option value="DISCREPANCY">Selisih</option>
            </select>
            <select
              className="input w-auto py-1.5"
              value={filters.limit}
              onChange={(e) => setFilters({ ...filters, limit: Number(e.target.value) })}
              aria-label="Jumlah data"
            >
              <option value={7}>7 hari</option>
              <option value={30}>30 hari</option>
              <option value={90}>90 hari</option>
            </select>
          </div>
        }
      >
        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <EmptyState>Belum ada data rekonsiliasi.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Tanggal</th>
                  <th className="text-right">Seharusnya</th>
                  <th className="text-right">Aktual</th>
                  <th className="text-right">Selisih</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {paged.pageItems.map((r) => (
                  <Fragment key={r.id}>
                    <tr>
                      <td className="whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="text-right">{formatRupiah(r.expectedAmount)}</td>
                      <td className="text-right">{formatRupiah(r.actualAmount)}</td>
                      <td className={`text-right font-medium ${r.difference < 0 ? 'text-red-600' : r.difference > 0 ? 'text-amber-600' : ''}`}>
                        {formatDifference(r.difference)}
                      </td>
                      <td><StatusBadge status={r.status} /></td>
                      <td className="text-right">
                        {r.details?.length > 0 && (
                          <button
                            type="button"
                            className="text-xs font-medium text-brand-700 hover:underline"
                            onClick={() => setExpanded(expanded === r.id ? null : r.id)}
                          >
                            {expanded === r.id ? 'Tutup' : 'Detail'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded === r.id && (
                      <tr>
                        <td colSpan={6} className="bg-slate-50">
                          <table className="w-full text-xs">
                            <tbody>
                              {r.details.map((d) => (
                                <tr key={d.menuId}>
                                  <td className="py-1">{d.menuName}</td>
                                  <td className="py-1 text-right">{formatNumber(d.quantity)} × {formatRupiah(d.price)}</td>
                                  <td className="py-1 text-right font-medium">{formatRupiah(d.subtotal)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            <Pagination {...paged} unit="hari" />
          </div>
        )}
      </Card>
    </div>
  );
}
