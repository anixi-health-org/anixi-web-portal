/** Last roster page and outcome record, so a return visit paints before the network. */

const ROSTER_TTL_MS = 60_000;
const OUTCOMES_TTL_MS = 5 * 60_000;

type Stamp<T> = { savedAt: number; value: T };

const memory = new Map<string, Stamp<unknown>>();

function read<T>(key: string, ttlMs: number, allowStale: boolean): T | null {
  const hit = memory.get(key) as Stamp<T> | undefined;
  if (hit && (allowStale || Date.now() - hit.savedAt < ttlMs)) return hit.value;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Stamp<T>;
    if (!allowStale && Date.now() - parsed.savedAt >= ttlMs) return null;
    memory.set(key, parsed);
    return parsed.value;
  } catch {
    return null;
  }
}

function write<T>(key: string, value: T): void {
  const entry: Stamp<T> = { savedAt: Date.now(), value };
  memory.set(key, entry);
  try {
    sessionStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // A full private-mode store still leaves the in-memory copy.
  }
}

export type CachedRosterPage = { patients: unknown[]; total: number };

export function rosterCacheKey(
  practiceId: string,
  query: { q?: string; page?: number; facilityId?: string },
): string {
  return `roster:${practiceId}:${query.page ?? 1}:${query.facilityId ?? ''}:${(query.q ?? '').trim().toLowerCase()}`;
}

export function readRosterCache(key: string, allowStale = true): CachedRosterPage | null {
  return read<CachedRosterPage>(key, ROSTER_TTL_MS, allowStale);
}

export function writeRosterCache(key: string, value: CachedRosterPage): void {
  write(key, value);
}

export function invalidateRosterCache(practiceId: string): void {
  const prefix = `roster:${practiceId}:`;
  Array.from(memory.keys()).forEach((key) => {
    if (key.startsWith(prefix)) memory.delete(key);
  });
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage that is blocked.
  }
}

export function outcomesCacheKey(practiceId: string, months: number): string {
  return `outcomes:${practiceId || 'session'}:${months}`;
}

export function readOutcomesCache<T>(key: string, allowStale = true): T | null {
  return read<T>(key, OUTCOMES_TTL_MS, allowStale);
}

export function writeOutcomesCache<T>(key: string, value: T): void {
  write(key, value);
}

export function clearClinicPageCache(): void {
  memory.clear();
  try {
    sessionStorage.clear();
  } catch {
    // Ignore storage that is blocked.
  }
}
