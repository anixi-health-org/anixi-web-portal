/**
 * Pure helpers for the clinic prevention screens: labels, form validation and payload building.
 * Thresholds and ranges mirror anixi-backend apps/prevention/services (the server is the source of truth).
 */
import { memberHasRole } from './practiceRoles';
import { isPracticeClinician } from './doctorAccess';
import type { PracticeSession } from '../types';
import type {
  CreateReferralInput,
  FindriscBand,
  PreventionReferral,
  ReferralDestination,
  ReferralStatus,
  ReferralUrgency,
  ScreeningInvitationStatus,
  ScreeningResults,
  ScreeningTest,
} from '../services/preventionService';

export const TIMEZONE = 'Africa/Johannesburg';

export const REFERRAL_DESTINATIONS: ReadonlyArray<{ value: ReferralDestination; label: string }> = [
  { value: 'lab', label: 'Laboratory' },
  { value: 'specialist', label: 'Specialist' },
  { value: 'clinic', label: 'Clinic or GP' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'imaging', label: 'Imaging' },
  { value: 'other', label: 'Other' },
];

export const REFERRAL_URGENCIES: ReadonlyArray<{ value: ReferralUrgency; label: string; dueHint: string }> = [
  { value: 'routine', label: 'Routine', dueHint: 'due in 6 weeks' },
  { value: 'soon', label: 'Within two weeks', dueHint: 'due in 14 days' },
  { value: 'urgent', label: 'Urgent', dueHint: 'due in 2 days' },
];

const REFERRAL_STATUS_LABELS: Record<ReferralStatus, string> = {
  sent: 'Referred',
  booked: 'Booked',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export function referralStatusLabel(status: string): string {
  return REFERRAL_STATUS_LABELS[status as ReferralStatus] ?? status;
}

export function referralUrgencyLabel(urgency: string): string {
  return REFERRAL_URGENCIES.find((u) => u.value === urgency)?.label ?? urgency;
}

export function referralDestinationLabel(destination: string): string {
  return REFERRAL_DESTINATIONS.find((d) => d.value === destination)?.label ?? destination;
}

export function isReferralOpen(status: ReferralStatus): boolean {
  return status === 'sent' || status === 'booked';
}

/** Status changes a clinician may make from the current status. */
export function referralNextActions(status: ReferralStatus): Array<'booked' | 'completed' | 'cancelled'> {
  if (status === 'sent') return ['booked', 'completed', 'cancelled'];
  if (status === 'booked') return ['completed', 'cancelled'];
  return [];
}

/** Replace one referral in a list without mutating it. */
export function replaceReferral(list: PreventionReferral[], updated: PreventionReferral): PreventionReferral[] {
  return list.map((row) => (row.id === updated.id ? updated : row));
}

const INVITATION_STATUS_LABELS: Record<ScreeningInvitationStatus, string> = {
  invited: 'Invited',
  accepted: 'Accepted',
  declined: 'Declined',
  attended: 'Attended',
  missed: 'Did not attend',
};

export function invitationStatusLabel(status: string): string {
  return INVITATION_STATUS_LABELS[status as ScreeningInvitationStatus] ?? status;
}

export const SCREENING_TEST_LABELS: Record<ScreeningTest, string> = {
  bloodPressure: 'Blood pressure',
  glucose: 'Blood sugar',
  cholesterol: 'Cholesterol',
  bmi: 'Weight and BMI',
};

export function screeningTestLabel(test: string): string {
  return SCREENING_TEST_LABELS[test as ScreeningTest] ?? test;
}

/** Follow-up flags as plain words. A flag asks for a clinician's review; it is never a diagnosis. */
export function followUpLabel(test: string): string {
  switch (test) {
    case 'bloodPressure':
      return 'Blood pressure above screening range';
    case 'glucose':
      return 'Blood sugar above screening range';
    case 'cholesterol':
      return 'Cholesterol above screening range';
    case 'bmi':
      return 'BMI 30 or above';
    default:
      return `${screeningTestLabel(test)} needs follow-up`;
  }
}

const HEALTH_FLAG_LABELS: Record<string, string> = {
  diabetesRiskHigh: 'High type 2 diabetes risk score',
  diabetesRiskModerate: 'Moderate type 2 diabetes risk score',
  bpCheckOverdue: 'Blood pressure not checked in the last 12 months',
  obesity: 'BMI 30 or above',
  overweight: 'BMI 25 to 29.9',
  inactive: 'Not active 30 minutes most days',
  smoker: 'Smokes',
  alcoholHigh: 'More than 14 drinks a week',
  lowVegetables: 'Does not eat vegetables or fruit every day',
};

export function healthFlagLabel(flag: string): string {
  return HEALTH_FLAG_LABELS[flag] ?? flag;
}

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info';

export function findriscTone(band: FindriscBand | string): Tone {
  if (band === 'low') return 'good';
  if (band === 'slightly_elevated') return 'info';
  if (band === 'moderate') return 'warn';
  return 'bad';
}

export function referralStatusTone(status: ReferralStatus, overdue: boolean): Tone {
  if (overdue) return 'bad';
  if (status === 'completed') return 'good';
  if (status === 'booked') return 'info';
  if (status === 'cancelled') return 'neutral';
  return 'warn';
}

export const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-[#e1e7ef] bg-[#f8fafc] text-[#65758b]',
  good: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  info: 'border-sky-200 bg-sky-50 text-sky-800',
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  bad: 'border-red-200 bg-red-50 text-red-800',
};

/** Screening readings as short readable lines. */
export function describeScreeningResults(results: ScreeningResults | null | undefined): string[] {
  if (!results) return [];
  const lines: string[] = [];
  if (results.bloodPressure) {
    lines.push(`Blood pressure ${results.bloodPressure.systolic}/${results.bloodPressure.diastolic} mmHg`);
  }
  if (results.glucose) {
    lines.push(`Blood sugar ${results.glucose.mmol} mmol/L (${results.glucose.fasting ? 'fasting' : 'random'})`);
  }
  if (results.cholesterol) {
    lines.push(`Total cholesterol ${results.cholesterol.mmol} mmol/L`);
  }
  if (results.bmi) {
    const bmi = results.bmi.bmi ?? computeBmi(results.bmi.heightCm, results.bmi.weightKg);
    lines.push(
      `Weight ${results.bmi.weightKg} kg, height ${results.bmi.heightCm} cm${bmi != null ? `, BMI ${bmi}` : ''}`,
    );
  }
  return lines;
}

export function computeBmi(heightCm: number, weightKg: number): number | null {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm <= 0 || weightKg <= 0) return null;
  return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}

