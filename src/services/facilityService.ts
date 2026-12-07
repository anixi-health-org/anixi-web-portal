import { mapFacility, type PracticeFacility } from '../lib/facilityMappers';
import { djangoRequest } from './djangoApiService';

const base = (practiceId: string) => `/api/v1/practices/${encodeURIComponent(practiceId)}`;

export async function listFacilities(practiceId: string): Promise<PracticeFacility[]> {
  const rows = await djangoRequest<Array<Record<string, unknown>>>(`${base(practiceId)}/facilities/`);
  return (rows ?? []).map((row) => mapFacility(row));
}

export async function createFacility(
  practiceId: string,
  payload: { name: string; kind?: string; address?: string; phone?: string; facilityCode?: string },
): Promise<PracticeFacility> {
  const row = await djangoRequest<Record<string, unknown>>(`${base(practiceId)}/facilities/`, {
    method: 'POST',
    body: payload,
  });
  return mapFacility(row);
}

export async function updateFacility(
  practiceId: string,
  facilityId: string,
  payload: Record<string, unknown>,
): Promise<PracticeFacility> {
  const row = await djangoRequest<Record<string, unknown>>(
    `${base(practiceId)}/facilities/${encodeURIComponent(facilityId)}/`,
    { method: 'PATCH', body: payload },
  );
  return mapFacility(row);
}

export async function createDepartment(
  practiceId: string,
  facilityId: string,
  payload: { name: string; kind?: string; bedCount?: number; parentId?: string },
) {
  return djangoRequest<Record<string, unknown>>(
    `${base(practiceId)}/facilities/${encodeURIComponent(facilityId)}/departments/`,
    { method: 'POST', body: payload },
  );
}

export async function updateDepartment(
  practiceId: string,
  facilityId: string,
  departmentId: string,
  payload: { name?: string; kind?: string; bedCount?: number; active?: boolean },
) {
  return djangoRequest<Record<string, unknown>>(
    `${base(practiceId)}/facilities/${encodeURIComponent(facilityId)}/departments/${encodeURIComponent(departmentId)}/`,
    { method: 'PATCH', body: payload },
  );
}

export async function getMemberFacilities(practiceId: string, userId: string): Promise<string[]> {
  const row = await djangoRequest<{ facilityIds?: string[] }>(
    `${base(practiceId)}/members/${encodeURIComponent(userId)}/facilities/`,
  );
  return row.facilityIds ?? [];
}

export async function setMemberFacilities(practiceId: string, userId: string, facilityIds: string[]) {
  return djangoRequest<{ facilityIds: string[] }>(
    `${base(practiceId)}/members/${encodeURIComponent(userId)}/facilities/`,
    { method: 'PUT', body: { facilityIds } },
  );
}
