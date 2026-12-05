import type { Appointment } from '../types';

type CacheEntry = {
  expiresAt: number;
  appointments: Appointment[];
};

const cache = new Map<string, CacheEntry>();

/** Short TTL — live queue/rooms refresh often; stale-while-revalidate on background fetch. */
export const PRACTICE_APPOINTMENTS_CACHE_TTL_MS = 45_000;

export function practiceAppointmentsCacheKey(
  practiceId: string,
  opts?: { fromDate?: string; toDate?: string; doctorId?: string; facilityId?: string },
): string {
  return [
    practiceId,
    opts?.fromDate ?? '',
    opts?.toDate ?? '',
    opts?.doctorId ?? '',
    opts?.facilityId ?? '',
  ].join('|');
}

export function readPracticeAppointmentsCache(key: string): Appointment[] | null {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.appointments;
}

export function writePracticeAppointmentsCache(
  key: string,
  appointments: Appointment[],
  ttlMs: number = PRACTICE_APPOINTMENTS_CACHE_TTL_MS,
): void {
  cache.set(key, {
    appointments,
    expiresAt: Date.now() + ttlMs,
  });
}

/** Drop cached day lists after check-in, room assign, or other appointment mutations. */
export function invalidatePracticeAppointmentsCache(practiceId?: string): void {
  if (!practiceId) {
    cache.clear();
    return;
  }
  const prefix = `${practiceId}|`;
  Array.from(cache.keys()).forEach((key) => {
    if (key.startsWith(prefix)) cache.delete(key);
  });
}
