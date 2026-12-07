import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ClinicModulesPage from './ClinicModulesPage';

jest.mock('../hooks/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/djangoApiService', () => ({ djangoAccessToken: async () => 'token' }));

const { useAuth } = jest.requireMock('../hooks/AuthContext') as { useAuth: jest.Mock };

const modules = [
  {
    key: 'patients',
    name: 'Patients',
    summary: 'Files',
    category: 'core',
    required: true,
    status: 'active',
    defaultFor: [],
    dependsOn: [],
  },
  {
    key: 'front_desk',
    name: 'Front desk',
    summary: 'Queue',
    category: 'clinic',
    required: false,
    status: 'active',
    defaultFor: ['solo', 'clinic', 'hospital'],
    dependsOn: [],
  },
  {
    key: 'imaging',
    name: 'Imaging',
    summary: 'Pictures',
    category: 'clinic',
    required: false,
    status: 'off',
    defaultFor: [],
    dependsOn: [],
  },
  {
    key: 'adt',
    name: 'Admissions and beds',
    summary: 'Beds',
    category: 'hospital',
    required: false,
    status: 'off',
    defaultFor: ['hospital'],
    dependsOn: [],
  },
  {
    key: 'wards',
    name: 'Wards',
    summary: 'Nursing',
    category: 'hospital',
    required: false,
    status: 'off',
    defaultFor: ['hospital'],
    dependsOn: ['adt'],
  },
];

beforeEach(() => {
  process.env.REACT_APP_ANIXI_API_URL = 'http://api.test';
  useAuth.mockReturnValue({
    practiceSession: { practice: { id: 'p1', orgType: 'clinic' } },
    refreshPracticeSession: jest.fn(),
    isAuthenticated: true,
  });
});

it('switches practice type without a request, then adds one module', async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, data: { modules } }),
  });
  global.fetch = fetchMock as unknown as typeof fetch;

  render(
    <MemoryRouter>
      <ClinicModulesPage />
    </MemoryRouter>,
  );

  expect(await screen.findByRole('article', { name: 'Front desk' })).toBeInTheDocument();
  expect(screen.queryByRole('article', { name: 'Wards' })).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][1]?.method).toBeUndefined();

  fireEvent.click(screen.getByRole('radio', { name: /Hospital/ }));

  expect(screen.getByRole('article', { name: 'Wards' })).toBeInTheDocument();
  expect(screen.getByText('Also adds: Admissions and beds')).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);

  fireEvent.click(within(screen.getByRole('article', { name: 'Imaging' })).getByRole('button', { name: 'Add to clinic' }));

  await waitFor(() => expect(fetchMock.mock.calls.some((call) => call[1]?.method === 'PATCH')).toBe(true));
  const patch = fetchMock.mock.calls.find((call) => call[1]?.method === 'PATCH');
  expect(JSON.parse(String(patch?.[1].body))).toEqual({ action: 'enable', key: 'imaging' });
  expect(fetchMock.mock.calls.filter((call) => call[1]?.method === 'PATCH')).toHaveLength(1);
});
