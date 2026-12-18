import { useCallback, useEffect, useState } from 'react';
import { menuApi, getErrorMessage, getFieldErrors } from '../services/api.js';
import { Alert, Card, EmptyState, FieldError, PageHeader, Pagination, Spinner, usePaged } from '../components/ui.jsx';
import { formatRupiah, MENU_CATEGORIES } from '../utils/format.js';

const EMPTY_FORM = { id: null, name: '', category: '', price: '' };
const CATEGORIES = [...MENU_CATEGORIES, 'Lainnya'];

export default function MenuPage() {
  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  const paged = usePaged(menus, 10);

  const load = useCallback(() => {
    setLoading(true);
    menuApi
      .list(true)
      .then(setMenus)
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const payload = { name: form.name, category: form.category, price: form.price === '' ? undefined : Number(form.price) };
    try {
      const res = form.id ? await menuApi.update(form.id, payload) : await menuApi.create(payload);
      setMessage({ type: 'success', text: res.message });
      setForm(EMPTY_FORM);
      load();
    } catch (err) {
      setFieldErrors(getFieldErrors(err));
      setMessage({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (menu) => {
    try {
      const res = menu.isActive
        ? await menuApi.remove(menu.id)
        : await menuApi.update(menu.id, { name: menu.name, category: menu.category, price: menu.price, isActive: true });
      setMessage({ type: 'success', text: menu.isActive ? res.message : 'Menu diaktifkan kembali' });
      load();
    } catch (err) {
      setMessage({ type: 'error', text: getErrorMessage(err) });
    }
  };

  return (
    <div>
      <PageHeader title="Master Menu" subtitle="Harga menu dipakai untuk menghitung omset seharusnya saat rekonsiliasi." />
      <Alert type={message.type} onClose={() => setMessage({ type: '', text: '' })}>{message.text}</Alert>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={form.id ? 'Ubah Menu' : 'Tambah Menu'}>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="name" className="label">Nama menu</label>
              <input id="name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <FieldError message={fieldErrors.name} />
            </div>
            <div>
              <label htmlFor="category" className="label">Kategori</label>
              <select id="category" className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">Pilih kategori</option>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <FieldError message={fieldErrors.category} />
            </div>
            <div>
              <label htmlFor="price" className="label">Harga (Rp)</label>
              <input id="price" type="number" min="0" className="input" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
              <FieldError message={fieldErrors.price} />
            </div>
            <div className="flex gap-2 pt-1">
              <button type="submit" className="btn-primary flex-1" disabled={saving}>
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
              {form.id && (
                <button type="button" className="btn-secondary" onClick={() => { setForm(EMPTY_FORM); setFieldErrors({}); }}>
                  Batal
                </button>
              )}
            </div>
          </form>
        </Card>

        <Card title="Daftar Menu" className="lg:col-span-2">
          {loading ? (
            <Spinner />
          ) : menus.length === 0 ? (
            <EmptyState>Belum ada menu.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Kategori</th>
                    <th className="text-right">Harga</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {paged.pageItems.map((m) => (
                    <tr key={m.id} className={m.isActive ? '' : 'text-slate-400'}>
                      <td>{m.name}</td>
                      <td>{m.category}</td>
                      <td className="text-right">{formatRupiah(m.price)}</td>
                      <td>{m.isActive ? 'Aktif' : 'Nonaktif'}</td>
                      <td className="whitespace-nowrap text-right">
                        <button
                          type="button"
                          className="mr-3 text-xs font-medium text-brand-700 hover:underline"
                          onClick={() => setForm({ id: m.id, name: m.name, category: m.category, price: String(m.price) })}
                        >
                          Ubah
                        </button>
                        <button type="button" className="text-xs font-medium text-slate-500 hover:underline" onClick={() => toggleActive(m)}>
                          {m.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination {...paged} unit="menu" />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
