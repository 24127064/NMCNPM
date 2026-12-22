// APIClient – attaches the Firebase ID token and maps the contract's error format (PA3 §4.3.6).
import { describe, expect, it, vi } from 'vitest';
import { ApiError, APIClient } from './apiClient';

function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
}

function client(fetchImpl, token = 'id-token') {
  return new APIClient({ baseUrl: 'http://api.test/api/v1/', tokenProvider: async () => token, timeoutMs: 1000, fetchImpl });
}

describe('APIClient', () => {
  it('sends the Firebase ID token as a Bearer header and skips empty query params', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { items: [] }));
    const data = await client(fetchImpl).get('/reports', { page: 2, q: '', type: undefined, category: 'Keys' });

    expect(data).toEqual({ items: [] });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('http://api.test/api/v1/reports?page=2&category=Keys');
    expect(init.headers.Authorization).toBe('Bearer id-token');
    expect(init.method).toBe('GET');
  });

  it('sends no Authorization header when signed out', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {}));
    await client(fetchImpl, null).get('/reports');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('serialises JSON bodies', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(201, { claim_id: 'c1' }));
    await client(fetchImpl).post('/reports/r1/claims', { answer: 'x' });
    const init = fetchImpl.mock.calls[0][1];
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ answer: 'x' });
  });

  it('returns null for 204 No Content', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 204, text: async () => '' });
    await expect(client(fetchImpl).delete('/reports/r1')).resolves.toBeNull();
  });

  it('turns the standard error body into an ApiError', async () => {
    const body = { error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: { student_id: 'bad' } } };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(422, body));
    const err = await client(fetchImpl).post('/x', {}).catch((e) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: 'VALIDATION_ERROR', message: 'Request validation failed', details: { student_id: 'bad' } });
  });

  it('TC-51: surfaces HTTP 403 for a student calling an admin endpoint', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(403, { error: { code: 'FORBIDDEN', message: 'Admin role required' } }));
    await expect(client(fetchImpl).patch('/claims/c1/review', { decision: 'Approved' })).rejects.toMatchObject({ status: 403 });
  });

  it('reports network failures with status 0', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(client(fetchImpl).get('/health')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
