import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowLeftIcon,
  BuildingOffice2Icon,
  ClockIcon,
  MapPinIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import { roomTypeBadgeClass, roomTypeDescription } from '../../lib/roomCatalog';
import { parseDateKey } from '../calendar/calendarDateUtils';
import {
  buildRoomEntryForDate,
  formatAppointmentSlot,
  roomStatusLabel,
  roomStatusTone,
} from '../../lib/roomBoard';
import { formatAppointmentStatusLabel } from '../../services/appointmentCanonical';
import { arrivalStatusLabel } from '../../services/queueService';
import { roomTypeLabel } from '../../services/roomService';
import type { Appointment, Practice, PracticeRoom } from '../../types';

type Props = {
  practice: Practice;
  room: PracticeRoom;
  selectedDateKey: string;
  clinicTodayKey: string;
  dayAppointments: Appointment[];
  loading?: boolean;
  canManage?: boolean;
  onSelectedDateChange: (dateKey: string) => void;
  onOpenAppointment?: (appointment: Appointment) => void;
  onEditRoom?: () => void;
};

function locationName(practice: Practice, locationId?: string): string {
  if (!locationId) return 'Clinic-wide (any branch)';
  return practice.locations?.find((l) => l.id === locationId)?.name ?? 'Unknown location';
}

