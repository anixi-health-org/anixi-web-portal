import type { Appointment } from '../../types';
import { visibleHourRange } from './calendarDateUtils';

const apt = (time: string, status: Appointment['status'] = 'confirmed'): Appointment =>
  ({
    time,
    status,
    durationMinutes: 30,
  }) as Appointment;

describe('visibleHourRange', () => {
  it('returns null fallback as empty grid when there are no windows or visits', () => {
    expect(visibleHourRange([], [], { fallback: null })).toEqual({
      startHour: 0,
      endHour: 0,
    });
  });

  it('sizes the grid from clinic windows with end padding', () => {
    expect(
      visibleHourRange([{ start: 7 * 60, end: 19 * 60 }], [], {
        fallback: null,
        endPaddingMinutes: 30,
      }),
    ).toEqual({ startHour: 7, endHour: 20 });
  });

  it('extends the grid for visits outside published hours', () => {
    expect(
      visibleHourRange(
        [{ start: 9 * 60, end: 17 * 60 }],
        [apt('18:30')],
        { fallback: null, endPaddingMinutes: 30 },
      ),
    ).toEqual({ startHour: 9, endHour: 20 });
  });
});