import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ClinicSetupPage from './ClinicSetupPage';

jest.mock('../hooks/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../hooks/useAyahPracticeDrafts', () => ({
  useAyahPracticeDrafts: () => ({ pendingDrafts: [], loadDrafts: jest.fn(), resolveDraft: jest.fn() }),
}));
jest.mock('../services/djangoApiService', () => ({
  djangoAccessToken: async () => 'token',
  djangoPatchDoctorProfile: jest.fn(),
  markClinicOnboardingComplete: jest.fn(),
}));
jest.mock('../components/onboarding/ClinicOnboardingAgent', () => ({ ClinicOnboardingAgent: () => null }));
jest.mock('../components/practice/PracticeMedicalAidOnboardingStep', () => ({
  PracticeMedicalAidOnboardingStep: () => <div>schemes</div>,
}));
jest.mock('../components/onboarding/BulkDoctorInvitePanel', () => ({ BulkDoctorInvitePanel: () => null }));
jest.mock('../components/onboarding/BulkPatientImportPanel', () => ({ BulkPatientImportPanel: () => null }));

const { useAuth } = jest.requireMock('../hooks/AuthContext') as { useAuth: jest.Mock };

const catalogue = [
  {
    key: 'patients',
    name: 'Patients',
    category: 'core',
    required: true,
    defaultFor: [],
  },
  {
    key: 'front_desk',
    name: 'Front desk',
    category: 'clinic',
    required: false,
    defaultFor: ['solo', 'clinic', 'hospital'],
  },
  {
    key: 'telehealth',
    name: 'Telemedicine',
    category: 'connected',
    required: false,
    defaultFor: ['solo', 'clinic', 'hospital'],
  },
  {
    key: 'wards',
    name: 'Wards',
    category: 'hospital',
    required: false,
    defaultFor: ['hospital'],
  },
];

function doctorSession(practice?: Record<string, unknown>) {
  useAuth.mockReturnValue({
    user: { id: 'doc-1', role: 'doctor', displayName: 'Dr One', country: 'ZA' },
    practiceSession: practice ? { practice } : null,
    clinicOnboardingComplete: false,
    refreshPracticeSession: jest.fn(),
    refreshUser: jest.fn(),
  });
}

beforeEach(() => {
  process.env.REACT_APP_ANIXI_API_URL = 'http://api.test';
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ success: true, data: catalogue }),
  }) as unknown as typeof fetch;
});

it('builds the checklist from the catalogue and locks telemedicine', async () => {
  doctorSession();
  render(
    <MemoryRouter>
      <ClinicSetupPage />
    </MemoryRouter>,
  );

  expect(await screen.findByRole('checkbox', { name: 'Front desk' })).toBeChecked();
  expect(screen.queryByRole('checkbox', { name: 'Wards' })).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox', { name: 'Patients' })).not.toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Telemedicine' })).toBeDisabled();

  fireEvent.click(screen.getByRole('radio', { name: /Hospital/ }));

  expect(screen.getByRole('checkbox', { name: 'Wards' })).toBeChecked();
  expect(screen.getByText(/plus wards, theatre, emergency, and discharge/)).toBeInTheDocument();
});

it('sends an existing clinic to the Modules page instead of changing modules', async () => {
  doctorSession({
    id: 'p1',
    ownerId: 'doc-1',
    name: 'AfriMed',
    timezone: 'Africa/Johannesburg',
    locations: [],
    orgType: 'clinic',
  });
  render(
    <MemoryRouter>
      <ClinicSetupPage />
    </MemoryRouter>,
  );

  expect(await screen.findByText('schemes')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clinic details' }));
  expect(screen.getByRole('link', { name: 'Modules page' })).toHaveAttribute('href', '/clinic/settings/modules');
  expect(screen.queryByRole('checkbox', { name: 'Front desk' })).not.toBeInTheDocument();
});
