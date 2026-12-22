// APIClient (PA3 §4.3.6): every HTTP call from the React app to the FastAPI backend goes
// through here. It attaches the Firebase ID token and turns the contract's error format
// ({ "error": { code, message, details } }) into an ApiError.
import { API_BASE_URL, API_TIMEOUT_MS } from './config';
import { getCurrentIdToken } from './firebase';

export class ApiError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status; // 0 = network error / timeout
    this.code = code;
    this.details = details || {};
  }
}

const STATUS_MESSAGES = {
  401: 'Your session has expired. Please log in again.',
  403: 'You do not have permission to do this.',
  404: 'The requested item was not found.',
  409: 'This action conflicts with the current state of the item.',
  422: 'Some fields are invalid. Please check the form.',
};

function buildQuery(params) {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    search.append(key, String(value));
  });
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export class APIClient {
  /**
   * @param {object} options
   * @param {string} options.baseUrl         e.g. http://localhost:8000/api/v1
   * @param {() => Promise<string|null>} options.tokenProvider  returns the Firebase ID token
   * @param {number} options.timeoutMs
   * @param {typeof fetch} [options.fetchImpl]
   */
  constructor({ baseUrl, tokenProvider, timeoutMs = 60000, fetchImpl } = {}) {
    this.baseUrl = (baseUrl || '').replace(/\/+$/, '');
    this.tokenProvider = tokenProvider || (async () => null);
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
  }

  async request(method, path, { params, body } = {}) {
    const headers = { Accept: 'application/json' };
    const token = await this.tokenProvider();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const doFetch = this.fetchImpl || globalThis.fetch;

    let response;
    try {
      response = await doFetch(`${this.baseUrl}${path}${buildQuery(params)}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (err) {
      const timedOut = err?.name === 'AbortError';
      throw new ApiError(
        0,
        timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
        timedOut
          ? 'The server took too long to respond. Please try again.'
          : 'Cannot reach the server. Check your connection and try again.',
      );
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 204) return null;

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      const err = data?.error;
      throw new ApiError(
        response.status,
        err?.code || 'ERROR',
        err?.message || STATUS_MESSAGES[response.status] || `Request failed (HTTP ${response.status}).`,
        err?.details,
      );
    }
    return data;
  }

  get(path, params) {
    return this.request('GET', path, { params });
  }

  post(path, data) {
    return this.request('POST', path, { body: data ?? {} });
  }

  put(path, data) {
    return this.request('PUT', path, { body: data ?? {} });
  }

  patch(path, data) {
    return this.request('PATCH', path, { body: data ?? {} });
  }

  delete(path) {
    return this.request('DELETE', path);
  }
}

/** Shared client used by the whole app. */
export const apiClient = new APIClient({
  baseUrl: API_BASE_URL,
  tokenProvider: getCurrentIdToken,
  timeoutMs: API_TIMEOUT_MS,
});

/** Picks a human-readable message out of any thrown error. */
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  if (!err) return fallback;
  if (err instanceof ApiError) return err.message || fallback;
  return err.message || fallback;
}
