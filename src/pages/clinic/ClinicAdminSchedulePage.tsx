import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useClinicSetupStatus } from '../../hooks/useClinicSetupStatus';
import { getPracticeWideAppointments } from '../../services/appointmentService';
import {
  ensureDefaultClinicalHours,
  getBookableBlocks,
  listPracticeClinicians,
} from '../../services/practiceSettingsService';
import { memberDisplayLabel } from '../../services/practiceMemberService';
import type { Appointment, BookableBlock, PracticeMember } from '../../types';
import { AppointmentList } from '../../components/appointments/AppointmentList';
import { CreateAppointmentModal } from '../../components/appointments/CreateAppointmentModal';
import { ClinicAppointmentSheet } from '../../components/clinic/ClinicAppointmentSheet';
import { ClinicAdminSetupBanner } from '../../components/clinic/ClinicAdminSetupBanner';
import { DayAgendaView } from '../../components/calendar/DayAgendaView';
import { WeekDayStrip } from '../../components/calendar/WeekDayStrip';
import { toDateKey, parseDateKey, asDate } from '../../components/calendar/calendarDateUtils';
import {
  effectiveBookableBlocksForDay,
  getPracticeDailySchedule,
} from '../../services/practiceCalendarService';
import type { PracticeDailySchedule } from '../../types';
import { Toast, AppointmentsPageSkeleton } from '../../components/ui';
import { PageHeader, PageShell } from '../../components/page-layout';
import { TabBar, TabPill } from '../../components/ui/TabPill';
import { ClinicPanelHeader } from '../../components/clinic/ClinicPanelHeader';
import { FacilityScopeSelect } from '../../components/clinic/FacilityScopeSelect';
import { clinicPanelPad } from '../../lib/portalGlass';
import clsx from 'clsx';

type ViewTab = 'list' | 'day';
type ListFilter = 'upcoming' | 'today' | 'confirmed' | 'pending' | 'completed' | 'cancelled';

const LIST_FILTERS: { key: ListFilter; label: string }[] = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'today', label: 'Today' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'pending', label: 'Waiting' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

function appointmentDayKey(appointment: Appointment): string {
  const day =
    asDate(appointment.startAt) || asDate(appointment.date) || asDate(appointment.scheduledAt);
  return day ? toDateKey(day) : '';
}

function isClosedVisit(status: Appointment['status']): boolean {
  return (
    status === 'cancelled' ||
    status === 'auto_cancelled' ||
    status === 'completed' ||
    status === 'no_show'
  );
}

function filterScheduleAppointments(
  appointments: Appointment[],
  filter: ListFilter,
  todayKey: string,
): Appointment[] {
  switch (filter) {
    case 'today':
      return appointments.filter(
        (appointment) =>
          appointmentDayKey(appointment) === todayKey &&
          appointment.status !== 'cancelled' &&
          appointment.status !== 'auto_cancelled',
      );
    case 'upcoming':
      return appointments.filter((appointment) => !isClosedVisit(appointment.status));
    case 'confirmed':
      return appointments.filter((appointment) => appointment.status === 'confirmed');
    case 'pending':
      return appointments.filter(
        (appointment) => appointment.status === 'pending' || appointment.status === 'rescheduled',
      );
    case 'completed':
      return appointments.filter((appointment) => appointment.status === 'completed');
    case 'cancelled':
      return appointments.filter(
        (appointment) =>
          appointment.status === 'cancelled' ||
          appointment.status === 'auto_cancelled' ||
          appointment.status === 'no_show',
      );
    default:
      return appointments;
  }
}

function shiftDateKey(key: string, days: number): string {
  const next = parseDateKey(key);
  next.setDate(next.getDate() + days);
  return toDateKey(next);
}

function sortByStart(appointments: Appointment[]): Appointment[] {
  return [...appointments].sort((left, right) => {
    const leftTime =
      asDate(left.startAt) || asDate(left.scheduledAt) || asDate(left.date);
    const rightTime =
      asDate(right.startAt) || asDate(right.scheduledAt) || asDate(right.date);
    return (leftTime?.getTime() || 0) - (rightTime?.getTime() || 0);
  });
}

