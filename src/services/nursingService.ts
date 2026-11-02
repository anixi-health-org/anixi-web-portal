/**
 * Nursing agency module: agencies that supply nurses to the practice, their nurse pool,
 * shift bookings and the monthly hours summary. Backed by /api/v1/nursing/.
 */
import { djangoRequest } from './djangoApiService';
import type { NurseShiftStatus } from '../lib/nursingShifts';

export type NurseCategory =
  | 'registered_nurse'
  | 'enrolled_nurse'
  | 'enrolled_nursing_auxiliary'
  | 'other';

export const NURSE_CATEGORY_LABELS: Record<NurseCategory, string> = {
  registered_nurse: 'Registered nurse',
  enrolled_nurse: 'Enrolled nurse',
  enrolled_nursing_auxiliary: 'Enrolled nursing auxiliary',
  other: 'Other',
};

export type NursingAccess = {
  canManage: boolean;
  canViewAgencies: boolean;
  canViewShifts: boolean;
  canRequestShifts: boolean;
  canViewSummary: boolean;
  canViewNurseContacts: boolean;
};

export type NursingAgency = {
  id: string;
  practiceId: string;
  name: string;
  active: boolean;
  hourlyRateCents: number | null;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  notes?: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AgencyNurse = {
  id: string;
  agencyId: string;
  fullName: string;
  nurseCategory: NurseCategory;
  active: boolean;
  sancNumber?: string;
  phone?: string;
  email?: string;
};

export type NurseShift = {
  id: string;
  practiceId: string;
  agencyId: string;
  agencyName: string | null;
  nurseId: string | null;
  nurseName: string | null;
  nurseCategory: NurseCategory | null;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  roleNote: string;
  status: NurseShiftStatus;
  notes: string;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  hourlyRateCents?: number | null;
  amountCents?: number | null;
};

export type AgencyMonthRow = {
  agencyId: string;
  agencyName: string;
  shiftCount: number;
  totalMinutes: number;
  totalHours: number;
  amountCents: number;
  unpricedShiftCount: number;
};

export type NursingMonthlySummary = {
  month: string;
  timezone: string;
  periodStart: string;
  periodEnd: string;
  agencies: AgencyMonthRow[];
  totals: Omit<AgencyMonthRow, 'agencyId' | 'agencyName'>;
};

export type AgencyInput = {
  name?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  hourlyRateCents?: number | null;
  notes?: string;
  active?: boolean;
};

export type NurseInput = {
  fullName?: string;
  nurseCategory?: NurseCategory;
  sancNumber?: string;
  phone?: string;
  email?: string;
  active?: boolean;
};

export type ShiftInput = {
  agencyId?: string;
  nurseId?: string | null;
  startsAt?: string;
  endsAt?: string;
  roleNote?: string;
  notes?: string;
  status?: 'requested' | 'confirmed';
  hourlyRateCents?: number | null;
};

const base = (practiceId: string) => `/api/v1/nursing/practices/${encodeURIComponent(practiceId)}`;

export const nursingService = {
  getAccess(practiceId: string) {
    return djangoRequest<NursingAccess>(`${base(practiceId)}/access/`);
  },

  listAgencies(practiceId: string, opts: { activeOnly?: boolean } = {}) {
    const qs = opts.activeOnly ? '?active=true' : '';
    return djangoRequest<NursingAgency[]>(`${base(practiceId)}/agencies/${qs}`);
  },
  createAgency(practiceId: string, input: AgencyInput) {
    return djangoRequest<NursingAgency>(`${base(practiceId)}/agencies/`, { method: 'POST', body: input });
  },
  updateAgency(practiceId: string, agencyId: string, input: AgencyInput) {
    return djangoRequest<NursingAgency>(`${base(practiceId)}/agencies/${encodeURIComponent(agencyId)}/`, {
      method: 'PATCH',
      body: input,
    });
  },
  deleteAgency(practiceId: string, agencyId: string) {
    return djangoRequest<{ deleted: boolean }>(`${base(practiceId)}/agencies/${encodeURIComponent(agencyId)}/`, {
      method: 'DELETE',
    });
  },

  listNurses(practiceId: string, opts: { activeOnly?: boolean } = {}) {
    const qs = opts.activeOnly ? '?active=true' : '';
    return djangoRequest<AgencyNurse[]>(`${base(practiceId)}/nurses/${qs}`);
  },
  createNurse(practiceId: string, agencyId: string, input: NurseInput) {
    return djangoRequest<AgencyNurse>(`${base(practiceId)}/agencies/${encodeURIComponent(agencyId)}/nurses/`, {
      method: 'POST',
      body: input,
    });
  },
  updateNurse(practiceId: string, nurseId: string, input: NurseInput) {
    return djangoRequest<AgencyNurse>(`${base(practiceId)}/nurses/${encodeURIComponent(nurseId)}/`, {
      method: 'PATCH',
      body: input,
    });
  },
  deleteNurse(practiceId: string, nurseId: string) {
    return djangoRequest<{ deleted: boolean }>(`${base(practiceId)}/nurses/${encodeURIComponent(nurseId)}/`, {
      method: 'DELETE',
    });
  },

  listShifts(practiceId: string, range: { from?: string; to?: string; status?: NurseShiftStatus[]; agencyId?: string } = {}) {
    const params = new URLSearchParams();
    if (range.from) params.set('from', range.from);
    if (range.to) params.set('to', range.to);
    if (range.status?.length) params.set('status', range.status.join(','));
    if (range.agencyId) params.set('agencyId', range.agencyId);
    const qs = params.toString();
    return djangoRequest<NurseShift[]>(`${base(practiceId)}/shifts/${qs ? `?${qs}` : ''}`);
  },
  createShift(practiceId: string, input: ShiftInput) {
    return djangoRequest<NurseShift>(`${base(practiceId)}/shifts/`, { method: 'POST', body: input });
  },
  updateShift(practiceId: string, shiftId: string, input: ShiftInput) {
    return djangoRequest<NurseShift>(`${base(practiceId)}/shifts/${encodeURIComponent(shiftId)}/`, {
      method: 'PATCH',
      body: input,
    });
  },
  setShiftStatus(practiceId: string, shiftId: string, status: NurseShiftStatus) {
    return djangoRequest<NurseShift>(`${base(practiceId)}/shifts/${encodeURIComponent(shiftId)}/status/`, {
      method: 'POST',
      body: { status },
    });
  },

  getMonthlySummary(practiceId: string, month: string) {
    return djangoRequest<NursingMonthlySummary>(
      `${base(practiceId)}/summary/?month=${encodeURIComponent(month)}`,
    );
  },
};

export default nursingService;
