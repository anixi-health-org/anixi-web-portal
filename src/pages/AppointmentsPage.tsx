import clsx from 'clsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { programmeCounts } from '../lib/careProgrammes';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { usePermissions } from '../hooks/usePermissions';
import { listenToDoctorAppointments } from '../services/appointmentService';
import { userFacingLoadError } from '../services/djangoApiService';
import { Appointment } from '../types';
import { AppointmentList } from '../components/appointments/AppointmentList';
import { PendingConfirmationsPanel } from '../components/appointments/PendingConfirmationsPanel';
import { CreateAppointmentModal } from '../components/appointments/CreateAppointmentModal';
import { pendingConfirmationAppointments } from '../lib/pendingConfirmations';
import { ReportMetricCard } from '../components/reports/ReportMetricCard';
import { TabBar, TabPill } from '../components/ui/TabPill';
import { Toast, AppointmentsPageSkeleton } from '../components/ui';
import {
  APPOINTMENT_DATE_RANGES,
  dateRangeSummaryLabel,
  filterAppointmentsByDateRange,
  sortAppointmentsByStart,
  type AppointmentDateRange,
} from '../lib/appointmentDateFilters';

type StatusFilter = Appointment['status'] | 'All';

type AppointmentsTabProps = {
  focusPending?: boolean;
};

