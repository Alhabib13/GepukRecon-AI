import { z } from 'zod';

const isoDate = z
  .string({ required_error: 'Tanggal wajib diisi' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Tanggal tidak valid');

const id = (label) => z.coerce.number({ invalid_type_error: `${label} tidak valid` }).int(`${label} tidak valid`).positive(`${label} tidak valid`);

// Kosong ('' / null / tidak dikirim) dianggap BELUM DIISI, bukan 0 — supaya stok fisik tidak tercatat 0 karena lupa mengisi.
const emptyToUndefined = (v) => (v === '' || v === null ? undefined : v);

const requiredQty = (label) =>
  z
    .preprocess(
      emptyToUndefined,
      z.coerce.number({ invalid_type_error: `${label} harus berupa angka` }).min(0, `${label} tidak boleh negatif`).optional(),
    )
    .refine((v) => v !== undefined, `${label} wajib diisi`);

const optionalQty = (label) =>
  z.preprocess(
    emptyToUndefined,
    z.coerce.number({ invalid_type_error: `${label} harus berupa angka` }).min(0, `${label} tidak boleh negatif`).optional(),
  );

const optionalMoney = (label) =>
  z.preprocess(
    (v) => (v === '' || v === undefined ? null : v),
    z.coerce.number({ invalid_type_error: `${label} harus berupa angka` }).int(`${label} harus bilangan bulat`).min(0, `${label} tidak boleh negatif`).nullable(),
  );

export const ADJUSTMENT_REASONS = ['rusak', 'retur', 'dikonsumsi_crew', 'tumpah', 'lainnya'];

export const openShiftSchema = z.object({
  code: z.enum(['A', 'B', 'C'], { errorMap: () => ({ message: 'Kode shift harus A, B, atau C' }) }),
  date: isoDate.optional(),
  // Hanya dipakai pada shift PERTAMA (belum ada shift sebelumnya). Selanjutnya stok awal otomatis dari stok fisik shift sebelumnya.
  openingStocks: z.array(z.object({ ingredientId: id('Bahan'), quantity: requiredQty('Stok awal') })).optional(),
});

export const closeShiftSchema = z.object({
  stocks: z
    .array(
      z.object({
        ingredientId: id('Bahan'),
        stockIn: optionalQty('Stok masuk').transform((v) => v ?? 0),
        physicalStock: requiredQty('Stok fisik'),
      }),
      { required_error: 'Data stok wajib diisi' },
    )
    .min(1, 'Data stok wajib diisi'),
  adjustments: z
    .array(
      z.object({
        ingredientId: id('Bahan'),
        quantity: z.coerce.number({ invalid_type_error: 'Jumlah penyesuaian harus berupa angka' }).positive('Jumlah penyesuaian harus lebih dari 0'),
        reason: z.enum(ADJUSTMENT_REASONS, { errorMap: () => ({ message: `Alasan harus salah satu dari: ${ADJUSTMENT_REASONS.join(', ')}` }) }),
        note: z.string().trim().max(300).optional(),
      }),
    )
    .default([]),
  sales: z
    .array(z.object({ menuId: id('Menu'), quantity: z.coerce.number().int('Jumlah porsi harus bilangan bulat').min(0, 'Jumlah porsi tidak boleh negatif') }))
    .default([]),
  cash: z
    .object({
      cashierTotalReported: optionalMoney('Total omset kasir'),
      cashExpected: optionalMoney('Total tunai menurut kasir'),
      cashCounted: optionalMoney('Uang tunai yang dihitung'),
    })
    .default({}),
  note: z.string().trim().max(500).optional(),
});

export const shiftListQuerySchema = z.object({
  status: z.enum(['OPEN', 'CLOSED', 'VERIFIED']).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(30),
});
