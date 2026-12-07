import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDaysIcon,
  UserGroupIcon,
  UsersIcon,
  ArrowRightIcon,
  ChartBarIcon,
  QueueListIcon,
  BanknotesIcon,
  BeakerIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import { PageShell } from '../../components/page-layout';
import { ClinicAdminSetupBanner } from '../../components/clinic/ClinicAdminSetupBanner';
import { ReportMetricCard } from '../../components/reports/ReportMetricCard';
import { useAuth } from '../../hooks/AuthContext';
import { moduleIsOn } from '../../lib/enabledModules';
import { usePermissions } from '../../hooks/usePermissions';
import { useClinicSetupStatus } from '../../hooks/useClinicSetupStatus';
import {
  getPracticeDashboardStats,
  type PracticeDashboardStats,
} from '../../services/practiceDashboardService';
import { PageLoadingState, StatCardsSkeleton, Skeleton } from '../../components/ui';
import { portalStatGrid } from '../../lib/portalGlass';

const cardLift =
  'border border-white/80 shadow-[0_10px_28px_rgba(28,39,49,0.07)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_36px_rgba(28,39,49,0.11)]';

const metricSurfaces = [
  'bg-gradient-to-br from-white via-[#f4faf6] to-[#e3f2ea]',
  'bg-gradient-to-br from-white via-[#fbf8f2] to-[#f3ead4]',
  'bg-gradient-to-br from-white via-[#f4f8fb] to-[#e3eef6]',
  'bg-gradient-to-br from-white via-[#f8f5f6] to-[#f3e4ea]',
];

const actionSurfaces = [
  'bg-gradient-to-br from-white via-[#f3faf6] to-[#e7f3ec]',
  'bg-gradient-to-br from-white via-[#f7f5fb] to-[#ebe6f4]',
  'bg-gradient-to-br from-white via-[#f4f8fb] to-[#e5f0f6]',
];

type QuickLink = {
  to: string;
  icon: typeof UserGroupIcon;
  title: string;
  description: string;
  cta: string;
};

type ShortcutLink = {
  to: string;
  icon: typeof UserGroupIcon;
  label: string;
};

