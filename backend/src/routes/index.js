import { Router } from 'express';
import { asyncHandler as h } from '../utils/ApiError.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import * as s from '../validators/schemas.js';
import * as auth from '../controllers/auth.controller.js';
import * as menu from '../controllers/menu.controller.js';
import * as stock from '../controllers/stock.controller.js';
import * as revenue from '../controllers/revenue.controller.js';
import * as recon from '../controllers/reconciliation.controller.js';
import * as forecast from '../controllers/forecast.controller.js';
import * as dashboard from '../controllers/dashboard.controller.js';
import * as ai from '../controllers/ai.controller.js';
import * as ingredient from '../controllers/ingredient.controller.js';
import * as shift from '../controllers/shift.controller.js';
import * as shiftSchemas from '../validators/shiftSchemas.js';

const router = Router();
const KEPALA = 'kepala_toko';

router.get('/health', (_req, res) => res.json({ status: 'success', message: 'GepukRecon API berjalan' }));

// Auth
router.post('/auth/login', validate(s.loginSchema), h(auth.login));
router.get('/auth/me', authenticate, h(auth.me));

// Semua endpoint di bawah ini wajib login
router.use(authenticate);

// Master menu
router.get('/menus', h(menu.list));
router.post('/menus', authorize(KEPALA), validate(s.menuSchema), h(menu.create));
router.put('/menus/:id', authorize(KEPALA), validate(s.menuSchema), h(menu.update));
router.delete('/menus/:id', authorize(KEPALA), h(menu.remove));

// Input harian (crew & kepala toko)
router.post('/stocks/out', validate(s.stockOutSchema), h(stock.saveStockOut));
router.get('/stocks/out', validate(s.dateQuerySchema, 'query'), h(stock.getStockOut));
router.post('/revenues/daily', validate(s.revenueSchema), h(revenue.saveRevenue));
router.get('/revenues/daily', validate(s.dateQuerySchema, 'query'), h(revenue.getRevenue));

// Rekonsiliasi
router.post('/reconcile', validate(s.reconcileSchema), h(recon.reconcile));
router.get('/reconcile/history', validate(s.historyQuerySchema, 'query'), h(recon.history));
router.get('/reconcile/:date', h(recon.detail));

// AI prediksi stok & dashboard
router.get('/ai/predict-stock', validate(s.forecastQuerySchema, 'query'), h(forecast.predictStock));

// Integrasi AI service (model prediksi per bahan & saran Gen AI)
router.get('/ai/status', h(ai.status));
router.get('/ai/ingredient-forecast', validate(s.ingredientForecastQuerySchema, 'query'), h(ai.ingredientForecast));
router.post('/ai/insights', authorize(KEPALA), validate(s.insightSchema), h(ai.createInsight));
router.get('/ai/insights', authorize(KEPALA), validate(s.insightListQuerySchema, 'query'), h(ai.listInsights));
router.get('/dashboard/summary', authorize(KEPALA), validate(s.summaryQuerySchema, 'query'), h(dashboard.summary));

// Bahan & rekonsiliasi per shift
router.get('/ingredients', h(ingredient.list));
router.get('/shifts/current', h(shift.current));
router.get('/shifts', validate(shiftSchemas.shiftListQuerySchema, 'query'), h(shift.list));
router.post('/shifts/open', validate(shiftSchemas.openShiftSchema), h(shift.open));
router.get('/shifts/:id', h(shift.detail));
router.post('/shifts/:id/preview', validate(shiftSchemas.closeShiftSchema), h(shift.preview));
router.post('/shifts/:id/close', validate(shiftSchemas.closeShiftSchema), h(shift.close));
router.post('/shifts/:id/verify', h(shift.verify));

export default router;
