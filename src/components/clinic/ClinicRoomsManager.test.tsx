import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ClinicRoomsManager } from './ClinicRoomsManager';
import { getPracticeWideAppointments } from '../../services/appointmentService';
import { getPracticeDashboardStats } from '../../services/practiceDashboardService';
import type { Practice } from '../../types';

jest.mock('../../services/appointmentService', () => ({
  getPracticeWideAppointments: jest.fn(),
}));
jest.mock('../../services/practiceDashboardService', () => ({
  getPracticeDashboardStats: jest.fn(),
}));
jest.mock('../../services/queueService', () => ({
  isTodayAppointment: () => false,
}));

const practice = {
  id: 'p1',
  name: 'Dr. Garda Cardiology Practice',
  timezone: 'Africa/Johannesburg',
  locations: [{ id: 'loc1', name: 'Linksfield Clinic', type: 'clinic' }],
  rooms: [],
} as Practice;

beforeEach(() => {
  (getPracticeDashboardStats as jest.Mock).mockResolvedValue({ roomUtilizationToday: {} });
  (getPracticeWideAppointments as jest.Mock).mockResolvedValue([]);
});

async function renderRooms() {
  render(
    <MemoryRouter>
      <ClinicRoomsManager practice={practice} canManage onPracticeUpdated={async () => undefined} />
    </MemoryRouter>,
  );
  await waitFor(() => expect(getPracticeDashboardStats).toHaveBeenCalled());
}

it('keeps bulk import off the page until Add room is chosen', async () => {
  await renderRooms();

  expect(screen.queryByText('1. Download CSV template')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Add room' }));

  const chooser = screen.getByRole('dialog', { name: 'Add a room' });
  expect(chooser).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Add a single room/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Bulk import/ })).toBeInTheDocument();
  expect(screen.queryByText('1. Download CSV template')).not.toBeInTheDocument();
});

it('opens a large form after choosing a single room', async () => {
  await renderRooms();
  fireEvent.click(screen.getByRole('button', { name: 'Add room' }));
  fireEvent.click(screen.getByRole('button', { name: /Add a single room/ }));

  expect(screen.queryByRole('dialog', { name: 'Add a room' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: 'New room' })).toBeInTheDocument();
  expect(screen.getByPlaceholderText('e.g. Surgery Room 1')).toBeInTheDocument();
});

it('opens the import steps after choosing bulk import', async () => {
  await renderRooms();
  fireEvent.click(screen.getByRole('button', { name: 'Add room' }));
  fireEvent.click(screen.getByRole('button', { name: /Bulk import/ }));

  expect(screen.queryByRole('dialog', { name: 'Add a room' })).not.toBeInTheDocument();
  const dialog = screen.getByRole('dialog', { name: 'Bulk import rooms' });
  expect(dialog).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download template' })).toBeInTheDocument();
  expect(screen.getByText('2. Upload filled CSV')).toBeInTheDocument();
});
