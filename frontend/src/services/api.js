import axios from 'axios';

const TOKEN_KEY = 'gepukrecon_token';

export const tokenStorage = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  // Server gratis (Render) bisa butuh ±1 menit untuk bangun dari mode tidur
  timeout: Number(import.meta.env.VITE_API_TIMEOUT_MS) || 70000,
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    // Token kedaluwarsa → kembali ke halaman login
    if (error.response?.status === 401 && !error.config.url.includes('/auth/login')) {
      tokenStorage.clear();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(error);
  },
);

/** Ambil pesan error yang ramah dari respons API. */
export function getErrorMessage(error) {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.code === 'ECONNABORTED') return 'Server terlalu lama merespons, coba lagi';
  if (!error.response) return 'Tidak dapat terhubung ke server';
  return 'Terjadi kesalahan, coba lagi';
}

export function getFieldErrors(error) {
  return error.response?.data?.errors || {};
}

// ---- Endpoint ----
export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data.user),
};

export const menuApi = {
  list: (all = false) => api.get('/menus', { params: all ? { all: true } : {} }).then((r) => r.data.data.menus),
  create: (payload) => api.post('/menus', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/menus/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/menus/${id}`).then((r) => r.data),
};

export const stockApi = {
  get: (date) => api.get('/stocks/out', { params: { date } }).then((r) => r.data.data.items),
  save: (payload) => api.post('/stocks/out', payload).then((r) => r.data),
};

export const revenueApi = {
  get: (date) => api.get('/revenues/daily', { params: { date } }).then((r) => r.data.data.revenue),
  save: (payload) => api.post('/revenues/daily', payload).then((r) => r.data),
};

export const reconcileApi = {
  run: (date) => api.post('/reconcile', { date }).then((r) => r.data),
  history: (params) => api.get('/reconcile/history', { params }).then((r) => r.data.data.items),
};

export const forecastApi = {
  predict: (days = 3) => api.get('/ai/predict-stock', { params: { days } }).then((r) => r.data.data),
};

export const dashboardApi = {
  summary: (days = 14) => api.get('/dashboard/summary', { params: { days } }).then((r) => r.data.data),
};

export const ingredientApi = {
  list: () => api.get('/ingredients').then((r) => r.data.data.items),
};

export const shiftApi = {
  current: () => api.get('/shifts/current').then((r) => r.data.data.shift),
  list: (params) => api.get('/shifts', { params }).then((r) => r.data.data.items),
  detail: (id) => api.get(`/shifts/${id}`).then((r) => r.data.data.shift),
  open: (payload) => api.post('/shifts/open', payload).then((r) => r.data),
  preview: (id, payload) => api.post(`/shifts/${id}/preview`, payload).then((r) => r.data.data.preview),
  close: (id, payload) => api.post(`/shifts/${id}/close`, payload).then((r) => r.data),
  verify: (id) => api.post(`/shifts/${id}/verify`).then((r) => r.data),
};

export const aiApi = {
  status: () => api.get('/ai/status').then((r) => r.data.data),
  ingredientForecast: (days = 3) => api.get('/ai/ingredient-forecast', { params: { days } }).then((r) => r.data.data),
  // Gemini bisa butuh lebih dari 15 detik
  createInsight: (payload) => api.post('/ai/insights', payload, { timeout: 45000 }).then((r) => r.data),
  insights: (limit = 5) => api.get('/ai/insights', { params: { limit } }).then((r) => r.data.data.items),
};

export default api;
