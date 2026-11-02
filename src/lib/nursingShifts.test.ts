import {
  addDays,
  allowedNextStatuses,
  findOverlappingShift,
  formatHours,
  formatRands,
  groupShiftsByDay,
  isoToPracticeInput,
  parseRandsToCents,
  practiceDayKey,
  practiceInputToIso,
  shiftAmountCents,
  shiftMinutes,
  summarizeCompletedShifts,
  validateShiftWindow,
  weekStartKey,
  type ShiftWindow,
  type SummaryShift,
} from './nursingShifts';

const shift = (over: Partial<ShiftWindow>): ShiftWindow => ({
  id: 's1',
  nurseId: 'n1',
  startsAt: '2026-11-02T07:00:00+02:00',
  endsAt: '2026-11-02T15:00:00+02:00',
  status: 'confirmed',
  ...over,
});

describe('shift math', () => {
  it('computes minutes and amounts rounded half up', () => {
    expect(shiftMinutes('2026-11-02T07:00:00+02:00', '2026-11-02T11:30:00+02:00')).toBe(270);
    expect(shiftAmountCents(270, 25000)).toBe(112500);
    expect(shiftAmountCents(1, 25001)).toBe(417);
    expect(shiftAmountCents(60, null)).toBeNull();
  });

  it('validates the shift window', () => {
    expect(validateShiftWindow('2026-11-02T07:00:00+02:00', '2026-11-02T07:00:00+02:00')).toMatch(/end after/);
    expect(validateShiftWindow('2026-11-02T07:00:00+02:00', '2026-11-03T08:00:00+02:00')).toMatch(/24 hours/);
    expect(validateShiftWindow('', '2026-11-02T07:00:00+02:00')).toMatch(/start/);
    expect(validateShiftWindow('2026-11-02T07:00:00+02:00', '2026-11-02T19:00:00+02:00')).toBeNull();
  });

  it('formats hours and rands', () => {
    expect(formatHours(480)).toBe('8 h');
    expect(formatHours(270)).toBe('4 h 30 min');
    expect(formatRands(312550)).toBe('R 3 125.50');
    expect(formatRands(5)).toBe('R 0.05');
    expect(formatRands(null)).toBe('Not priced');
  });

  it('parses rand input', () => {
    expect(parseRandsToCents('250')).toBe(25000);
    expect(parseRandsToCents('R 1 250,5')).toBe(125050);
    expect(parseRandsToCents('12.345')).toBeNull();
    expect(parseRandsToCents('')).toBeNull();
  });
});

describe('overlap', () => {
  const existing = [shift({ id: 'a' })];

  it('flags overlapping confirmed shifts for the same nurse', () => {
    const clash = findOverlappingShift(
      shift({ id: 'b', startsAt: '2026-11-02T14:00:00+02:00', endsAt: '2026-11-02T22:00:00+02:00' }),
      existing,
    );
    expect(clash?.id).toBe('a');
  });

  it('allows back-to-back, other nurses, requests, unnamed nurses and itself', () => {
    expect(
      findOverlappingShift(
        shift({ id: 'b', startsAt: '2026-11-02T15:00:00+02:00', endsAt: '2026-11-02T23:00:00+02:00' }),
        existing,
      ),
    ).toBeNull();
    expect(findOverlappingShift(shift({ id: 'b', nurseId: 'n2' }), existing)).toBeNull();
    expect(findOverlappingShift(shift({ id: 'b', status: 'requested' }), existing)).toBeNull();
    expect(findOverlappingShift(shift({ id: 'b', nurseId: null }), existing)).toBeNull();
    expect(findOverlappingShift(shift({ id: 'a' }), existing)).toBeNull();
  });

  it('ignores cancelled and no-show shifts', () => {
    expect(findOverlappingShift(shift({ id: 'b' }), [shift({ id: 'a', status: 'cancelled' })])).toBeNull();
    expect(findOverlappingShift(shift({ id: 'b' }), [shift({ id: 'a', status: 'no_show' })])).toBeNull();
  });
});

describe('status transitions', () => {
  it('lists allowed next steps', () => {
    expect(allowedNextStatuses('requested')).toEqual(['confirmed', 'cancelled']);
    expect(allowedNextStatuses('confirmed')).toEqual(['completed', 'cancelled', 'no_show']);
    expect(allowedNextStatuses('completed')).toEqual([]);
  });
});

describe('summary', () => {
  it('totals completed shifts per agency', () => {
    const rows: SummaryShift[] = [
      { ...shift({ id: '1', status: 'completed' }), agencyId: 'a1', agencyName: 'Zeta', hourlyRateCents: 25000 },
      {
        ...shift({ id: '2', status: 'completed', endsAt: '2026-11-02T11:30:00+02:00' }),
        agencyId: 'a1',
        agencyName: 'Zeta',
        hourlyRateCents: 25000,
      },
      { ...shift({ id: '3', status: 'completed' }), agencyId: 'a2', agencyName: 'alpha', hourlyRateCents: null },
      { ...shift({ id: '4', status: 'confirmed' }), agencyId: 'a2', agencyName: 'alpha', hourlyRateCents: 1 },
    ];
    const out = summarizeCompletedShifts(rows);
    expect(out.map((r) => r.agencyName)).toEqual(['alpha', 'Zeta']);
    expect(out[1]).toEqual({
      agencyId: 'a1',
      agencyName: 'Zeta',
      shiftCount: 2,
      totalMinutes: 750,
      amountCents: 312500,
      unpricedShiftCount: 0,
    });
    expect(out[0].unpricedShiftCount).toBe(1);
    expect(out[0].amountCents).toBe(0);
  });
});

describe('practice dates', () => {
  it('uses Africa/Johannesburg for day keys', () => {
    expect(practiceDayKey('2026-10-31T22:30:00Z')).toBe('2026-11-01');
    expect(practiceDayKey('2026-10-31T21:30:00Z')).toBe('2026-10-31');
  });

  it('round-trips datetime-local values', () => {
    expect(practiceInputToIso('2026-11-02T07:00')).toBe('2026-11-02T07:00:00+02:00');
    expect(isoToPracticeInput('2026-11-02T05:00:00Z')).toBe('2026-11-02T07:00');
    expect(practiceInputToIso('bad')).toBe('');
  });

  it('finds the Monday of a week and adds days across months', () => {
    expect(weekStartKey('2026-11-01')).toBe('2026-10-26'); // Sunday
    expect(weekStartKey('2026-11-02')).toBe('2026-11-02'); // Monday
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
  });

  it('groups shifts by practice start day in order', () => {
    const grouped = groupShiftsByDay([
      shift({ id: 'late', startsAt: '2026-11-02T18:00:00+02:00' }),
      shift({ id: 'early', startsAt: '2026-11-02T06:00:00+02:00' }),
      shift({ id: 'night', startsAt: '2026-11-01T23:00:00+02:00' }),
    ]);
    expect(Array.from(grouped.keys())).toEqual(['2026-11-01', '2026-11-02']);
    expect(grouped.get('2026-11-02')?.map((s) => s.id)).toEqual(['early', 'late']);
  });
});
