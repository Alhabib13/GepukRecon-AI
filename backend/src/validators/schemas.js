import { z } from 'zod';

const isoDate = z
  .string({ required_error: 'Tanggal wajib diisi' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Tanggal tidak valid');

const nonNegativeInt = (label) =>
  z.coerce
    .number({ invalid_type_error: `${label} harus berupa angka` })
    .int(`${label} harus bilangan bulat`)
    .min(0, `${label} tidak boleh negatif`);

export const loginSchema = z.object({
  username: z.string({ required_error: 'Username wajib diisi' }).trim().min(1, 'Username wajib diisi'),
  password: z.string({ required_error: 'Password wajib diisi' }).min(1, 'Password wajib diisi'),
});

export const menuSchema = z.object({
  name: z.string({ required_error: 'Nama menu wajib diisi' }).trim().min(1, 'Nama menu wajib diisi').max(100),
  category: z.string({ required_error: 'Kategori wajib diisi' }).trim().min(1, 'Kategori wajib diisi').max(50),
  price: nonNegativeInt('Harga'),
  isActive: z.boolean().optional(),
});

export const stockOutSchema = z.object({
  date: isoDate,
  items: z
    .array(
      z.object({
        menuId: z.coerce.number().int().positive('Menu tidak valid'),
        quantity: nonNegativeInt('Jumlah porsi'),
      }),
      { required_error: 'Daftar stok keluar wajib diisi' },
    )
    .min(1, 'Minimal satu menu harus diisi'),
});

export const revenueSchema = z.object({
  date: isoDate,
  amount: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    nonNegativeInt('Omset').optional(),
  ).refine((v) => v !== undefined, 'Kolom omset wajib diisi'),
  note: z.string().trim().max(500).optional(),
});

export const reconcileSchema = z.object({
  date: isoDate,
});

export const dateQuerySchema = z.object({
  date: isoDate.optional(),
});

export const historyQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  status: z.enum(['MATCH', 'DISCREPANCY']).optional(),
  limit: z.coerce.number().int().min(1).max(365).default(30),
});

export const forecastQuerySchema = z.object({
  days: z.coerce.number().int().min(1, 'Minimal 1 hari').max(7, 'Maksimal 7 hari').default(3),
});

export const summaryQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
});

// ---- AI service (prediksi bahan & saran Gen AI) ----
const aiDays = z.coerce
  .number({ invalid_type_error: 'Rentang hari harus berupa angka' })
  .int('Rentang hari harus bilangan bulat')
  .min(1, 'Minimal 1 hari')
  .max(3, 'Maksimal 3 hari')
  .default(3);

export const ingredientForecastQuerySchema = z.object({ days: aiDays });

export const insightSchema = z.object({
  days: aiDays,
  note: z.string().trim().max(300, 'Catatan maksimal 300 karakter').optional(),
});

export const insightListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
