import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LabResultsPage from './LabResultsPage';
import * as api from '../../services/djangoApiService';

const mockParams = new URLSearchParams('report=r1');
jest.mock(
  'react-router-dom',
  () => ({ useSearchParams: () => [mockParams, jest.fn()] }),
  { virtual: true },
);
jest.mock('../../hooks/AuthContext', () => ({ useAuth: () => ({ practiceSession: null }) }));
jest.mock('../../services/djangoApiService', () => ({
  djangoListLabReports: jest.fn(),
  djangoGetLabReport: jest.fn(),
  djangoConfirmLabReport: jest.fn(),
  djangoRejectLabReport: jest.fn(),
  djangoSearchPatientPanel: jest.fn(),
  djangoListLabConnections: jest.fn(),
  djangoListLabProviders: jest.fn(),
  djangoCreateLabConnection: jest.fn(),
  djangoUpdateLabConnection: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;

const report: api.LabReport = {
  id: 'r1',
  status: 'pending_review',
  source: 'hl7v2',
  provider: { code: 'lancet', name: 'Lancet Laboratories' },
  patientId: null,
  patientName: null,
  patientDetails: { family: 'Warrior', given: 'Test', birthDate: '1980-01-01' },
  matchNote: 'No Warrior at this practice matches these details.',
  accession: 'ACC-1',
  collectedAt: '2026-11-12T08:30:00+02:00',
  reportedAt: null,
  documentId: null,
  supersedes: null,
  reviewedAt: null,
  createdAt: '2026-11-13T10:00:00+02:00',
  abnormal: 1,
  results: [
    {
      id: 'x1', analyte: 'hba1c', loinc: '4548-4', name: 'HbA1c', valueNumeric: 8.4, valueComparator: null,
      valueText: null, unit: '%', referenceLow: 4, referenceHigh: 6, referenceText: '4.0 - 6.0', flag: 'H',
      observedAt: null, excluded: false, edited: false,
    },
  ],
};

describe('LabResultsPage', () => {
  beforeEach(() => {
    mocked.djangoListLabReports.mockResolvedValue({ pending: 1, reports: [report] });
    mocked.djangoGetLabReport.mockResolvedValue(report);
    mocked.djangoSearchPatientPanel.mockResolvedValue([
      { patientId: 'p1', displayName: 'Test Warrior', email: '', idNumber: '', fileNumber: 'F1', mrn: '' },
    ]);
    mocked.djangoConfirmLabReport.mockResolvedValue({ ...report, status: 'confirmed' });
  });

  it('needs the Warrior chosen before confirming, and sends edits', async () => {
    render(<LabResultsPage />);
    const confirm = await screen.findByText('Confirm results');
    expect(confirm).toBeDisabled();
    expect(screen.getByText(/The lab sent: Test Warrior, 1980-01-01/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search for the Warrior'), { target: { value: 'Test' } });
    fireEvent.click(await screen.findByText('Test Warrior', { selector: 'button' }));
    fireEvent.change(screen.getByLabelText('HbA1c value'), { target: { value: '8.1' } });
    fireEvent.click(screen.getByText('Confirm results'));

    await waitFor(() =>
      expect(mocked.djangoConfirmLabReport).toHaveBeenCalledWith('r1', {
        patientId: 'p1',
        note: '',
        edits: [{ id: 'x1', valueNumeric: '8.1' }],
      }),
    );
    expect(await screen.findByText('Results confirmed and added to the chart.')).toBeInTheDocument();
  });
});