export const ClinicAdminSchedulePage: React.FC = () => {
  const navigate = useNavigate();
  const { practiceSession } = useAuth();
  const { can } = usePermissions();
  const practice = practiceSession?.practice;
  const practiceId = practice?.id;
  const setup = useClinicSetupStatus(practiceId);
  const canBook = can('manageAppointments');

  const [viewTab, setViewTab] = useState<ViewTab>('list');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clinicians, setClinicians] = useState<PracticeMember[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('all');
  const [bookableBlocks, setBookableBlocks] = useState<BookableBlock[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [listFilter, setListFilter] = useState<ListFilter>('upcoming');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [selectedDate, setSelectedDate] = useState(toDateKey(new Date()));
  const [dailySchedule, setDailySchedule] = useState<PracticeDailySchedule | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [facilityId, setFacilityId] = useState('');
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>({
    visible: false,
    message: '',
    type: 'success',
  });

  const reload = useCallback(async () => {
    if (!practiceId) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      if (canBook) {
        await ensureDefaultClinicalHours(practiceId).catch(() => undefined);
      }
      const [appts, cliniciansList, blocks] = await Promise.all([
        getPracticeWideAppointments(practiceId, { facilityId: facilityId || undefined, bypassCache: true }),
        listPracticeClinicians(practiceId),
        getBookableBlocks(practiceId),
      ]);
      setAppointments(appts);
      setClinicians(cliniciansList);
      setBookableBlocks(blocks);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load the clinic schedule.');
    } finally {
      setIsLoading(false);
    }
  }, [canBook, practiceId, facilityId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!practiceId) {
      setDailySchedule(null);
      return;
    }
    void getPracticeDailySchedule(practiceId, selectedDate).then(setDailySchedule);
  }, [practiceId, selectedDate]);

  useEffect(() => {
    if (!toast.visible) return;
    const timer = setTimeout(() => {
      setToast({ visible: false, message: '', type: 'success' });
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast.visible]);

  useEffect(() => {
    if (selectedDoctorId === 'all') return;
    if (!clinicians.some((clinician) => clinician.uid === selectedDoctorId)) {
      setSelectedDoctorId('all');
    }
  }, [clinicians, selectedDoctorId]);

  const clinicianIds = useMemo(
    () => new Set(clinicians.map((clinician) => clinician.uid)),
    [clinicians],
  );

  const clinicianAppointments = useMemo(
    () => appointments.filter((appointment) => clinicianIds.has(appointment.doctorId)),
    [appointments, clinicianIds],
  );

  const doctorFiltered = useMemo(() => {
    if (selectedDoctorId === 'all') return clinicianAppointments;
    return clinicianAppointments.filter((appointment) => appointment.doctorId === selectedDoctorId);
  }, [clinicianAppointments, selectedDoctorId]);

  const todayKey = toDateKey(new Date());
  const filteredAppointments = useMemo(
    () => sortByStart(filterScheduleAppointments(doctorFiltered, listFilter, todayKey)),
    [doctorFiltered, listFilter, todayKey],
  );
  const filterCounts = useMemo(
    () =>
      Object.fromEntries(
        LIST_FILTERS.map((item) => [
          item.key,
          filterScheduleAppointments(doctorFiltered, item.key, todayKey).length,
        ]),
      ) as Record<ListFilter, number>,
    [doctorFiltered, todayKey],
  );

  const calendarDay = useMemo(() => parseDateKey(selectedDate), [selectedDate]);
  const calendarDayAppointments = useMemo(
    () =>
      sortByStart(
        doctorFiltered.filter((appointment) => appointmentDayKey(appointment) === toDateKey(calendarDay)),
      ),
    [doctorFiltered, calendarDay],
  );

  const doctorHoursForDay = useMemo(() => {
    const relevantDoctorIds =
      selectedDoctorId === 'all' ? clinicians.map((clinician) => clinician.uid) : [selectedDoctorId];
    const scoped = bookableBlocks.filter(
      (block) => block.active !== false && relevantDoctorIds.includes(block.doctorId),
    );
    const effective = effectiveBookableBlocksForDay(scoped, calendarDay, dailySchedule);
    if (selectedDoctorId === 'all') return effective;
    return effective.filter((block) => block.doctorId === selectedDoctorId);
  }, [bookableBlocks, calendarDay, clinicians, dailySchedule, selectedDoctorId]);

  const weekDays = useMemo(() => {
    const base = parseDateKey(selectedDate);
    const day = base.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const monday = new Date(base);
    monday.setDate(base.getDate() + mondayOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const next = new Date(monday);
      next.setDate(monday.getDate() + i);
      return next;
    });
  }, [selectedDate]);

  const weekRangeLabel = useMemo(() => {
    const start = weekDays[0];
    const end = weekDays[6];
    const sameMonth = start.getMonth() === end.getMonth();
    const startPart = start.toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'short',
      ...(sameMonth ? {} : { year: 'numeric' }),
    });
    const endPart = end.toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `${startPart} – ${endPart}`;
  }, [weekDays]);

  const dayVisitStats = useMemo(() => {
    const active = calendarDayAppointments.filter(
      (appointment) =>
        appointment.status !== 'cancelled' && appointment.status !== 'auto_cancelled',
    );
    return {
      total: active.length,
      confirmed: active.filter((a) => a.status === 'confirmed').length,
      pending: active.filter((a) => a.status === 'pending' || a.status === 'rescheduled').length,
    };
  }, [calendarDayAppointments]);

  const appointmentsOnDay = useCallback(
    (day: Date) =>
      doctorFiltered.filter((appointment) => appointmentDayKey(appointment) === toDateKey(day)).length,
    [doctorFiltered],
  );

  const doctorLabelById = useMemo(() => {
    const map = new Map<string, string>();
    clinicians.forEach((clinician) => {
      map.set(clinician.uid, memberDisplayLabel(clinician, practice?.ownerId));
    });
    return map;
  }, [clinicians, practice?.ownerId]);

  const doctorLabelsRecord = useMemo(() => {
    const record: Record<string, string> = {};
    doctorLabelById.forEach((label, id) => {
      record[id] = label;
    });
    clinicianAppointments.forEach((appointment) => {
      if (appointment.doctorName && !record[appointment.doctorId]) {
        record[appointment.doctorId] = appointment.doctorName;
      }
    });
    return record;
  }, [clinicianAppointments, doctorLabelById]);

  if (isLoading && appointments.length === 0) {
    return (
      <PageShell maxWidth="full" className="py-6 sm:py-8">
        <AppointmentsPageSkeleton />
      </PageShell>
    );
  }

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Schedule & appointments"
        description="Book visits, confirm arrivals, and review the clinic diary."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <FacilityScopeSelect value={facilityId} onChange={setFacilityId} className="w-44 text-xs font-medium text-[#65758b]" />
            {canBook ? (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                disabled={setup.doctorCount === 0}
                className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span aria-hidden className="text-lg leading-none">
                  +
                </span>
                New appointment
              </button>
            ) : null}
          </div>
        }
      />
      {toast.visible && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ visible: false, message: '', type: 'success' })}
        />
      )}

      {!setup.loading && !setup.isReady && (
        <ClinicAdminSetupBanner steps={setup.steps} className="mb-5" />
      )}

      {loadError ? (
        <p className="mb-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      ) : null}

      {clinicians.length === 0 && !isLoading && (
        <section className="clinic-panel mb-5 overflow-hidden">
          <ClinicPanelHeader
            eyebrow="Team"
            title="No clinicians on the team yet"
            description="Invite a doctor, nurse, or other clinician before you can book visits."
          />
          <div className="px-4 py-4 sm:px-5">
            <Link
              to="/clinic/team"
              className="inline-flex text-sm font-semibold text-anixi-green hover:underline"
            >
              Go to Team & doctors
            </Link>
          </div>
        </section>
      )}

      <section className="clinic-panel overflow-hidden">
        <ClinicPanelHeader
          eyebrow="Clinic diary"
          title={viewTab === 'list' ? 'Appointment list' : 'Day view'}
          description={
            viewTab === 'list'
              ? 'Filter by clinician and visit status.'
              : 'Review one day across the practice calendar.'
          }
          actions={
            <TabBar className="w-full shrink-0 sm:w-[19rem]">
              <TabPill active={viewTab === 'list'} onClick={() => setViewTab('list')}>
                List
              </TabPill>
              <TabPill active={viewTab === 'day'} onClick={() => setViewTab('day')}>
                Day view
              </TabPill>
            </TabBar>
          }
        />

        <div className="flex flex-col gap-2 border-b border-[var(--glass-edge)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
            {viewTab === 'list' ? 'Filter by clinician' : 'Day view for'}
          </p>
          <select
            id="clinician-filter"
            value={selectedDoctorId}
            onChange={(event) => setSelectedDoctorId(event.target.value)}
            aria-label="Clinician"
            className="clinic-select sm:max-w-xs"
          >
            <option value="all">All clinicians</option>
            {clinicians.map((clinician) => (
              <option key={clinician.uid} value={clinician.uid}>
                {memberDisplayLabel(clinician, practice?.ownerId)}
              </option>
            ))}
          </select>
        </div>

        {viewTab === 'list' && (
          <>
            <div className="border-b border-[var(--glass-edge)] bg-white/20 px-4 py-3 sm:px-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                  Visit status
                </p>
                <p className="text-xs text-[#65758b]">
                  <span className="font-semibold tabular-nums text-[#1a4d4d]">
                    {filteredAppointments.length}
                  </span>{' '}
                  showing
                </p>
              </div>
              <TabBar className="w-full gap-0.5 p-1">
                {LIST_FILTERS.map((item) => {
                  const active = listFilter === item.key;
                  const count = filterCounts[item.key];
                  return (
                    <TabPill
                      key={item.key}
                      active={active}
                      onClick={() => setListFilter(item.key)}
                      className="min-w-0 flex-col gap-1 px-2 py-2.5 sm:flex-row sm:gap-2 sm:px-3"
                    >
                      <span className="truncate text-xs sm:text-sm">{item.label}</span>
                      <span
                        className={clsx(
                          'inline-flex min-w-[1.375rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums sm:text-[11px]',
                          active ? 'bg-white/25 text-white' : 'bg-white text-[#344256] shadow-sm',
                        )}
                      >
                        {count}
                      </span>
                    </TabPill>
                  );
                })}
              </TabBar>
            </div>

            <AppointmentList
              appointments={filteredAppointments}
              pageSize={10}
              onSelectAppointment={setSelectedAppointment}
              isLoading={isLoading}
              showDoctor={selectedDoctorId === 'all'}
              doctorLabels={doctorLabelsRecord}
            />
          </>
        )}

        {viewTab === 'day' && (
        <div className="space-y-5 p-4 sm:p-5">
          <WeekDayStrip
            weekDays={weekDays}
            selectedDateKey={selectedDate}
            todayKey={todayKey}
            visitCountByDay={appointmentsOnDay}
            onSelectDay={setSelectedDate}
            onPreviousWeek={() => setSelectedDate(shiftDateKey(selectedDate, -7))}
            onNextWeek={() => setSelectedDate(shiftDateKey(selectedDate, 7))}
            onToday={() => setSelectedDate(todayKey)}
            monthLabel={weekRangeLabel}
          />

          <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className={clinicPanelPad}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
                  This day
                </p>
                <p className="mt-1 text-sm font-medium text-[#65758b]">
                  {calendarDay.toLocaleDateString('en-ZA', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { label: 'Visits', value: dayVisitStats.total },
                    { label: 'Confirmed', value: dayVisitStats.confirmed },
                    { label: 'Waiting', value: dayVisitStats.pending },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="glass-stat rounded-xl px-2 py-2.5 text-center"
                    >
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#8FA0B6]">
                        {stat.label}
                      </p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-[#0E2340]">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className={clinicPanelPad}>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
                  Clinic hours
                </p>
                {doctorHoursForDay.length > 0 ? (
                  <ul className="mt-3 space-y-2 text-sm text-[#65758b]">
                    {doctorHoursForDay.map((block) => (
                      <li
                        key={block.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/45 px-3 py-2 backdrop-blur-sm"
                      >
                        {selectedDoctorId === 'all' ? (
                          <span className="truncate font-medium text-[#344256]">
                            {doctorLabelById.get(block.doctorId) || 'Clinician'}
                          </span>
                        ) : (
                          <span className="font-medium text-[#344256]">Open</span>
                        )}
                        <span className="shrink-0 tabular-nums text-[#0E2340]">
                          {block.startTime} – {block.endTime}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-[#65758b]">
                    No bookable hours for this weekday. Standard clinic default is Monday–Friday,
                    08:00–17:00 for each clinician until you customise them.
                  </p>
                )}
                <Link
                  to="/clinic/settings?tab=schedules"
                  className="mt-4 inline-flex text-sm font-semibold text-anixi-green hover:underline"
                >
                  Edit clinician hours
                </Link>
                {clinicians.length === 0 && (
                  <p className="mt-3 text-sm text-amber-700">
                    Invite clinicians to manage their calendars from Clinic settings.
                  </p>
                )}
              </div>
            </div>

            <div className={clsx(clinicPanelPad, 'min-h-[640px]')}>
              <DayAgendaView
                dateLabel={calendarDay.toLocaleDateString('en-ZA', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                dateKey={toDateKey(calendarDay)}
                appointments={calendarDayAppointments}
                clinicHours={doctorHoursForDay}
                isLoading={isLoading}
                onSelectAppointment={setSelectedAppointment}
                onQuickAdd={canBook ? () => setShowCreateModal(true) : undefined}
                onManageHours={() => navigate('/clinic/settings?tab=schedules')}
                showDoctor={selectedDoctorId === 'all'}
                doctorLabels={doctorLabelsRecord}
              />
            </div>
          </div>
        </div>
        )}
      </section>

      {showCreateModal && canBook && (
        <CreateAppointmentModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          prefillDate={selectedDate}
          onAppointmentCreated={(message) => {
            setShowCreateModal(false);
            void reload();
            if (message) {
              setToast({ visible: true, message, type: 'success' });
            }
          }}
        />
      )}

      {selectedAppointment && (
        <ClinicAppointmentSheet
          appointment={selectedAppointment}
          onClose={() => setSelectedAppointment(null)}
          onChanged={(message) => {
            setSelectedAppointment(null);
            void reload();
            setToast({ visible: true, message, type: 'success' });
          }}
        />
      )}
    </PageShell>
  );
};

export default ClinicAdminSchedulePage;
