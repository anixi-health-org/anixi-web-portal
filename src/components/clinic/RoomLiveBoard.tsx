import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowPathIcon,
  ArrowRightIcon,
  BuildingOffice2Icon,
  ClockIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import { roomTypeBadgeClass } from '../../lib/roomCatalog';
import {
  buildRoomBoard,
  formatAppointmentSlot,
  roomStatusLabel,
  roomStatusTone,
  type RoomBoardEntry,
} from '../../lib/roomBoard';
import { roomTypeLabel } from '../../services/roomService';
import type { Appointment, Practice, PracticeRoom } from '../../types';

type Props = {
  practice: Practice;
  rooms: PracticeRoom[];
  todayAppointments: Appointment[];
  loading?: boolean;
  compact?: boolean;
  /** Hide board title row when parent `clinic-panel` provides the header. */
  embedded?: boolean;
  onRefresh?: () => void;
  onOpenRoom?: (roomId: string) => void;
  onOpenAppointment?: (appointment: Appointment) => void;
};

function locationName(practice: Practice, locationId?: string): string {
  if (!locationId) return 'Any location';
  return practice.locations?.find((l) => l.id === locationId)?.name ?? 'Unknown location';
}

function RoomCard({
  entry,
  practice,
  compact,
  expanded,
  onToggle,
  onOpenRoom,
  onOpenAppointment,
}: {
  entry: RoomBoardEntry;
  practice: Practice;
  compact?: boolean;
  expanded: boolean;
  onToggle: () => void;
  onOpenRoom?: (roomId: string) => void;
  onOpenAppointment?: (appointment: Appointment) => void;
}) {
  const { room, status, current, next, assignmentsToday } = entry;

  return (
    <article
      className={clsx(
        'glass-stat flex flex-col rounded-2xl transition',
        status === 'in_use' && 'ring-1 ring-amber-200/80',
        compact ? 'p-3' : 'p-4 sm:p-5',
      )}
    >
      <button type="button" onClick={onToggle} className="flex w-full flex-col text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-semibold text-[#0E2340]">{room.name}</h3>
            {!compact ? (
              <p className="mt-0.5 text-xs text-[#65758b]">
                {locationName(practice, room.locationId)}
                {room.floor ? ` · ${room.floor}` : ''}
              </p>
            ) : null}
          </div>
          <span
            className={clsx(
              'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
              roomStatusTone(status),
            )}
          >
            {roomStatusLabel(status)}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          <span
            className={clsx(
              'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
              roomTypeBadgeClass(room.type),
            )}
          >
            {roomTypeLabel(room.type)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#f4f7f6] px-2 py-0.5 text-[10px] font-semibold text-[#65758b]">
            <ClockIcon className="h-3 w-3" />
            {assignmentsToday.length} today
          </span>
        </div>

        {current ? (
          <div className="mt-3 rounded-xl bg-amber-50/80 px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-800/80">
              Now
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-[#0E2340]">
              {current.patientName}
            </p>
            <p className="text-xs text-[#65758b]">
              {current.doctorName || 'Clinician'} · {formatAppointmentSlot(current)}
            </p>
          </div>
        ) : next ? (
          <div className="mt-3 rounded-xl bg-[#f8fafc] px-3 py-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8FA0B6]">
              Up next
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-[#344256]">
              {next.patientName}
            </p>
            <p className="text-xs text-[#65758b]">{formatAppointmentSlot(next)}</p>
          </div>
        ) : status !== 'inactive' ? (
          <p className="mt-3 text-sm text-emerald-700">Available for walk-ins or booking</p>
        ) : null}
      </button>

      {onOpenRoom ? (
        <button
          type="button"
          onClick={() => onOpenRoom(room.id)}
          className={clsx(
            'mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#e1e7ef] bg-[#f8fafc] py-2.5 text-sm font-semibold text-[#344256] transition hover:border-anixi-green hover:text-anixi-green',
            compact && 'py-2 text-xs',
          )}
        >
          Open room
          <ArrowRightIcon className="h-4 w-4" />
        </button>
      ) : null}

      {!compact && expanded && assignmentsToday.length > 0 ? (
        <ul className="mt-4 space-y-2 border-t border-[#eef2f6] pt-4">
          {assignmentsToday.map((apt) => (
            <li key={apt.id}>
              <button
                type="button"
                onClick={() => onOpenAppointment?.(apt)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-[#f8fafc]"
              >
                <UserIcon className="h-4 w-4 shrink-0 text-[#94a3b8]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-[#344256]">{apt.patientName}</p>
                  <p className="text-xs text-[#65758b]">
                    {formatAppointmentSlot(apt)} · {apt.doctorName || 'Clinician'}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

export const RoomLiveBoard: React.FC<Props> = ({
  practice,
  rooms,
  todayAppointments,
  loading = false,
  compact = false,
  embedded = false,
  onRefresh,
  onOpenRoom,
  onOpenAppointment,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const entries = useMemo(
    () =>
      buildRoomBoard(rooms, todayAppointments).sort((a, b) => {
        const rank = (s: RoomBoardEntry['status']) =>
          s === 'in_use' ? 0 : s === 'reserved' ? 1 : s === 'available' ? 2 : 3;
        return rank(a.status) - rank(b.status) || a.room.name.localeCompare(b.room.name);
      }),
    [rooms, todayAppointments],
  );

  const inUse = entries.filter((e) => e.status === 'in_use').length;
  const reserved = entries.filter((e) => e.status === 'reserved').length;

  if (rooms.length === 0) {
    return (
      <div className="clinic-panel-pad rounded-2xl border border-dashed border-[var(--glass-edge)] px-6 py-12 text-center">
        <BuildingOffice2Icon className="mx-auto h-10 w-10 text-[#94a3b8]" />
        <p className="mt-3 font-semibold text-[#344256]">No rooms configured yet</p>
        <p className="mt-1 text-sm text-[#65758b]">
          Add consult and procedure rooms to track live occupancy and assignments.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
              Live floor board
            </p>
            <p className="text-sm text-[#65758b]">
              {loading
                ? 'Updating…'
                : `${inUse} in use · ${reserved} upcoming · ${entries.length} rooms`}
            </p>
          </div>
          {onRefresh ? (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-edge)] bg-white/60 px-3 py-1.5 text-xs font-semibold text-[#344256] hover:bg-white disabled:opacity-60"
            >
              <ArrowPathIcon className={clsx('h-4 w-4', loading && 'animate-spin')} />
              Refresh
            </button>
          ) : null}
        </div>
      ) : null}

      <div
        className={clsx(
          'grid gap-3',
          compact ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-3',
        )}
      >
        {entries.map((entry) => (
          <RoomCard
            key={entry.room.id}
            entry={entry}
            practice={practice}
            compact={compact}
            expanded={expandedId === entry.room.id}
            onToggle={() =>
              setExpandedId((id) => (id === entry.room.id ? null : entry.room.id))
            }
            onOpenRoom={onOpenRoom}
            onOpenAppointment={onOpenAppointment}
          />
        ))}
      </div>
    </div>
  );
};

export default RoomLiveBoard;
