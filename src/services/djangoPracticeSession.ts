import type { BookingPolicy, Practice, PracticeMember, PracticePermissions, PracticeSession } from '../types';
import { normalizeMemberRoles, normalizePermissions } from '../lib/practiceRoles';
import type { PracticeRole } from '../types';
import { djangoGetPracticeSession, djangoResolveMediaUrl } from './djangoApiService';
import { parsePracticeOrgType } from '../lib/doctorAccess';
import { readEnabledModules } from '../lib/enabledModules';

function parsePractice(raw: Record<string, unknown>): Practice {
  return {
    id: String(raw.id),
    name: String(raw.name ?? 'Practice'),
    timezone: String(raw.timezone ?? 'Africa/Johannesburg'),
    ownerId: String(raw.ownerId ?? ''),
    orgType: parsePracticeOrgType(raw.orgType),
    tradingName: raw.tradingName ? String(raw.tradingName) : undefined,
    bhfPracticeNumber: raw.bhfPracticeNumber ? String(raw.bhfPracticeNumber) : undefined,
    locations: Array.isArray(raw.locations) ? (raw.locations as Practice['locations']) : [],
    rooms: Array.isArray(raw.rooms) ? (raw.rooms as Practice['rooms']) : [],
    consultTypes: Array.isArray(raw.consultTypes) ? (raw.consultTypes as Practice['consultTypes']) : [],
    consultTypeSettings: Array.isArray(raw.consultTypeSettings)
      ? (raw.consultTypeSettings as Practice['consultTypeSettings'])
      : undefined,
    publicListing: (raw.publicListing as Practice['publicListing']) ?? undefined,
    acceptedSchemes: Array.isArray(raw.acceptedSchemes)
      ? (raw.acceptedSchemes as Practice['acceptedSchemes'])
      : undefined,
    acceptedPlans: Array.isArray(raw.acceptedPlans)
      ? (raw.acceptedPlans as Practice['acceptedPlans'])
      : undefined,
    configureAcceptedSchemes: raw.configureAcceptedSchemes === true,
    clinicCode: raw.clinicCode ? String(raw.clinicCode) : undefined,
    logoUrl: raw.logoUrl ? String(raw.logoUrl) : undefined,
    billingProfile: (raw.billingProfile as Practice['billingProfile']) ?? undefined,
    enabledModules: readEnabledModules(raw.enabledModules),
    createdAt: raw.createdAt ? new Date(String(raw.createdAt)) : new Date(),
    updatedAt: raw.updatedAt ? new Date(String(raw.updatedAt)) : new Date(),
  };
}

function parseMember(raw: Record<string, unknown>): PracticeMember {
  const role = (raw.role as PracticeMember['role']) ?? 'delegate';
  const roles = normalizeMemberRoles(
    role,
    Array.isArray(raw.roles) ? (raw.roles as PracticeRole[]) : undefined,
  );
  const rawPermissions = (raw.permissions as Partial<PracticePermissions> | undefined) ?? {};
  return {
    uid: String(raw.uid),
    practiceId: String(raw.practiceId),
    role,
    roles,
    permissions: normalizePermissions(rawPermissions, roles),
    status: (raw.status as PracticeMember['status']) ?? 'active',
    isClinician: Boolean(raw.isClinician),
    displayName: raw.displayName ? String(raw.displayName) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    createdAt: raw.createdAt ? new Date(String(raw.createdAt)) : new Date(),
    updatedAt: raw.updatedAt ? new Date(String(raw.updatedAt)) : new Date(),
  };
}

function parseBookingPolicy(raw: Record<string, unknown>): BookingPolicy {
  return {
    practiceId: String(raw.practiceId),
    patientCancellationWindowHours: Number(raw.patientCancellationWindowHours ?? 24),
    doctorCancellationWindowHours: Number(raw.doctorCancellationWindowHours ?? 2),
    noShowPolicyText: String(raw.noShowPolicyText ?? ''),
    confirmationMode:
      raw.confirmationMode === 'doctor_confirms' || raw.confirmationMode === 'manual'
        ? 'doctor_confirms'
        : 'auto',
    updatedAt: raw.updatedAt ? new Date(String(raw.updatedAt)) : new Date(),
  };
}

/** Load authoritative practice session from Django (real role + permissions). */
export async function loadDjangoPracticeSession(_uid: string): Promise<PracticeSession | null> {
  const payload = await djangoGetPracticeSession();
  if (!payload) return null;

  let practice = parsePractice(payload.practice as Record<string, unknown>);
  const resolvedLogo = await djangoResolveMediaUrl(practice.logoUrl);
  if (resolvedLogo) {
    practice = { ...practice, logoUrl: resolvedLogo };
  }
  const member = parseMember(payload.member as Record<string, unknown>);
  const bookingPolicy = parseBookingPolicy(payload.bookingPolicy as Record<string, unknown>);

  return {
    practice,
    member,
    bookingPolicy,
  };
}
