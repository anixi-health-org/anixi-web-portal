import { patientSearchResultDetail } from './patientSearchResult';
import { mapPatientRecord } from '../services/patientRecordMapper';

describe('patientSearchResultDetail', () => {
  it('shows file number and ID before email', () => {
    expect(
      patientSearchResultDetail({ fileNumber: 'F-10442', idNumber: '8001015009087', email: 'a@b.co' }),
    ).toBe('File F-10442 · ID 8001015009087');
  });

  it('falls back to email when the patient has no identifiers', () => {
    expect(patientSearchResultDetail({ fileNumber: '', idNumber: ' ', email: 'a@b.co' })).toBe('a@b.co');
  });

  it('returns nothing when there is nothing to show', () => {
    expect(patientSearchResultDetail({ fileNumber: '', idNumber: '', email: '' })).toBe('');
  });
});

describe('mapPatientRecord identifiers', () => {
  it('keeps the ID number and file number from the chart', () => {
    const patient = mapPatientRecord(
      'p1',
      {
        idNumber: 'A12345678',
        identificationType: 'passport',
        fileNumber: 'F-1',
      },
      {},
    );
    expect(patient.idNumber).toBe('A12345678');
    expect(patient.identificationType).toBe('passport');
    expect(patient.fileNumber).toBe('F-1');
  });

  it('uses the UniCharts chart number, then the MRN, as the file number', () => {
    expect(mapPatientRecord('p1', { unichartChartId: 'C-9', mrn: 'M-2' }, {}).fileNumber).toBe('C-9');
    expect(mapPatientRecord('p1', { mrn: 'M-2' }, {}).fileNumber).toBe('M-2');
    expect(mapPatientRecord('p1', {}, {}).fileNumber).toBeUndefined();
  });
});
