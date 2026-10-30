import type { DjangoPatientSearchResult } from '../services/djangoApiService';

/** Second line of a search hit: file number and ID first, so staff can tell namesakes apart. */
export function patientSearchResultDetail(
  row: Pick<DjangoPatientSearchResult, 'fileNumber' | 'idNumber' | 'email'>,
): string {
  const parts = [
    row.fileNumber?.trim() ? `File ${row.fileNumber.trim()}` : '',
    row.idNumber?.trim() ? `ID ${row.idNumber.trim()}` : '',
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' · ');
  return row.email?.trim() || '';
}
