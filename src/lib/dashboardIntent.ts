export type DashboardIntentKind =
  | 'reset'
  | 'morning'
  | 'minimal'
  | 'appointments'
  | 'caseload'
  | 'preClinic'
  | 'followUps'
  | 'custom';

export type DashboardIntent = {
  kind: DashboardIntentKind;
  /** Known recipes apply immediately. Custom always goes to Ayah. */
  applyPreset: boolean;
  summary: string;
};

const RESET = /\b(reset|start fresh|clear( the)? dashboard|wipe|start over)\b/i;
const MORNING = /\b(morning|command centre|command center)\b/i;
const MINIMAL =
  /\bminimal(ist)?\b|\bjust\b.{0,40}\bschedule\b|\bschedule\b.{0,40}\b(attention|who needs)/i;
const APPOINTMENTS =
  /\b(appointment|appointments|booking|bookings|visit|visits|calendar)\b|\bwho('?s| is) booked\b|\ball my (clinic )?days?\b/i;
const CASELOAD =
  /\b(caseload|patient panel|roster|stable vs critical|stable and critical)\b/i;
const PRE_CLINIC =
  /\b(pre-?clinic|briefing board|next 5|prepare( me)? for clinic|before clinic)\b/i;
const FOLLOW_UP =
  /\b(follow-?up|open items?|needs follow|waiting on me|action items?)\b/i;
const BUILD =
  /\b(dashboard|layout|board|build|create|design|show me|make me|set up|add)\b/i;

export const DASHBOARD_BINDING_GUIDE = [
  'today_appointments: every visit on today’s calendar day (schedule)',
  'later_appointments: open visits on days after today (schedule)',
  'week_appointments: this Monday to Sunday (schedule)',
  'all_appointments: every open visit (schedule)',
  'pending_confirmation_appointments: booking requests waiting on the doctor (list)',
  'next_patient: the next visit today (list, compact)',
  'attention_items: open work queue (attention)',
  'bp_uncontrolled_patients: patients whose latest BP in 90 days is 140/90 or higher (list)',
  'bp_controlled_rate: share of patients with readings at target (progress)',
  'invoices_month / unpaid_invoices_month: invoices issued this calendar month (list)',
  'pending_activation_list: roster patients who have not signed in (list)',
  'KPIs for stat_row tiles: today_appointment_count, later_appointment_count, week_appointment_count, all_appointment_count, pending_appointments, pending_requests, attention_count, patient_count, activated_patients, pending_activation_patients, new_patients_month, patient_growth, confirmed_today_rate, bp_uncontrolled_count, bp_controlled_rate, bp_patients_with_readings, invoice_total_month, invoice_paid_month, invoice_outstanding_month, invoice_count_month',
].join('\n');

export const DASHBOARD_LAYOUT_RECIPES = [
  'Put every KPI in one stat_row with config.stats [{ label, dataBinding }]. Never set config.value.',
  'Panels: schedule, list, attention, progress. Each needs a dataBinding. Never set config.items.',
  'The portal sizes panels itself; omit span.',
  'All appointments: KPIs (today, later, pending) + today_appointments + later_appointments + pending_confirmation_appointments.',
  'Blood pressure: KPIs (bp_uncontrolled_count, bp_controlled_rate) + bp_uncontrolled_patients.',
  'Revenue: invoice KPIs + invoices_month + unpaid_invoices_month.',
].join('\n');

export function classifyDashboardIntent(prompt: string): DashboardIntent {
  const q = prompt.trim();
  if (!q) {
    return {
      kind: 'custom',
      applyPreset: false,
      summary: 'Empty request.',
    };
  }

  if (RESET.test(q)) {
    return {
      kind: 'reset',
      applyPreset: true,
      summary: 'Clear the workspace and start from a blank dashboard.',
    };
  }
  if (MINIMAL.test(q)) {
    return {
      kind: 'minimal',
      applyPreset: true,
      summary: 'A quiet clinic board: today’s schedule plus who needs attention.',
    };
  }
  if (CASELOAD.test(q)) {
    return {
      kind: 'caseload',
      applyPreset: true,
      summary: 'Panel health: stable vs critical counts and recent patients.',
    };
  }
  if (PRE_CLINIC.test(q)) {
    return {
      kind: 'preClinic',
      applyPreset: true,
      summary: 'Pre-clinic briefing: next patients, upcoming visits, and open items.',
    };
  }
  if (FOLLOW_UP.test(q) && !APPOINTMENTS.test(q)) {
    return {
      kind: 'followUps',
      applyPreset: true,
      summary: 'Follow-up tracker for open items across the panel.',
    };
  }
  if (MORNING.test(q)) {
    return {
      kind: 'morning',
      applyPreset: true,
      summary: 'Morning command center before clinic starts.',
    };
  }
  if (APPOINTMENTS.test(q)) {
    return {
      kind: 'appointments',
      applyPreset: true,
      summary:
        'The full appointment book: today, upcoming/later days, and pending confirmation, not today’s clinic only.',
    };
  }

  return {
    kind: 'custom',
    applyPreset: false,
    summary: BUILD.test(q)
      ? `Custom dashboard request. Interpret literally: "${q}".`
      : `Unclassified dashboard request: "${q}". Infer the board they want from the wording.`,
  };
}

export function buildDashboardAyahBrief(
  prompt: string,
  intent: DashboardIntent,
  practiceSnapshot?: Record<string, unknown>,
): string {
  const counts = practiceSnapshot?.counts as Record<string, unknown> | undefined;
  const live = counts
    ? [
        `Today visits: ${counts.today ?? 'unknown'}`,
        `Upcoming from now: ${counts.upcoming ?? 'unknown'}`,
        `This week: ${counts.week ?? 'unknown'}`,
        `Pending confirmation: ${counts.pendingAppointments ?? 'unknown'}`,
        `Patients on panel: ${counts.patients ?? 'unknown'}`,
        `Attention items: ${counts.attention ?? 'unknown'}`,
      ].join('\n')
    : 'Live counts were not attached. Prefer dataBinding anyway; never invent patients.';

  return `${prompt}

You are designing this doctor's Anixi dashboard. Follow the request literally.

Interpreted intent: ${intent.kind}
${intent.summary}

Live practice snapshot:
${live}

Workflow:
1. Call get-doctor-dashboard first so you can keep boards they still want.
2. Choose widgets that match the request. Prefer dataBinding over static config.
3. Call upsert-doctor-dashboard (mode replace for a new board, merge/append to tweak).
4. Confirm in one short sentence. No JSON in chat.

Bindings:
${DASHBOARD_BINDING_GUIDE}

Recipes:
${DASHBOARD_LAYOUT_RECIPES}

Rules:
- "All my appointments" means today AND later days AND pending, never a today-only board.
- Only use the bindings above. If the request needs data that is not listed, do not save a board; reply in one or two sentences saying what is missing and what you can show instead.
- Do not invent patient names, counts, trend points, or findings.
- Plain text reply, no markdown, no em dashes.`;
}
