import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getErrorMessage, getFieldErrors, ingredientApi, menuApi, shiftApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Card, FieldError, PageHeader, ShiftStatusBadge, Spinner } from '../components/ui.jsx';
import {
  ADJUSTMENT_REASONS, SHIFTS, formatDate, formatQty, formatRupiah, formatShortDate, formatTime, groupByCategory,
  suggestShift, todayISO,
} from '../utils/format.js';

/** Halaman Shift: Buka Shift bila belum ada yang berjalan, Tutup Shift bila ada. */
export default function ShiftPage() {
  const [shift, setShift] = useState(undefined); // undefined = memuat, null = tidak ada shift terbuka
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    shiftApi
      .current()
      .then(setShift)
      .catch((err) => {
        setError(getErrorMessage(err));
        setShift(null);
      });
  }, []);

  useEffect(load, [load]);

  if (shift === undefined) return <Spinner />;
  return (
    <>
      <Alert onClose={() => setError('')}>{error}</Alert>
      {shift ? <CloseShiftForm shift={shift} /> : <OpenShiftForm onOpened={setShift} />}
    </>
  );
}

// ---------------------------------------------------------------- Buka shift

function OpenShiftForm({ onOpened }) {
  const { user } = useAuth();
  const suggested = useMemo(() => suggestShift(), []);
  const [code, setCode] = useState(suggested.code);
  const [date, setDate] = useState(suggested.date);
  const [previous, setPrevious] = useState(undefined);
  const [ingredients, setIngredients] = useState([]);
  const [opening, setOpening] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Shift terakhir menentukan stok awal. Belum pernah ada shift → stok awal diisi manual sekali.
  useEffect(() => {
    shiftApi
      .list({ limit: 1 })
      .then(async ([last]) => {
        setPrevious(last ?? null);
        if (!last) setIngredients(await ingredientApi.list());
      })
      .catch((err) => {
        setMessage(getErrorMessage(err));
        setPrevious(null);
      });
  }, []);

  const firstShift = previous === null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    const errors = {};
    if (firstShift) {
      for (const ing of ingredients) if ((opening[ing.id] ?? '') === '') errors[`open-${ing.id}`] = 'Wajib diisi';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setMessage('Isi stok awal semua bahan. Ini hanya perlu dilakukan sekali, pada shift pertama.');
      return;
    }
    setSaving(true);
    try {
      const payload = { code, date };
      if (firstShift) payload.openingStocks = ingredients.map((i) => ({ ingredientId: i.id, quantity: Number(opening[i.id]) }));
      const res = await shiftApi.open(payload);
      onOpened(res.data.shift);
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      setMessage(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="Buka Shift" subtitle={`Halo, ${user.name}. Belum ada shift yang sedang berjalan.`} />
      <Alert onClose={() => setMessage('')}>{message}</Alert>

      <form onSubmit={handleSubmit}>
        <Card>
          <div className="space-y-4">
            <div>
              <label htmlFor="shift-date" className="label">Tanggal operasional</label>
              <input id="shift-date" type="date" className="input h-11" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
              <FieldError message={fieldErrors.date} />
            </div>

            <fieldset>
              <legend className="label">Pilih shift</legend>
              <div className="space-y-2">
                {SHIFTS.map((s) => {
                  const on = s.code === code;
                  return (
                    <label
                      key={s.code}
                      className={`flex min-h-[56px] cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${
                        on ? 'border-2 border-brand-600 bg-brand-50' : 'border border-slate-200 bg-white'
                      }`}
                    >
                      <input type="radio" name="code" value={s.code} checked={on} onChange={() => setCode(s.code)} className="sr-only" />
                      <span className={`flex h-9 w-9 items-center justify-center rounded-md font-bold ${on ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                        {s.code}
                      </span>
                      <span className="leading-tight">
                        <span className="block text-sm font-semibold text-slate-800">Shift {s.code}</span>
                        <span className="text-xs text-slate-500">{s.time} · {s.label}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <FieldError message={fieldErrors.code} />
            </fieldset>

            {previous === undefined ? (
              <Spinner label="Memeriksa shift sebelumnya..." />
            ) : previous ? (
              <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
                Stok awal otomatis diambil dari stok fisik shift sebelumnya (Shift {previous.code}, {formatShortDate(previous.date)}). Kamu tidak perlu menghitung ulang.
              </p>
            ) : (
              <div>
                <p className="mb-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  Ini shift pertama di aplikasi. Hitung dan isi stok awal semua bahan sekali saja; shift berikutnya akan terisi otomatis.
                </p>
                <div className="divide-y divide-slate-100">
                  {ingredients.map((ing) => (
                    <div key={ing.id} className="flex items-center justify-between gap-3 py-2">
                      <label htmlFor={`open-${ing.id}`} className="text-sm text-slate-700">
                        {ing.name} <span className="text-xs text-slate-400">{ing.unit}</span>
                      </label>
                      <div className="w-28">
                        <input
                          id={`open-${ing.id}`}
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          className={`input h-10 text-center ${fieldErrors[`open-${ing.id}`] ? 'border-red-400' : ''}`}
                          value={opening[ing.id] ?? ''}
                          onChange={(e) => setOpening((o) => ({ ...o, [ing.id]: e.target.value }))}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button type="submit" className="btn-primary h-12 w-full text-base" disabled={saving || previous === undefined}>
              {saving ? 'Membuka...' : `Buka Shift ${code}`}
            </button>
            <p className="text-center text-xs text-slate-500">
              Langkah 1 dari 3 · <Link to="/cara-pakai" className="text-brand-700 hover:underline">Lihat cara pakai</Link>
            </p>
          </div>
        </Card>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------- Tutup shift

const draftKey = (id) => `gepukrecon_shift_draft_${id}`;
const emptyAdjustment = () => ({ ingredientId: '', quantity: '', reason: 'rusak', note: '' });

function loadDraft(id) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id))) || {};
  } catch {
    return {};
  }
}

function CloseShiftForm({ shift }) {
  const navigate = useNavigate();
  const draft = useMemo(() => loadDraft(shift.id), [shift.id]);
  const [menus, setMenus] = useState([]);
  const [stocks, setStocks] = useState(draft.stocks || {}); // { [ingredientId]: { stockIn, physicalStock } }
  const [sales, setSales] = useState(draft.sales || {}); // { [menuId]: qty }
  const [cash, setCash] = useState(draft.cash || { cashierTotalReported: '', cashExpected: '', cashCounted: '' });
  const [adjustments, setAdjustments] = useState(draft.adjustments || []);
  const [note, setNote] = useState(draft.note || '');
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [openGroups, setOpenGroups] = useState({ Paket: true });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const stockRef = useRef(null);

  useEffect(() => {
    menuApi.list().then(setMenus).catch((err) => setMessage(getErrorMessage(err)));
  }, []);

  // Simpan draft di perangkat agar tidak hilang saat halaman ter-refresh
  useEffect(() => {
    localStorage.setItem(draftKey(shift.id), JSON.stringify({ stocks, sales, cash, adjustments, note }));
  }, [shift.id, stocks, sales, cash, adjustments, note]);

  const filled = shift.stocks.filter((s) => (stocks[s.ingredientId]?.physicalStock ?? '') !== '').length;
  const expectedSales = menus.reduce((sum, m) => sum + (Number(sales[m.id]) || 0) * m.price, 0);
  const soldCount = Object.values(sales).filter((v) => v !== '' && Number(v) > 0).length;
  const visibleStocks = onlyEmpty
    ? shift.stocks.filter((s) => (stocks[s.ingredientId]?.physicalStock ?? '') === '')
    : shift.stocks;

  const setStock = (id, field, value) => setStocks((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  const setAdj = (i, field, value) => setAdjustments((prev) => prev.map((a, idx) => (idx === i ? { ...a, [field]: value } : a)));

  const validate = () => {
    const errors = {};
    for (const s of shift.stocks) {
      if ((stocks[s.ingredientId]?.physicalStock ?? '') === '') errors[`phys-${s.ingredientId}`] = 'Wajib diisi';
    }
    adjustments.forEach((a, i) => {
      if (!a.ingredientId) errors[`adj-${i}`] = 'Pilih bahan';
      else if (!(Number(a.quantity) > 0)) errors[`adj-${i}`] = 'Jumlah harus lebih dari 0';
    });
    for (const [id, v] of Object.entries(sales)) {
      if (v !== '' && (!Number.isInteger(Number(v)) || Number(v) < 0)) errors[`sale-${id}`] = 'Bilangan bulat ≥ 0';
    }
    setFieldErrors(errors);
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    const errors = validate();
    const missing = shift.stocks.filter((s) => errors[`phys-${s.ingredientId}`]);
    if (missing.length) {
      setMessage(`Stok fisik belum diisi untuk ${missing.length} bahan: ${missing.slice(0, 4).map((s) => s.ingredientName).join(', ')}${missing.length > 4 ? ', …' : ''}.`);
      setOnlyEmpty(true);
      stockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (Object.keys(errors).length) {
      setMessage('Periksa kembali isian yang ditandai merah.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        stocks: shift.stocks.map((s) => ({
          ingredientId: s.ingredientId,
          stockIn: stocks[s.ingredientId]?.stockIn === '' ? 0 : Number(stocks[s.ingredientId]?.stockIn ?? 0),
          physicalStock: Number(stocks[s.ingredientId].physicalStock),
        })),
        adjustments: adjustments.map((a) => ({
          ingredientId: Number(a.ingredientId),
          quantity: Number(a.quantity),
          reason: a.reason,
          note: a.note || undefined,
        })),
        sales: Object.entries(sales)
          .filter(([, v]) => v !== '' && Number(v) > 0)
          .map(([menuId, v]) => ({ menuId: Number(menuId), quantity: Number(v) })),
        cash: {
          cashierTotalReported: cash.cashierTotalReported === '' ? null : Number(cash.cashierTotalReported),
          cashExpected: cash.cashExpected === '' ? null : Number(cash.cashExpected),
          cashCounted: cash.cashCounted === '' ? null : Number(cash.cashCounted),
        },
        note: note.trim() || undefined,
      };
      const res = await shiftApi.close(shift.id, payload);
      localStorage.removeItem(draftKey(shift.id));
      const closed = res.data.shift;
      navigate(`/shift/${shift.id}`, {
        replace: true,
        state: { flash: res.message, untrackedMenus: closed.untrackedMenus, warnings: closed.warnings },
      });
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      setMessage(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const stale = shift.date < suggestShift().date;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={`Tutup Shift ${shift.code}`}
        subtitle={`${formatDate(shift.date)} · dibuka ${formatTime(shift.openedAt)} oleh ${shift.openedByName ?? '-'}`}
        action={<ShiftStatusBadge status={shift.status} />}
      />

      {stale && (
        <Alert type="warning">
          Shift ini dibuka tanggal {formatDate(shift.date)} dan belum ditutup. Tutup dulu sebelum membuka shift baru.
        </Alert>
      )}
      <Alert onClose={() => setMessage('')}>{message}</Alert>

      <nav className="sticky top-14 z-10 -mx-4 mb-4 flex gap-2 border-b border-slate-200 bg-slate-100/95 px-4 py-2 text-sm backdrop-blur md:top-14">
        {[
          ['#stok', '1 Stok', `${filled}/${shift.stocks.length}`],
          ['#terjual', '2 Terjual', soldCount ? `${soldCount} menu` : ''],
          ['#uang', '3 Uang', ''],
        ].map(([href, label, hint]) => (
          <a key={href} href={href} className="flex-1 rounded-md bg-white px-3 py-2 text-center font-medium text-slate-700 shadow-sm hover:text-brand-700">
            {label}
            {hint && <span className="ml-1 text-xs text-slate-400">{hint}</span>}
          </a>
        ))}
      </nav>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* 1. Stok */}
        <div id="stok" ref={stockRef} className="scroll-mt-28">
          <Card
            title="Stok bahan"
            action={
              <span className={`text-xs font-semibold ${filled === shift.stocks.length ? 'text-green-700' : 'text-slate-500'}`}>
                {filled}/{shift.stocks.length} terisi
              </span>
            }
          >
            <div className="-mt-2 mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Hitung stok fisik di akhir shift. <strong>Wajib diisi</strong>, kosong tidak dianggap 0.
              </p>
              <button type="button" className="text-xs font-medium text-brand-700 hover:underline" onClick={() => setOnlyEmpty((v) => !v)}>
                {onlyEmpty ? 'Tampilkan semua' : 'Tampilkan yang belum diisi'}
              </button>
            </div>

            <div className="grid grid-cols-[1fr_3.5rem_4.5rem_5rem] items-center gap-2 border-b border-slate-200 pb-2 text-xs font-medium text-slate-500">
              <span>Bahan</span>
              <span className="text-center">Awal</span>
              <span className="text-center">Masuk</span>
              <span className="text-center">Fisik*</span>
            </div>
            {visibleStocks.length === 0 && <p className="py-4 text-center text-sm text-green-700">Semua stok fisik sudah diisi.</p>}
            {visibleStocks.map((s) => {
              const err = fieldErrors[`phys-${s.ingredientId}`];
              const v = stocks[s.ingredientId] || {};
              return (
                <div key={s.ingredientId} className="grid grid-cols-[1fr_3.5rem_4.5rem_5rem] items-center gap-2 border-b border-slate-100 py-1.5">
                  <span className="text-sm leading-tight text-slate-800">
                    {s.ingredientName}
                    <span className="block text-[11px] text-slate-400">{s.unit}</span>
                  </span>
                  <span className="text-center text-sm text-slate-500">{formatQty(s.openingStock)}</span>
                  <input
                    aria-label={`Stok masuk ${s.ingredientName}`}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    placeholder="0"
                    className="input h-10 px-1 text-center"
                    value={v.stockIn ?? ''}
                    onChange={(e) => setStock(s.ingredientId, 'stockIn', e.target.value)}
                  />
                  <input
                    aria-label={`Stok fisik ${s.ingredientName}`}
                    aria-invalid={Boolean(err)}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    className={`input h-10 px-1 text-center font-semibold ${err ? 'border-red-400 bg-red-50' : ''}`}
                    value={v.physicalStock ?? ''}
                    onChange={(e) => setStock(s.ingredientId, 'physicalStock', e.target.value)}
                  />
                </div>
              );
            })}

            {/* Penyesuaian */}
            <div className="mt-4 space-y-3">
              {adjustments.map((a, i) => (
                <div key={i} className="rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_6rem_10rem]">
                    <select aria-label="Bahan" className="input h-10" value={a.ingredientId} onChange={(e) => setAdj(i, 'ingredientId', e.target.value)}>
                      <option value="">Pilih bahan…</option>
                      {shift.stocks.map((s) => (
                        <option key={s.ingredientId} value={s.ingredientId}>{s.ingredientName} ({s.unit})</option>
                      ))}
                    </select>
                    <input aria-label="Jumlah" type="number" inputMode="decimal" min="0" step="any" placeholder="Jumlah" className="input h-10 text-center" value={a.quantity} onChange={(e) => setAdj(i, 'quantity', e.target.value)} />
                    <select aria-label="Alasan" className="input h-10" value={a.reason} onChange={(e) => setAdj(i, 'reason', e.target.value)}>
                      {ADJUSTMENT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input aria-label="Keterangan" placeholder="Keterangan (opsional)" className="input h-10" maxLength={300} value={a.note} onChange={(e) => setAdj(i, 'note', e.target.value)} />
                    <button type="button" className="btn-secondary h-10 px-3 text-red-600" onClick={() => setAdjustments((p) => p.filter((_, idx) => idx !== i))}>
                      Hapus
                    </button>
                  </div>
                  <FieldError message={fieldErrors[`adj-${i}`]} />
                </div>
              ))}
              <button type="button" className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setAdjustments((p) => [...p, emptyAdjustment()])}>
                + Catat bahan rusak / tumpah / dimakan crew
              </button>
            </div>
          </Card>
        </div>

        {/* 2. Terjual */}
        <div id="terjual" className="scroll-mt-28">
          <Card title="Porsi terjual">
            <p className="-mt-2 mb-3 text-xs text-slate-500">Salin dari rekap kasir. Kosongkan menu yang tidak terjual.</p>
            <div className="space-y-2">
              {groupByCategory(menus).map((group) => {
                const isOpen = openGroups[group.category];
                const count = group.items.filter((m) => Number(sales[m.id]) > 0).length;
                return (
                  <div key={group.category} className="rounded-md border border-slate-200">
                    <button
                      type="button"
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                      onClick={() => setOpenGroups((g) => ({ ...g, [group.category]: !isOpen }))}
                      aria-expanded={Boolean(isOpen)}
                    >
                      <span className="text-xs font-semibold uppercase tracking-wide text-brand-700">{group.category}</span>
                      <span className="text-xs text-slate-500">
                        {count > 0 && `${count} terisi · `}{group.items.length} menu {isOpen ? '▲' : '▼'}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="divide-y divide-slate-100 border-t border-slate-200 px-3">
                        {group.items.map((m) => (
                          <div key={m.id} className="flex items-center justify-between gap-3 py-1.5">
                            <label htmlFor={`sale-${m.id}`} className="text-sm leading-tight text-slate-800">
                              {m.name}
                              <span className="block text-[11px] text-slate-400">{formatRupiah(m.price)}</span>
                            </label>
                            <div className="w-24">
                              <input
                                id={`sale-${m.id}`}
                                type="number"
                                inputMode="numeric"
                                min="0"
                                step="1"
                                className={`input h-10 text-center ${fieldErrors[`sale-${m.id}`] ? 'border-red-400' : ''}`}
                                value={sales[m.id] ?? ''}
                                onChange={(e) => setSales((p) => ({ ...p, [m.id]: e.target.value }))}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* 3. Uang */}
        <div id="uang" className="scroll-mt-28">
          <Card title="Uang shift ini">
            <div className="space-y-3">
              {[
                ['cashierTotalReported', 'Total omset menurut kasir'],
                ['cashExpected', 'Tunai menurut kasir'],
                ['cashCounted', 'Uang tunai yang dihitung'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={key} className="label">{label} <span className="font-normal text-slate-400">(opsional)</span></label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rp</span>
                    <input
                      id={key}
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      className="input h-11 pl-9"
                      value={cash[key]}
                      onChange={(e) => setCash((c) => ({ ...c, [key]: e.target.value }))}
                    />
                  </div>
                  <FieldError message={fieldErrors[`cash.${key}`]} />
                </div>
              ))}
              <div className="flex items-center justify-between rounded-md bg-slate-50 px-3 py-2 text-sm">
                <span className="text-slate-600">Omset seharusnya (porsi × harga)</span>
                <span className="font-semibold text-slate-900">{formatRupiah(expectedSales)}</span>
              </div>
              <div>
                <label htmlFor="note" className="label">Catatan <span className="font-normal text-slate-400">(opsional)</span></label>
                <textarea id="note" rows={2} maxLength={500} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mis. listrik padam 1 jam, ada pesanan katering" />
              </div>
            </div>
          </Card>
        </div>

        <div className="sticky bottom-0 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <button type="submit" className="btn-primary h-12 w-full text-base" disabled={saving}>
            {saving ? 'Menghitung...' : 'Tutup Shift & Hitung Selisih'}
          </button>
          <p className="mt-1 text-center text-[11px] text-slate-400">Isian tersimpan otomatis di perangkat ini sampai shift ditutup.</p>
        </div>
      </form>
    </div>
  );
}
