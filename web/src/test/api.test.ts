import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api, setTokenProvider } from '../api';
import { resetConfigCache } from '../config';

const originalFetch = global.fetch;

beforeEach(() => {
  resetConfigCache();
});

afterEach(() => {
  global.fetch = originalFetch;
  resetConfigCache();
  vi.restoreAllMocks();
});

describe('api client', () => {
  it('fails cleanly when the backend is not configured', async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('config.json')) {
        return new Response(JSON.stringify({ apiBaseUrl: '' }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    await expect(api.get('/api/me')).rejects.toBeInstanceOf(ApiError);
  });

  it('never sends credentials cookies and attaches the bearer token', async () => {
    setTokenProvider(async () => 'test-token');
    const calls: RequestInit[] = [];
    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith('config.json')) {
        return new Response(JSON.stringify({ apiBaseUrl: 'https://api.test' }), { status: 200 });
      }
      calls.push(init ?? {});
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;

    await api.get('/api/ping');
    expect(calls[0].credentials).toBe('omit');
    const headers = new Headers(calls[0].headers);
    expect(headers.get('Authorization')).toBe('Bearer test-token');
  });
});
