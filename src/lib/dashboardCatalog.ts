import type {
  DashboardAccent,
  DoctorDashboardWidget,
} from '../types/doctorDashboard';

/**
 * Everything Ayah can put on a doctor dashboard. Every KPI and panel is bound to
 * live practice data; nothing here carries a static number or a sample patient.
 */

export type DashboardStatKey =
  | 'today_appointment_count'
  | 'upcoming_appointment_count'
  | 'later_appointment_count'
  | 'week_appointment_count'
  | 'all_appointment_count'
  | 'pending_appointments'
  | 'pending_requests'
  | 'attention_count'
  | 'patient_count'
  | 'activated_patients'
  | 'pending_activation_patients'
  | 'new_patients_month'
  | 'patient_growth'
  | 'confirmed_today_rate'
  | 'bp_uncontrolled_count'
  | 'bp_controlled_rate'
  | 'bp_patients_with_readings'
  | 'invoice_total_month'
  | 'invoice_paid_month'
  | 'invoice_outstanding_month'
  | 'invoice_count_month';

export type DashboardStatDef = {
  label: string;
  accent: DashboardAccent;
  hint?: string;
};

export const DASHBOARD_STATS: Record<DashboardStatKey, DashboardStatDef> = {
  today_appointment_count: { label: 'Visits today', accent: 'green' },
  upcoming_appointment_count: { label: 'Upcoming', accent: 'teal', hint: 'From now on' },
  later_appointment_count: { label: 'Booked after today', accent: 'teal' },
  week_appointment_count: { label: 'This week', accent: 'blue' },
  all_appointment_count: { label: 'Open bookings', accent: 'blue' },
  pending_appointments: { label: 'To confirm', accent: 'amber', hint: 'Booking requests' },
  pending_requests: { label: 'Join requests', accent: 'blue', hint: 'Patients asking to join' },
  attention_count: { label: 'Open items', accent: 'rose' },
  patient_count: { label: 'Patients', accent: 'blue', hint: 'On your panel' },
  activated_patients: { label: 'Activated', accent: 'green', hint: 'Signed in to Anixi' },
  pending_activation_patients: { label: 'Pending activation', accent: 'amber' },
  new_patients_month: { label: 'New this month', accent: 'teal' },
  patient_growth: { label: 'Growth vs last month', accent: 'teal' },
  confirmed_today_rate: { label: 'Confirmed today', accent: 'green', hint: 'Of today’s visits' },
  bp_uncontrolled_count: { label: 'BP above target', accent: 'rose', hint: 'Latest reading ≥140/90' },
  bp_controlled_rate: { label: 'BP at target', accent: 'green', hint: 'Of patients with readings' },
  bp_patients_with_readings: { label: 'With BP readings', accent: 'slate', hint: 'Last 90 days' },
  invoice_total_month: { label: 'Invoiced this month', accent: 'blue' },
  invoice_paid_month: { label: 'Paid this month', accent: 'green' },
  invoice_outstanding_month: { label: 'Outstanding', accent: 'amber', hint: 'Issued this month, unpaid' },
  invoice_count_month: { label: 'Invoices this month', accent: 'slate' },
};

export type DashboardPanelKey =
  | 'today_schedule'
  | 'later_schedule'
  | 'week_schedule'
  | 'all_schedule'
  | 'next_patient'
  | 'pending_confirmations'
  | 'attention'
  | 'bp_uncontrolled'
  | 'bp_control'
  | 'invoices_month'
  | 'unpaid_invoices'
  | 'confirmed_today'
  | 'pending_activation';

/** Compact panels sit beside larger ones; standard panels take half a row or more. */
export type PanelSize = 'compact' | 'standard';

type PanelDef = Omit<DoctorDashboardWidget, 'id' | 'order' | 'span'> & { size: PanelSize };

