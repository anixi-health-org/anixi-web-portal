import type { BookableBlock } from '../types';
import {
  groupBlocksByDay,
  summarizeWeek,
  uniquePeriodsFromBlocks,
} from './availabilitySchedule';

function block(partial: Partial<BookableBlock> & Pick<BookableBlock, 'dayOfWeek'>): BookableBlock {
  const stamp = new Date('2026-01-01T08:00:00Z');
  return {
    id: partial.id ?? `b-${partial.dayOfWeek}-${partial.startTime ?? '08:00'}`,
    practiceId: 'p1',
    doctorId: 'd1',
    startTime: '08:00',
    endTime: '17:00',
    locationId: 'loc',
    allowedConsultTypes: ['initial'],
    slotDurationMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 5,
    active: true,
    createdAt: stamp,
    updatedAt: stamp,
    ...partial,
    dayOfWeek: partial.dayOfWeek,
  };
}

describe('uniquePeriodsFromBlocks', () => {
  it('collapses duplicate periods on one day', () => {
    const periods = uniquePeriodsFromBlocks([
      block({ id: '1', dayOfWeek: 4 }),
      block({ id: '2', dayOfWeek: 4 }),
      block({ id: '3', dayOfWeek: 4, startTime: '13:00', endTime: '17:00' }),
    ]);
    expect(periods).toHaveLength(2);
  });
});

describe('summarizeWeek', () => {
  it('shows a single Mon–Fri line when weekdays match', () => {
    const byDay = groupBlocksByDay([
      block({ dayOfWeek: 1 }),
      block({ dayOfWeek: 2 }),
      block({ dayOfWeek: 3 }),
      block({ dayOfWeek: 4 }),
      block({ dayOfWeek: 5 }),
    ]);
    expect(summarizeWeek(byDay)).toBe('Monday–Friday · 8:00 AM – 5:00 PM');
  });

  it('dedupes before building the summary string', () => {
    const byDay = groupBlocksByDay([
      block({ id: 'a', dayOfWeek: 4 }),
      block({ id: 'b', dayOfWeek: 4 }),
      block({ id: 'c', dayOfWeek: 4 }),
    ]);
    expect(summarizeWeek(byDay)).toBe('Thu 8:00 AM – 5:00 PM');
  });
});
