import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ClinicAdminPatientsPage from './ClinicAdminPatientsPage';

jest.mock('../../hooks/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../../services/practiceSettingsService', () => ({
  listPracticeClinicians: jest.fn(),
}));
jest.mock('../../services/practicePatientService', () => ({
  bulkAssignPracticePatients: jest.fn(),
  bulkSendPatientAppInvites: jest.fn(),
  invalidateRosterCache: jest.fn(),
  listPracticePatientsPage: jest.fn(),
  updatePracticePatientAssignedDoctor: jest.fn(),
}));
jest.mock('../../services/facilityService', () => ({
  listFacilities: jest.fn(),
}));

const { useAuth } = jest.requireMock('../../hooks/AuthContext') as { useAuth: jest.Mock };
const { listPracticeClinicians } = jest.requireMock('../../services/practiceSettingsService') as {
  listPracticeClinicians: jest.Mock;
};
const { listPracticePatientsPage } = jest.requireMock('../../services/practicePatientService') as {
  listPracticePatientsPage: jest.Mock;
};
const { listFacilities } = jest.requireMock('../../services/facilityService') as {
  listFacilities: jest.Mock;
};

function renderRoster() {
  return render(
    <MemoryRouter>
      <ClinicAdminPatientsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useAuth.mockReturnValue({
    user: { id: 'u1' },
    practiceSession: {
      practice: {
        id: 'p1',
        name: 'Linksfield Clinic',
        clinicCode: 'GARD1',
        orgType: 'clinic',
        timezone: 'Africa/Johannesburg',
      },
      member: {
        uid: 'u1',
        role: 'owner',
        roles: ['owner'],
        permissions: {},
        isClinician: true,
      },
    },
  });
  listPracticePatientsPage.mockResolvedValue({ patients: [], total: 0 });
  listFacilities.mockResolvedValue([]);
});

it('does not surface a missing session while loading clinicians', async () => {
  listPracticeClinicians.mockRejectedValue(new Error('Not signed in'));
  const rejections: unknown[] = [];
  const onRejection = (event: PromiseRejectionEvent) => {
    event.preventDefault();
    rejections.push(event.reason);
  };
  window.addEventListener('unhandledrejection', onRejection);

  renderRoster();

  expect(await screen.findByPlaceholderText('Search name, email, or phone')).toBeInTheDocument();
  await waitFor(() => expect(listPracticeClinicians).toHaveBeenCalledWith('p1'));
  await waitFor(() => expect(listPracticePatientsPage).toHaveBeenCalled());
  expect(screen.queryByText('Not signed in')).not.toBeInTheDocument();
  expect(rejections).toEqual([]);

  window.removeEventListener('unhandledrejection', onRejection);
});
