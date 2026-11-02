import type { Appointment, Practice, PracticeRoom } from '../types';
import {
  appointmentDurationMinutes,
  appointmentStartMinutes,
  formatMinutesClock,
} from '../components/calendar/calendarDateUtils';

export type RoomOccupancyStatus = 'available' | 'in_use' | 'reserved' | 'inactive';

export type RoomBoardEntry = {
  room: PracticeRoom;
  status: RoomOccupancyStatus;
  assignmentsToday: Appointment[];
  current: Appointment | null;
  next: Appointment | null;
};

/** Clinic-local YYYY-MM-DD (never UTC-shifted). */
export function practiceDateKey(
  practice: Practice | null | undefined,
  date: Date = new Date(),
): string {
  const tz = practice?.timezone || 'Africa/Johannesburg';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function sortByStart(appointments: Appointment[]): Appointment[] {
  return [...appointments].sort(
    (a, b) => (appointmentStartMinutes(a) ?? 0) - (appointmentStartMinutes(b) ?? 0),
  );
}

/** Live board for today, or a read-only schedule snapshot for another date. */
export function buildRoomEntryForDate(
  room: PracticeRoom,
  dayAppointments: Appointment[],
  options: { live: boolean; now?: Date },
): RoomBoardEntry {
  if (options.live) {
    return buildRoomBoard([room], dayAppointments, options.now ?? new Date())[0];
  }

  const assignmentsToday = sortByStart(
    dayAppointments.filter(
      (apt) => apt.roomId === room.id && isActiveVisit(apt),
    ),
  );

  return {
    room,
    status: assignmentsToday.length > 0 ? 'reserved' : 'available',
    assignmentsToday,
    current: null,
    next: assignmentsToday[0] ?? null,
  };
}

const ACTIVE_STATUSES = new Set(['pending', 'confirmed', 'rescheduled']);

function isActiveVisit(apt: Appointment): boolean {
  return ACTIVE_STATUSES.has(apt.status);
}

export function appointmentEndMinutes(apt: Appointment): number | null {
  const start = appointmentStartMinutes(apt);
  if (start == null) return null;
  return start + appointmentDurationMinutes(apt);
}

export function appointmentsTimeOverlap(a: Appointment, b: Appointment): boolean {
  const aStart = appointmentStartMinutes(a);
  const bStart = appointmentStartMinutes(b);
  if (aStart == null || bStart == null) return false;
  const aEnd = aStart + appointmentDurationMinutes(a);
  const bEnd = bStart + appointmentDurationMinutes(b);
  return aStart < bEnd && bStart < aEnd;
}

/** Returns another visit blocking the same room at the same time (mirrors backend _room_conflict). */
export function findRoomTimeConflict(
  appointments: Appointment[],
  roomId: string,
  target: Appointment,
): Appointment | null {
  if (!roomId) return null;
  for (const other of appointments) {
    if (other.id === target.id) continue;
    if (other.roomId !== roomId) continue;
    if (!isActiveVisit(other)) continue;
    if (appointmentsTimeOverlap(other, target)) return other;
  }
  return null;
}

function isPhysicallyInRoom(apt: Appointment): boolean {
  const status = apt.arrivalStatus || 'expected';
  return status === 'checked_in' || status === 'with_doctor';
}

function overlapsNow(apt: Appointment, nowMinutes: number): boolean {
  const start = appointmentStartMinutes(apt);
  const end = appointmentEndMinutes(apt);
  if (start == null || end == null) return false;
  return nowMinutes >= start - 15 && nowMinutes < end + 15;
}

export function buildRoomBoard(
  rooms: PracticeRoom[],
  todayAppointments: Appointment[],
  now: Date = new Date(),
): RoomBoardEntry[] {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return rooms.map((room) => {
    if (room.active === false) {
      return {
        room,
        status: 'inactive' as const,
        assignmentsToday: [],
        current: null,
        next: null,
      };
    }

    const assignmentsToday = sortByStart(
      todayAppointments.filter(
        (apt) => apt.roomId === room.id && isActiveVisit(apt),
      ),
    );

    const current =
      assignmentsToday.find(
        (apt) => isPhysicallyInRoom(apt) && overlapsNow(apt, nowMinutes),
      ) ??
      assignmentsToday.find((apt) => overlapsNow(apt, nowMinutes)) ??
      null;

    const upcoming = assignmentsToday.filter((apt) => {
      const start = appointmentStartMinutes(apt);
      return start != null && start >= nowMinutes;
    });
    const next = upcoming.find((apt) => apt.id !== current?.id) ?? null;

    let status: RoomOccupancyStatus = 'available';
    if (current && isPhysicallyInRoom(current)) {
      status = 'in_use';
    } else if (current || (next && (appointmentStartMinutes(next) ?? 9999) - nowMinutes <= 45)) {
      status = 'reserved';
    }

    return {
      room,
      status,
      assignmentsToday,
      current,
      next,
    };
  });
}

export function formatAppointmentSlot(apt: Appointment): string {
  const start = appointmentStartMinutes(apt);
  if (start == null) return apt.time || 'Time TBC';
  const end = appointmentEndMinutes(apt);
  if (end == null) return formatMinutesClock(start);
  return `${formatMinutesClock(start)} – ${formatMinutesClock(end)}`;
}

export function roomStatusLabel(status: RoomOccupancyStatus): string {
  switch (status) {
    case 'in_use':
      return 'In use';
    case 'reserved':
      return 'Upcoming';
    case 'inactive':
      return 'Inactive';
    default:
      return 'Available';
  }
}

export function roomStatusTone(status: RoomOccupancyStatus): string {
  switch (status) {
    case 'in_use':
      return 'bg-amber-50 text-amber-900 ring-amber-200';
    case 'reserved':
      return 'bg-sky-50 text-sky-900 ring-sky-200';
    case 'inactive':
      return 'bg-slate-100 text-slate-600 ring-slate-200';
    default:
      return 'bg-emerald-50 text-emerald-800 ring-emerald-200';
  }
}
