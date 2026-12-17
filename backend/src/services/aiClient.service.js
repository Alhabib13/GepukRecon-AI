import { env } from '../config/env.js';

/** Kegagalan memanggil AI service; `message` sudah ramah untuk ditampilkan ke pengguna. */
export class AiServiceError extends Error {
  constructor(message, { cause, status } = {}) {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
    if (cause) this.cause = cause;
  }
}

export const isAiConfigured = () => Boolean(env.ai.serviceUrl);

/**
 * Panggil AI service (FastAPI tim AI Engineering). Melempar AiServiceError untuk semua kegagalan
 * (belum diatur, timeout, tidak terjangkau, HTTP error, respons bukan JSON) agar pemanggil bisa beralih ke cadangan.
 */
export async function callAi(path, { method = 'GET', body, timeoutMs = env.ai.forecastTimeoutMs, fetchImpl = fetch } = {}) {
  if (!isAiConfigured()) throw new AiServiceError('AI service belum diatur (AI_SERVICE_URL kosong)');

  let res;
  try {
    res = await fetchImpl(`${env.ai.serviceUrl}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        // Token bersama dengan AI service (wajib saat online, lihat AI_SERVICE_TOKEN)
        ...(env.ai.serviceToken ? { 'X-Service-Token': env.ai.serviceToken } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      throw new AiServiceError(`AI service tidak merespons dalam ${Math.max(1, Math.round(timeoutMs / 1000))} detik`, { cause: err });
    }
    throw new AiServiceError('AI service tidak dapat dihubungi', { cause: err });
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    // ditangani di bawah
  }
  if (!res.ok) {
    const detail = typeof data?.detail === 'string' ? `: ${data.detail}` : '';
    throw new AiServiceError(`AI service mengembalikan HTTP ${res.status}${detail}`, { status: res.status });
  }
  if (data === null || typeof data !== 'object') throw new AiServiceError('Format respons AI service tidak valid');
  return data;
}

export const aiApi = {
  health: (opts) => callAi('/health', opts),
  modelMetrics: (opts) => callAi('/api/v1/ai/model-metrics', opts),
  predictFromHistory: (payload, opts) => callAi('/api/v1/ai/predict-from-history', { method: 'POST', body: payload, ...opts }),
  generateInsight: (payload, opts) =>
    callAi('/api/v1/ai/generate-insight', { method: 'POST', body: payload, timeoutMs: env.ai.insightTimeoutMs, ...opts }),
};
