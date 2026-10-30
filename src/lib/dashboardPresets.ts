import type { DoctorDashboardLayout, DoctorDashboardWidget } from '../types/doctorDashboard';
import {
  panelWidget,
  statWidgetConfig,
  topicByKey,
  type DashboardPanelKey,
  type DashboardStatKey,
  type DashboardTopic,
} from './dashboardCatalog';
import { classifyDashboardIntent, type DashboardIntentKind } from './dashboardIntent';
import { normalizeDashboardLayout } from './dashboardLayout';

export type Preset = Pick<DoctorDashboardLayout, 'title' | 'subtitle' | 'widgets'>;

export function composeBoard(
  title: string,
  subtitle: string,
  stats: DashboardStatKey[],
  panels: DashboardPanelKey[],
): Preset {
  const widgets: DoctorDashboardWidget[] = [];
  if (stats.length > 0) {
    widgets.push({ id: 'kpis', type: 'stat_row', span: 12, config: statWidgetConfig(stats) });
  }
  panels.forEach((key) => widgets.push(panelWidget(key)));
  return {
    title,
    subtitle,
    widgets: normalizeDashboardLayout(widgets.map((widget, order) => ({ ...widget, order }))),
  };
}

export type BoardParts = {
  title: string;
  subtitle: string;
  stats: DashboardStatKey[];
  panels: DashboardPanelKey[];
};

const PRESET_PARTS: Record<Exclude<DashboardIntentKind, 'custom' | 'reset'>, BoardParts> = {
  minimal: {
    title: "Today's clinic",
    subtitle: 'Schedule and who needs you',
    stats: [],
    panels: ['today_schedule', 'attention'],
  },
  morning: {
    title: 'Morning command center',
    subtitle: 'Everything you need before clinic starts',
    stats: ['today_appointment_count', 'pending_appointments', 'attention_count', 'bp_uncontrolled_count'],
    panels: ['next_patient', 'today_schedule', 'attention', 'bp_uncontrolled'],
  },
  appointments: {
    title: 'Appointments',
    subtitle: 'Today, later days, and requests to confirm',
    stats: ['today_appointment_count', 'later_appointment_count', 'pending_appointments'],
    panels: ['today_schedule', 'later_schedule', 'pending_confirmations'],
  },
  caseload: topicParts(topicByKey('caseload')),
  preClinic: {
    title: 'Pre-clinic briefing',
    subtitle: 'Who is coming in and what to check first',
    stats: ['today_appointment_count', 'pending_appointments', 'bp_uncontrolled_count'],
    panels: ['next_patient', 'today_schedule', 'attention', 'bp_uncontrolled'],
  },
  followUps: topicParts(topicByKey('followUps')),
};

export function topicParts(topic: DashboardTopic): BoardParts {
  return {
    title: topic.board.title,
    subtitle: topic.board.subtitle,
    stats: topic.stats,
    panels: topic.panels,
  };
}

export function presetParts(kind: Exclude<DashboardIntentKind, 'custom' | 'reset'>): BoardParts {
  return PRESET_PARTS[kind];
}

export function boardFromParts(parts: BoardParts): Preset {
  return composeBoard(parts.title, parts.subtitle, parts.stats, parts.panels);
}

export function presetForIntent(kind: Exclude<DashboardIntentKind, 'custom'>): Preset {
  if (kind === 'reset') {
    return { title: 'My dashboard', subtitle: 'Tell Ayah what you want to see', widgets: [] };
  }
  return boardFromParts(PRESET_PARTS[kind]);
}

export function matchDashboardPreset(prompt: string): Preset | null {
  const intent = classifyDashboardIntent(prompt);
  if (!intent.applyPreset || intent.kind === 'custom') return null;
  return presetForIntent(intent.kind);
}

/** Match starter prompts and infer layouts from natural-language dashboard requests. */
export function inferDashboardLayout(prompt: string): Preset | null {
  return matchDashboardPreset(prompt);
}

/** Sanitize, dedupe, and size widgets before render or save. */
export function prepareDashboardWidgets(widgets: DoctorDashboardWidget[]): DoctorDashboardWidget[] {
  return normalizeDashboardLayout(widgets);
}

export function getPresetByKey(key: Exclude<DashboardIntentKind, 'custom'>): Preset {
  return presetForIntent(key);
}
