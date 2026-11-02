import type { DayOfWeek } from '../types';

/** Standard clinic week — keep in sync with anixi-backend default_clinical_hours.py */
export const STANDARD_CLINICAL_WEEK: ReadonlyArray<{
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
}> = [
  { dayOfWeek: 1, startTime: '08:00', endTime: '17:00' },
  { dayOfWeek: 2, startTime: '08:00', endTime: '17:00' },
  { dayOfWeek: 3, startTime: '08:00', endTime: '17:00' },
  { dayOfWeek: 4, startTime: '08:00', endTime: '17:00' },
  { dayOfWeek: 5, startTime: '08:00', endTime: '17:00' },
];

export const STANDARD_CLINICAL_HOURS_LABEL = 'Monday–Friday, 08:00–17:00';