export const RoomDetailView: React.FC<Props> = ({
  practice,
  room,
  selectedDateKey,
  clinicTodayKey,
  dayAppointments,
  loading = false,
  canManage = false,
  onSelectedDateChange,
  onOpenAppointment,
  onEditRoom,
}) => {
  const isLiveDay = selectedDateKey === clinicTodayKey;

  const dateLabel = useMemo(
    () =>
      parseDateKey(selectedDateKey).toLocaleDateString('en-ZA', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [selectedDateKey],
  );

  const entry = useMemo(
    () =>
      buildRoomEntryForDate(room, dayAppointments, {
        live: isLiveDay,
      }),
    [dayAppointments, isLiveDay, room],
  );

  const { status, current, next, assignmentsToday } = entry;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/clinic/rooms"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#e1e7ef] bg-white px-4 py-2 text-sm font-semibold text-[#344256] shadow-sm transition hover:border-anixi-green/40 hover:text-anixi-green"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Back to rooms
          </Link>
          {canManage && onEditRoom ? (
            <button
              type="button"
              onClick={onEditRoom}
              className="rounded-full border border-[#e1e7ef] bg-white px-4 py-2 text-sm font-semibold text-[#344256] shadow-sm transition hover:border-anixi-green/40 hover:text-anixi-green"
            >
              Edit room
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold text-[#0E2340]">{room.name}</h1>
            <span
              className={clsx(
                'rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
                roomStatusTone(status),
              )}
            >
              {roomStatusLabel(status)}
            </span>
            <span
              className={clsx(
                'rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset',
                roomTypeBadgeClass(room.type),
              )}
            >
              {roomTypeLabel(room.type)}
            </span>
            {room.active === false ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Inactive
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="room-view-date" className="sr-only">
              View date
            </label>
            <input
              id="room-view-date"
              type="date"
              value={selectedDateKey}
              onChange={(e) => onSelectedDateChange(e.target.value)}
              className="rounded-lg border border-[#e1e7ef] bg-white px-2.5 py-1.5 text-sm text-[#344256]"
            />
            {!isLiveDay ? (
              <button
                type="button"
                onClick={() => onSelectedDateChange(clinicTodayKey)}
                className="text-sm font-semibold text-anixi-green hover:underline"
              >
                Today
              </button>
            ) : null}
            {loading ? (
              <span className="text-xs text-[#94a3b8]" aria-live="polite">
                Syncing…
              </span>
            ) : null}
          </div>
        </div>

        <div className="min-w-0">
          <p className="text-sm text-[#65758b]">{roomTypeDescription(room.type)}</p>
          {isLiveDay ? (
            <p className="mt-2 text-sm">
              <Link to="/clinic/queue" className="font-semibold text-anixi-green hover:underline">
                Front desk queue
              </Link>
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {isLiveDay && current ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900/70">
              In this room now
            </p>
            <p className="mt-2 text-lg font-semibold text-[#0E2340]">{current.patientName}</p>
            <p className="mt-1 text-sm text-[#65758b]">
              {current.doctorName || 'Clinician'} · {formatAppointmentSlot(current)}
            </p>
            <p className="mt-2 text-sm text-[#65758b]">
              Arrival: {arrivalStatusLabel(current.arrivalStatus)}
            </p>
            {onOpenAppointment ? (
              <button
                type="button"
                onClick={() => onOpenAppointment(current)}
                className="mt-4 rounded-full bg-[#0E2340] px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Open visit
              </button>
            ) : null}
          </div>
        ) : isLiveDay ? (
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/50 p-5 lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800/70">
              Current occupancy
            </p>
            <p className="mt-2 text-lg font-semibold text-emerald-900">Room is clear</p>
            <p className="mt-1 text-sm text-emerald-800/80">
              No patient checked in for this slot right now.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#e1e7ef] bg-[#f8fafc] p-5 lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
              Selected date
            </p>
            <p className="mt-2 text-sm font-semibold text-[#0E2340]">{dateLabel}</p>
            <p className="mt-1 text-sm text-[#65758b]">
              {assignmentsToday.length} visit{assignmentsToday.length === 1 ? '' : 's'} assigned to
              this room.
            </p>
          </div>
        )}

        {next ? (
          <div className="rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-sm lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
              {isLiveDay ? 'Up next' : 'First visit'}
            </p>
            <p className="mt-2 text-lg font-semibold text-[#0E2340]">{next.patientName}</p>
            <p className="mt-1 text-sm text-[#65758b]">
              {formatAppointmentSlot(next)} · {next.doctorName || 'Clinician'}
            </p>
            {onOpenAppointment ? (
              <button
                type="button"
                onClick={() => onOpenAppointment(next)}
                className="mt-4 text-sm font-semibold text-anixi-green hover:underline"
              >
                View visit details
              </button>
            ) : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-sm lg:col-span-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
              Up next
            </p>
            <p className="mt-2 text-sm text-[#65758b]">
              No visits assigned for this date.
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-sm lg:col-span-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
            {isLiveDay ? 'Today at a glance' : 'Day total'}
          </p>
          <p className="mt-2 font-heading text-3xl font-bold tabular-nums text-[#0E2340]">
            {assignmentsToday.length}
          </p>
          <p className="text-sm text-[#65758b]">
            assignment{assignmentsToday.length === 1 ? '' : 's'} scheduled
          </p>
          {isLiveDay ? (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-[#94a3b8]">
              <ClockIcon className="h-4 w-4" />
              Live view · refreshes every minute
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <div className="rounded-2xl border border-[#e1e7ef] bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-[#0E2340]">Room profile</h2>
            <dl className="mt-4 space-y-4 text-sm">
              <div className="flex gap-3">
                <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#94a3b8]" />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#8FA0B6]">
                    Location
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#344256]">
                    {locationName(practice, room.locationId)}
                  </dd>
                  {room.floor ? (
                    <dd className="text-[#65758b]">Floor / wing: {room.floor}</dd>
                  ) : null}
                </div>
              </div>
              <div className="flex gap-3">
                <UserGroupIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#94a3b8]" />
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-[#8FA0B6]">
                    Capacity
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#344256]">
                    {room.capacity ? `${room.capacity} people` : 'Not specified'}
                  </dd>
                </div>
              </div>
              {room.equipment ? (
                <div className="flex gap-3">
                  <WrenchScrewdriverIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#94a3b8]" />
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-[#8FA0B6]">
                      Equipment
                    </dt>
                    <dd className="mt-0.5 text-[#344256]">{room.equipment}</dd>
                  </div>
                </div>
              ) : null}
              {room.notes ? (
                <div className="flex gap-3">
                  <BuildingOffice2Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#94a3b8]" />
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-[#8FA0B6]">
                      Internal notes
                    </dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-[#65758b]">{room.notes}</dd>
                  </div>
                </div>
              ) : null}
            </dl>
          </div>
        </aside>

        <section className="rounded-2xl border border-[#e1e7ef] bg-white shadow-sm">
          <div className="border-b border-[#eef2f6] px-5 py-4">
            <h2 className="text-base font-semibold text-[#0E2340]">Schedule for {dateLabel}</h2>
            <p className="mt-0.5 text-sm text-[#65758b]">
              All visits assigned to this room on the selected date.
            </p>
          </div>
          {loading && assignmentsToday.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-[#94a3b8]">Loading schedule…</p>
          ) : assignmentsToday.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="font-medium text-[#344256]">Nothing booked in this room on this date</p>
              <p className="mt-1 text-sm text-[#65758b]">
                Assign visits from the queue or schedule when patients arrive.
              </p>
              <Link
                to="/clinic/schedule"
                className="mt-4 inline-flex text-sm font-semibold text-anixi-green hover:underline"
              >
                Open schedule
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-[#eef2f6]">
              {assignmentsToday.map((apt) => {
                const isNow = current?.id === apt.id;
                return (
                  <li
                    key={apt.id}
                    className={clsx(
                      'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between',
                      isNow && 'bg-amber-50/50',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#0E2340]">{apt.patientName}</p>
                        {isNow ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                            Now
                          </span>
                        ) : null}
                        <span className="rounded-full bg-[#f4f7f6] px-2 py-0.5 text-[11px] font-medium text-[#65758b]">
                          {formatAppointmentStatusLabel(apt.status)}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#65758b]">
                        {formatAppointmentSlot(apt)} · {apt.doctorName || 'Clinician'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#94a3b8]">
                        Arrival: {arrivalStatusLabel(apt.arrivalStatus)}
                        {apt.consultType ? ` · ${apt.consultType}` : ''}
                      </p>
                    </div>
                    {onOpenAppointment ? (
                      <button
                        type="button"
                        onClick={() => onOpenAppointment(apt)}
                        className="shrink-0 rounded-full border border-[#e1e7ef] px-4 py-2 text-sm font-semibold text-[#344256] hover:border-anixi-green hover:text-anixi-green"
                      >
                        Visit details
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default RoomDetailView;
