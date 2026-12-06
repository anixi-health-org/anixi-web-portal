import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import PracticeOutcomesPage from './PracticeOutcomesPage';
import { clearClinicPageCache } from '../../lib/clinicPageCache';
import { djangoGetPracticeOutcomes, type PracticeOutcomeRecord } from '../../services/djangoApiService';

jest.mock('../../services/djangoApiService', () => ({ djangoGetPracticeOutcomes: jest.fn() }));
jest.mock('../../hooks/AuthContext', () => ({
  useAuth: () => ({ practiceSession: { practice: { id: 'p1' } } }),
}));
jest.mock(
  'react-router-dom',
  () => ({
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  }),
  { virtual: true },
);

const month = (key: string, controlled: number, withReadings: number, current = false) => ({
  month: key,
  current,
  patients: 40,
  withReadings,
  controlled,
  aboveTarget: withReadings - controlled,
  newlyControlled: 2,
  controlRate: withReadings ? controlled / withReadings : null,
  readingCoverage: withReadings / 40,
});

const record: PracticeOutcomeRecord = {
  practice: { id: 'p1', name: 'Test Clinic' },
  condition: 'hypertension',
  definition: 'At target: latest reading below 140/90.',
  threshold: { systolic: 140, diastolic: 90 },
  months: [month('2026-09', 0, 0), month('2026-10', 12, 20), month('2026-11', 15, 20, true)],
  ayah: [
    { month: '2026-11', warriorsOnWhatsApp: 7, readingsOnWhatsApp: 11, reviewsDrafted: 3, reviewsApproved: 2, reviewsRejected: 1 },
  ],
  aboveTarget: [
    {
      patientId: 'w1',
      displayName: 'Test Patient',
      systolic: 162,
      diastolic: 98,
      recordedAt: '2026-11-14T08:00:00+02:00',
      ayah: 'Review waiting for the doctor',
      reviewDraftId: 'd1',
    },
  ],
  drafts: {
    daysBack: 90,
    decided: 0,
    approvedUnchanged: 0,
    approvedEdited: 0,
    rejected: 0,
    unchangedRate: null,
    medianMinutesToDecide: null,
    pending: 1,
  },
};

describe('PracticeOutcomesPage', () => {
  beforeEach(() => {
    clearClinicPageCache();
  });

  it('shows the headline, the named list, and no 0% for months without readings', async () => {
    (djangoGetPracticeOutcomes as jest.Mock).mockResolvedValue(record);
    render(
      <PracticeOutcomesPage />,
    );
    expect((await screen.findAllByText('75%')).length).toBe(2);
    expect(screen.getByText('Test Patient')).toBeInTheDocument();
    expect(screen.getByText('Review waiting for the doctor')).toBeInTheDocument();
    expect(screen.getByText('No drafts decided yet.')).toBeInTheDocument();
    expect(screen.getAllByText('No data').length).toBeGreaterThan(0);
    expect(screen.queryByText('0%')).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByLabelText('October 2026: 60% at target'));
    expect(screen.getByText('12 of 20 with a recent reading')).toBeInTheDocument();
  });

  it('hides names from people who cannot read charts', async () => {
    (djangoGetPracticeOutcomes as jest.Mock).mockResolvedValue({ ...record, aboveTarget: null });
    render(
      <PracticeOutcomesPage />,
    );
    expect(await screen.findByText('Names are shown to clinicians who can read patient charts.')).toBeInTheDocument();
    expect(screen.queryByText('Test Patient')).not.toBeInTheDocument();
  });
});
