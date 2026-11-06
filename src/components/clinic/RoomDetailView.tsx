import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import {
  ArrowLeftIcon,
  BuildingOffice2Icon,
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
import { ReportMetricCard } from '../reports/ReportMetricCard';
import { ClinicPanelHeader } from './ClinicPanelHeader';
import { portalStatGrid } from '../../lib/portalGlass';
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

  const occupancyCard = (() => {
    if (isLiveDay && current) {
      return {
        label: 'In this room now',
        value: current.patientName,
        hint: `${current.doctorName || 'Clinician'} · ${formatAppointmentSlot(current)} · ${arrivalStatusLabel(current.arrivalStatus)}`,
        accent: 'amber' as const,
        action: onOpenAppointment ? () => onOpenAppointment(current) : undefined,
        actionLabel: 'Open visit',
      };
    }
    if (isLiveDay) {
      return {
        label: 'Current occupancy',
        value: 'Room is clear',
        hint: 'No patient checked in for this slot right now.',
        accent: 'green' as const,
      };
    }
    return {
      label: 'Selected date',
      value: assignmentsToday.length.toLocaleString(),
      hint: `${dateLabel} · visit${assignmentsToday.length === 1 ? '' : 's'} assigned`,
      accent: 'green' as const,
    };
  })();

  const nextCard = next
    ? {
        label: isLiveDay ? 'Up next' : 'First visit',
        value: next.patientName,
        hint: `${formatAppointmentSlot(next)} · ${next.doctorName || 'Clinician'}`,
        action: onOpenAppointment ? () => onOpenAppointment(next) : undefined,
        actionLabel: 'View visit details',
      }
    : {
        label: 'Up next',
        value: '—',
        hint: 'No visits assigned for this date.',
      };

  const dayCard = {
    label: isLiveDay ? 'Today at a glance' : 'Day total',
    value: assignmentsToday.length.toLocaleString(),
    hint: isLiveDay
      ? 'Assignments scheduled · live view refreshes every minute'
      : 'Assignments scheduled for this date',
  };

  const headerActions = (
    <>
      <Link
        to="/clinic/rooms"
        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--glass-edge)] bg-white/60 px-3 py-2 text-sm font-semibold text-[#344256] hover:bg-white"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to rooms
      </Link>
      {canManage && onEditRoom ? (
        <button
          type="button"
          onClick={onEditRoom}
          className="rounded-xl border border-[var(--glass-edge)] bg-white/60 px-3 py-2 text-sm font-semibold text-[#344256] hover:bg-white"
        >
          Edit room
        </button>
      ) : null}
      <label htmlFor="room-view-date" className="sr-only">
        View date
      </label>
      <input
        id="room-view-date"
        type="date"
        value={selectedDateKey}
        onChange={(e) => onSelectedDateChange(e.target.value)}
        className="clinic-select py-1.5 text-sm"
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
    </>
  );

  const titleBadges = (
    <>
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
    </>
  );

  return (
    <div className="space-y-6">
      <section className="clinic-panel overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Room detail"
          title={room.name}
          titleExtra={titleBadges}
          description={
            <>
              <p>{roomTypeDescription(room.type)}</p>
              {isLiveDay ? (
                <p className="mt-1">
                  <Link to="/clinic/queue" className="font-semibold text-anixi-green hover:underline">
                    Front desk queue
                  </Link>
                </p>
              ) : null}
            </>
          }
          actions={headerActions}
        />

        <div className="p-4 sm:p-5">
          <div className={portalStatGrid}>
            <div className="flex flex-col">
              <ReportMetricCard
                label={occupancyCard.label}
                value={occupancyCard.value}
                hint={occupancyCard.hint}
                accent={occupancyCard.accent}
              />
              {occupancyCard.action ? (
                <button
                  type="button"
                  onClick={occupancyCard.action}
                  className="btn-primary mt-2 rounded-xl px-4 py-2 text-sm font-semibold"
                >
                  {occupancyCard.actionLabel}
                </button>
              ) : null}
            </div>
            <div className="flex flex-col">
              <ReportMetricCard
                label={nextCard.label}
                value={nextCard.value}
                hint={nextCard.hint}
              />
              {nextCard.action ? (
                <button
                  type="button"
                  onClick={nextCard.action}
                  className="mt-2 text-left text-sm font-semibold text-anixi-green hover:underline"
                >
                  {nextCard.actionLabel}
                </button>
              ) : null}
            </div>
            <ReportMetricCard
              label={dayCard.label}
              value={dayCard.value}
              hint={dayCard.hint}
            />
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]">
        <section className="clinic-panel h-fit overflow-hidden">
          <ClinicPanelHeader eyebrow="Profile" title="Room details" />
          <dl className="space-y-4 p-4 text-sm sm:p-5">
            <div className="flex gap-3">
              <MapPinIcon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green/70" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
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
              <UserGroupIcon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green/70" />
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                  Capacity
                </dt>
                <dd className="mt-0.5 font-medium text-[#344256]">
                  {room.capacity ? `${room.capacity} people` : 'Not specified'}
                </dd>
              </div>
            </div>
            {room.equipment ? (
              <div className="flex gap-3">
                <WrenchScrewdriverIcon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green/70" />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                    Equipment
                  </dt>
                  <dd className="mt-0.5 text-[#344256]">{room.equipment}</dd>
                </div>
              </div>
            ) : null}
            {room.notes ? (
              <div className="flex gap-3">
                <BuildingOffice2Icon className="mt-0.5 h-5 w-5 shrink-0 text-anixi-green/70" />
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                    Internal notes
                  </dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-[#65758b]">{room.notes}</dd>
                </div>
              </div>
            ) : null}
          </dl>
        </section>

        <section className="clinic-panel overflow-hidden">
          <ClinicPanelHeader
            eyebrow="Schedule"
            title={dateLabel}
            description="All visits assigned to this room on the selected date."
          />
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
            <ul className="divide-y divide-[var(--glass-edge)]">
              {assignmentsToday.map((apt) => {
                const isNow = current?.id === apt.id;
                return (
                  <li
                    key={apt.id}
                    className={clsx(
                      'flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5',
                      isNow && 'bg-amber-50/40',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-[#1a4d4d]">{apt.patientName}</p>
                        {isNow ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                            Now
                          </span>
                        ) : null}
                        <span className="rounded-full bg-white/60 px-2 py-0.5 text-[11px] font-medium text-[#65758b] ring-1 ring-[var(--glass-edge)]">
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
                        className="shrink-0 rounded-xl border border-[var(--glass-edge)] bg-white/60 px-4 py-2 text-sm font-semibold text-[#344256] hover:border-anixi-green hover:text-anixi-green"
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
