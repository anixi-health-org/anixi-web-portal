import { matchPath } from 'react-router-dom';
import type { PageContext, PageContextIds } from '../services/askAnixiService';

type RouteEntry = {
  path: string;
  screen: string;
  /** Route param name to the id key Ayah understands. Params not listed here are not sent. */
  params?: Record<string, keyof PageContextIds>;
};

const PATIENT = { patientId: 'patientId' } as const;
const APPOINTMENT = { appointmentId: 'appointmentId' } as const;

/**
 * Screens in src/App.tsx. Static paths come before param paths that could also match them
 * (for example /scribe/templates before /scribe/:sessionId).
 */
const ROUTES: RouteEntry[] = [
  // Doctor portal
  { path: '/dashboard', screen: 'Dashboard' },
  { path: '/patients', screen: 'Patients' },
  { path: '/patient-profile/:patientId', screen: 'Patient profile', params: PATIENT },
  { path: '/patient-profile/:patientId/details', screen: 'Patient details', params: PATIENT },
  { path: '/patient-profile/:patientId/mood-checker', screen: 'Patient mood', params: PATIENT },
  { path: '/patient-profile/:patientId/adherence-calendar', screen: 'Adherence calendar', params: PATIENT },
  { path: '/patient-profile/:patientId/adherence-logs', screen: 'Adherence logs', params: PATIENT },
  { path: '/patient-profile/:patientId/adherence-daily/:date', screen: 'Adherence for one day', params: PATIENT },
  { path: '/patient-profile/:patientId/vitals-history', screen: 'Vitals history', params: PATIENT },
  { path: '/patient-profile/:patientId/medical-records', screen: 'Patient medical records', params: PATIENT },
  { path: '/patient-profile/:patientId/wearable', screen: 'Wearable data', params: PATIENT },
  { path: '/patient-profile/:patientId/prescriptions', screen: 'Patient prescriptions', params: PATIENT },
  { path: '/patient-profile/:patientId/forms', screen: 'Patient forms', params: PATIENT },
  { path: '/appointments', screen: 'Appointments' },
  { path: '/appointments/:appointmentId', screen: 'Appointment', params: APPOINTMENT },
  { path: '/appointments/:appointmentId/post-consult', screen: 'Post-consult', params: APPOINTMENT },
  { path: '/appointments/:appointmentId/print-docs', screen: 'Print documents', params: APPOINTMENT },
  { path: '/teleconsult/:appointmentId', screen: 'Teleconsult', params: APPOINTMENT },
  { path: '/invoices', screen: 'Invoices' },
  { path: '/invoices/new/:appointmentId', screen: 'New invoice', params: APPOINTMENT },
  { path: '/invoices/:invoiceId', screen: 'Invoice', params: { invoiceId: 'invoiceId' } },
  { path: '/scribe', screen: 'Scribe' },
  { path: '/scribe/templates', screen: 'Scribe templates' },
  { path: '/scribe/:sessionId', screen: 'Scribe session', params: { sessionId: 'sessionId' } },
  { path: '/messages', screen: 'Messages' },
  { path: '/notifications', screen: 'Notifications' },
  { path: '/health-monitor', screen: 'Health monitor' },
  { path: '/medical-records', screen: 'Medical records' },
  { path: '/analytics', screen: 'Analytics' },
  { path: '/outcomes', screen: 'Outcomes' },
  { path: '/clinic/outcomes', screen: 'Outcomes' },
  { path: '/labs', screen: 'Lab results' },
  { path: '/clinic/labs', screen: 'Lab results' },
  { path: '/referrals', screen: 'Referrals' },
  { path: '/professional-profile', screen: 'Professional profile' },
  { path: '/practice-settings', screen: 'Clinic settings' },
  { path: '/modules', screen: 'Modules' },
  { path: '/facilities', screen: 'Facilities' },
  { path: '/audit', screen: 'Audit log' },
  { path: '/practice-calendar', screen: 'Practice calendar' },
  // Clinic portal
  { path: '/clinic', screen: 'Clinic dashboard' },
  { path: '/clinic/team', screen: 'Team' },
  { path: '/clinic/team/:memberId', screen: 'Team member', params: { memberId: 'memberId' } },
  { path: '/clinic/patients', screen: 'Patients' },
  { path: '/clinic/patients/:patientId', screen: 'Patient record', params: PATIENT },
  { path: '/clinic/schedule', screen: 'Schedule' },
  { path: '/clinic/billing', screen: 'Billing' },
  { path: '/clinic/invoices', screen: 'Invoices' },
  { path: '/clinic/invoices/:invoiceId', screen: 'Invoice', params: { invoiceId: 'invoiceId' } },
  { path: '/clinic/claims', screen: 'Claims' },
  { path: '/clinic/queue', screen: 'Queue' },
  { path: '/clinic/programs', screen: 'Programmes' },
  { path: '/clinic/screenings', screen: 'Screening days' },
  { path: '/clinic/screenings/:eventId', screen: 'Screening day', params: { eventId: 'screeningDayId' } },
  { path: '/clinic/rooms', screen: 'Rooms' },
  { path: '/clinic/rooms/:roomId', screen: 'Room', params: { roomId: 'roomId' } },
  { path: '/clinic/facilities', screen: 'Facilities' },
  { path: '/clinic/duplicates', screen: 'Duplicate records' },
  { path: '/clinic/nursing', screen: 'Nursing' },
  { path: '/nursing', screen: 'Nursing' },
  { path: '/clinic/reports', screen: 'Reports' },
  { path: '/clinic/audit', screen: 'Audit log' },
  { path: '/clinic/settings', screen: 'Clinic settings' },
];

