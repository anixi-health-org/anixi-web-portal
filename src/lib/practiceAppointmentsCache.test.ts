import {
  invalidatePracticeAppointmentsCache,
  practiceAppointmentsCacheKey,
  readPracticeAppointmentsCache,
  writePracticeAppointmentsCache,
} from './practiceAppointmentsCache';

describe('practiceAppointmentsCache', () => {
  beforeEach(() => {
    invalidatePracticeAppointmentsCache();
  });

  it('stores and reads by practice and date range', () => {
    const key = practiceAppointmentsCacheKey('p1', { fromDate: '2026-11-04', toDate: '2026-11-04' });
    writePracticeAppointmentsCache(key, [{ id: 'a1' } as never], 60_000);
    expect(readPracticeAppointmentsCache(key)).toHaveLength(1);
  });

  it('invalidates all keys for a practice', () => {
    const k1 = practiceAppointmentsCacheKey('p1', { fromDate: '2026-11-04' });
    const k2 = practiceAppointmentsCacheKey('p2', { fromDate: '2026-11-04' });
    writePracticeAppointmentsCache(k1, []);
    writePracticeAppointmentsCache(k2, []);
    invalidatePracticeAppointmentsCache('p1');
    expect(readPracticeAppointmentsCache(k1)).toBeNull();
    expect(readPracticeAppointmentsCache(k2)).toEqual([]);
  });
});
