import { ClockIcon, UserGroupIcon, UserPlusIcon, UsersIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AyahAvatar } from '../ayah/AyahAvatar';
import {
  getPracticeDashboardStats,
  type PracticeDashboardStats,
} from '../../services/practiceDashboardService';

type Props = {
  greeting: string;
  greetingName: string;
  practiceId?: string;
  onAskSetup: () => void;
  onAskRoster: () => void;
};

export function ClinicAyahCommandBoard({
  greeting,
  greetingName,
  practiceId,
  onAskSetup,
  onAskRoster,
}: Props) {
  const [stats, setStats] = useState<PracticeDashboardStats | null>(null);
  const [loading, setLoading] = useState(Boolean(practiceId));

  useEffect(() => {
    if (!practiceId) {
      setStats(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const next = await getPracticeDashboardStats(practiceId);
        if (!cancelled) setStats(next);
      } catch {
        if (!cancelled) setStats(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [practiceId]);

  const pendingInvites = stats?.pendingInvites ?? 0;
  const pendingAppts = stats?.pendingAppointments ?? 0;
  const todayAppts = stats?.appointmentsToday ?? 0;

  return (
    <aside className="relative flex max-h-[42vh] w-full shrink-0 flex-col border-b border-[var(--glass-edge)] bg-gradient-to-b from-[#eef4f1]/90 via-[#f6f9f7]/85 to-white/70 lg:h-full lg:max-h-none lg:min-h-0 lg:w-[340px] lg:border-b-0 lg:border-r lg:border-[var(--glass-edge)] xl:w-[360px]">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 top-8 h-40 w-40 rounded-full bg-[#e7ce8f]/20 blur-3xl"
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="relative border-b border-[var(--glass-edge)]/80 bg-white/35 px-5 pb-4 pt-5 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl bg-white/90 p-1 shadow-sm ring-1 ring-[var(--glass-edge)]">
              <AyahAvatar size="md" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-anixi-green">
                Operations copilot
              </p>
              <h1 className="truncate font-heading text-lg font-semibold tracking-tight text-[#1b2b2b]">
                {greeting}, {greetingName}
              </h1>
            </div>
          </div>
        </header>

        <div className="mx-5 mt-4 grid grid-cols-3 divide-x divide-[var(--glass-edge)] overflow-hidden rounded-xl border border-[var(--glass-border)] bg-white/85 shadow-sm backdrop-blur-sm">
          <Metric
            value={todayAppts}
            label="Today"
            loading={loading}
            to="/clinic/schedule"
            icon={ClockIcon}
          />
          <Metric
            value={pendingAppts}
            label="To confirm"
            loading={loading}
            to="/clinic/schedule"
            emphasize={pendingAppts > 0}
          />
          <Metric
            value={pendingInvites}
            label="Invites"
            loading={loading}
            to="/clinic/team"
            emphasize={pendingInvites > 0}
            icon={UserPlusIcon}
          />
        </div>

        <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--glass-edge)] bg-white/70 px-3 py-2.5 shadow-sm">
          <button type="button" onClick={onAskRoster} className="min-w-0 text-left">
            <p className="text-sm font-semibold text-[#1b2b2b]">
              {loading
                ? '…'
                : `${(stats?.rosterPatients ?? 0).toLocaleString()} patients on roster`}
            </p>
            <p className="mt-0.5 text-xs text-[#65758b]">Import charts or bulk CSV from chat</p>
          </button>
          <Link
            to="/clinic/patients"
            className="shrink-0 rounded-lg bg-[#eef4f1] px-2.5 py-1 text-xs font-semibold text-[#427160] ring-1 ring-[#427160]/15 transition hover:bg-[#e3ede8]"
          >
            Open list
          </Link>
        </div>

        <section className="mt-3 flex-1 border-t border-[var(--glass-edge)] px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#65758b]">
            Quick actions
          </p>
          <div className="mt-3 space-y-1">
            <QuickAction
              title="Clinic setup gaps"
              detail="Team, hours, rooms, and listing"
              onClick={onAskSetup}
            />
            <QuickAction
              title="Team & roles"
              detail="Who is active and pending invite"
              to="/clinic/team"
              icon={UserGroupIcon}
            />
            <QuickAction
              title="Front desk queue"
              detail="Check-ins and waiting room"
              to="/clinic/queue"
              icon={UsersIcon}
            />
          </div>
        </section>

        <p className="mx-5 mb-4 mt-auto rounded-xl border border-[#427160]/10 bg-[#eef4f1]/80 px-3 py-2.5 text-center text-[11px] leading-relaxed text-[#5a6b64]">
          Ayah proposes admin actions. You confirm chart imports and any clinical writes.
        </p>
      </div>
    </aside>
  );
}

function Metric({
  value,
  label,
  loading,
  to,
  emphasize,
  icon: Icon,
}: {
  value: number;
  label: string;
  loading: boolean;
  to: string;
  emphasize?: boolean;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}) {
  return (
    <Link
      to={to}
      className={clsx(
        'px-2 py-3 text-center transition hover:bg-[#f8faf9]',
        emphasize && 'bg-amber-50/90 hover:bg-amber-50',
      )}
    >
      {Icon ? <Icon className="mx-auto mb-0.5 h-3.5 w-3.5 text-[#65758b]" /> : null}
      <p
        className={clsx(
          'text-xl font-semibold tabular-nums',
          emphasize ? 'text-amber-900' : 'text-[#1b2b2b]',
        )}
      >
        {loading ? '…' : value.toLocaleString()}
      </p>
      <p className="mt-0.5 text-[11px] font-medium text-[#65758b]">{label}</p>
    </Link>
  );
}

function QuickAction({
  title,
  detail,
  onClick,
  to,
  icon: Icon,
}: {
  title: string;
  detail: string;
  onClick?: () => void;
  to?: string;
  icon?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
}) {
  const className =
    'flex w-full items-start gap-3 rounded-xl border border-transparent bg-white/50 px-3 py-2.5 text-left transition hover:border-[var(--glass-edge)] hover:bg-white hover:shadow-sm';
  const body = (
    <>
      {Icon ? (
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#427160]" />
      ) : (
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#427160]" />
      )}
      <span className="min-w-0">
        <span className="block text-sm font-semibold text-[#1b2b2b]">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-[#65758b]">{detail}</span>
      </span>
    </>
  );
  if (to) {
    return (
      <Link to={to} className={className}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
}