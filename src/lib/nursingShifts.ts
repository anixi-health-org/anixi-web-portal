/**
 * Pure helpers for agency nurse shifts: overlap checks, hours and amount math,
 * and Africa/Johannesburg date handling. The server enforces the same rules;
 * these give instant feedback in the portal.
 */

export type NurseShiftStatus = 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export const SHIFT_STATUSES: NurseShiftStatus[] = [
  'requested',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
];

export const SHIFT_STATUS_LABELS: Record<NurseShiftStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No show',
};

/** Statuses that occupy a nurse's time. Two of these may not overlap for one nurse. */
export const BLOCKING_STATUSES: readonly NurseShiftStatus[] = ['confirmed', 'completed'];

const NEXT_STATUSES: Record<NurseShiftStatus, NurseShiftStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: [],
  no_show: [],
};

export function allowedNextStatuses(status: NurseShiftStatus): NurseShiftStatus[] {
  return NEXT_STATUSES[status] ?? [];
}

export const PRACTICE_TIME_ZONE = 'Africa/Johannesburg';
/** South Africa has no daylight saving, so the offset is fixed. */
const SAST_OFFSET = '+02:00';

export type ShiftWindow = {
  id?: string | null;
  nurseId: string | null;
  startsAt: string;
  endsAt: string;
  status: NurseShiftStatus;
};

export function shiftMinutes(startsAt: string, endsAt: string): number {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / 60000);
}

export function validateShiftWindow(startsAt: string, endsAt: string): string | null {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt);
  if (Number.isNaN(start)) return 'Choose a start time.';
  if (Number.isNaN(end)) return 'Choose an end time.';
  if (end <= start) return 'The shift must end after it starts.';
  if (end - start > 24 * 60 * 60000) return 'A shift cannot be longer than 24 hours.';
  return null;
}

/** Amount for a shift in cents, rounded half up to the nearest cent (matches the server). */
export function shiftAmountCents(minutes: number, hourlyRateCents: number | null | undefined): number | null {
  if (hourlyRateCents === null || hourlyRateCents === undefined) return null;
  return Math.floor((minutes * hourlyRateCents + 30) / 60);
}

export function windowsOverlap(a: Pick<ShiftWindow, 'startsAt' | 'endsAt'>, b: Pick<ShiftWindow, 'startsAt' | 'endsAt'>): boolean {
  return Date.parse(a.startsAt) < Date.parse(b.endsAt) && Date.parse(b.startsAt) < Date.parse(a.endsAt);
}

/**
 * Return the first existing shift that would clash with the candidate, or null.
 * Only applies when the candidate itself is confirmed or completed and has a named nurse.
 */
export function findOverlappingShift<T extends ShiftWindow>(candidate: ShiftWindow, existing: T[]): T | null {
  if (!candidate.nurseId || !BLOCKING_STATUSES.includes(candidate.status)) return null;
  return (
    existing.find(
      (shift) =>
        shift.id !== candidate.id &&
        shift.nurseId === candidate.nurseId &&
        BLOCKING_STATUSES.includes(shift.status) &&
        windowsOverlap(shift, candidate),
    ) ?? null
  );
}

export type SummaryShift = ShiftWindow & {
  agencyId: string;
  agencyName: string | null;
  hourlyRateCents?: number | null;
};

export type AgencyTotals = {
  agencyId: string;
  agencyName: string;
  shiftCount: number;
  totalMinutes: number;
  amountCents: number;
  unpricedShiftCount: number;
};

/** Completed shifts grouped per agency, same math as the server's monthly summary. */
export function summarizeCompletedShifts(shifts: SummaryShift[]): AgencyTotals[] {
  const rows = new Map<string, AgencyTotals>();
  for (const shift of shifts) {
    if (shift.status !== 'completed') continue;
    const prev = rows.get(shift.agencyId) ?? {
      agencyId: shift.agencyId,
      agencyName: shift.agencyName ?? '',
      shiftCount: 0,
      totalMinutes: 0,
      amountCents: 0,
      unpricedShiftCount: 0,
    };
    const minutes = shiftMinutes(shift.startsAt, shift.endsAt);
    const amount = shiftAmountCents(minutes, shift.hourlyRateCents);
    rows.set(shift.agencyId, {
      ...prev,
      shiftCount: prev.shiftCount + 1,
      totalMinutes: prev.totalMinutes + minutes,
      amountCents: prev.amountCents + (amount ?? 0),
      unpricedShiftCount: prev.unpricedShiftCount + (amount === null ? 1 : 0),
    });
  }
  return Array.from(rows.values()).sort((a, b) =>
    a.agencyName.toLowerCase().localeCompare(b.agencyName.toLowerCase()),
  );
}

export function formatHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${String(rest).padStart(2, '0')} min`;
}

export function formatRands(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return 'Not priced';
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const rands = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const remainder = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}R ${rands}.${remainder}`;
}

/** Parse a rand amount typed by a person ("250", "250.5", "R 1 250,50") into cents. */
export function parseRandsToCents(input: string): number | null {
  const cleaned = input.replace(/[Rr\s]/g, '').replace(',', '.');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

function zonedParts(date: Date): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PRACTICE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const out: Record<string, string> = {};
  for (const part of parts) out[part.type] = part.value;
  return out;
}

/** YYYY-MM-DD of an instant in Africa/Johannesburg. */
export function practiceDayKey(iso: string | Date): string {
  const p = zonedParts(typeof iso === 'string' ? new Date(iso) : iso);
  return `${p.year}-${p.month}-${p.day}`;
}

/** YYYY-MM of an instant in Africa/Johannesburg. */
export function practiceMonthKey(date: Date): string {
  return practiceDayKey(date).slice(0, 7);
}

/** HH:mm of an instant in Africa/Johannesburg. */
export function practiceTime(iso: string): string {
  const p = zonedParts(new Date(iso));
  return `${p.hour}:${p.minute}`;
}

/** Value for an <input type="datetime-local"> showing the instant in Africa/Johannesburg. */
export function isoToPracticeInput(iso: string): string {
  const p = zonedParts(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Turn an <input type="datetime-local"> value (practice time) into an ISO instant. */
export function practiceInputToIso(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return '';
  return `${value}:00${SAST_OFFSET}`;
}

/** Add whole days to a YYYY-MM-DD key. */
export function addDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** Monday (YYYY-MM-DD) of the week containing the given day key. */
export function weekStartKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(dayKey, offset);
}

/** Start of a practice day as an ISO instant. */
export function practiceDayStartIso(dayKey: string): string {
  return `${dayKey}T00:00:00${SAST_OFFSET}`;
}

/** Group shifts by the practice day they start on. */
export function groupShiftsByDay<T extends Pick<ShiftWindow, 'startsAt'>>(shifts: T[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  const sorted = [...shifts].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  for (const shift of sorted) {
    const key = practiceDayKey(shift.startsAt);
    out.set(key, [...(out.get(key) ?? []), shift]);
  }
  return out;
}
