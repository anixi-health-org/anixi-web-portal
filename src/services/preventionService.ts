/**
 * Prevention (corporate Tier 2 "Preventive and Connected Care") for the clinic side:
 * tracked referrals, screening days and the chart summary.
 * Backend: anixi-backend/apps/prevention/views.py (clinic endpoints).
 */
import { djangoRequest } from './djangoApiService';

export type ReferralDestination = 'lab' | 'specialist' | 'clinic' | 'pharmacy' | 'imaging' | 'other';
export type ReferralUrgency = 'routine' | 'soon' | 'urgent';
export type ReferralStatus = 'sent' | 'booked' | 'completed' | 'cancelled';
export type ReferralSource = 'consult' | 'screening' | 'assessment' | 'other';
export type ReferralListFilter = 'open' | ReferralStatus;

export interface PreventionReferral {
  id: string;
  patientId: string;
  patientName: string | null;
  practiceId: string | null;
  practiceName: string | null;
  referredBy: string | null;
  destination: ReferralDestination;
  destinationLabel: string;
  toName: string | null;
  reason: string;
  urgency: ReferralUrgency;
  status: ReferralStatus;
  source: ReferralSource;
  dueOn: string | null;
  overdue: boolean;
  bookedAt: string | null;
  completedAt: string | null;
  cancelledReason: string | null;
  createdAt: string;
}

export interface CreateReferralInput {
  patientId: string;
  destination: ReferralDestination;
  toName?: string;
  reason: string;
  urgency: ReferralUrgency;
  dueOn?: string;
  appointmentId?: string;
  screeningInvitationId?: string;
}

export interface UpdateReferralInput {
  status?: ReferralStatus;
  reason?: string;
  toName?: string;
  dueOn?: string;
}

export type ScreeningTest = 'bloodPressure' | 'glucose' | 'cholesterol' | 'bmi';

export interface ScreeningResults {
  bloodPressure?: { systolic: number; diastolic: number };
  glucose?: { mmol: number; fasting: boolean };
  cholesterol?: { mmol: number };
  bmi?: { heightCm: number; weightKg: number; bmi?: number };
}

export interface ScreeningEvent {
  id: string;
  programmeId: string;
  organizationName: string;
  name: string;
  tests: ScreeningTest[];
  testLabels: string[];
  startsAt: string;
  endsAt: string | null;
  location: string;
  practiceId: string | null;
  practiceName: string | null;
  capacity: number | null;
  status: 'draft' | 'published' | 'cancelled';
  publishedAt: string | null;
}

export type ScreeningInvitationStatus = 'invited' | 'accepted' | 'declined' | 'attended' | 'missed';

export interface ScreeningRosterEntry {
  id: string;
  patientId: string;
  patientName: string;
  status: ScreeningInvitationStatus;
  results: ScreeningResults | null;
  followUp: ScreeningTest[];
  attendedAt: string | null;
}

export interface ScreeningEventDetail extends ScreeningEvent {
  invitedCount: number;
  roster: ScreeningRosterEntry[];
}

export interface RecordScreeningInput {
  attended: boolean;
  results?: ScreeningResults;
}

export type FindriscBand = 'low' | 'slightly_elevated' | 'moderate' | 'high' | 'very_high';

export interface HealthCheckSummary {
  id: string;
  version: number | string;
  completedAt: string;
  answers: Record<string, unknown>;
  flags: string[];
  findrisc: { score: number; band: FindriscBand; bandLabel: string; tenYearRisk: string };
  bmi: number | null;
  advice: Array<{ flag: string; text: string }>;
  seeAClinician: boolean;
}

/** A screening invitation as the chart summary returns it (attended only). */
export interface PatientScreeningResult {
  id: string;
  status: ScreeningInvitationStatus;
  respondedAt: string | null;
  results: ScreeningResults | null;
  followUp: ScreeningTest[];
  event: ScreeningEvent;
}

export interface PatientPreventionSummary {
  healthCheck: HealthCheckSummary | null;
  screenings: PatientScreeningResult[];
  referrals: PreventionReferral[];
}

const practiceBase = (practiceId: string) =>
  `/api/v1/prevention/practices/${encodeURIComponent(practiceId)}`;

export async function listPracticeReferrals(
  practiceId: string,
  filters: { status?: ReferralListFilter; patientId?: string } = {},
): Promise<PreventionReferral[]> {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.patientId) params.set('patientId', filters.patientId);
  const query = params.toString();
  return djangoRequest(`${practiceBase(practiceId)}/referrals/${query ? `?${query}` : ''}`);
}

export async function createReferral(practiceId: string, input: CreateReferralInput): Promise<PreventionReferral> {
  return djangoRequest(`${practiceBase(practiceId)}/referrals/`, { method: 'POST', body: input });
}

export async function updateReferral(
  practiceId: string,
  referralId: string,
  input: UpdateReferralInput,
): Promise<PreventionReferral> {
  return djangoRequest(`${practiceBase(practiceId)}/referrals/${encodeURIComponent(referralId)}/`, {
    method: 'PATCH',
    body: input,
  });
}

export async function listPracticeScreenings(practiceId: string): Promise<ScreeningEvent[]> {
  return djangoRequest(`${practiceBase(practiceId)}/screenings/`);
}

export async function getPracticeScreening(practiceId: string, eventId: string): Promise<ScreeningEventDetail> {
  return djangoRequest(`${practiceBase(practiceId)}/screenings/${encodeURIComponent(eventId)}/`);
}

export async function recordScreeningResult(
  practiceId: string,
  eventId: string,
  invitationId: string,
  input: RecordScreeningInput,
): Promise<ScreeningRosterEntry> {
  return djangoRequest(
    `${practiceBase(practiceId)}/screenings/${encodeURIComponent(eventId)}/invitations/${encodeURIComponent(
      invitationId,
    )}/results/`,
    { method: 'POST', body: { attended: input.attended, results: input.results ?? {} } },
  );
}

export async function getPatientPreventionSummary(patientId: string): Promise<PatientPreventionSummary> {
  return djangoRequest(`/api/v1/prevention/patients/${encodeURIComponent(patientId)}/summary/`);
}