export const ClinicAdminDashboard: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const { can, isOwner, isAdministrator, isPracticeManager } = usePermissions();
  const practiceId = practiceSession?.practice?.id;
  const setup = useClinicSetupStatus(practiceId);

  const [stats, setStats] = useState<PracticeDashboardStats | null>(null);
  const [teamCount, setTeamCount] = useState(0);
  const [pendingInvites, setPendingInvites] = useState(0);
  const [patientCount, setPatientCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!practiceId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const apptStats = await getPracticeDashboardStats(practiceId);
        if (cancelled) return;
        setStats(apptStats);
        setTeamCount(apptStats.activeMembers ?? 0);
        setPendingInvites(apptStats.pendingInvites ?? 0);
        setPatientCount(apptStats.rosterPatients ?? 0);
      } catch (error) {
        console.warn('[ClinicAdminDashboard] failed to load clinic stats', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [practiceId]);

  const firstName = user?.displayName?.split(' ')[0] || 'there';

  const canSeeTeam =
    isOwner || isAdministrator || isPracticeManager || can('manageMembers');
  const canSeePatients =
    isOwner || isAdministrator || isPracticeManager || can('managePatients');
  const canSeeSchedule =
    isOwner || isAdministrator || isPracticeManager || can('manageAppointments');
  const canSeeBilling =
    isOwner || isPracticeManager || can('viewBilling');

  const pulseCards = [
    canSeeTeam && {
      label: 'Team members',
      value: teamCount,
      hint: 'Active staff on the clinic workspace',
    },
    canSeeTeam && {
      label: 'Pending invites',
      value: pendingInvites,
      hint: 'Awaiting signup',
      accent: pendingInvites > 0 ? ('amber' as const) : ('green' as const),
    },
    canSeePatients && {
      label: 'Patients',
      value: patientCount,
      hint: 'On clinic roster',
    },
    canSeeSchedule && {
      label: 'Today',
      value: stats?.appointmentsToday ?? 0,
      hint: 'Appointments on the diary',
    },
  ].filter(Boolean) as {
    label: string;
    value: number;
    hint: string;
    accent?: 'green' | 'amber';
  }[];

  const opsCards: {
    label: string;
    value: number;
    hint: string;
    accent?: 'green' | 'amber';
  }[] = stats
    ? ([
        canSeeSchedule && {
          label: 'This week',
          value: stats.appointmentsThisWeek,
          hint: 'Scheduled visits',
        },
        canSeeSchedule && {
          label: 'Pending bookings',
          value: stats.pendingAppointments,
          hint: 'Need confirmation',
        },
        canSeeSchedule && {
          label: 'Completed (month)',
          value: stats.completedThisMonth,
          hint: 'Closed visits',
        },
        canSeeSchedule && {
          label: 'No-shows (month)',
          value: stats.noShowsThisMonth ?? 0,
          hint: 'Missed appointments',
          accent: (stats.noShowsThisMonth ?? 0) > 0 ? ('amber' as const) : ('green' as const),
        },
      ].filter(Boolean) as {
        label: string;
        value: number;
        hint: string;
        accent?: 'green' | 'amber';
      }[])
    : [];

  const quickLinks: QuickLink[] = [
    canSeeTeam && {
      to: '/clinic/team',
      icon: UserGroupIcon,
      title: 'Team & doctors',
      description: 'Invite clinicians and manage roles.',
      cta: 'Manage team',
    },
    canSeePatients && {
      to: '/clinic/patients',
      icon: UsersIcon,
      title: 'Patient roster',
      description: 'Import patients and send app invites.',
      cta: 'Manage patients',
    },
    canSeeSchedule && {
      to: '/clinic/schedule',
      icon: CalendarDaysIcon,
      title: 'Schedule',
      description: 'Book and view appointments across doctors.',
      cta: 'Open schedule',
    },
  ].filter(Boolean) as QuickLink[];

  const modules = practiceSession?.practice?.enabledModules;
  const moduleOn = (key: string) => moduleIsOn(modules, key);
  const shortcuts: ShortcutLink[] = [
    canSeeSchedule && moduleOn('front_desk') && { to: '/clinic/queue', icon: QueueListIcon, label: 'Front desk' },
    canSeeBilling && moduleOn('reports') && { to: '/clinic/reports', icon: ChartBarIcon, label: 'Reports' },
    canSeeBilling && { to: '/clinic/billing', icon: BanknotesIcon, label: 'Invoices & claims' },
    moduleOn('screening') && { to: '/clinic/programs', icon: BeakerIcon, label: 'Screening & programs' },
  ].filter(Boolean) as ShortcutLink[];

  const panelShell = 'clinic-panel overflow-hidden';

  const allMetricCards = [...pulseCards, ...opsCards];

  return (
    <PageShell maxWidth="full" className="!py-3 sm:!py-4">
      {loading ? (
        <PageLoadingState label="Loading clinic overview">
          <section className={panelShell}>
            <div className="border-b border-[var(--glass-edge)] bg-white/35 px-5 py-4 sm:px-6">
              <Skeleton className="h-7 w-64" />
              <Skeleton className="mt-2 h-4 w-96 max-w-full" />
            </div>
            <div className="flex-1 p-4 sm:p-5">
              <StatCardsSkeleton count={4} columns={4} />
            </div>
          </section>
        </PageLoadingState>
      ) : (
        <section className={panelShell}>
          <div className="shrink-0 border-b border-[var(--glass-edge)] bg-white/35 px-5 py-4 sm:px-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
              Overview
            </p>
            <p className="mt-1 text-sm font-medium text-[#344256] sm:text-base">
              Welcome back, <span className="font-medium text-[#344256]">{firstName}</span>.
            </p>
          </div>

          {!setup.loading && !setup.isReady ? (
            <ClinicAdminSetupBanner steps={setup.steps} className="shrink-0 border-b border-[var(--glass-edge)] !rounded-none !shadow-none" />
          ) : null}

          {allMetricCards.length > 0 ? (
            <div className="border-b border-[var(--glass-edge)] px-4 py-4 sm:px-5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                Clinic pulse & diary
              </p>
              <div className={portalStatGrid}>
                {allMetricCards.map(({ label, value, hint, accent }, index) => (
                  <ReportMetricCard
                    key={label}
                    label={label}
                    value={value.toLocaleString()}
                    hint={hint}
                    accent={accent}
                    className={clsx(cardLift, metricSurfaces[index % metricSurfaces.length])}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {quickLinks.length > 0 ? (
            <div className="border-b border-[var(--glass-edge)] px-4 py-4 sm:px-5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-anixi-green">
                Quick actions
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {quickLinks.map(({ to, icon: Icon, title, description, cta }, index) => (
                  <Link
                    key={to}
                    to={to}
                    className={clsx(
                      cardLift,
                      actionSurfaces[index % actionSurfaces.length],
                      'group flex items-center gap-2.5 rounded-xl p-3',
                    )}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef4f1]">
                      <Icon className="h-4 w-4 text-anixi-green" strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#344256]">{title}</p>
                      <span className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-semibold text-anixi-green">
                        {cta}
                        <ArrowRightIcon className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {shortcuts.length > 0 ? (
            <div className="px-4 py-4 sm:px-5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#65758b]">
                Shortcuts
              </p>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {shortcuts.map(({ to, icon: Icon, label }, index) => (
                  <Link
                    key={to + label}
                    to={to}
                    className={clsx(
                      cardLift,
                      metricSurfaces[index % metricSurfaces.length],
                      'flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-[#344256]',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-anixi-green" strokeWidth={1.75} />
                    <span className="min-w-0 truncate">{label}</span>
                    <ArrowRightIcon className="ml-auto h-3.5 w-3.5 shrink-0 text-anixi-green/70" />
                  </Link>
                ))}
              </div>
            </div>
          ) : null}

          {pendingInvites > 0 && canSeeTeam ? (
            <div className="shrink-0 border-t border-amber-100/80 bg-gradient-to-r from-amber-50 via-[#fff8ee] to-white px-5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] sm:flex sm:items-center sm:justify-between sm:gap-4 sm:px-6">
              <p className="text-sm text-amber-950">
                <span className="font-semibold">
                  {pendingInvites} pending invite{pendingInvites === 1 ? '' : 's'}
                </span>
                <span className="text-amber-900/90">: staff who haven&apos;t accepted yet</span>
              </p>
              <Link
                to="/clinic/team"
                className="mt-2 inline-flex h-9 items-center rounded-xl bg-white px-4 text-sm font-semibold text-anixi-green ring-1 ring-amber-200/80 transition hover:bg-anixi-green/5 sm:mt-0"
              >
                View invites
              </Link>
            </div>
          ) : null}
        </section>
      )}
    </PageShell>
  );
};

export default ClinicAdminDashboard;
