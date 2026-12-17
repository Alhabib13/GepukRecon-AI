import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { getErrorMessage, menuApi, shiftApi } from '../services/api.js';
import { Alert, FieldError } from './ui.jsx';
import {
  ADJUSTMENT_REASONS, INGREDIENT_GROUPS, MENU_CATEGORIES, formatDate, formatDifference, formatQty, formatRupiah,
  formatSignedQty, ingredientGroup, suggestShift,
} from '../utils/format.js';

const draftKey = (id) => `gepukrecon_shift_draft_${id}`;
const emptyAdjustment = () => ({ ingredientId: '', quantity: '', reason: 'rusak', note: '' });
const STEP_TITLE = { 1: 'Hitung stok fisik', 2: 'Salin dari rekap kasir', 3: 'Uang & cek ulang' };
const OFTEN = 'Sering terjual';

function loadDraft(id) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(id))) || {};
  } catch {
    return {};
  }
}

const isEmpty = (v) => v === undefined || v === null || v === '';

/** Jumlah porsi per menu dari beberapa shift terakhir, untuk mengurutkan "Sering terjual". */
async function loadMenuFrequency() {
  const recent = (await shiftApi.list({ limit: 8 })).filter((s) => s.status !== 'OPEN').slice(0, 5);
  const details = await Promise.all(recent.map((s) => shiftApi.detail(s.id).catch(() => null)));
  const freq = {};
  for (const d of details) for (const s of d?.sales ?? []) freq[s.menuId] = (freq[s.menuId] || 0) + Number(s.quantity);
  return freq;
}

