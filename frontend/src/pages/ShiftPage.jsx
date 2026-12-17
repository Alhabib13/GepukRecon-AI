import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getErrorMessage, getFieldErrors, ingredientApi, shiftApi } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Alert, Card, FieldError, PageHeader, Spinner } from '../components/ui.jsx';
import CloseShiftWizard from '../components/CloseShiftWizard.jsx';
import { SHIFTS, formatShortDate, suggestShift, todayISO } from '../utils/format.js';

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
      {shift ? <CloseShiftWizard shift={shift} /> : <OpenShiftForm onOpened={setShift} />}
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
              Belum pernah? <Link to="/cara-pakai" className="text-brand-700 hover:underline">Lihat cara pakai</Link>
            </p>
          </div>
        </Card>
      </form>
    </div>
  );
}
