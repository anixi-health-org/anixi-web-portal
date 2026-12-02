import {
  OFFLINE_PATIENT_HARD_CAP,
  OFFLINE_PATIENT_RECENT_LIMIT,
  OFFLINE_PATIENT_RETENTION_MS,
  buildOfflinePatientKey,
  nextOfflineEntriesAfterTouch,
  pruneExpiredOfflineEntries,
  shouldKeepOfflineEntry,
} from './offlinePatientCachePolicy';

describe('offlinePatientCachePolicy', () => {
  const now = 1_700_000_000_000;

  it('builds a scope key from doctor and practice', () => {
    expect(buildOfflinePatientKey('doc-1', 'prac-9', 'pat-3')).toBe('doc-1::prac-9::pat-3');
    expect(buildOfflinePatientKey('doc-1', null, 'pat-3')).toBe('doc-1::solo::pat-3');
  });

  it('keeps pinned entries even when older than retention', () => {
    expect(
      shouldKeepOfflineEntry(
        {
          pinned: true,
          lastOpenedAt: now - OFFLINE_PATIENT_RETENTION_MS - 1,
        },
        now,
      ),
    ).toBe(true);
  });

  it('drops unpinned entries older than retention', () => {
    expect(
      shouldKeepOfflineEntry(
        {
          pinned: false,
          lastOpenedAt: now - OFFLINE_PATIENT_RETENTION_MS - 1,
        },
        now,
      ),
    ).toBe(false);
  });

  it('prunes expired unpinned entries and keeps recent + pinned', () => {
    const kept = pruneExpiredOfflineEntries(
      [
        { patientId: 'old', pinned: false, lastOpenedAt: now - OFFLINE_PATIENT_RETENTION_MS - 10 },
        { patientId: 'pin', pinned: true, lastOpenedAt: now - OFFLINE_PATIENT_RETENTION_MS - 10 },
        { patientId: 'fresh', pinned: false, lastOpenedAt: now - 1000 },
      ],
      now,
    );
    expect(kept.map((e) => e.patientId).sort()).toEqual(['fresh', 'pin']);
  });

  it('evicts oldest unpinned when over hard cap, never pinned first', () => {
    const entries = Array.from({ length: OFFLINE_PATIENT_HARD_CAP }, (_, i) => ({
      patientId: `u${i}`,
      pinned: false,
      lastOpenedAt: now - i * 1000,
    }));
    entries.push({
      patientId: 'pinned',
      pinned: true,
      lastOpenedAt: now - 999_999,
    });

    const next = nextOfflineEntriesAfterTouch(
      entries,
      { patientId: 'new', pinned: false, lastOpenedAt: now },
      { recentLimit: OFFLINE_PATIENT_RECENT_LIMIT, hardCap: OFFLINE_PATIENT_HARD_CAP, now },
    );

    expect(next.some((e) => e.patientId === 'pinned')).toBe(true);
    expect(next.some((e) => e.patientId === 'new')).toBe(true);
    expect(next.length).toBeLessThanOrEqual(OFFLINE_PATIENT_HARD_CAP);
  });

  it('updates lastOpenedAt when touching an existing patient', () => {
    const next = nextOfflineEntriesAfterTouch(
      [{ patientId: 'p1', pinned: true, lastOpenedAt: now - 5000 }],
      { patientId: 'p1', pinned: true, lastOpenedAt: now },
      { recentLimit: 20, hardCap: 50, now },
    );
    expect(next).toHaveLength(1);
    expect(next[0].lastOpenedAt).toBe(now);
    expect(next[0].pinned).toBe(true);
  });
});
