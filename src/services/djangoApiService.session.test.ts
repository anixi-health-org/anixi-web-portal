import { API_BASE } from '../lib/runtimeConfig';
import {
  SessionUnavailableError,
  djangoAccessToken,
  onSessionEnded,
} from './djangoApiService';

function accessToken(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ exp: expSeconds, user_id: 'u1' }));
  return `${header}.${payload}.sig`;
}

function expiredAccessToken(): string {
  return accessToken(Math.floor(Date.now() / 1000) - 120);
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

const fetchMock = jest.fn();
const originalFetch = global.fetch;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem('anixi_jwt_access', expiredAccessToken());
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

it('renews an expired access token from the refresh cookie', async () => {
  const renewed = accessToken(Math.floor(Date.now() / 1000) + 3600);
  const ended = jest.fn();
  const unsubscribe = onSessionEnded(ended);
  fetchMock.mockResolvedValue(
    jsonResponse(200, { success: true, data: { access: renewed } }),
  );

  await expect(djangoAccessToken()).resolves.toBe(renewed);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe(`${API_BASE}/api/v1/auth/refresh/`);
  expect(init.method).toBe('POST');
  expect(init.credentials).toBe('include');
  expect(init.body).toBe('{}');
  expect(localStorage.getItem('anixi_jwt_refresh')).toBeNull();
  expect(ended).not.toHaveBeenCalled();
  unsubscribe();
});

it('signs the session out when the refresh cookie is refused', async () => {
  const ended = jest.fn();
  const unsubscribe = onSessionEnded(ended);
  fetchMock.mockResolvedValue(jsonResponse(401, { success: false, error: 'Refresh was refused.' }));

  await expect(djangoAccessToken()).rejects.toThrow('Not signed in');

  expect(ended).toHaveBeenCalledTimes(1);
  expect(sessionStorage.getItem('anixi_jwt_access')).toBeNull();
  expect(localStorage.getItem('anixi_jwt_access')).toBeNull();
  unsubscribe();
});

it('keeps the session when the refresh request cannot reach the API', async () => {
  const ended = jest.fn();
  const unsubscribe = onSessionEnded(ended);
  const stored = sessionStorage.getItem('anixi_jwt_access');
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

  try {
    await expect(djangoAccessToken()).rejects.toBeInstanceOf(SessionUnavailableError);
  } finally {
    warn.mockRestore();
  }

  expect(ended).not.toHaveBeenCalled();
  expect(sessionStorage.getItem('anixi_jwt_access')).toBe(stored);
  unsubscribe();
});
