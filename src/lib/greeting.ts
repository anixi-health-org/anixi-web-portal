/** Hour (0–23) on the wall clock in an IANA timezone. */
export function getHourInTimeZone(date: Date, timeZone: string): number {
  const hourPart = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  }).format(date);
  const hour = Number(hourPart);
  return Number.isFinite(hour) ? hour : date.getHours();
}

export function getTimeGreeting(date: Date = new Date(), timeZone?: string): string {
  const hour = timeZone ? getHourInTimeZone(date, timeZone) : date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Short clock label for chat bubbles (practice timezone when provided). */
export function formatClockTime(date: Date = new Date(), timeZone?: string): string {
  return new Intl.DateTimeFormat('en-US', {
    ...(timeZone ? { timeZone } : {}),
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}
