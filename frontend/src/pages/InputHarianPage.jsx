import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { menuApi, stockApi, revenueApi, reconcileApi, getErrorMessage, getFieldErrors } from '../services/api.js';
import { Alert, CategoryTabs, Card, FieldError, PageHeader, Spinner, StatusBadge } from '../components/ui.jsx';
import { formatDifference, formatRupiah, groupByCategory, todayISO } from '../utils/format.js';

export default function InputHarianPage() {
  const [date, setDate] = useState(todayISO());
  const [menus, setMenus] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [revenue, setRevenue] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [result, setResult] = useState(null);
  const [category, setCategory] = useState('');

  // Muat menu + data yang sudah tersimpan untuk tanggal terpilih
  useEffect(() => {
    let active = true;
    setLoading(true);
    setResult(null);
    setFieldErrors({});
    Promise.all([menuApi.list(), stockApi.get(date), revenueApi.get(date)])
      .then(([menuList, stockItems, rev]) => {
        if (!active) return;
        setMenus(menuList);
        const q = {};
        for (const m of menuList) q[m.id] = '';
        for (const s of stockItems) q[s.menuId] = String(s.quantity);
        setQuantities(q);
        setRevenue(rev ? String(rev.amount) : '');
        setNote(rev?.note || '');
      })
      .catch((err) => active && setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [date]);

  const expectedTotal = useMemo(
    () => menus.reduce((sum, m) => sum + (Number(quantities[m.id]) || 0) * m.price, 0),
    [menus, quantities],
  );

  // Menu ditampilkan per kategori supaya halaman tidak terlalu panjang
  const groups = useMemo(() => groupByCategory(menus), [menus]);
  const activeGroup = groups.find((g) => g.category === category) ?? groups[0];
  const filledPerCategory = useMemo(
    () => Object.fromEntries(groups.map((g) => [g.category, g.items.filter((m) => quantities[m.id] !== '' && quantities[m.id] != null).length])),
    [groups, quantities],
  );

  const validate = () => {
    const errors = {};
    const filled = menus.filter((m) => quantities[m.id] !== '');
    if (filled.length === 0) errors.items = 'Isi minimal satu jumlah porsi';
    for (const m of filled) {
      const v = Number(quantities[m.id]);
      if (!Number.isInteger(v) || v < 0) errors[`qty-${m.id}`] = 'Harus bilangan bulat ≥ 0';
    }
    if (revenue === '') errors.amount = 'Kolom omset wajib diisi';
    else if (!Number.isInteger(Number(revenue)) || Number(revenue) < 0) errors.amount = 'Omset harus angka ≥ 0';
    setFieldErrors(errors);
    // Buka kategori yang berisi kesalahan pertama agar langsung terlihat
    const firstBad = menus.find((m) => errors[`qty-${m.id}`]);
    if (firstBad) setCategory(firstBad.category);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e, { reconcileAfter = false } = {}) => {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (!validate()) return;

    setSaving(true);
    try {
      const items = menus
        .filter((m) => quantities[m.id] !== '')
        .map((m) => ({ menuId: m.id, quantity: Number(quantities[m.id]) }));
      await stockApi.save({ date, items });
      await revenueApi.save({ date, amount: Number(revenue), note: note || undefined });

      if (reconcileAfter) {
        const res = await reconcileApi.run(date);
        setResult(res.data.reconciliation);
        setMessage({ type: res.data.reconciliation.status === 'MATCH' ? 'success' : 'warning', text: res.message });
      } else {
        setMessage({ type: 'success', text: 'Data stok dan omset berhasil disimpan' });
      }
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Input Harian"
        subtitle="Catat porsi keluar per menu dan omset kasir saat closing toko."
        action={
          <div>
            <label htmlFor="date" className="label">Tanggal</label>
            <input id="date" type="date" className="input" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} />
          </div>
        }
      />

      <Alert type={message.type} onClose={() => setMessage({ type: '', text: '' })}>{message.text}</Alert>

      {loading ? (
        <Spinner />
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-3">
          <Card title="Stok Keluar (porsi)" className="lg:col-span-2">
            <p className="-mt-2 mb-3 text-xs text-slate-500">Kosongkan menu yang tidak terjual.</p>
            <FieldError message={fieldErrors.items} />
            <CategoryTabs
              categories={groups.map((g) => g.category)}
              value={activeGroup?.category}
              onChange={setCategory}
              badge={filledPerCategory}
            />
            <div className="space-y-5">
              {activeGroup && [activeGroup].map((group) => (
                <fieldset key={group.category}>
                  <legend className="sr-only">{group.category}</legend>
                  <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                    {group.items.map((m) => (
                      <div key={m.id}>
                        <div className="flex items-center gap-2">
                          <label htmlFor={`qty-${m.id}`} className="min-w-0 flex-1 text-sm">
                            <span className="block truncate text-slate-700">{m.name}</span>
                            <span className="text-xs text-slate-400">{formatRupiah(m.price)}</span>
                          </label>
                          <input
                            id={`qty-${m.id}`}
                            type="number"
                            inputMode="numeric"
                            min="0"
                            className="input w-20 text-right"
                            placeholder="0"
                            value={quantities[m.id] ?? ''}
                            onChange={(e) => setQuantities({ ...quantities, [m.id]: e.target.value })}
                          />
                        </div>
                        <FieldError message={fieldErrors[`qty-${m.id}`]} />
                      </div>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </Card>

          <div className="space-y-5 self-start lg:sticky lg:top-20">
            <Card title="Omset Kasir">
              <label htmlFor="amount" className="label">Total omset (Rp)</label>
              <input
                id="amount"
                type="number"
                inputMode="numeric"
                min="0"
                className="input"
                placeholder="contoh: 1000000"
                value={revenue}
                onChange={(e) => setRevenue(e.target.value)}
              />
              <FieldError message={fieldErrors.amount} />

              <label htmlFor="note" className="label mt-3">Catatan (opsional)</label>
              <textarea id="note" rows={2} className="input" value={note} onChange={(e) => setNote(e.target.value)} />

              <div className="mt-4 rounded-md bg-slate-50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Omset seharusnya</span>
                  <span className="font-semibold">{formatRupiah(expectedTotal)}</span>
                </div>
                {revenue !== '' && (
                  <div className="mt-1 flex justify-between">
                    <span className="text-slate-500">Selisih sementara</span>
                    <span className="font-semibold">{formatDifference(Number(revenue) - expectedTotal)}</span>
                  </div>
                )}
              </div>
            </Card>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="btn-primary"
                disabled={saving}
                onClick={(e) => handleSubmit(e, { reconcileAfter: true })}
              >
                {saving ? 'Menyimpan...' : 'Simpan & Rekonsiliasi'}
              </button>
              <button type="submit" className="btn-secondary" disabled={saving}>
                Simpan saja
              </button>
            </div>

            {result && (
              <Card title="Hasil Rekonsiliasi">
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span>Status</span><StatusBadge status={result.status} /></div>
                  <div className="flex justify-between"><span>Seharusnya</span><span>{formatRupiah(result.expectedAmount)}</span></div>
                  <div className="flex justify-between"><span>Aktual</span><span>{formatRupiah(result.actualAmount)}</span></div>
                  <div className="flex justify-between font-semibold"><span>Selisih</span><span>{formatDifference(result.difference)}</span></div>
                </div>
                <Link to="/rekonsiliasi" className="mt-3 block text-sm font-medium text-brand-700 hover:underline">
                  Lihat riwayat →
                </Link>
              </Card>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