export const AppointmentsTab: React.FC<AppointmentsTabProps> = ({ focusPending = false }) => {
  const { user } = useAuth();
  const { can } = usePermissions();
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();
  const pendingPanelRef = useRef<HTMLElement | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, setSelectedAppointment] = useState<Appointment | null>(null);
  const [dateRange, setDateRange] = useState<AppointmentDateRange>('today');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [programmeFilter, setProgrammeFilter] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' }>({
    visible: false,
    message: '',
    type: 'success',
  });

  useEffect(() => {
    if (!toast.visible) return;
    const timer = setTimeout(() => {
      setToast({ visible: false, message: '', type: 'success' });
    }, 4500);
    return () => clearTimeout(timer);
  }, [toast.visible]);

  useEffect(() => {
    if (!user?.id) return;
    setIsLoading(true);
    setError(null);

    const unsubscribe = listenToDoctorAppointments(
      user.id,
      (data) => {
        setAppointments(data);
        setError(null);
        setIsLoading(false);
      },
      (err) => {
        setError(userFacingLoadError(err, 'Failed to load appointments'));
        setIsLoading(false);
      }
    );

    return unsubscribe;
  }, [user?.id]);

  const pendingConfirmations = useMemo(
    () => pendingConfirmationAppointments(appointments),
    [appointments],
  );

  useEffect(() => {
    if (!focusPending) return;
    if (pendingConfirmations.length === 0) return;
    pendingPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('focus');
        return next;
      },
      { replace: true },
    );
  }, [focusPending, pendingConfirmations.length, setSearchParams]);

  const handleAppointmentClick = (apt: Appointment) => {
    if (apt.id) {
      navigate(`/appointments/${apt.id}`, { state: { appointment: apt } });
      return;
    }
    setSelectedAppointment(apt);
  };

  const isPendingStatus = (status: Appointment['status']) =>
    status === 'pending' || status === 'rescheduled';

  const isCancelledStatus = (status: Appointment['status']) =>
    status === 'cancelled' || status === 'auto_cancelled';

  const dateScopedAppointments = useMemo(
    () => sortAppointmentsByStart(filterAppointmentsByDateRange(appointments, dateRange)),
    [appointments, dateRange],
  );

  const stats = useMemo(
    () => ({
      total: dateScopedAppointments.length,
      confirmed: dateScopedAppointments.filter((a) => a.status === 'confirmed').length,
      pending: dateScopedAppointments.filter((a) => isPendingStatus(a.status)).length,
      completed: dateScopedAppointments.filter((a) => a.status === 'completed').length,
      cancelled: dateScopedAppointments.filter((a) => isCancelledStatus(a.status)).length,
      noShow: dateScopedAppointments.filter((a) => a.status === 'no_show').length,
    }),
    [dateScopedAppointments],
  );

  const programmeOptions = useMemo(
    () => programmeCounts(dateScopedAppointments),
    [dateScopedAppointments],
  );

  const filteredAppointments = useMemo(() => {
    const byProgramme = programmeFilter
      ? dateScopedAppointments.filter((a) => a.careProgrammes?.includes(programmeFilter))
      : dateScopedAppointments;
    if (statusFilter === 'All') return byProgramme;
    if (statusFilter === 'pending') {
      return byProgramme.filter((a) => isPendingStatus(a.status));
    }
    if (statusFilter === 'cancelled') {
      return byProgramme.filter((a) => isCancelledStatus(a.status));
    }
    return byProgramme.filter((a) => a.status === statusFilter);
  }, [dateScopedAppointments, statusFilter, programmeFilter]);

  const statusSummaryLabel = useMemo(() => {
    if (statusFilter === 'All') return dateRangeSummaryLabel(dateRange);
    if (statusFilter === 'pending') return 'Pending';
    if (statusFilter === 'cancelled') return 'Cancelled';
    if (statusFilter === 'no_show') return 'Missed';
    return statusFilter.charAt(0).toUpperCase() + statusFilter.slice(1);
  }, [dateRange, statusFilter]);

  if (isLoading) {
    return <AppointmentsPageSkeleton />;
  }

  return (
    <>
      {toast.visible && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ visible: false, message: '', type: 'success' })}
        />
      )}

      {can('manageAppointments') ? (
        <div className="mb-4 flex justify-end">
          <button type="button" onClick={() => setShowCreateModal(true)} className="btn-primary h-10 px-4">
            <span className="text-lg leading-none">+</span>
            New appointment
          </button>
        </div>
      ) : null}

      {pendingConfirmations.length > 0 && (
        <div ref={(node) => { pendingPanelRef.current = node; }}>
          <PendingConfirmationsPanel
            appointments={pendingConfirmations}
            canConfirm={can('manageAppointments')}
          />
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-[12px] border border-red-200 bg-red-50 p-4">
          <p className="font-medium text-red-800">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            className="mt-2 text-sm text-red-600 underline hover:text-red-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {!isLoading && !error && (
        <>
          <div className="mb-4 flex flex-wrap gap-2">
            {APPOINTMENT_DATE_RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setDateRange(item.key)}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-all duration-200 ${
                  dateRange === item.key
                    ? 'border-anixi-green bg-anixi-green text-white shadow-sm'
                    : 'border-[#e1e7ef] bg-white text-[#65758b] hover:border-anixi-green/40 hover:text-anixi-green'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mb-4 grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total', value: stats.total, status: 'All' as StatusFilter },
              { label: 'Confirmed', value: stats.confirmed, status: 'confirmed' as StatusFilter },
              {
                label: pendingConfirmations.length > stats.pending ? 'Pending (range)' : 'Pending',
                value: stats.pending,
                status: 'pending' as StatusFilter,
                hint:
                  pendingConfirmations.length > stats.pending
                    ? `${pendingConfirmations.length} awaiting confirm overall`
                    : undefined,
                accent: pendingConfirmations.length > stats.pending ? ('amber' as const) : undefined,
              },
              { label: 'Completed', value: stats.completed, status: 'completed' as StatusFilter },
              { label: 'Cancelled', value: stats.cancelled, status: 'cancelled' as StatusFilter },
            ].map((item) => (
              <ReportMetricCard
                key={item.label}
                label={item.label}
                value={item.value}
                hint={'hint' in item ? item.hint : undefined}
                accent={'accent' in item ? item.accent : 'green'}
                compact
                selected={statusFilter === item.status}
                onClick={() => setStatusFilter(item.status)}
              />
            ))}
          </div>

          {pendingConfirmations.length > 0 && stats.pending === 0 && dateRange === 'today' && (
            <p className="mb-4 rounded-[10px] border border-amber-100 bg-amber-50/80 px-3 py-2 text-sm text-amber-900">
              Nothing on today&apos;s calendar, but you still have{' '}
              {pendingConfirmations.length} request{pendingConfirmations.length === 1 ? '' : 's'} to
              confirm above. Try &quot;This week&quot; or &quot;All time&quot; to see them in the
              list below.
            </p>
          )}
        </>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <TabBar className="max-w-md">
          {(['All', 'confirmed', 'pending', 'completed'] as const).map((tab) => (
            <TabPill
              key={tab}
              active={statusFilter === tab}
              onClick={() => setStatusFilter(tab === 'All' ? 'All' : tab)}
              className="capitalize"
            >
              {tab}
            </TabPill>
          ))}
        </TabBar>
        {programmeOptions.length > 0 ? (
          <label className="flex items-center gap-2 text-sm text-[#65758b]">
            Programme
            <select
              value={programmeFilter}
              onChange={(event) => setProgrammeFilter(event.target.value)}
              className="rounded-[8px] border border-[#e1e7ef] bg-white px-2.5 py-1.5 text-sm text-[#344256] focus:border-anixi-green focus:outline-none"
            >
              <option value="">All programmes</option>
              {programmeOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label} ({option.count})
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <p className="text-sm font-medium text-[#344256]">
          {statusSummaryLabel}
          {filteredAppointments.length > 0 ? ` · ${filteredAppointments.length}` : ''}
        </p>
      </div>

      <div className="clinic-table-shell">
        <AppointmentList
          appointments={filteredAppointments}
          pageSize={10}
          onSelectAppointment={handleAppointmentClick}
          isLoading={isLoading}
          emptyTitle={
            pendingConfirmations.length > 0 && filteredAppointments.length === 0
              ? 'No visits in this date range'
              : undefined
          }
          emptyDescription={
            pendingConfirmations.length > 0 && filteredAppointments.length === 0
              ? 'Booking requests waiting for you are listed in Needs your confirmation above.'
              : undefined
          }
        />
      </div>

      <CreateAppointmentModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onAppointmentCreated={(message?: string) => {
          setToast({
            visible: true,
            message: message ?? 'Appointment created successfully.',
            type: 'success',
          });
        }}
      />
    </>
  );
};

const AppointmentsPage: React.FC = () => <AppointmentsTab />;
export default AppointmentsPage;
