import { CLINIC_ADMIN_COMMANDS, PATIENT_COMMANDS, PRACTICE_COMMANDS } from './ayahCommands';
import { DASHBOARD_STARTERS } from './dashboardStarterPrompts';

export const PRACTICE_COMPOSER_PHRASES = [
  'Ask a question…',
  ...PRACTICE_COMMANDS.map((command) => command.label),
];

export const CLINIC_COMPOSER_PHRASES = [
  'Ask about the clinic…',
  ...CLINIC_ADMIN_COMMANDS.map((command) => command.label),
];

export function patientComposerPhrases(firstName: string): string[] {
  const name = firstName.trim() || 'this patient';
  return [
    `Ask about ${name}…`,
    ...PATIENT_COMMANDS.map((command) => command.label),
  ];
}

export const DASHBOARD_LANDING_PHRASES = [
  'Describe the dashboard you want…',
  ...DASHBOARD_STARTERS.filter((starter) => starter.shortLabel !== 'Reset dashboard').map(
    (starter) => starter.prompt,
  ),
];

export const DASHBOARD_DOCK_PHRASES = [
  'e.g. Add a follow-up tracker next to my schedule…',
  'Show patients with uncontrolled BP',
  'Revenue and invoices this month',
  'Move the schedule to the top',
  'Rename this board to Monday clinic',
];