export const DASHBOARD_PANELS: Record<DashboardPanelKey, PanelDef> = {
  today_schedule: {
    type: 'schedule',
    title: "Today's schedule",
    subtitle: 'Every visit booked for today',
    accent: 'green',
    dataBinding: 'today_appointments',
    config: { emptyLabel: 'No visits booked for today', limit: 12 },
    size: 'standard',
  },
  later_schedule: {
    type: 'schedule',
    title: 'Coming up',
    subtitle: 'Booked after today',
    accent: 'teal',
    dataBinding: 'later_appointments',
    config: { emptyLabel: 'Nothing booked after today', limit: 8 },
    size: 'standard',
  },
  week_schedule: {
    type: 'schedule',
    title: 'This week',
    subtitle: 'Monday to Sunday',
    accent: 'blue',
    dataBinding: 'week_appointments',
    config: { emptyLabel: 'No visits this week', limit: 20 },
    size: 'standard',
  },
  all_schedule: {
    type: 'schedule',
    title: 'All open bookings',
    subtitle: 'Every visit that is not cancelled or done',
    accent: 'blue',
    dataBinding: 'all_appointments',
    config: { emptyLabel: 'No open bookings', limit: 20 },
    size: 'standard',
  },
  next_patient: {
    type: 'list',
    title: 'Up next',
    subtitle: 'Your next visit today',
    accent: 'teal',
    dataBinding: 'next_patient',
    config: { emptyLabel: 'No more visits today' },
    size: 'compact',
  },
  pending_confirmations: {
    type: 'list',
    title: 'Waiting for confirmation',
    subtitle: 'Booking requests to accept or move',
    accent: 'amber',
    dataBinding: 'pending_confirmation_appointments',
    config: { emptyLabel: 'No bookings waiting on you', limit: 8 },
    size: 'standard',
  },
  attention: {
    type: 'attention',
    title: 'Needs your attention',
    subtitle: 'Open items across your panel',
    accent: 'amber',
    dataBinding: 'attention_items',
    config: { emptyLabel: 'You are all caught up', limit: 8 },
    size: 'standard',
  },
  bp_uncontrolled: {
    type: 'list',
    title: 'Blood pressure above target',
    subtitle: 'Latest reading in 90 days is 140/90 or higher',
    accent: 'rose',
    dataBinding: 'bp_uncontrolled_patients',
    config: { emptyLabel: 'No recent readings above target', limit: 10 },
    size: 'standard',
  },
  bp_control: {
    type: 'progress',
    title: 'BP control',
    subtitle: 'Patients whose latest reading is below 140/90',
    accent: 'green',
    dataBinding: 'bp_controlled_rate',
    config: { captionBinding: 'bp_control_caption' },
    size: 'compact',
  },
  invoices_month: {
    type: 'list',
    title: 'Invoices this month',
    subtitle: 'Newest first',
    accent: 'blue',
    dataBinding: 'invoices_month',
    config: { emptyLabel: 'No invoices issued this month', limit: 8 },
    size: 'standard',
  },
  unpaid_invoices: {
    type: 'list',
    title: 'Unpaid invoices',
    subtitle: 'Issued this month and not yet paid',
    accent: 'amber',
    dataBinding: 'unpaid_invoices_month',
    config: { emptyLabel: 'Nothing outstanding this month', limit: 8 },
    size: 'standard',
  },
  confirmed_today: {
    type: 'progress',
    title: 'Confirmed today',
    subtitle: 'Today’s visits that are confirmed or done',
    accent: 'green',
    dataBinding: 'confirmed_today_rate',
    config: { captionBinding: 'confirmed_today_caption' },
    size: 'compact',
  },
  pending_activation: {
    type: 'list',
    title: 'Pending activation',
    subtitle: 'Roster patients who have not signed in yet',
    accent: 'amber',
    dataBinding: 'pending_activation_list',
    config: { emptyLabel: 'Every patient has activated', limit: 8 },
    size: 'standard',
  },
};

export type DashboardTopicKey =
  | 'schedule'
  | 'appointments'
  | 'week'
  | 'nextPatient'
  | 'confirmations'
  | 'followUps'
  | 'approvals'
  | 'caseload'
  | 'growth'
  | 'bp'
  | 'revenue'
  | 'attendance';

export type DashboardTopic = {
  key: DashboardTopicKey;
  /** Short noun used in replies and generated board titles. */
  label: string;
  match: RegExp;
  board: { title: string; subtitle: string };
  stats: DashboardStatKey[];
  panels: DashboardPanelKey[];
  /** KPIs that only make sense with this topic, removed along with it. */
  owns?: DashboardStatKey[];
};

