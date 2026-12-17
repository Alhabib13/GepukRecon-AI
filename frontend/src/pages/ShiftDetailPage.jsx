import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage, shiftApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Card, DiffPill, PageHeader, ShiftStatusBadge, Spinner, StatCard } from '../components/ui.jsx';
import { ADJUSTMENT_REASONS, formatDate, formatDateTime, formatDifference, formatQty, formatRupiah, formatSignedQty, formatTime } from '../utils/format.js';

const REASON_LABEL = Object.fromEntries(ADJUSTMENT_REASONS.map((r) => [r.value, r.label]));
const NEXT_SHIFT = { A: 'B', B: 'C', C: 'A' };

export default function ShiftDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [shift, setShift] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(location.state?.flash ? { type: 'info', text: location.state.flash } : null);
  const [verifying, setVerifying] = useState(false);
  const [showMatched, setShowMatched] = useState(false);

  useEffect(() => {
    setShift(null);
    shiftApi.detail(id).then(setShift).catch((err) => setError(getErrorMessage(err)));
  }, [id]);

  if (error) return <Alert>{error}</Alert>;
  if (!shift) return <Spinner />;

  if (shift.status === 'OPEN') {
    return (
      <div>
        <PageHeader title={`Shift ${shift.code}`} subtitle={formatDate(shift.date)} action={<ShiftStatusBadge status="OPEN" />} />
        <Alert type="info">Shift ini masih berjalan. Hasil rekonsiliasi muncul setelah shift ditutup.</Alert>
        <Link to="/shift" className="btn-primary">Buka form Tutup Shift</Link>
      </div>
    );
  }

  const discrepancies = shift.stocks.filter((s) => s.status === 'DISCREPANCY');
  const matched = shift.stocks.filter((s) => s.status !== 'DISCREPANCY');
  const lossValue = discrepancies.reduce((sum, s) => sum + (Number(s.differenceValue) || 0), 0);
  const cashBad = shift.cash?.status === 'DISCREPANCY';
  const overallOk = shift.summary?.overallStatus === 'MATCH';
  const canVerify = shift.status === 'CLOSED' && (user.role === 'kepala_toko' || shift.closedBy !== user.id);
  const untracked = location.state?.untrackedMenus || [];
  const warnings = location.state?.warnings || [];

  const handleVerify = async () => {
    setVerifying(true);
    setMessage(null);
    try {
      const res = await shiftApi.verify(shift.id);
      setShift(res.data.shift);
      setMessage({ type: 'success', text: res.message });
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setVerifying(false);
    }
  };

  const less = discrepancies.filter((s) => s.difference < 0).length;
  const more = discrepancies.length - less;
  const headline = overallOk ? 'Semua sesuai' : 'Ada selisih yang perlu dicek';
  const detailParts = [];
  if (less) detailParts.push(`${less} bahan kurang dari seharusnya`);
  if (more) detailParts.push(`${more} bahan lebih dari seharusnya (cek salah ketik)`);
  detailParts.push(shift.cash?.status == null ? 'Uang tidak diisi' : cashBad ? 'Uang tidak sesuai' : 'Uang masih dalam batas wajar');

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={`Hasil Shift ${shift.code}`}
        subtitle={`${formatDate(shift.date)} · ditutup ${formatTime(shift.closedAt)} oleh ${shift.closedByName ?? '-'}`}
        action={<ShiftStatusBadge status={shift.status} />}
      />

      {message && <Alert type={message.type} onClose={() => setMessage(null)}>{message.text}</Alert>}

      <div className={`mb-5 rounded-lg border p-4 ${overallOk ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
        <p className={`text-lg font-bold ${overallOk ? 'text-green-800' : 'text-red-800'}`}>{headline}</p>
        <p className={`mt-1 text-sm ${overallOk ? 'text-green-700' : 'text-red-700'}`}>{detailParts.join('. ')}.</p>
      </div>

      <div className="mb-5 grid grid-cols-3 gap-3">
        <StatCard label="Sesuai" value={`${matched.length}`} hint="bahan" tone="success" />
        <StatCard label="Selisih" value={`${discrepancies.length}`} hint="bahan" tone={discrepancies.length ? 'danger' : 'muted'} />
        <StatCard label="Nilai" value={formatDifference(Math.round(lossValue))} hint={lossValue < 0 ? 'kerugian' : 'selisih bahan'} tone={lossValue < 0 ? 'danger' : 'default'} />
      </div>

      <div className="space-y-5">
        {discrepancies.length > 0 && (
          <Card title="Bahan dengan selisih">
            <div className="space-y-3">
              {discrepancies.map((s) => (
                <div key={s.ingredientId} className={`rounded-md border-l-4 bg-slate-50 p-3 ${s.difference < 0 ? 'border-red-500' : 'border-amber-400'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{s.ingredientName}</span>
                    <DiffPill status={s.status} difference={s.difference}>{formatSignedQty(s.difference)} {s.unit}</DiffPill>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-slate-600 sm:grid-cols-4">
                    <div><dt className="inline">Seharusnya: </dt><dd className="inline font-medium">{formatQty(s.expectedStock)}</dd></div>
                    <div><dt className="inline">Fisik: </dt><dd className="inline font-medium">{formatQty(s.physicalStock)}</dd></div>
                    <div><dt className="inline">Toleransi: </dt><dd className="inline font-medium">±{formatQty(Math.max((s.tolerancePercent / 100) * s.theoreticalUsed, s.toleranceMinUnit))} {s.unit}</dd></div>
                    <div><dt className="inline">Nilai: </dt><dd className="inline font-medium">{formatDifference(Math.round(s.differenceValue))}</dd></div>
                  </dl>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card
          title={`Bahan sesuai (${matched.length})`}
          action={
            <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setShowMatched((v) => !v)}>
              {showMatched ? 'Sembunyikan' : 'Lihat rincian'}
            </button>
          }
        >
          {showMatched ? (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Bahan</th>
                    <th className="text-right">Awal</th>
                    <th className="text-right">Masuk</th>
                    <th className="text-right">Terpakai</th>
                    <th className="text-right">Seharusnya</th>
                    <th className="text-right">Fisik</th>
                    <th className="text-right">Selisih</th>
                  </tr>
                </thead>
                <tbody>
                  {matched.map((s) => (
                    <tr key={s.ingredientId}>
                      <td>{s.ingredientName} <span className="text-xs text-slate-400">{s.unit}</span></td>
                      <td className="text-right">{formatQty(s.openingStock)}</td>
                      <td className="text-right">{formatQty(s.stockIn)}</td>
                      <td className="text-right">{formatQty(s.theoreticalUsed)}</td>
                      <td className="text-right">{formatQty(s.expectedStock)}</td>
                      <td className="text-right">{formatQty(s.physicalStock)}</td>
                      <td className="text-right text-green-700">{formatSignedQty(s.difference)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">{matched.slice(0, 5).map((s) => s.ingredientName).join(', ')}{matched.length > 5 ? ', …' : ''}</p>
          )}
        </Card>

        <Card title="Uang" action={shift.cash?.status && <DiffPill status={shift.cash.status} difference={shift.cash.cashDifference ?? shift.cash.salesDifference} />}>
          {shift.cash?.status == null ? (
            <p className="text-sm text-slate-500">Data uang tidak diisi saat shift ditutup.</p>
          ) : (
            <dl className="space-y-2 text-sm">
              <Row label="Omset seharusnya (porsi × harga)" value={formatRupiah(shift.cash.salesTotalComputed)} />
              <Row label="Omset menurut kasir" value={formatRupiah(shift.cash.cashierTotalReported)} />
              <Row label="Selisih omset" value={formatDifference(shift.cash.salesDifference)} strong />
              <Row label="Tunai menurut kasir" value={formatRupiah(shift.cash.cashExpected)} />
              <Row label="Tunai dihitung" value={formatRupiah(shift.cash.cashCounted)} />
              <Row label="Selisih tunai" value={formatDifference(shift.cash.cashDifference)} strong />
              <Row label="Batas wajar" value={`±${formatRupiah(shift.cash.tolerance)}`} />
            </dl>
          )}
        </Card>

        {(shift.adjustments?.length > 0 || shift.sales?.length > 0 || shift.note) && (
          <Card title="Rincian lain">
            {shift.adjustments?.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Penyesuaian stok</p>
                <ul className="space-y-1 text-sm text-slate-700">
                  {shift.adjustments.map((a) => (
                    <li key={a.id}>
                      {a.ingredientName}: {formatQty(a.quantity)} {a.unit} · {REASON_LABEL[a.reason] || a.reason}
                      {a.note && <span className="text-slate-500"> ({a.note})</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {shift.sales?.length > 0 && (
              <div className="mb-4">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Porsi terjual</p>
                <p className="text-sm text-slate-700">
                  {shift.sales.filter((s) => s.quantity > 0).map((s) => `${s.menuName} ${s.quantity}`).join(' · ')}
                </p>
              </div>
            )}
            {shift.note && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Catatan</p>
                <p className="text-sm text-slate-700">{shift.note}</p>
              </div>
            )}
          </Card>
        )}

        {(untracked.length > 0 || warnings.length > 0) && (
          <Alert type="info">
            {warnings.join(' ')} {untracked.length > 0 && `Menu tanpa resep tidak memengaruhi stok bahan: ${untracked.map((m) => m.menuName).join(', ')}.`}
          </Alert>
        )}

        {shift.status === 'CLOSED' ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-900">
              <strong>Menunggu verifikasi.</strong> Crew Shift {NEXT_SHIFT[shift.code]} atau Kepala Toko perlu mengecek dan menyetujui serah terima ini.
            </p>
            {canVerify ? (
              <button type="button" className="btn-primary mt-3 h-11 w-full sm:w-auto" onClick={handleVerify} disabled={verifying}>
                {verifying ? 'Memverifikasi...' : 'Verifikasi serah terima'}
              </button>
            ) : (
              <p className="mt-2 text-xs text-amber-800">Kamu yang menutup shift ini, jadi verifikasi dilakukan orang lain.</p>
            )}
          </div>
        ) : (
          <Alert type="success">
            Diverifikasi oleh {shift.verifiedByName ?? "-"} pada {formatDateTime(shift.verifiedAt)}.
          </Alert>
        )}

        <div className="flex flex-wrap gap-2 pb-4">
          <button type="button" className="btn-primary" onClick={() => navigate('/beranda')}>Selesai</button>
          <Link to="/shift/riwayat" className="btn-secondary">Riwayat shift</Link>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-slate-600">{label}</dt>
      <dd className={strong ? 'font-semibold text-slate-900' : 'text-slate-800'}>{value}</dd>
    </div>
  );
}