/** YYYY-MM-DD for "today" in South Africa. */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const date = dateOnly ? new Date(`${iso}T12:00:00+02:00`) : new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-ZA', { timeZone: TIMEZONE, day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-ZA', {
    timeZone: TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ── Referral form ────────────────────────────────────────────────────────────

export interface ReferralFormValues {
  destination: ReferralDestination | '';
  toName: string;
  reason: string;
  urgency: ReferralUrgency;
  dueOn: string;
}

export const EMPTY_REFERRAL_FORM: ReferralFormValues = {
  destination: '',
  toName: '',
  reason: '',
  urgency: 'routine',
  dueOn: '',
};

export type ReferralFormErrors = Partial<Record<keyof ReferralFormValues, string>>;

export function validateReferralForm(values: ReferralFormValues, today: string = todayIso()): ReferralFormErrors {
  const errors: ReferralFormErrors = {};
  if (!values.destination) errors.destination = 'Choose where you are referring to';
  if (!values.reason.trim()) errors.reason = 'Give the reason for the referral';
  else if (values.reason.trim().length > 4000) errors.reason = 'Keep the reason under 4000 characters';
  if (values.toName.trim().length > 255) errors.toName = 'Keep the name under 255 characters';
  if (values.dueOn) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.dueOn) || Number.isNaN(Date.parse(values.dueOn))) {
      errors.dueOn = 'Enter the due date as a date';
    } else if (values.dueOn < today) {
      errors.dueOn = 'The due date cannot be in the past';
    }
  }
  return errors;
}

export function buildReferralPayload(
  values: ReferralFormValues,
  context: { patientId: string; appointmentId?: string; screeningInvitationId?: string },
): CreateReferralInput {
  const payload: CreateReferralInput = {
    patientId: context.patientId,
    destination: values.destination as ReferralDestination,
    reason: values.reason.trim(),
    urgency: values.urgency,
  };
  const toName = values.toName.trim();
  return {
    ...payload,
    ...(toName ? { toName } : {}),
    ...(values.dueOn ? { dueOn: values.dueOn } : {}),
    ...(context.appointmentId ? { appointmentId: context.appointmentId } : {}),
    ...(context.screeningInvitationId ? { screeningInvitationId: context.screeningInvitationId } : {}),
  };
}

// ── Screening results form ───────────────────────────────────────────────────

export interface ScreeningFormValues {
  systolic: string;
  diastolic: string;
  glucoseMmol: string;
  glucoseFasting: boolean;
  cholesterolMmol: string;
  heightCm: string;
  weightKg: string;
}

export const EMPTY_SCREENING_FORM: ScreeningFormValues = {
  systolic: '',
  diastolic: '',
  glucoseMmol: '',
  glucoseFasting: false,
  cholesterolMmol: '',
  heightCm: '',
  weightKg: '',
};