/** Ordered: more specific topics first so "pending invoices" is billing, not bookings. */
export const DASHBOARD_TOPICS: DashboardTopic[] = [
  {
    key: 'bp',
    label: 'blood pressure control',
    match:
      /\b(blood ?pressure|bp|hypertens\w*|uncontrolled|systolic|diastolic)\b/i,
    board: { title: 'Blood pressure control', subtitle: 'Latest readings against the 140/90 target' },
    stats: ['bp_uncontrolled_count', 'bp_patients_with_readings'],
    panels: ['bp_uncontrolled', 'bp_control'],
    owns: ['bp_uncontrolled_count', 'bp_controlled_rate', 'bp_patients_with_readings'],
  },
  {
    key: 'revenue',
    label: 'invoices and revenue',
    match:
      /\b(revenue|invoices?|invoic\w+|billing|bills?|income|earnings|takings|turnover|payments?|unpaid|outstanding|money|finances?|financial|cash ?flow|sales)\b/i,
    board: { title: 'Revenue this month', subtitle: 'Invoices issued this calendar month' },
    stats: [
      'invoice_total_month',
      'invoice_paid_month',
      'invoice_outstanding_month',
      'invoice_count_month',
    ],
    panels: ['invoices_month', 'unpaid_invoices'],
    owns: [
      'invoice_total_month',
      'invoice_paid_month',
      'invoice_outstanding_month',
      'invoice_count_month',
    ],
  },
  {
    key: 'followUps',
    label: 'follow-ups',
    match:
      /\b(follow.?ups?|needs? (my )?attention|waiting on me|to.?dos?|tasks?|open items?|action items?|work ?queue|inbox|what needs me)\b/i,
    board: { title: 'Follow-up tracker', subtitle: 'Open items waiting on you' },
    stats: ['attention_count', 'pending_appointments', 'pending_requests'],
    panels: ['attention', 'pending_confirmations'],
  },
  {
    key: 'confirmations',
    label: 'bookings to confirm',
    match:
      /\b(pending (bookings?|appointments?|visits?|confirmations?)|unconfirmed|to confirm|confirmations?|booking requests?|appointment requests?)\b/i,
    board: { title: 'Bookings to confirm', subtitle: 'Requests waiting on your answer' },
    stats: ['pending_appointments', 'today_appointment_count'],
    panels: ['pending_confirmations'],
  },
  {
    key: 'approvals',
    label: 'join requests',
    match: /\b(approvals?|join requests?|patient requests?|waiting to join|sharing requests?)\b/i,
    board: { title: 'Join requests', subtitle: 'Patients asking to join your panel' },
    stats: ['pending_requests', 'patient_count'],
    panels: ['attention'],
  },
  {
    key: 'nextPatient',
    label: 'next patient',
    match: /\b(next patient|up next|who'?s next|who is next|next visit|next appointment)\b/i,
    board: { title: 'Up next', subtitle: 'Your next visit' },
    stats: ['today_appointment_count'],
    panels: ['next_patient', 'today_schedule'],
  },
  {
    key: 'week',
    label: 'this week',
    match: /\b(this week|weekly|week'?s|the week|7 days|seven days)\b/i,
    board: { title: 'This week', subtitle: 'Monday to Sunday' },
    stats: ['week_appointment_count', 'today_appointment_count', 'pending_appointments'],
    panels: ['week_schedule'],
  },
  {
    key: 'appointments',
    label: 'appointments',
    match:
      /\b(appointments?|bookings?|calendar|all (my )?visits|booked|all my (clinic )?days?)\b/i,
    board: { title: 'Appointments', subtitle: 'Today, later days, and requests to confirm' },
    stats: ['today_appointment_count', 'later_appointment_count', 'pending_appointments'],
    panels: ['today_schedule', 'later_schedule', 'pending_confirmations'],
  },
  {
    key: 'schedule',
    label: 'schedule',
    match:
      /\b(schedule|agenda|today'?s (visits|patients|clinic|list)|clinic list|day list|visits? today|who'?s coming|who is coming|my day)\b/i,
    board: { title: 'Schedule', subtitle: 'Today and what comes after' },
    stats: ['today_appointment_count', 'later_appointment_count', 'pending_appointments'],
    panels: ['today_schedule', 'later_schedule'],
  },
  {
    key: 'growth',
    label: 'patient growth',
    match: /\b(growth|new patients?|patients? added|sign.?ups?|grow(ing)?)\b/i,
    board: { title: 'Patient growth', subtitle: 'New patients by calendar month' },
    stats: ['new_patients_month', 'patient_growth', 'patient_count'],
    panels: [],
  },
  {
    key: 'attendance',
    label: 'confirmed visits',
    match: /\b(attendance|show.?rate|no.?shows?|confirmed (visits|today))\b/i,
    board: { title: 'Attendance today', subtitle: 'How many of today’s visits are confirmed' },
    stats: ['today_appointment_count', 'confirmed_today_rate'],
    panels: ['confirmed_today', 'today_schedule'],
  },
  {
    key: 'caseload',
    label: 'caseload',
    match:
      /\b(caseload|case load|panel|roster|my patients|patient (count|numbers|overview|list|mix)|how many patients|population|stable|critical|activation|activated)\b/i,
    board: { title: 'Caseload overview', subtitle: 'Your panel and who needs a closer look' },
    stats: [
      'patient_count',
      'activated_patients',
      'pending_activation_patients',
      'bp_uncontrolled_count',
    ],
    panels: ['bp_uncontrolled', 'pending_activation'],
  },
];

export function topicByKey(key: DashboardTopicKey): DashboardTopic {
  const topic = DASHBOARD_TOPICS.find((entry) => entry.key === key);
  if (!topic) throw new Error(`Unknown dashboard topic ${key}`);
  return topic;
}

/** Every topic named in the text, in the order they appear. */
export function matchTopics(text: string): DashboardTopic[] {
  const hits: Array<{ topic: DashboardTopic; index: number }> = [];
  for (const topic of DASHBOARD_TOPICS) {
    const found = topic.match.exec(text);
    if (found) hits.push({ topic, index: found.index });
  }
  const keys = new Set(hits.map((hit) => hit.topic.key));
  return hits
    .filter((hit) => {
      // "Pending appointments" is about confirmations, not the whole book.
      if (hit.topic.key === 'appointments' && keys.has('confirmations')) {
        return /\ball\b|\bevery\b/i.test(text);
      }
      // "Today's schedule and who's next" keeps both; "schedule" alone stays schedule.
      if (hit.topic.key === 'schedule' && keys.has('appointments')) return false;
      return true;
    })
    .sort((a, b) => a.index - b.index)
    .map((hit) => hit.topic);
}

export function statWidgetConfig(keys: DashboardStatKey[]) {
  return {
    stats: keys.map((key) => ({
      label: DASHBOARD_STATS[key].label,
      accent: DASHBOARD_STATS[key].accent,
      hint: DASHBOARD_STATS[key].hint,
      dataBinding: key,
    })),
  };
}

export function panelWidget(key: DashboardPanelKey): DoctorDashboardWidget {
  const { size, ...def } = DASHBOARD_PANELS[key];
  return {
    ...def,
    id: key.replace(/_/g, '-'),
    config: { ...(def.config ?? {}), size },
  };
}

/** Bindings that need data beyond the appointment and roster feeds. */
export const BP_BINDINGS = new Set([
  'bp_uncontrolled_count',
  'bp_controlled_rate',
  'bp_patients_with_readings',
  'bp_uncontrolled_patients',
  'bp_control_caption',
]);

export const BILLING_BINDINGS = new Set([
  'invoice_total_month',
  'invoice_paid_month',
  'invoice_outstanding_month',
  'invoice_count_month',
  'invoices_month',
  'unpaid_invoices_month',
]);

/** Data bindings a widget list reads, including KPI tiles inside stat rows. */
export function widgetBindings(widgets: DoctorDashboardWidget[]): Set<string> {
  const out = new Set<string>();
  for (const widget of widgets) {
    if (widget.dataBinding) out.add(widget.dataBinding);
    const stats = widget.config?.stats;
    if (Array.isArray(stats)) {
      for (const stat of stats as Array<{ dataBinding?: string }>) {
        if (stat.dataBinding) out.add(stat.dataBinding);
      }
    }
  }
  return out;
}
