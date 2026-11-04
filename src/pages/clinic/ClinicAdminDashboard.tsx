import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDaysIcon,
  UserGroupIcon,
  UsersIcon,
  ArrowRightIcon,
  ClockIcon,
  UserPlusIcon,
} from '@heroicons/react/24/outline';
import { PageShell } from '../../components/page-layout';
import { ClinicAdminSetupBanner } from '../../components/clinic/ClinicAdminSetupBanner';
import { useAuth } from '../../hooks/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import { useClinicSetupStatus } from '../../hooks/useClinicSetupStatus';
import {
  getPracticeDashboardStats,
  type PracticeDashboardStats,
} from '../../services/practiceDashboardService';
import { PageLoadingState, StatCardsSkeleton, Skeleton } from '../../components/ui';
import { glassPanelInteractive, glassStat, portalStatGridLoose } from '../../lib/portalGlass';
import clsx from 'clsx';

type QuickLink = {
  to: string;
  icon: typeof UserGroupIcon;
  title: string;
  description: string;
  cta: string;
  permission: 'manageMembers' | 'managePatients' | 'manageAppointments';
};

export const ClinicAdminDashboard: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const { can, isOwner, isAdministrator, isPracticeManager } = usePermissions();
  const practice = practiceSession?.practice;
  const practiceId = practice?.id;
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

  const statCards = [
    canSeeTeam && {
      label: 'Team members',
      value: teamCount,
      hint: 'Active staff',
      icon: UserGroupIcon,
    },
    canSeeTeam && {
      label: 'Pending invites',
      value: pendingInvites,
      hint: 'Awaiting signup',
      icon: UserPlusIcon,
    },
    canSeePatients && {
      label: 'Patients',
      value: patientCount,
      hint: 'On clinic roster',
      icon: UsersIcon,
    },
    canSeeSchedule && {
      label: 'Today',
      value: stats?.appointmentsToday ?? 0,
      hint: 'Appointments',
      icon: ClockIcon,
    },
  ].filter(Boolean) as {
    label: string;
    value: number;
    hint: string;
    icon: typeof UserGroupIcon;
  }[];

  const quickLinks: QuickLink[] = [
    canSeeTeam && {
      to: '/clinic/team',
      icon: UserGroupIcon,
      title: 'Team & doctors',
      description: 'Invite clinicians and manage roles.',
      cta: 'Manage team',
      permission: 'manageMembers' as const,
    },
    canSeePatients && {
      to: '/clinic/patients',
      icon: UsersIcon,
      title: 'Patient roster',
      description: 'Import patients and send app invites.',
      cta: 'Manage patients',
      permission: 'managePatients' as const,
    },
    canSeeSchedule && {
      to: '/clinic/schedule',
      icon: CalendarDaysIcon,
      title: 'Schedule',
      description: 'Book and view appointments across doctors.',
      cta: 'Open schedule',
      permission: 'manageAppointments' as const,
    },
  ].filter(Boolean) as QuickLink[];

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <p className="text-sm text-[#65758b]">
        Welcome back, <span className="font-medium text-[#344256]">{firstName}</span>.
        {!loading && (
          <span className="hidden sm:inline">
            {' '}
            Here&apos;s what&apos;s happening at your clinic today.
          </span>
        )}
      </p>

      {!setup.loading && !setup.isReady && (
        <ClinicAdminSetupBanner steps={setup.steps} className="mt-6" />
      )}

      {loading ? (
        <PageLoadingState label="Loading clinic overview">
          <div className="mt-6">
            <StatCardsSkeleton count={4} columns={4} />
          </div>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className={clsx(glassStat)}
              >
                <Skeleton className="h-10 w-10 rounded-xl" />
                <Skeleton className="mt-4 h-5 w-36" />
                <Skeleton className="mt-2 h-4 w-full max-w-xs" />
                <Skeleton className="mt-4 h-4 w-28" />
              </div>
            ))}
          </div>
        </PageLoadingState>
      ) : (
        <>
      <div className={clsx('mt-6', portalStatGridLoose)}>
        {statCards.map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className={clsx(glassStat, 'flex min-w-0 items-start gap-4')}
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#eef4f1]">
              <Icon className="h-5 w-5 text-anixi-green" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#65758b]">{label}</p>
              <p className="mt-0.5 font-heading text-2xl font-bold tabular-nums text-[#344256]">
                {value}
              </p>
              <p className="mt-0.5 text-xs text-[#94a3b8]">{hint}</p>
            </div>
          </div>
        ))}
      </div>

      {quickLinks.length > 0 ? (
      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {quickLinks.map(({ to, icon: Icon, title, description, cta }) => (
          <Link
            key={to}
            to={to}
            className={clsx(glassPanelInteractive, 'group flex flex-col p-5')}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef4f1]">
              <Icon className="h-5 w-5 text-anixi-green" strokeWidth={1.75} />
            </div>
            <h2 className="mt-4 font-semibold text-[#344256]">{title}</h2>
            <p className="mt-1 flex-1 text-sm leading-relaxed text-[#65758b]">{description}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-anixi-green">
              {cta}
              <ArrowRightIcon className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
      ) : null}

      {pendingInvites > 0 && canSeeTeam && (
        <div className={clsx(glassStat, 'mt-6')}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#344256]">
                {pendingInvites} pending invite{pendingInvites === 1 ? '' : 's'}
              </p>
              <p className="mt-0.5 text-sm text-[#65758b]">
                Staff who haven&apos;t accepted their invitation yet.
              </p>
            </div>
            <Link
              to="/clinic/team"
              className="inline-flex h-10 items-center rounded-xl bg-[#eef4f1] px-4 text-sm font-semibold text-anixi-green transition hover:bg-anixi-green/10"
            >
              View invites
            </Link>
          </div>
        </div>
      )}

      {stats && (
        <div className={clsx(glassStat, 'mt-6 px-5 py-4')}>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#94a3b8]">
            This week
          </p>
          <div className="mt-2 flex flex-wrap gap-x-8 gap-y-2 text-sm text-[#65758b]">
            <span>
              <strong className="font-semibold text-[#344256]">{stats.appointmentsThisWeek}</strong>{' '}
              appointments
            </span>
            <span>
              <strong className="font-semibold text-[#344256]">{stats.pendingAppointments}</strong>{' '}
              pending
            </span>
            <span>
              <strong className="font-semibold text-[#344256]">{stats.completedThisMonth}</strong>{' '}
              completed this month
            </span>
          </div>
        </div>
      )}
        </>
      )}
    </PageShell>
  );
};

export default ClinicAdminDashboard;