export type ScreeningFormErrors = Partial<Record<keyof ScreeningFormValues | 'form', string>>;

/** Prefill the form from results already recorded. */
export function screeningFormFromResults(results: ScreeningResults | null | undefined): ScreeningFormValues {
  if (!results) return EMPTY_SCREENING_FORM;
  return {
    systolic: results.bloodPressure ? String(results.bloodPressure.systolic) : '',
    diastolic: results.bloodPressure ? String(results.bloodPressure.diastolic) : '',
    glucoseMmol: results.glucose ? String(results.glucose.mmol) : '',
    glucoseFasting: results.glucose?.fasting ?? false,
    cholesterolMmol: results.cholesterol ? String(results.cholesterol.mmol) : '',
    heightCm: results.bmi ? String(results.bmi.heightCm) : '',
    weightKg: results.bmi ? String(results.bmi.weightKg) : '',
  };
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : NaN;
}

function checkRange(
  raw: string,
  label: string,
  low: number,
  high: number,
): { value: number | null; error?: string } {
  const value = parseNumber(raw);
  if (value === null) return { value: null };
  if (Number.isNaN(value)) return { value: null, error: `Enter a number for ${label}` };
  if (value < low || value > high) return { value: null, error: `${label} should be between ${low} and ${high}` };
  return { value };
}

/**
 * Validate the readings for an event's tests. Blank tests are skipped; at least one is needed.
 * Ranges match the server so the clinician sees problems before saving.
 */
export function validateScreeningForm(
  tests: ScreeningTest[],
  values: ScreeningFormValues,
): { errors: ScreeningFormErrors; results: ScreeningResults } {
  const errors: ScreeningFormErrors = {};
  let results: ScreeningResults = {};

  if (tests.includes('bloodPressure') && (values.systolic.trim() || values.diastolic.trim())) {
    const systolic = checkRange(values.systolic, 'Systolic pressure', 60, 260);
    const diastolic = checkRange(values.diastolic, 'Diastolic pressure', 30, 160);
    if (!values.systolic.trim()) errors.systolic = 'Enter the systolic pressure';
    else if (systolic.error) errors.systolic = systolic.error;
    if (!values.diastolic.trim()) errors.diastolic = 'Enter the diastolic pressure';
    else if (diastolic.error) errors.diastolic = diastolic.error;
    if (systolic.value != null && diastolic.value != null) {
      if (diastolic.value >= systolic.value) {
        errors.diastolic = 'Systolic pressure must be higher than diastolic';
      } else {
        results = {
          ...results,
          bloodPressure: { systolic: Math.round(systolic.value), diastolic: Math.round(diastolic.value) },
        };
      }
    }
  }

  if (tests.includes('glucose') && values.glucoseMmol.trim()) {
    const glucose = checkRange(values.glucoseMmol, 'Blood sugar', 1, 40);
    if (glucose.error) errors.glucoseMmol = glucose.error;
    else if (glucose.value != null) {
      results = { ...results, glucose: { mmol: glucose.value, fasting: values.glucoseFasting } };
    }
  }

  if (tests.includes('cholesterol') && values.cholesterolMmol.trim()) {
    const cholesterol = checkRange(values.cholesterolMmol, 'Total cholesterol', 1, 20);
    if (cholesterol.error) errors.cholesterolMmol = cholesterol.error;
    else if (cholesterol.value != null) results = { ...results, cholesterol: { mmol: cholesterol.value } };
  }

  if (tests.includes('bmi') && (values.heightCm.trim() || values.weightKg.trim())) {
    const height = checkRange(values.heightCm, 'Height', 100, 230);
    const weight = checkRange(values.weightKg, 'Weight', 25, 300);
    if (!values.heightCm.trim()) errors.heightCm = 'Enter the height';
    else if (height.error) errors.heightCm = height.error;
    if (!values.weightKg.trim()) errors.weightKg = 'Enter the weight';
    else if (weight.error) errors.weightKg = weight.error;
    if (height.value != null && weight.value != null) {
      results = { ...results, bmi: { heightCm: height.value, weightKg: weight.value } };
    }
  }

  if (Object.keys(errors).length === 0 && Object.keys(results).length === 0) {
    errors.form = 'Record at least one result, or mark the Warrior as did not attend';
  }
  return { errors, results };
}

// ── Roles ─────────────────────────────────────────────────────────────────────

/**
 * Whether this member may refer and record screening results. Mirrors the server rule in
 * apps/prevention/views.py: clinical roles, plus owners who are doctors. The server still decides.
 */
export function canActClinically(session: PracticeSession | null, userRole?: string | null): boolean {
  if (!session?.member) return false;
  if (isPracticeClinician(session)) return true;
  return userRole === 'doctor' && memberHasRole(session.member, 'owner');
}
