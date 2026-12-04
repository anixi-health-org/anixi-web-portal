import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '../../services/djangoApiService';
import { getDoctorAppointments } from '../../services/appointmentService';
import { NotificationBell } from './NotificationBell';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'doc-1' } }) }));
jest.mock('../../services/appointmentService', () => ({ getDoctorAppointments: jest.fn() }));
jest.mock('../../lib/pendingConfirmations', () => ({ appointmentsPageHref: () => '/appointments?pending=1' }));
jest.mock('../../lib/dashboardAppointmentItems', () => ({ formatAppointmentWhen: () => '' }));
jest.mock('../../services/djangoApiService', () => ({
  djangoListPracticeHandoffs: jest.fn(),
  djangoResolvePracticeHandoff: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;

const row = (overrides: Partial<api.PracticeHandoff>): api.PracticeHandoff => ({
  handoffId: 'h1',
  status: 'open',
  urgency: 'routine',
  routedTo: 'practice',
  createdAt: '2026-12-04T10:00:00+02:00',
  patientId: 'p1',
  patientName: 'Thandi M',
  summary: 'Asked for a person.',
  source: 'patient_request',
  channel: 'app',
  acknowledgedAt: null,
  ...overrides,
});

function renderBell() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NotificationBell />
    </QueryClientProvider>,
  );
}

describe('NotificationBell handoffs', () => {
  beforeEach(() => {
    mockNavigate.mockReset();
    mocked.djangoListPracticeHandoffs.mockReset();
    (getDoctorAppointments as jest.Mock).mockResolvedValue([]);
  });

  it('marks the bell urgent and lists an emergency handoff first', async () => {
    mocked.djangoListPracticeHandoffs.mockResolvedValue([
      row({ handoffId: 'r1', patientName: 'Sipho K', urgency: 'routine' }),
      row({ handoffId: 'e1', patientName: 'Thandi M', urgency: 'emergency', summary: 'Crisis words in chat.' }),
      row({ handoffId: 's1', patientName: 'Seen One', urgency: 'emergency', status: 'acknowledged' }),
    ]);
    renderBell();

    const bell = await screen.findByRole('button', { name: 'Notifications, 1 emergency handoff waiting' });
    expect(bell).toHaveTextContent('2');

    fireEvent.click(bell);
    expect(await screen.findByText(/Emergency: a Warrior needs a person now/)).toBeInTheDocument();
    const emergency = screen.getByTestId('handoff-emergency');
    expect(emergency).toHaveTextContent('Thandi M');
    expect(emergency).toHaveTextContent('Crisis words in chat.');
    const rows = screen.getAllByTestId(/handoff-/);
    expect(rows[0]).toBe(emergency);
    expect(screen.queryByText('Seen One')).not.toBeInTheDocument();

    fireEvent.click(emergency);
    expect(mockNavigate).toHaveBeenCalledWith('/ayah-handoffs');
  });

  it('stays calm when there are only routine handoffs', async () => {
    mocked.djangoListPracticeHandoffs.mockResolvedValue([row({ urgency: 'routine' })]);
    renderBell();
    const bell = screen.getByRole('button', { name: 'Notifications' });
    await waitFor(() => expect(bell).toHaveTextContent('1'));
    fireEvent.click(bell);
    expect(await screen.findByText(/Warriors asking Ayah for a person/)).toBeInTheDocument();
    expect(screen.queryByTestId('handoff-emergency')).not.toBeInTheDocument();
  });
});
