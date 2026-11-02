import React, { useMemo, useState } from 'react';
import clsx from 'clsx';
import { ExclamationTriangleIcon, MagnifyingGlassIcon } from '@heroicons/react/24/outline';
import { ROOM_TYPE_OPTIONS, roomTypeBadgeClass } from '../../lib/roomCatalog';
import {
  findRoomTimeConflict,
  formatAppointmentSlot,
  roomStatusLabel,
  roomStatusTone,
  buildRoomBoard,
} from '../../lib/roomBoard';
import { roomTypeLabel } from '../../services/roomService';
import type { Appointment, Practice, PracticeRoom } from '../../types';

type Props = {
  practice: Practice | null | undefined;
  appointment: Appointment;
  rooms: PracticeRoom[];
  todayAppointments: Appointment[];
  selectedRoomId: string;
  onSelect: (roomId: string) => void;
  disabled?: boolean;
};

function locationName(practice: Practice | null | undefined, locationId?: string): string {
  if (!locationId) return 'Clinic-wide';
  return practice?.locations?.find((l) => l.id === locationId)?.name ?? 'Unknown location';
}

export const RoomAssignmentPicker: React.FC<Props> = ({
  practice,
  appointment,
  rooms,
  todayAppointments,
  selectedRoomId,
  onSelect,
  disabled = false,
}) => {
  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState<PracticeRoom['type'] | ''>('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const board = useMemo(
    () => buildRoomBoard(rooms, todayAppointments),
    [rooms, todayAppointments],
  );

  const boardById = useMemo(() => new Map(board.map((e) => [e.room.id, e])), [board]);

  const filteredRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rooms
      .filter((room) => {
        if (locationFilter && room.locationId !== locationFilter) return false;
        if (typeFilter && room.type !== typeFilter) return false;
        const entry = boardById.get(room.id);
        const conflict = findRoomTimeConflict(todayAppointments, room.id, appointment);
        if (availableOnly && (conflict || entry?.status === 'in_use')) return false;
        if (!q) return true;
        const hay = [
          room.name,
          room.floor,
          room.equipment,
          roomTypeLabel(room.type),
          locationName(practice, room.locationId),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const aConflict = findRoomTimeConflict(todayAppointments, a.id, appointment);
        const bConflict = findRoomTimeConflict(todayAppointments, b.id, appointment);
        if (aConflict !== bConflict) return aConflict ? 1 : -1;
        const aStatus = boardById.get(a.id)?.status ?? 'available';
        const bStatus = boardById.get(b.id)?.status ?? 'available';
        const rank = (s: string) => (s === 'available' ? 0 : s === 'reserved' ? 1 : 2);
        if (rank(aStatus) !== rank(bStatus)) return rank(aStatus) - rank(bStatus);
        return a.name.localeCompare(b.name);
      });
  }, [
    availableOnly,
    appointment,
    boardById,
    locationFilter,
    practice,
    query,
    rooms,
    todayAppointments,
    typeFilter,
  ]);

  const manyRooms = rooms.length > 6;

  return (
    <div className="mt-2 space-y-3">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect('')}
        className={clsx(
          'flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition',
          !selectedRoomId
            ? 'border-anixi-green bg-anixi-green/5 ring-1 ring-anixi-green/30'
            : 'border-[#e1e7ef] bg-white hover:border-anixi-green/40',
        )}
      >
        <span className="font-semibold text-[#344256]">Unassigned</span>
        <span className="text-xs text-[#94a3b8]">Waiting area / TBC</span>
      </button>

      <div className="overflow-hidden rounded-xl border border-[#e1e7ef] bg-[#fafbfc]">
        <div className="sticky top-0 z-10 space-y-2 border-b border-[#eef2f6] bg-white p-2.5">
          <div className="relative">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94a3b8]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={manyRooms ? 'Search by name, floor, location…' : 'Search rooms…'}
              className="w-full rounded-lg border border-[#e1e7ef] py-2 pl-8 pr-3 text-sm"
              aria-label="Search rooms"
            />
          </div>
          {manyRooms ? (
            <div className="flex flex-wrap gap-2">
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[#e1e7ef] px-2 py-1.5 text-xs"
                aria-label="Filter by location"
              >
                <option value="">All locations</option>
                {(practice?.locations ?? []).map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as PracticeRoom['type'] | '')}
                className="min-w-0 flex-1 rounded-lg border border-[#e1e7ef] px-2 py-1.5 text-xs"
                aria-label="Filter by type"
              >
                <option value="">All types</option>
                {ROOM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-[#65758b]">
            <input
              type="checkbox"
              checked={availableOnly}
              onChange={(e) => setAvailableOnly(e.target.checked)}
              className="rounded border-[#e1e7ef]"
            />
            Show only rooms clear for this time slot
          </label>
          <p className="text-[11px] text-[#94a3b8]">
            {filteredRooms.length} of {rooms.length} room{rooms.length === 1 ? '' : 's'}
          </p>
        </div>

        <ul
          className={clsx(
            'space-y-1.5 overflow-y-auto overscroll-contain p-2',
            manyRooms ? 'max-h-[min(320px,45vh)]' : 'max-h-[min(240px,40vh)]',
          )}
        >
          {filteredRooms.map((room) => {
            const entry = boardById.get(room.id);
            const conflict = findRoomTimeConflict(todayAppointments, room.id, appointment);
            const selected = selectedRoomId === room.id;
            const canAssign = !conflict && !disabled;

            return (
              <li
                key={room.id}
                className={clsx(
                  'rounded-xl border bg-white px-3 py-2.5 transition',
                  selected
                    ? 'border-anixi-green ring-1 ring-anixi-green/25'
                    : conflict
                      ? 'border-amber-200 bg-amber-50/40'
                      : 'border-[#eef2f6]',
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-[#0E2340]">{room.name}</p>
                      <span
                        className={clsx(
                          'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                          roomTypeBadgeClass(room.type),
                        )}
                      >
                        {roomTypeLabel(room.type)}
                      </span>
                      {entry ? (
                        <span
                          className={clsx(
                            'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset',
                            roomStatusTone(entry.status),
                          )}
                        >
                          {roomStatusLabel(entry.status)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#65758b]">
                      {locationName(practice, room.locationId)}
                      {room.floor ? ` · ${room.floor}` : ''}
                    </p>
                    {entry?.current ? (
                      <p className="mt-1 truncate text-xs text-[#65758b]">
                        Now: {entry.current.patientName} · {formatAppointmentSlot(entry.current)}
                      </p>
                    ) : entry?.next ? (
                      <p className="mt-1 truncate text-xs text-[#65758b]">
                        Next: {entry.next.patientName} · {formatAppointmentSlot(entry.next)}
                      </p>
                    ) : null}
                    {conflict && !selected ? (
                      <p className="mt-1 flex items-start gap-1 text-xs font-medium text-amber-900">
                        <ExclamationTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0">
                          Booked: {conflict.patientName} · {formatAppointmentSlot(conflict)}
                        </span>
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {canAssign ? (
                      <button
                        type="button"
                        disabled={selected}
                        onClick={() => onSelect(room.id)}
                        className={clsx(
                          'rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm transition',
                          selected
                            ? 'cursor-default bg-anixi-green text-white'
                            : 'border border-anixi-green/30 bg-anixi-green text-white hover:bg-[#365c4f]',
                        )}
                      >
                        {selected ? 'Assigned' : 'Clear for this slot'}
                      </button>
                    ) : selected ? (
                      <span className="rounded-full bg-anixi-green px-3 py-1.5 text-xs font-semibold text-white">
                        Assigned
                      </span>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
          {filteredRooms.length === 0 ? (
            <li className="rounded-xl border border-dashed border-[#dfe6e1] bg-white px-4 py-8 text-center text-sm text-[#65758b]">
              No rooms match your search. Try clearing filters or assign as unassigned.
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  );
};

export default RoomAssignmentPicker;
