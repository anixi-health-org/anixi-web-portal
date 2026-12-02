/** Doctor-only offline patient read cache policy (Phase A). */

export const OFFLINE_PATIENT_RECENT_LIMIT = 20;
export const OFFLINE_PATIENT_HARD_CAP = 50;
/** Drop unpinned copies after 7 days without open. */
export const OFFLINE_PATIENT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export type OfflinePatientIndexEntry = {
  patientId: string;
  pinned: boolean;
  lastOpenedAt: number;
};

export function buildOfflinePatientKey(
  doctorId: string,
  practiceId: string | null | undefined,
  patientId: string,
): string {
  const practice = practiceId?.trim() || 'solo';
  return `${doctorId}::${practice}::${patientId}`;
}

export function buildOfflineScopeKey(
  doctorId: string,
  practiceId: string | null | undefined,
): string {
  return `${doctorId}::${practiceId?.trim() || 'solo'}`;
}

export function shouldKeepOfflineEntry(
  entry: Pick<OfflinePatientIndexEntry, 'pinned' | 'lastOpenedAt'>,
  now: number,
  retentionMs: number = OFFLINE_PATIENT_RETENTION_MS,
): boolean {
  if (entry.pinned) return true;
  return now - entry.lastOpenedAt <= retentionMs;
}

export function pruneExpiredOfflineEntries<T extends OfflinePatientIndexEntry>(
  entries: T[],
  now: number,
  retentionMs: number = OFFLINE_PATIENT_RETENTION_MS,
): T[] {
  return entries.filter((entry) => shouldKeepOfflineEntry(entry, now, retentionMs));
}

/**
 * Insert or refresh a patient touch, then enforce recent + hard-cap limits.
 * Pinned entries are never evicted to make room for unpinned ones.
 */
export function nextOfflineEntriesAfterTouch<T extends OfflinePatientIndexEntry>(
  existing: T[],
  touch: T,
  options: {
    recentLimit: number;
    hardCap: number;
    now: number;
    retentionMs?: number;
  },
): T[] {
  const retentionMs = options.retentionMs ?? OFFLINE_PATIENT_RETENTION_MS;
  const byId = new Map<string, T>();
  for (const entry of existing) {
    byId.set(entry.patientId, entry);
  }
  const prior = byId.get(touch.patientId);
  byId.set(touch.patientId, {
    ...prior,
    ...touch,
    pinned: touch.pinned || Boolean(prior?.pinned),
  } as T);

  let list = pruneExpiredOfflineEntries(Array.from(byId.values()), options.now, retentionMs);

  // Prefer most recently opened.
  list.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);

  const pinned = list.filter((e) => e.pinned);
  const unpinned = list.filter((e) => !e.pinned);

  // Cap unpinned to recentLimit, but allow pinned beyond that until hardCap.
  const unpinnedKept = unpinned.slice(0, options.recentLimit);
  list = [...pinned, ...unpinnedKept].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);

  while (list.length > options.hardCap) {
    const evictIndex = [...list]
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => !entry.pinned)
      .sort((a, b) => a.entry.lastOpenedAt - b.entry.lastOpenedAt)[0]?.index;
    if (evictIndex == null) {
      // All pinned and over cap — drop oldest overall (pathological).
      list.sort((a, b) => a.lastOpenedAt - b.lastOpenedAt);
      list.shift();
      list.sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
      continue;
    }
    list.splice(evictIndex, 1);
  }

  return list;
}
