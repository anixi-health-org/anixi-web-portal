import { djangoRequest } from './djangoApiService';
import { toPrescriptionItem, type PrescriptionItem } from '../lib/prescriptionItems';

/** Standalone prescriptions (anixi-backend apps/prescriptions), separate from consultation notes. */

export type PrescriptionStatus = 'draft' | 'issued' | 'cancelled';

export type StandalonePrescription = {
  id: string;
  patientId: string;
  prescriberId: string;
  prescriberName: string;
  practiceId: string | null;
  practiceName: string | null;
  appointmentId: string | null;
  items: PrescriptionItem[];
  notes: string;
  icd10Codes: string[];
  nappiCodes: string[];
  status: PrescriptionStatus;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancelledReason: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PrescriptionDraftInput = {
  items: PrescriptionItem[];
  notes: string;
  icd10Codes: string[];
  nappiCodes: string[];
  appointmentId?: string | null;
};

type ApiPrescription = Omit<StandalonePrescription, 'items'> & { items?: unknown[] };

function mapPrescription(raw: ApiPrescription): StandalonePrescription {
  return {
    ...raw,
    items: Array.isArray(raw.items) ? raw.items.map(toPrescriptionItem) : [],
    icd10Codes: Array.isArray(raw.icd10Codes) ? raw.icd10Codes : [],
    nappiCodes: Array.isArray(raw.nappiCodes) ? raw.nappiCodes : [],
    notes: raw.notes ?? '',
    cancelledReason: raw.cancelledReason ?? '',
  };
}

const BASE = '/api/v1/prescriptions';

export async function listPatientPrescriptions(patientId: string): Promise<StandalonePrescription[]> {
  const rows = await djangoRequest<ApiPrescription[]>(`${BASE}/patients/${encodeURIComponent(patientId)}/`);
  return (rows ?? []).map(mapPrescription);
}

export async function getPrescription(prescriptionId: string): Promise<StandalonePrescription> {
  const row = await djangoRequest<ApiPrescription>(`${BASE}/${encodeURIComponent(prescriptionId)}/`);
  return mapPrescription(row);
}

/** Keep one draft per appointment: update it when the consult script changes, otherwise create it. */
export async function upsertAppointmentPrescriptionDraft(
  patientId: string,
  appointmentId: string,
  input: Omit<PrescriptionDraftInput, 'appointmentId'>,
): Promise<StandalonePrescription> {
  const existing = await listPatientPrescriptions(patientId);
  const draft = existing.find(
    (rx) => rx.appointmentId === appointmentId && rx.status === 'draft',
  );
  if (draft) {
    return updatePrescriptionDraft(draft.id, input);
  }
  return createPrescriptionDraft(patientId, { ...input, appointmentId });
}

export async function createPrescriptionDraft(
  patientId: string,
  input: PrescriptionDraftInput,
): Promise<StandalonePrescription> {
  const row = await djangoRequest<ApiPrescription>(`${BASE}/patients/${encodeURIComponent(patientId)}/`, {
    method: 'POST',
    body: input,
  });
  return mapPrescription(row);
}

export async function updatePrescriptionDraft(
  prescriptionId: string,
  input: Partial<PrescriptionDraftInput>,
): Promise<StandalonePrescription> {
  const row = await djangoRequest<ApiPrescription>(`${BASE}/${encodeURIComponent(prescriptionId)}/`, {
    method: 'PATCH',
    body: input,
  });
  return mapPrescription(row);
}

export async function issuePrescription(prescriptionId: string): Promise<StandalonePrescription> {
  const row = await djangoRequest<ApiPrescription>(`${BASE}/${encodeURIComponent(prescriptionId)}/issue/`, {
    method: 'POST',
  });
  return mapPrescription(row);
}

export async function cancelPrescription(prescriptionId: string, reason: string): Promise<StandalonePrescription> {
  const row = await djangoRequest<ApiPrescription>(`${BASE}/${encodeURIComponent(prescriptionId)}/cancel/`, {
    method: 'POST',
    body: { reason },
  });
  return mapPrescription(row);
}