/** Form Tutup Shift 3 langkah: Stok → Terjual → Uang & cek ulang. Isian tersimpan di perangkat. */
export default function CloseShiftWizard({ shift }) {
  const navigate = useNavigate();
  const { setFocus } = useOutletContext();
  const draft = useMemo(() => loadDraft(shift.id), [shift.id]);

  const [step, setStep] = useState(draft.step || 1);
  const [stocks, setStocks] = useState(draft.stocks || {}); // { [ingredientId]: { stockIn, physicalStock } }
  const [sales, setSales] = useState(draft.sales || {}); // { [menuId]: qty }
  const [cash, setCash] = useState(draft.cash || { cashierTotalReported: '', cashExpected: '', cashCounted: '' });
  const [adjustments, setAdjustments] = useState(draft.adjustments || []);
  const [note, setNote] = useState(draft.note || '');
  const [showIn, setShowIn] = useState({});
  const [showAllChecks, setShowAllChecks] = useState(false);
  const [fixing, setFixing] = useState(false); // datang dari tombol "Ubah" di langkah 3

  const [q, setQ] = useState('');
  const [group, setGroup] = useState('Semua');
  // Daftar "Belum diisi" dibekukan saat dipilih, agar baris tidak hilang di tengah mengetik
  const [pendingIds, setPendingIds] = useState([]);
  const [menus, setMenus] = useState([]);
  const [freq, setFreq] = useState({});
  const [menuQ, setMenuQ] = useState('');
  const [menuGroup, setMenuGroup] = useState(OFTEN);

  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const listRef = useRef(null);

  useEffect(() => {
    setFocus(true);
    return () => setFocus(false);
  }, [setFocus]);

  useEffect(() => {
    menuApi.list().then(setMenus).catch((err) => setMessage(getErrorMessage(err)));
    loadMenuFrequency()
      .then((f) => {
        setFreq(f);
        if (Object.keys(f).length === 0) setMenuGroup('Paket');
      })
      .catch(() => setMenuGroup('Paket'));
  }, []);

  useEffect(() => {
    localStorage.setItem(draftKey(shift.id), JSON.stringify({ step, stocks, sales, cash, adjustments, note }));
  }, [shift.id, step, stocks, sales, cash, adjustments, note]);

  useEffect(() => {
    if (step === 3) setFixing(false);
    listRef.current?.scrollTo?.({ top: 0 });
    window.scrollTo({ top: 0 });
  }, [step]);

  const rows = useMemo(() => shift.stocks.map((s) => ({ ...s, group: ingredientGroup(s.ingredientCode) })), [shift.stocks]);
  const missing = rows.filter((s) => isEmpty(stocks[s.ingredientId]?.physicalStock));
  const filled = rows.length - missing.length;

  const setStock = (id, field, value) => setStocks((p) => ({ ...p, [id]: { ...p[id], [field]: value } }));
  const setAdj = (i, field, value) => setAdjustments((p) => p.map((a, idx) => (idx === i ? { ...a, [field]: value } : a)));
  const bump = (id, delta) => setSales((p) => ({ ...p, [id]: String(Math.max(0, (Number(p[id]) || 0) + delta)) }));
  const setQty = (id, value) => setSales((p) => ({ ...p, [id]: value === '' ? '' : String(Math.max(0, Number(value) || 0)) }));

  const pickGroup = (g) => {
    if (g === 'Belum diisi') setPendingIds(missing.map((s) => s.ingredientId));
    setGroup(g);
    setQ('');
  };

  const goToIngredient = (name) => {
    setGroup('Semua');
    setQ(name);
    setFixing(true);
    setStep(1);
  };

  // ---- payload yang sama untuk pratinjau dan simpan
  const buildPayload = () => ({
    stocks: rows
      .filter((s) => !isEmpty(stocks[s.ingredientId]?.physicalStock))
      .map((s) => ({
        ingredientId: s.ingredientId,
        stockIn: isEmpty(stocks[s.ingredientId]?.stockIn) ? 0 : Number(stocks[s.ingredientId].stockIn),
        physicalStock: Number(stocks[s.ingredientId].physicalStock),
      })),
    adjustments: adjustments
      .filter((a) => a.ingredientId && Number(a.quantity) > 0)
      .map((a) => ({ ingredientId: Number(a.ingredientId), quantity: Number(a.quantity), reason: a.reason, note: a.note || undefined })),
    sales: Object.entries(sales)
      .filter(([, v]) => !isEmpty(v) && Number(v) > 0)
      .map(([menuId, v]) => ({ menuId: Number(menuId), quantity: Number(v) })),
    cash: {
      cashierTotalReported: isEmpty(cash.cashierTotalReported) ? null : Number(cash.cashierTotalReported),
      cashExpected: isEmpty(cash.cashExpected) ? null : Number(cash.cashExpected),
      cashCounted: isEmpty(cash.cashCounted) ? null : Number(cash.cashCounted),
    },
    note: note.trim() || undefined,
  });

  // Pratinjau selisih di langkah 3 (tanpa menyimpan), dihitung ulang saat isian uang berubah
  useEffect(() => {
    if (step !== 3 || missing.length > 0) {
      setPreview(null);
      return undefined;
    }
    const t = setTimeout(() => {
      shiftApi
        .preview(shift.id, buildPayload())
        .then((p) => {
          setPreview(p);
          setPreviewError('');
        })
        .catch((err) => setPreviewError(getErrorMessage(err)));
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cash, missing.length]);

  const handleSubmit = async () => {
    setMessage('');
    if (missing.length) {
      setMessage(`Stok fisik belum diisi untuk ${missing.length} bahan.`);
      return;
    }
    setSaving(true);
    try {
      const res = await shiftApi.close(shift.id, buildPayload());
      localStorage.removeItem(draftKey(shift.id));
      const closed = res.data.shift;
      navigate(`/shift/${shift.id}`, {
        replace: true,
        state: { flash: res.message, untrackedMenus: closed.untrackedMenus, warnings: closed.warnings },
      });
    } catch (err) {
      setMessage(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ---- data tampilan per langkah
  const needle = q.trim().toLowerCase();
  const visibleStocks = rows
    .filter((s) => (group === 'Semua' ? true : group === 'Belum diisi' ? pendingIds.includes(s.ingredientId) : s.group === group))
    .filter((s) => !needle || s.ingredientName.toLowerCase().includes(needle));

  const hasFreq = Object.keys(freq).length > 0;
  const menuNeedle = menuQ.trim().toLowerCase();
  const visibleMenus = menus
    .filter((m) => (menuNeedle ? m.name.toLowerCase().includes(menuNeedle) : menuGroup === OFTEN ? freq[m.id] > 0 : m.category === menuGroup))
    .sort((a, b) => (menuGroup === OFTEN && !menuNeedle ? (freq[b.id] || 0) - (freq[a.id] || 0) : 0));
  const sold = menus.filter((m) => Number(sales[m.id]) > 0);
  const portions = sold.reduce((s, m) => s + Number(sales[m.id]), 0);
  const expectedSales = sold.reduce((s, m) => s + Number(sales[m.id]) * m.price, 0);

  const stale = shift.date < suggestShift().date;
  // Selisih terbesar (persen) di atas: itu yang paling mungkin salah ketik
  const checks = (preview?.stocks.filter((s) => s.status === 'DISCREPANCY') ?? []).sort(
    (a, b) => Math.abs(b.differencePercent ?? 0) - Math.abs(a.differencePercent ?? 0) || Math.abs(b.difference) - Math.abs(a.difference),
  );
  const shownChecks = showAllChecks ? checks : checks.slice(0, 5);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-slate-50">
      {/* Kepala: judul, progres, cari & kategori */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 pb-3 pt-2">
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-2">
            {step === 1 ? (
              <Link to="/beranda" aria-label="Keluar, isian tetap tersimpan" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </Link>
            ) : (
              <button type="button" onClick={() => setStep(step - 1)} aria-label="Kembali ke langkah sebelumnya" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
              </button>
            )}
            <div className="min-w-0 flex-1 leading-tight">
              <p className="font-bold text-slate-900">Tutup Shift {shift.code}</p>
              <p className="text-xs text-slate-500">Langkah {step} dari 3 · {STEP_TITLE[step]}</p>
            </div>
            {step === 1 && (
              <span className={`text-sm font-bold ${missing.length ? 'text-red-700' : 'text-green-700'}`}>{filled}/{rows.length}</span>
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1">
            {[1, 2, 3].map((n) => (
              <button key={n} type="button" onClick={() => setStep(n)} aria-label={`Ke langkah ${n}`} className={`h-1.5 rounded-full ${n <= step ? 'bg-brand-600' : 'bg-slate-200'}`} />
            ))}
          </div>

          {step === 1 && (
            <SearchAndChips
              id="cari-bahan"
              placeholder="Cari bahan, mis. tahu"
              value={q}
              onChange={setQ}
              chips={['Semua', 'Belum diisi', ...INGREDIENT_GROUPS].map((g) => ({
                label: g,
                count: g === 'Semua' ? rows.length : g === 'Belum diisi' ? missing.length : rows.filter((s) => s.group === g).length,
                danger: g === 'Belum diisi' && missing.length > 0,
              }))}
              active={group}
              onPick={pickGroup}
            />
          )}
          {step === 2 && (
            <SearchAndChips
              id="cari-menu"
              placeholder="Cari menu, mis. lele"
              value={menuQ}
              onChange={setMenuQ}
              chips={[...(hasFreq ? [OFTEN] : []), ...MENU_CATEGORIES].map((g) => ({ label: g }))}
              active={menuQ ? '' : menuGroup}
              onPick={(g) => {
                setMenuGroup(g);
                setMenuQ('');
              }}
            />
          )}
        </div>
      </header>

      <div ref={listRef} className="mx-auto w-full max-w-2xl flex-1 px-4 py-3">
        {stale && step === 1 && (
          <Alert type="warning">Shift ini dibuka {formatDate(shift.date)} dan belum ditutup. Tutup dulu sebelum membuka shift baru.</Alert>
        )}
        <Alert onClose={() => setMessage('')}>{message}</Alert>

        {/* Langkah 1: stok */}
        {step === 1 && (
          <div>
            <div className="grid grid-cols-[minmax(0,1fr)_3.25rem_5.5rem] gap-2 pb-1 text-xs font-semibold text-slate-500">
              <span>Bahan</span>
              <span className="text-center">Awal</span>
              <span className="text-center">Fisik</span>
            </div>
            {visibleStocks.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                {group === 'Belum diisi' && missing.length === 0 ? 'Semua stok fisik sudah diisi.' : 'Tidak ada bahan yang cocok.'}
              </p>
            )}
            {visibleStocks.map((s) => {
              const v = stocks[s.ingredientId] || {};
              const empty = isEmpty(v.physicalStock);
              const inOpen = showIn[s.ingredientId] || !isEmpty(v.stockIn);
              return (
                <div key={s.ingredientId} className="border-t border-slate-100 py-1.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_3.25rem_5.5rem] items-center gap-2">
                    <div className="leading-tight">
                      <p className="font-semibold text-slate-900">{s.ingredientName}</p>
                      <p className="text-xs text-slate-500">
                        {s.unit}
                        {!inOpen && (
                          <>
                            {' · '}
                            <button type="button" className="font-medium text-brand-700" onClick={() => setShowIn((p) => ({ ...p, [s.ingredientId]: true }))}>
                              + stok masuk
                            </button>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="text-center text-slate-500">{formatQty(s.openingStock)}</span>
                    <input
                      aria-label={`Stok fisik ${s.ingredientName}`}
                      data-phys
                      type="number"
                      inputMode="decimal"
                      enterKeyHint="next"
                      min="0"
                      step="any"
                      placeholder="isi"
                      className={`h-11 w-full rounded-lg px-1 text-center text-base font-bold focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                        empty ? 'border-[1.5px] border-red-300 bg-red-50' : 'border border-slate-300 bg-white'
                      }`}
                      value={v.physicalStock ?? ''}
                      onChange={(e) => setStock(s.ingredientId, 'physicalStock', e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return;
                        e.preventDefault();
                        const all = [...document.querySelectorAll('[data-phys]')];
                        all[all.indexOf(e.currentTarget) + 1]?.focus();
                      }}
                    />
                  </div>
                  {inOpen && (
                    <div className="mt-1.5 flex items-center justify-end gap-2 text-sm">
                      <label htmlFor={`in-${s.ingredientId}`} className="text-slate-500">Stok masuk (kiriman)</label>
                      <input
                        id={`in-${s.ingredientId}`}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        placeholder="0"
                        className="h-10 w-[5.5rem] rounded-lg border border-slate-300 text-center"
                        value={v.stockIn ?? ''}
                        onChange={(e) => setStock(s.ingredientId, 'stockIn', e.target.value)}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
              {adjustments.map((a, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="grid gap-2 sm:grid-cols-[1fr_6rem_10rem]">
                    <select aria-label="Bahan" className="input h-11" value={a.ingredientId} onChange={(e) => setAdj(i, 'ingredientId', e.target.value)}>
                      <option value="">Pilih bahan…</option>
                      {rows.map((s) => (
                        <option key={s.ingredientId} value={s.ingredientId}>{s.ingredientName} ({s.unit})</option>
                      ))}
                    </select>
                    <input aria-label="Jumlah" type="number" inputMode="decimal" min="0" step="any" placeholder="Jumlah" className="input h-11 text-center" value={a.quantity} onChange={(e) => setAdj(i, 'quantity', e.target.value)} />
                    <select aria-label="Alasan" className="input h-11" value={a.reason} onChange={(e) => setAdj(i, 'reason', e.target.value)}>
                      {ADJUSTMENT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input aria-label="Keterangan" placeholder="Keterangan (opsional)" className="input h-11" maxLength={300} value={a.note} onChange={(e) => setAdj(i, 'note', e.target.value)} />
                    <button type="button" className="btn-secondary h-11 px-3 text-red-600" onClick={() => setAdjustments((p) => p.filter((_, idx) => idx !== i))}>Hapus</button>
                  </div>
                  {a.ingredientId && !(Number(a.quantity) > 0) && <FieldError message="Jumlah harus lebih dari 0" />}
                </div>
              ))}
              <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => setAdjustments((p) => [...p, emptyAdjustment()])}>
                + Catat bahan rusak / tumpah / dimakan crew
              </button>
            </div>
          </div>
        )}

        {/* Langkah 2: terjual */}
        {step === 2 && (
          <div>
            <p className="mb-2 text-xs text-slate-500">
              {menuNeedle ? 'Hasil pencarian di semua kategori' : menuGroup === OFTEN ? 'Urut dari yang paling sering laku di shift-shift terakhir' : menuGroup}
            </p>
            {visibleMenus.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Tidak ada menu yang cocok.</p>}
            {visibleMenus.map((m) => {
              const qty = sales[m.id] ?? '';
              return (
                <div key={m.id} className="flex items-center gap-2 border-t border-slate-100 py-2">
                  <label htmlFor={`sale-${m.id}`} className="min-w-0 flex-1 leading-tight">
                    <span className="block font-semibold text-slate-900">{m.name}</span>
                    <span className="text-xs text-slate-500">{formatRupiah(m.price)}</span>
                  </label>
                  <button type="button" aria-label={`Kurangi ${m.name}`} onClick={() => bump(m.id, -1)} className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white text-xl font-semibold text-slate-700">−</button>
                  <input
                    id={`sale-${m.id}`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    placeholder="0"
                    className={`h-11 w-14 rounded-lg border border-slate-200 bg-white text-center text-lg font-extrabold ${Number(qty) > 0 ? 'text-slate-900' : 'text-slate-400'}`}
                    value={qty}
                    onChange={(e) => setQty(m.id, e.target.value)}
                  />
                  <button type="button" aria-label={`Tambah ${m.name}`} onClick={() => bump(m.id, 1)} className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand-100 text-xl font-bold text-brand-700">+</button>
                </div>
              );
            })}
          </div>
        )}

        {/* Langkah 3: uang & cek ulang */}
        {step === 3 && (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-bold text-slate-900">Uang shift ini <span className="text-xs font-normal text-slate-400">(opsional)</span></h2>
              <div className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-2">
                {[
                  ['cashierTotalReported', 'Omset menurut kasir'],
                  ['cashExpected', 'Tunai menurut kasir'],
                  ['cashCounted', 'Tunai dihitung'],
                ].map(([key, label]) => (
                  <FieldRow key={key} id={key} label={label} value={cash[key]} onChange={(v) => setCash((c) => ({ ...c, [key]: v }))} />
                ))}
              </div>
            </section>

            {missing.length > 0 && (
              <section className="rounded-xl border border-red-200 bg-red-50 p-4">
                <p className="font-bold text-red-800">Stok fisik {missing.length} bahan belum diisi</p>
                <p className="mt-1 text-sm text-red-700">{missing.slice(0, 5).map((s) => s.ingredientName).join(', ')}{missing.length > 5 ? ', …' : ''}</p>
                <button type="button" className="btn-secondary mt-3 h-11" onClick={() => { pickGroup('Belum diisi'); setStep(1); }}>Isi sekarang</button>
              </section>
            )}

            {previewError && <Alert>{previewError}</Alert>}
            {!preview && missing.length === 0 && !previewError && <p className="text-center text-sm text-slate-500">Menghitung perkiraan…</p>}

            {checks.length > 0 && (
              <section className="rounded-xl border border-amber-300 bg-amber-50 p-4">
                <p className="font-bold text-amber-900">Cek lagi {checks.length} angka ini</p>
                <p className="mt-1 text-sm text-amber-800">Berbeda dari perkiraan sistem. Kalau salah ketik, ubah sekarang: setelah ditutup data tidak bisa diubah.</p>
                <ul className="mt-3 space-y-2">
                  {shownChecks.map((s) => (
                    <li key={s.ingredientId} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2">
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="font-semibold">{s.ingredientName}</p>
                        <p className="text-xs text-slate-600">Fisik {formatQty(s.physicalStock)} · perkiraan {formatQty(s.expectedStock)} {s.unit}</p>
                      </div>
                      <span className={`text-sm font-bold ${s.difference < 0 ? 'text-red-700' : 'text-amber-700'}`}>{formatSignedQty(s.difference)}</span>
                      <button type="button" className="btn-secondary h-9 px-3" onClick={() => goToIngredient(s.ingredientName)}>Ubah</button>
                    </li>
                  ))}
                </ul>
                {checks.length > 5 && (
                  <button type="button" className="mt-2 text-sm font-semibold text-amber-900" onClick={() => setShowAllChecks((v) => !v)}>
                    {showAllChecks ? 'Tampilkan 5 teratas saja' : `Lihat semua (${checks.length - 5} lagi)`}
                  </button>
                )}
              </section>
            )}

            <section className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-4">
              <SummaryRow label="Stok fisik" value={`${filled}/${rows.length} terisi`} tone={missing.length ? 'bad' : 'good'} onEdit={() => setStep(1)} />
              <SummaryRow label="Terjual" value={`${portions} porsi · ${sold.length} menu`} onEdit={() => setStep(2)} />
              <SummaryRow
                label="Omset seharusnya"
                value={formatRupiah(expectedSales)}
                badge={preview?.cash?.salesDifference == null ? null : Math.abs(preview.cash.salesDifference) <= (preview.cash.tolerance ?? 10000) ? ['cocok', 'good'] : [formatDifference(preview.cash.salesDifference), 'bad']}
              />
              {preview?.cash?.cashDifference != null && (
                <SummaryRow
                  label="Selisih tunai"
                  value={formatDifference(preview.cash.cashDifference)}
                  badge={Math.abs(preview.cash.cashDifference) <= (preview.cash.tolerance ?? 10000) ? ['wajar', 'good'] : ['tidak wajar', 'bad']}
                />
              )}
              {preview && checks.length === 0 && (
                <p className="py-3 text-sm font-medium text-green-700">Semua stok sesuai perkiraan.</p>
              )}
            </section>

            <div>
              <label htmlFor="note" className="label">Catatan <span className="font-normal text-slate-400">(opsional)</span></label>
              <textarea id="note" rows={2} maxLength={500} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Mis. listrik padam 1 jam, ada pesanan katering" />
            </div>
          </div>
        )}
      </div>

      {/* Kaki: tombol utama selalu terlihat */}
      <footer className="sticky bottom-0 z-20 border-t border-slate-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto max-w-2xl">
          {step === 1 && (
            <>
              <p className={`mb-1.5 text-center text-xs ${missing.length ? 'text-red-700' : 'text-green-700'}`}>
                {missing.length ? `${missing.length} bahan belum diisi · tekan "Belum diisi" untuk melihatnya` : 'Semua stok fisik sudah diisi'}
              </p>
              {fixing ? (
                <NextButton onClick={() => { setFixing(false); setQ(''); setStep(3); }}>Selesai, kembali ke cek ulang</NextButton>
              ) : (
                <NextButton onClick={() => setStep(2)}>Lanjut: porsi terjual</NextButton>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <div className="mb-1.5 flex justify-between text-sm">
                <span className="text-slate-600">{portions} porsi · {sold.length} menu</span>
                <span className="font-bold">{formatRupiah(expectedSales)}</span>
              </div>
              <NextButton onClick={() => setStep(3)}>Lanjut: uang &amp; cek</NextButton>
            </>
          )}
          {step === 3 && (
            <>
              <button type="button" className="btn-primary h-12 w-full text-base font-bold" onClick={handleSubmit} disabled={saving || missing.length > 0}>
                {saving ? 'Menyimpan...' : 'Tutup Shift & Hitung Selisih'}
              </button>
              <p className="mt-1 text-center text-[11px] text-slate-500">Isian tersimpan di perangkat ini sampai shift ditutup</p>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}

function SearchAndChips({ id, placeholder, value, onChange, chips, active, onPick }) {
  return (
    <>
      <div className="relative mt-3">
        <svg className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <label htmlFor={id} className="sr-only">{placeholder}</label>
        <input id={id} type="search" placeholder={placeholder} className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 pl-10 pr-3 text-base focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
      <div className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none]">
        {chips.map((c) => {
          const on = c.label === active;
          return (
            <button
              key={c.label}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(c.label)}
              className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-semibold ${
                on ? 'border-brand-600 bg-brand-600 text-white' : `border-slate-200 bg-white ${c.danger ? 'text-red-700' : 'text-slate-700'}`
              }`}
            >
              {c.label}
              {c.count != null && <span className="ml-1 opacity-70">{c.count}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

function NextButton({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} className="btn-primary h-12 w-full text-base font-bold">
      {children}
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </button>
  );
}

function FieldRow({ id, label, value, onChange }) {
  return (
    <>
      <label htmlFor={id} className="text-sm text-slate-700">{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rp</span>
        <input id={id} type="number" inputMode="numeric" min="0" step="1" className="h-11 w-full rounded-lg border border-slate-300 pl-8 pr-2 text-right text-base font-semibold focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500" value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
    </>
  );
}

function SummaryRow({ label, value, tone, badge, onEdit }) {
  const toneCls = tone === 'bad' ? 'text-red-700' : tone === 'good' ? 'text-green-700' : 'text-slate-900';
  return (
    <div className="flex items-center gap-3 py-3 text-sm">
      <span className="flex-1 text-slate-600">{label}</span>
      <span className={`font-bold ${toneCls}`}>{value}</span>
      {badge && <span className={`text-xs font-semibold ${badge[1] === 'good' ? 'text-green-700' : 'text-red-700'}`}>{badge[0]}</span>}
      {onEdit && <button type="button" className="font-semibold text-brand-700" onClick={onEdit}>Ubah</button>}
    </div>
  );
}
