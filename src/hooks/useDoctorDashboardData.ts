import { useMemo, useEffect, useState } from 'react';
import { getDoctorPatientGrowth, type DoctorPatientGrowth } from '../services/patientManagementService';
import { listInvoicesForDashboard } from '../services/invoiceService';
import { djangoGetBpControl, type DjangoBpControl } from '../services/djangoApiService';
import { useDoctorBriefingData } from './useDoctorBriefingData';
import { useAuth } from './useAuth';
import {
  allOpenAppointments,
  laterAppointments,
  toDashboardAppointmentItem,
  type DashboardListItem,
} from '../lib/dashboardAppointmentItems';
import { BILLING_BINDINGS, BP_BINDINGS } from '../lib/dashboardCatalog';
import { calendarDateKeyInTimeZone, detectBrowserTimezone } from '../lib/timezones';
import type { Invoice } from '../types';

export type { DashboardListItem };

export type DashboardResolvedData = {
  stats: Record<string, string | number>;
  lists: Record<string, DashboardListItem[]>;
  /** Short captions shown under progress widgets, keyed by caption binding. */
  notes: Record<string, string>;
  /** Bindings whose data is still on its way. */
  pending: Set<string>;
  /** Bindings that cannot be shown, with the reason in plain words. */
  unavailable: Record<string, string>;
};

type Remote<T> = { status: 'idle' | 'loading' | 'ready' | 'error'; data: T | null; error?: string };

const NOT_RECORDED = 'Not recorded in Anixi';

function useRemote<T>(enabled: boolean, load: () => Promise<T>, deps: unknown[]): Remote<T> {
  const [state, setState] = useState<Remote<T>>({ status: 'idle', data: null });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setState((prev) => ({ status: prev.data ? 'ready' : 'loading', data: prev.data }));
    load()
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', data });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({ status: 'error', data: null, error: err instanceof Error ? err.message : String(err) });
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
  return state;
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-ZA', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function isPaid(invoice: Invoice): boolean {
  return invoice.status === 'paid' || invoice.paymentStatus === 'completed';
}

function shortDate(value: Date | string | null | undefined, timeZone: string): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short' }).format(date);
}

function refusedReason(error: string | undefined, subject: string): string {
  if (error && /403|forbidden|permission|not allowed|clinicians only/i.test(error)) {
    return `Your role cannot see ${subject}`;
  }
  return `Could not load ${subject}`;
}

