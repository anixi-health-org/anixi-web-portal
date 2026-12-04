import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellIcon } from '@heroicons/react/24/outline';
import { getDoctorAppointments } from '../../services/appointmentService';
import { Appointment } from '../../types';
import { useAuth } from '../../hooks/useAuth';
import { convertTimestamp } from '../../utils/dateFormatter';
import { appointmentsPageHref } from '../../lib/pendingConfirmations';
import {
  appointmentInstant,
  DEFAULT_APPOINTMENT_TIMEZONE,
} from '../../lib/appointmentDateFilters';
import { formatAppointmentWhen } from '../../lib/dashboardAppointmentItems';
import { isEmergencyHandoff, sortHandoffs, useAyahHandoffs } from '../../hooks/useAyahHandoffs';

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const withinDays = (date: Date, days: number) => {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  return date >= cutoff;
};

const getSafeTimeLabel = (value: unknown): string => {
  if (typeof value === 'string') return value;
  const converted = convertTimestamp(value);
  if (converted) {
    return converted.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
  return 'Time unavailable';
};

export const NotificationBell: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const { handoffs, openCount: openHandoffs, emergencyCount, refresh: refreshHandoffs } = useAyahHandoffs(
    Boolean(user?.id),
  );
  const openHandoffRows = sortHandoffs(handoffs.filter((h) => h.status === 'open'));

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const apts = await getDoctorAppointments(user.id);
      setAppointments(apts);
    } catch {

    }
  }, [user?.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (open) {
      load();
    }
  }, [open, load]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const today = new Date();
  const todaysApts = appointments.filter((a) => {
    const instant = appointmentInstant(a);
    if (!instant) return isSameDay(a.date, today);
    const tz = a.timezone || DEFAULT_APPOINTMENT_TIMEZONE;
    const key = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(instant);
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(today);
    return key === todayKey;
  });
  const pending = appointments.filter((a) => a.status === 'pending' || a.status === 'rescheduled');
  const recentCancellations = appointments.filter(
    (a) => a.status === 'cancelled' && withinDays(a.updatedAt, 2)
  );

  const badgeCount = pending.length + recentCancellations.length + openHandoffs;
  const hasEmergency = emergencyCount > 0;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next) {
              void load();
              void refreshHandoffs();
            }
            return next;
          });
        }}
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl border bg-white transition-all hover:shadow-soft ${
          hasEmergency
            ? 'border-red-400 text-red-600 ring-2 ring-red-200'
            : 'border-gray-200 text-gray-600 hover:border-anixi-green/30 hover:text-anixi-green'
        }`}
        aria-label={
          hasEmergency
            ? `Notifications, ${emergencyCount} emergency handoff${emergencyCount === 1 ? '' : 's'} waiting`
            : 'Notifications'
        }
      >
        <BellIcon className="h-5 w-5" />
        {badgeCount > 0 && (
          <span className="absolute -top-1 -right-1 h-4 w-4 flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">
            {badgeCount > 9 ? '9+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-elevated z-50">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <h3 className="font-heading text-sm font-semibold text-gray-900">Notifications</h3>
            <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-gray-100">

            {openHandoffRows.length > 0 && (
              <div className={`px-4 py-3 ${hasEmergency ? 'bg-red-50' : 'bg-white'}`}>
                <p
                  className={`text-xs font-semibold mb-2 ${hasEmergency ? 'text-red-800' : 'text-gray-700'}`}
                >
                  {hasEmergency ? 'Emergency: a Warrior needs a person now' : 'Warriors asking Ayah for a person'}
                  {` (${openHandoffRows.length})`}
                </p>
                <ul className="space-y-2">
                  {openHandoffRows.slice(0, 5).map((h) => {
                    const emergency = isEmergencyHandoff(h);
                    return (
                      <li key={h.handoffId}>
                        <button
                          type="button"
                          data-testid={emergency ? 'handoff-emergency' : 'handoff-row'}
                          onClick={() => {
                            navigate('/ayah-handoffs');
                            setOpen(false);
                          }}
                          className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition hover:shadow-sm ${
                            emergency
                              ? 'border-red-300 bg-white text-red-900'
                              : 'border-gray-200 bg-white text-gray-800 hover:border-anixi-green/40'
                          }`}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate font-medium">{h.patientName}</span>
                            <span className={`shrink-0 font-semibold ${emergency ? 'text-red-700' : 'text-gray-500'}`}>
                              {emergency ? 'Emergency' : h.urgency === 'urgent' ? 'Today' : 'When you can'}
                            </span>
                          </span>
                          {h.summary ? <span className="mt-0.5 block truncate text-gray-600">{h.summary}</span> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    navigate('/ayah-handoffs');
                    setOpen(false);
                  }}
                  className="mt-2 text-xs font-medium text-anixi-green hover:underline"
                >
                  Open Ayah handoffs
                </button>
              </div>
            )}

            {pending.length > 0 && (
              <div className="bg-amber-50/80 px-4 py-3">
                <p className="text-xs font-semibold uppercase text-amber-900 mb-2">
                  Needs your confirmation ({pending.length})
                </p>
                <ul className="space-y-2">
                  {pending.slice(0, 5).map((a) => {
                    const tz = a.timezone || DEFAULT_APPOINTMENT_TIMEZONE;
                    const when = formatAppointmentWhen(a, tz, true);
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => {
                            navigate(`/appointments/${a.id}`, { state: { appointment: a } });
                            setOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-left text-xs text-gray-800 transition hover:border-anixi-green/40 hover:shadow-sm"
                        >
                          <span className="min-w-0 truncate font-medium">{a.patientName}</span>
                          <span className="shrink-0 text-gray-500">{when}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    navigate(appointmentsPageHref(true));
                    setOpen(false);
                  }}
                  className="mt-2 text-xs font-medium text-anixi-green hover:underline"
                >
                  Review all on Appointments →
                </button>
              </div>
            )}

            <div className="px-4 py-3">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Today's Schedule</p>
              {todaysApts.length === 0 ? (
                <p className="text-sm text-gray-500">No appointments today.</p>
              ) : (
                <>
                  <p className="text-sm font-medium text-gray-700 mb-1">
                    {todaysApts.length} appointment{todaysApts.length !== 1 ? 's' : ''} today
                  </p>
                  <ul className="space-y-1">
                    {todaysApts.slice(0, 5).map((a) => (
                      <li key={a.id} className="text-xs text-gray-600 flex items-center gap-1">
                        <span className="w-14 shrink-0 text-gray-400">{getSafeTimeLabel(a.time)}</span>
                        <span className="truncate">{a.patientName}</span>
                        <span className={`ml-auto shrink-0 text-[10px] px-1 rounded ${
                          a.status === 'confirmed' ? 'bg-green-100 text-green-700' :
                          a.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                          'bg-gray-100 text-gray-600'
                        }`}>{a.status}</span>
                      </li>
                    ))}
                    {todaysApts.length > 5 && (
                      <li className="text-xs text-gray-400">+{todaysApts.length - 5} more</li>
                    )}
                  </ul>
                </>
              )}
            </div>

            {recentCancellations.length > 0 && (
              <div className="px-4 py-3">
                <p className="text-xs font-semibold text-red-600 uppercase mb-2">
                  ❌ Recent Cancellations
                </p>
                <ul className="space-y-1">
                  {recentCancellations.slice(0, 3).map((a) => {
                    const dateObj = convertTimestamp(a.date) || a.date as Date;
                    return (
                      <li key={a.id} className="text-xs text-gray-700 truncate">
                        {a.patientName} -{' '}
                        {dateObj instanceof Date ? dateObj.toLocaleDateString('en-ZA', { month: 'short', day: 'numeric' }) : 'N/A'}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {badgeCount === 0 && todaysApts.length === 0 && (
              <div className="px-4 py-6 text-center text-sm text-gray-400">
                All clear - nothing to action.
              </div>
            )}
          </div>

          <div className="px-4 py-2 bg-gray-50 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                navigate(pending.length > 0 ? appointmentsPageHref(true) : '/appointments');
                setOpen(false);
              }}
              className="text-xs text-gray-500 hover:text-gray-700 hover:underline w-full text-center"
            >
              {pending.length > 0 ? 'Go to pending confirmations' : 'Go to Appointments'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
