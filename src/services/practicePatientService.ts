import {
  djangoAssignPracticePatient,
  djangoBulkAssignPracticePatients,
  djangoBulkPatientAppInvites,
  djangoGetPracticePatientAccount,
  djangoListPracticePatients,
  djangoPatchPracticePatientAccount,
  type DjangoPracticePatient,
} from './djangoApiService';
import { sanitizeContactEmail } from '../lib/contactEmail';
import { invalidateRosterCache } from '../lib/clinicPageCache';
import { invalidateDoctorPatientPanelCache } from './patientManagementService';
import type { Patient } from '../types';

export type PracticePatientQuery = {
  q?: string;
  page?: number;
  limit?: number;
  facilityId?: string;
};

export type PracticePatientPage = {
  patients: Patient[];
  total: number;
  page: number;
  limit: number;
};

function mapPracticePatient(row: DjangoPracticePatient, practiceId: string): Patient {
  return {
    id: row.patientId,
    email: sanitizeContactEmail(row.email),
    displayName: (row.displayName || '').trim(),
    photoURL: row.profileImageUrl?.trim() || undefined,
    unichartChartName: row.unichartChartName?.trim() || undefined,
    phoneNumber: row.phoneNumber || undefined,
    idNumber: row.idNumber || undefined,
    identificationType: row.identificationType,
    fileNumber: row.fileNumber || row.chartId || row.mrn || undefined,
    phoneE164: row.phoneE164 || undefined,
    whatsappStatus: row.whatsappStatus,
    role: 'patient' as const,
    practiceId: row.practiceId ?? practiceId,
    assignedDoctorId: row.assignedDoctorId ?? undefined,
    rosterStatus: row.status,
    activationCode: row.activationCode ?? undefined,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

/**
 * Practice-level patient pool. Always paginated; never load the full clinic roster.
 */
export const listPracticePatientsPage = async (
  practiceId: string,
  query: PracticePatientQuery = {},
): Promise<PracticePatientPage> => {
  const result = await djangoListPracticePatients(practiceId, query);
  return {
    patients: result.rows.map((row) => mapPracticePatient(row, practiceId)),
    total: result.total,
    page: result.page,
    limit: result.limit,
  };
};

export { invalidateRosterCache };

export const listPracticePatients = async (
  practiceId: string,
  query: PracticePatientQuery = {},
): Promise<Patient[]> => {
  const page = await listPracticePatientsPage(practiceId, query);
  return page.patients;
};

export const updatePracticePatientAssignedDoctor = async (
  practiceId: string,
  patientId: string,
  assignedDoctorId: string | null,
): Promise<void> => {
  await djangoAssignPracticePatient(practiceId, patientId, assignedDoctorId);
  invalidateRosterCache(practiceId);
  invalidateDoctorPatientPanelCache();
};

export const bulkSendPatientAppInvites = async (
  practiceId: string,
  payload: {
    channels?: 'whatsapp' | 'email' | 'whatsapp_and_email';
    patientIds?: string[];
    allMatching?: boolean;
    q?: string;
    dryRun?: boolean;
  },
) => djangoBulkPatientAppInvites(practiceId, payload);

export const bulkAssignPracticePatients = async (
  practiceId: string,
  payload: {
    assignedDoctorId: string | null;
    patientIds?: string[];
    allMatching?: boolean;
    q?: string;
  },
) => {
  const result = await djangoBulkAssignPracticePatients(practiceId, payload);
  invalidateRosterCache(practiceId);
  invalidateDoctorPatientPanelCache();
  return result;
};

export const getPracticePatientAccount = async (
  practiceId: string,
  patientId: string,
): Promise<DjangoPracticePatient> => djangoGetPracticePatientAccount(practiceId, patientId);

export const updatePracticePatientAccount = async (
  practiceId: string,
  patientId: string,
  patch: Record<string, unknown>,
): Promise<DjangoPracticePatient> => {
  const updated = await djangoPatchPracticePatientAccount(practiceId, patientId, patch);
  invalidateDoctorPatientPanelCache();
  return updated;
};