/** Every id key the server accepts; a matching query string value is passed along too. */
export const PAGE_CONTEXT_ID_KEYS: ReadonlyArray<keyof PageContextIds> = [
  'patientId',
  'appointmentId',
  'invoiceId',
  'claimId',
  'referralId',
  'prescriptionId',
  'medicationId',
  'sessionId',
  'conversationId',
  'memberId',
  'roomId',
  'screeningDayId',
  'programmeId',
  'orderId',
  'documentId',
  'noteId',
  'formId',
  'shiftId',
  'agencyId',
  'planId',
  'goalId',
  'entryId',
];

/** The server drops ids longer than this. */
const MAX_ID_LENGTH = 64;

function titleCase(segment: string): string {
  const words = decodeURIComponent(segment).replace(/[-_]+/g, ' ').trim().split(/\s+/);
  return words
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function usableId(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > MAX_ID_LENGTH) return undefined;
  return trimmed;
}

/** Which screen is open and which records are on it, from the URL alone. */
export function derivePageContext(pathname: string, search = ''): PageContext {
  const route = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname || '/';
  const ids: PageContextIds = {};
  let screen = '';

  for (const entry of ROUTES) {
    const match = matchPath({ path: entry.path, end: true }, route);
    if (!match) continue;
    screen = entry.screen;
    for (const [param, key] of Object.entries(entry.params ?? {})) {
      const value = usableId(match.params[param]);
      if (value) ids[key] = value;
    }
    break;
  }

  if (!screen) {
    const segments = route.split('/').filter(Boolean);
    screen = segments.length ? titleCase(segments[segments.length - 1]) : 'Home';
  }

  const query = new URLSearchParams(search);
  for (const key of PAGE_CONTEXT_ID_KEYS) {
    if (ids[key]) continue;
    const value = usableId(query.get(key));
    if (value) ids[key] = value;
  }

  return { route, screen, ids };
}

/** Short label for the "Ayah can see" chip, for example "Invoice 3f9a12c0". */
export function describePageContext(page: PageContext): string {
  const firstId = PAGE_CONTEXT_ID_KEYS.map((key) => page.ids[key]).find(Boolean);
  if (!firstId) return page.screen;
  const shortId = firstId.length > 10 ? firstId.slice(0, 8) : firstId;
  return `${page.screen} ${shortId}`;
}



/**
 * Adds the record the person has selected on the page (a lab report's patient, an invoice, a claim,
 * a shift) to the screen's own ids. Only keys the server accepts are kept; empty or overlong ids are
 * dropped. Returns a new object.
 */
export function withPageIds(page: PageContext, extra: PageContextIds | undefined): PageContext {
  if (!extra) return page;
  const ids: PageContextIds = { ...page.ids };
  for (const key of PAGE_CONTEXT_ID_KEYS) {
    const value = usableId(extra[key]);
    if (value) ids[key] = value;
  }
  return { ...page, ids };
}
