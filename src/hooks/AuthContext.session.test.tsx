import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { djangoAccessToken } from '../services/djangoApiService';

jest.mock('../services/authService', () => ({
  getCurrentProfessionalFromSession: jest.fn(),
  loginProfessional: jest.fn(),
  completeProfessionalMfa: jest.fn(),
  logoutDoctor: jest.fn(),
}));

jest.mock('../services/djangoPracticeSession', () => ({
  loadDjangoPracticeSession: jest.fn(),
}));

const { getCurrentProfessionalFromSession, logoutDoctor } = jest.requireMock(
  '../services/authService',
) as {
  getCurrentProfessionalFromSession: jest.Mock;
  logoutDoctor: jest.Mock;
};
const { loadDjangoPracticeSession } = jest.requireMock('../services/djangoPracticeSession') as {
  loadDjangoPracticeSession: jest.Mock;
};

function accessToken(expSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({ exp: expSeconds, user_id: 'u1' }));
  return `${header}.${payload}.sig`;
}

function SessionProbe() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div>loading</div>;
  return <div>{isAuthenticated ? 'signed-in' : 'signed-out'}</div>;
}

const fetchMock = jest.fn();
const originalFetch = global.fetch;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  sessionStorage.setItem(
    'anixi_jwt_access',
    accessToken(Math.floor(Date.now() / 1000) + 3600),
  );
  getCurrentProfessionalFromSession.mockResolvedValue({
    id: 'u1',
    role: 'doctor',
    email: 'doctor@example.com',
  });
  loadDjangoPracticeSession.mockResolvedValue(null);
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: false,
    status: 404,
    headers: { get: () => 'application/json' },
    text: async () => '',
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

it('clears the signed-in user when the refresh cookie is refused', async () => {
  render(
    <AuthProvider>
      <SessionProbe />
    </AuthProvider>,
  );

  expect(await screen.findByText('signed-in')).toBeInTheDocument();

  sessionStorage.setItem(
    'anixi_jwt_access',
    accessToken(Math.floor(Date.now() / 1000) - 120),
  );
  fetchMock.mockResolvedValue({
    ok: false,
    status: 401,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify({ success: false }),
  });

  await act(async () => {
    await expect(djangoAccessToken()).rejects.toThrow('Not signed in');
  });
  await waitFor(() => expect(screen.getByText('signed-out')).toBeInTheDocument());
  expect(logoutDoctor).not.toHaveBeenCalled();
});