export function useDoctorDashboardData(neededBindings: Set<string> = new Set()) {
  const { user, practiceSession } = useAuth();
  const { snapshot, loading: briefingLoading, practiceSnapshot } = useDoctorBriefingData();
  const [growth, setGrowth] = useState<DoctorPatientGrowth | null>(null);
  const timeZone =
    practiceSession?.practice?.timezone?.trim() || detectBrowserTimezone();
  const practiceId = practiceSession?.practice?.id;

  const needsBp = Array.from(neededBindings).some((binding) => BP_BINDINGS.has(binding));
  const needsBilling = Array.from(neededBindings).some((binding) => BILLING_BINDINGS.has(binding));

  const bp = useRemote<DjangoBpControl>(Boolean(user?.id && needsBp), () => djangoGetBpControl(90), [
    user?.id,
  ]);
  const invoices = useRemote<Invoice[]>(
    Boolean(user?.id && needsBilling),
    () => listInvoicesForDashboard(user!.id, practiceId),
    [user?.id, practiceId],
  );

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    getDoctorPatientGrowth(user.id)
      .then((g) => {
        if (!cancelled) setGrowth(g);
      })
      .catch(() => {
        if (!cancelled) setGrowth(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, snapshot.totalPatients]);

  const resolved = useMemo<DashboardResolvedData>(() => {
    const pending = new Set<string>();
    const unavailable: Record<string, string> = {
      stable_patients: NOT_RECORDED,
      critical_patients: NOT_RECORDED,
      inactive_patients: NOT_RECORDED,
    };
    const notes: Record<string, string> = {};

    const booked = [
      ...snapshot.todayAppointments,
      ...snapshot.upcomingAppointments,
    ].filter(
      (apt, index, rows) => rows.findIndex((row) => row.id === apt.id) === index,
    );
    const allOpen = allOpenAppointments(booked);
    const later = laterAppointments(snapshot.upcomingAppointments, timeZone);

    const activated = snapshot.patients.filter((p) => p.status === 'active').length;
    const pendingActivation = snapshot.patients.filter((p) => p.status === 'pending');

    const todayTotal = snapshot.todayAppointments.length;
    const confirmedToday = snapshot.todayAppointments.filter(
      (a) => a.status === 'completed' || a.status === 'confirmed',
    ).length;
    const confirmedRate = todayTotal ? `${Math.round((confirmedToday / todayTotal) * 100)}%` : null;
    if (confirmedRate == null) {
      unavailable.confirmed_today_rate = 'No visits today';
      unavailable.attendance_rate = 'No visits today';
    }
    notes.confirmed_today_caption = todayTotal
      ? `${confirmedToday} of ${todayTotal} visits confirmed or done`
      : 'No visits booked for today';

    const stats: Record<string, string | number> = {
      patient_count: snapshot.totalPatients,
      activated_patients: activated,
      pending_activation_patients: pendingActivation.length,
      pending_requests: snapshot.pendingPatientRequests,
      pending_appointments: snapshot.pendingAppointments,
      attention_count: snapshot.attentionItems.length,
      today_appointment_count: todayTotal,
      upcoming_appointment_count: snapshot.upcomingAppointments.length,
      later_appointment_count: later.length,
      week_appointment_count: snapshot.weekAppointments.length,
      all_appointment_count: allOpen.length,
    };
    if (confirmedRate) {
      stats.confirmed_today_rate = confirmedRate;
      stats.attendance_rate = confirmedRate;
    }

    if (growth) {
      stats.new_patients_month = growth.addedThisMonth;
      if (growth.changePct != null) {
        stats.patient_growth = `${growth.changePct > 0 ? '+' : ''}${growth.changePct}%`;
      } else {
        unavailable.patient_growth = 'No dated links last month to compare';
      }
    } else {
      pending.add('new_patients_month');
      pending.add('patient_growth');
    }

    const todayItems = snapshot.todayAppointments.map((apt) =>
      toDashboardAppointmentItem(apt, timeZone, false),
    );
    const upcomingItems = snapshot.upcomingAppointments.map((apt) =>
      toDashboardAppointmentItem(apt, timeZone, true),
    );
    const laterItems = later.map((apt) => toDashboardAppointmentItem(apt, timeZone, true));
    const weekItems = snapshot.weekAppointments.map((apt) =>
      toDashboardAppointmentItem(apt, timeZone, true),
    );
    const allItems = allOpen.map((apt) =>
      toDashboardAppointmentItem(apt, timeZone, true),
    );

    const pendingConfirmationItems: DashboardListItem[] = (
      practiceSnapshot.pendingConfirmationAppointments ?? []
    ).map((row) => ({
      id: row.id,
      title: row.patientName || 'Patient',
      subtitle: [shortDate(row.startAt, timeZone), row.consultType].filter(Boolean).join(' · ') || undefined,
      meta: row.time || undefined,
      badge: row.status,
      tone: 'soon',
      href: `/appointments/${row.id}`,
    }));

    const attentionItems: DashboardListItem[] = snapshot.attentionItems.map((item) => ({
      id: item.id,
      title: item.title,
      subtitle: item.detail,
      badge: item.tone,
      tone: item.tone,
      href: item.patientId ? `/patient-profile/${item.patientId}` : undefined,
    }));

    const recentPatients: DashboardListItem[] = snapshot.patients.slice(0, 8).map((p) => ({
      id: p.id,
      title: p.displayName || 'Patient',
      subtitle: p.chronicConditions?.slice(0, 2).join(', ') || undefined,
      href: `/patient-profile/${p.id}`,
    }));

    const pendingActivationItems: DashboardListItem[] = pendingActivation.map((p) => ({
      id: p.id,
      title: p.displayName || 'Patient',
      subtitle: p.chronicConditions?.slice(0, 2).join(', ') || 'No conditions recorded',
      href: `/patient-profile/${p.id}`,
    }));

    const nextPatient = snapshot.nextAppointment
      ? [
          {
            id: snapshot.nextAppointment.id,
            title: snapshot.nextAppointment.patientName || 'Patient',
            subtitle: snapshot.nextAppointment.type || undefined,
            meta: snapshot.nextAppointment.time || undefined,
            badge: snapshot.nextAppointment.status,
            href: snapshot.nextAppointment.patientId
              ? `/patient-profile/${snapshot.nextAppointment.patientId}`
              : '/appointments',
          },
        ]
      : [];

    const lists: Record<string, DashboardListItem[]> = {
      today_appointments: todayItems,
      upcoming_appointments: upcomingItems,
      later_appointments: laterItems,
      week_appointments: weekItems,
      all_appointments: allItems,
      pending_confirmation_appointments: pendingConfirmationItems,
      attention_items: attentionItems,
      recent_patients: recentPatients,
      pending_activation_list: pendingActivationItems,
      next_patient: nextPatient,
    };

    // Blood pressure control from recorded readings.
    if (bp.status === 'ready' && bp.data) {
      const data = bp.data;
      stats.bp_uncontrolled_count = data.uncontrolledCount;
      stats.bp_patients_with_readings = data.patientsWithReadings;
      if (data.patientsWithReadings > 0) {
        stats.bp_controlled_rate = `${Math.round((data.controlledCount / data.patientsWithReadings) * 100)}%`;
      } else {
        unavailable.bp_controlled_rate = 'No BP readings in the last 90 days';
      }
      notes.bp_control_caption = `${data.controlledCount} of ${data.patientsWithReadings} patients with a reading in ${data.daysBack} days`;
      lists.bp_uncontrolled_patients = data.uncontrolled.map((row) => ({
        id: row.patientId,
        title: row.displayName || 'Patient',
        subtitle: row.recordedAt ? `Recorded ${shortDate(row.recordedAt, timeZone)}` : undefined,
        meta: `${row.systolic}/${row.diastolic}`,
        badge: row.systolic >= 180 || row.diastolic >= 110 ? 'severe' : 'high',
        tone: row.systolic >= 180 || row.diastolic >= 110 ? 'urgent' : 'soon',
        href: `/patient-profile/${row.patientId}`,
      }));
    } else if (bp.status === 'error') {
      BP_BINDINGS.forEach((binding) => {
        unavailable[binding] = refusedReason(bp.error, 'blood pressure data');
      });
    } else {
      BP_BINDINGS.forEach((binding) => pending.add(binding));
    }

    // Invoices issued this calendar month, in the practice timezone.
    if (invoices.status === 'ready' && invoices.data) {
      const monthKey = calendarDateKeyInTimeZone(new Date(), timeZone).slice(0, 7);
      const month = invoices.data.filter((invoice) => {
        const issued = invoice.issuedAt ?? invoice.createdAt;
        return issued && calendarDateKeyInTimeZone(new Date(issued), timeZone).slice(0, 7) === monthKey;
      });
      const currency = month.find((invoice) => invoice.currency)?.currency ?? 'ZAR';
      const sum = (rows: Invoice[]) => rows.reduce((total, invoice) => total + (invoice.totalAmount ?? 0), 0);
      const paid = month.filter(isPaid);
      const unpaid = month.filter((invoice) => !isPaid(invoice));
      stats.invoice_total_month = formatMoney(sum(month), currency);
      stats.invoice_paid_month = formatMoney(sum(paid), currency);
      stats.invoice_outstanding_month = formatMoney(sum(unpaid), currency);
      stats.invoice_count_month = month.length;
      const toItem = (invoice: Invoice): DashboardListItem => ({
        id: invoice.id,
        title: invoice.patientName || 'Patient',
        subtitle: [invoice.invoiceNumber, shortDate(invoice.issuedAt, timeZone)].filter(Boolean).join(' · '),
        meta: formatMoney(invoice.totalAmount ?? 0, invoice.currency ?? currency),
        badge: isPaid(invoice) ? 'paid' : invoice.status,
        tone: isPaid(invoice) ? 'routine' : 'soon',
        href: '/invoices',
      });
      lists.invoices_month = month.map(toItem);
      lists.unpaid_invoices_month = unpaid.map(toItem);
    } else if (invoices.status === 'error') {
      BILLING_BINDINGS.forEach((binding) => {
        unavailable[binding] = refusedReason(invoices.error, 'practice invoices');
      });
    } else {
      BILLING_BINDINGS.forEach((binding) => pending.add(binding));
    }

    return { stats, lists, notes, pending, unavailable };
  }, [bp, growth, invoices, practiceSnapshot, snapshot, timeZone]);

  return { resolved, loading: briefingLoading, snapshot, practiceSnapshot };
}

export type WidgetStat =
  | { state: 'ready'; value: string; hint?: string }
  | { state: 'loading' }
  | { state: 'unavailable'; reason: string };

export function resolveWidgetStat(
  binding: string | undefined,
  config: Record<string, unknown> | undefined,
  resolved: DashboardResolvedData,
): WidgetStat {
  const hint = typeof config?.hint === 'string' ? config.hint : undefined;
  if (!binding) return { state: 'unavailable', reason: 'No data source' };
  if (resolved.stats[binding] != null) {
    return { state: 'ready', value: String(resolved.stats[binding]), hint };
  }
  if (resolved.pending.has(binding)) return { state: 'loading' };
  return { state: 'unavailable', reason: resolved.unavailable[binding] ?? 'No data yet' };
}

export type WidgetList =
  | { state: 'ready'; items: DashboardListItem[] }
  | { state: 'loading' }
  | { state: 'unavailable'; reason: string };

export function resolveWidgetList(
  binding: string | undefined,
  resolved: DashboardResolvedData,
): WidgetList {
  if (binding && Object.prototype.hasOwnProperty.call(resolved.lists, binding)) {
    return { state: 'ready', items: resolved.lists[binding] };
  }
  if (binding && resolved.pending.has(binding)) return { state: 'loading' };
  return {
    state: 'unavailable',
    reason: (binding && resolved.unavailable[binding]) || 'No data yet',
  };
}
