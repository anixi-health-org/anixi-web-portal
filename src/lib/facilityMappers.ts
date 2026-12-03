export type FacilityDepartment = {
  id: string;
  facilityId: string;
  parentId: string | null;
  name: string;
  kind: string;
  bedCount: number;
  active: boolean;
};

export type PracticeFacility = {
  id: string;
  practiceId: string;
  name: string;
  kind: string;
  facilityCode: string;
  address: string;
  phone: string;
  country: string;
  timezone: string;
  active: boolean;
  departments: FacilityDepartment[];
};

export function mapDepartment(raw: Record<string, unknown>): FacilityDepartment {
  return {
    id: String(raw.id || ''),
    facilityId: String(raw.facilityId || ''),
    parentId: raw.parentId ? String(raw.parentId) : null,
    name: String(raw.name || ''),
    kind: String(raw.kind || ''),
    bedCount: Number(raw.bedCount || 0),
    active: raw.active !== false,
  };
}

export function mapFacility(raw: Record<string, unknown>): PracticeFacility {
  const departments = Array.isArray(raw.departments)
    ? raw.departments.map((row) => mapDepartment((row || {}) as Record<string, unknown>))
    : [];
  return {
    id: String(raw.id || ''),
    practiceId: String(raw.practiceId || ''),
    name: String(raw.name || ''),
    kind: String(raw.kind || 'clinic'),
    facilityCode: String(raw.facilityCode || ''),
    address: String(raw.address || ''),
    phone: String(raw.phone || ''),
    country: String(raw.country || ''),
    timezone: String(raw.timezone || 'Africa/Johannesburg'),
    active: raw.active !== false,
    departments,
  };
}
