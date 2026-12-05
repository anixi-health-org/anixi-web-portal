import {
  mapDuplicatePair,
  mapIdentifier,
  mapMerge,
  type DuplicatePair,
  type PatientIdentifier,
  type PatientMerge,
} from '../lib/mpiMappers';
import { djangoRequest } from './djangoApiService';

export async function listPatientIdentifiers(patientId: string, practiceId?: string): Promise<PatientIdentifier[]> {
  const qs = practiceId ? `?practiceId=${encodeURIComponent(practiceId)}` : '';
  const rows = await djangoRequest<Array<Record<string, unknown>>>(
    `/api/v1/patients/${encodeURIComponent(patientId)}/identifiers/${qs}`,
  );
  return (rows ?? []).map((row) => mapIdentifier(row));
}

export async function addPatientIdentifier(
  patientId: string,
  payload: { system: string; value?: string; practiceId?: string; issuer?: string },
): Promise<PatientIdentifier> {
  const row = await djangoRequest<Record<string, unknown>>(
    `/api/v1/patients/${encodeURIComponent(patientId)}/identifiers/`,
    { method: 'POST', body: payload },
  );
  return mapIdentifier(row);
}

export async function listDuplicatePairs(practiceId: string): Promise<DuplicatePair[]> {
  const data = await djangoRequest<{ pairs?: Array<Record<string, unknown>> }>(
    `/api/v1/patients/practice/${encodeURIComponent(practiceId)}/duplicates/`,
  );
  return (data.pairs ?? []).map((row) => mapDuplicatePair(row));
}

export async function previewMerge(
  practiceId: string,
  survivorId: string,
  duplicateId: string,
): Promise<Record<string, number>> {
  const data = await djangoRequest<{ wouldMove?: Record<string, number> }>(
    `/api/v1/patients/practice/${encodeURIComponent(practiceId)}/merges/`,
    { method: 'POST', body: { survivorId, duplicateId, dryRun: true } },
  );
  return data.wouldMove ?? {};
}

export async function runMerge(
  practiceId: string,
  payload: { survivorId: string; duplicateId: string; reason: string },
): Promise<PatientMerge> {
  const row = await djangoRequest<Record<string, unknown>>(
    `/api/v1/patients/practice/${encodeURIComponent(practiceId)}/merges/`,
    { method: 'POST', body: payload },
  );
  return mapMerge(row);
}

export async function undoMerge(practiceId: string, mergeId: string): Promise<void> {
  await djangoRequest(
    `/api/v1/patients/practice/${encodeURIComponent(practiceId)}/merges/${encodeURIComponent(mergeId)}/undo/`,
    { method: 'POST' },
  );
}

export async function listMerges(practiceId: string): Promise<PatientMerge[]> {
  const rows = await djangoRequest<Array<Record<string, unknown>>>(
    `/api/v1/patients/practice/${encodeURIComponent(practiceId)}/merges/`,
  );
  return (rows ?? []).map((row) => mapMerge(row));
}
