import type { PracticeRole } from '../types';
import { clinicianGivenName, clinicianHeaderLabel } from './clinicianName';
import { formatRoleList, normalizeMemberRoles } from './practiceRoles';

/** Roles that use the Dr. honorific in headers and greetings (registered medical practitioners). */
const DOCTOR_HONORIFIC_ROLES: PracticeRole[] = ['doctor', 'locum'];

const PLACEHOLDER_DISPLAY_NAMES = new Set([
  'admin',
  'clinic',
  'clinic admin',
  'clinic administrator',
  'clinician',
  'doctor',
  'team member',
  'there',
]);

export function isPlaceholderDisplayName(name?: string | null): boolean {
  const normalized = (name || '').trim().toLowerCase();
  return !normalized || PLACEHOLDER_DISPLAY_NAMES.has(normalized);
}

function titleCaseWord(word: string): string {
  if (!word) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function displayNameFromEmail(email?: string | null): string | undefined {
  const trimmed = (email || '').trim();
  if (!trimmed || !trimmed.includes('@')) return undefined;
  const local = trimmed.split('@')[0]?.replace(/[._+-]+/g, ' ').trim();
  if (!local || isPlaceholderDisplayName(local)) return undefined;
  return local.split(/\s+/).filter(Boolean).map(titleCaseWord).join(' ');
}

/** Prefer roster / profile names over generic account labels like "Clinic". */
export function resolvePracticeMemberDisplayName(options: {
  userDisplayName?: string | null;
  memberDisplayName?: string | null;
  memberEmail?: string | null;
  userEmail?: string | null;
}): string | undefined {
  for (const candidate of [options.memberDisplayName, options.userDisplayName]) {
    const trimmed = candidate?.trim();
    if (trimmed && !isPlaceholderDisplayName(trimmed)) return trimmed;
  }
  return (
    displayNameFromEmail(options.memberEmail) ?? displayNameFromEmail(options.userEmail) ?? undefined
  );
}

export function memberUsesDoctorHonorific(roles: PracticeRole[]): boolean {
  const normalized = normalizeMemberRoles('delegate', roles);
  return normalized.some((role) => DOCTOR_HONORIFIC_ROLES.includes(role));
}

/** Subtitle under the user name in the portal header (e.g. Clinical Associate, Receptionist). */
export function practiceMemberSubtitle(roles: PracticeRole[]): string | null {
  const normalized = normalizeMemberRoles('delegate', roles);
  if (!normalized.length || (normalized.length === 1 && normalized[0] === 'delegate')) {
    return null;
  }
  return formatRoleList(normalized);
}

export function practiceMemberHeaderLabel(
  displayName: string | undefined | null,
  roles: PracticeRole[],
): string {
  const trimmed = (displayName || '').trim();
  if (!trimmed) return 'Team member';
  if (memberUsesDoctorHonorific(roles)) {
    return clinicianHeaderLabel(trimmed);
  }
  const given = trimmed.split(/\s+/).filter(Boolean)[0];
  return given || trimmed;
}

/** First name (or given name) for welcome lines — Dr. prefix only when honorific applies. */
export function practiceMemberWelcomeName(
  displayName: string | undefined | null,
  roles: PracticeRole[],
): string {
  const trimmed = (displayName || '').trim();
  if (!trimmed) {
    return memberUsesDoctorHonorific(roles) ? 'Doctor' : 'there';
  }
  if (memberUsesDoctorHonorific(roles)) {
    return clinicianGivenName(trimmed);
  }
  return trimmed.split(/\s+/).filter(Boolean)[0] || trimmed;
}

/** Greeting fragment after "Good morning," — includes Dr. when appropriate. */
export function practiceMemberGreetingLabel(
  displayName: string | undefined | null,
  roles: PracticeRole[],
): string {
  const trimmed = (displayName || '').trim();
  if (!trimmed) return memberUsesDoctorHonorific(roles) ? 'Doctor' : 'there';
  if (memberUsesDoctorHonorific(roles)) {
    return clinicianHeaderLabel(trimmed);
  }
  return practiceMemberWelcomeName(trimmed, roles);
}

export type PortalWorkspace = 'clinic' | 'clinical';

const CLINIC_OPS_ROLES: PracticeRole[] = [
  'owner',
  'administrator',
  'practice_manager',
  'receptionist',
  'billing_clerk',
  'content_creator',
];
const CLINICAL_ROLES: PracticeRole[] = ['doctor', 'nurse', 'clinical_associate', 'allied_health', 'locum'];

/**
 * Header subtitle for the workspace the user is in, so someone with two roles always sees
 * which hat they are wearing: "Owner · AfriMed Clinic" in clinic ops, "Doctor · AfriMed
 * Clinic" in the clinical workspace. Falls back to all roles when none match the workspace.
 */
export function workspaceRoleSubtitle(
  roles: PracticeRole[],
  workspace: PortalWorkspace,
  practiceName?: string | null,
  options?: { isClinician?: boolean },
): string | null {
  const normalized = normalizeMemberRoles('delegate', roles).filter((role) => role !== 'delegate');
  if (!normalized.length) return null;
  const wanted = workspace === 'clinic' ? CLINIC_OPS_ROLES : CLINICAL_ROLES;
  const inWorkspace = normalized.filter((role) => wanted.includes(role));
  let label = formatRoleList(inWorkspace.length ? inWorkspace : normalized);
  if (workspace === 'clinical' && !inWorkspace.length && options?.isClinician) {
    label = 'Clinician';
  }
  const place = (practiceName || '').trim();
  return place ? `${label} · ${place}` : label;
}
