import {
  CheckIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import type { AttentionItem, DoctorBriefingSnapshot } from '../../hooks/useDoctorBriefingData';
import type { DoctorAgentDraft } from '../../services/askAnixiService';
import { AyahAvatar } from './AyahAvatar';

type Props = {
  greeting: string;
  /** Name shown after the greeting (e.g. "Dr. Amina" or "Sarah"). */
  greetingName: string;
  firstName: string;
  snapshot: DoctorBriefingSnapshot;
  pendingDrafts: DoctorAgentDraft[];
  briefingLoading: boolean;
  onPrepareNext: () => void;
  onAttention: (item: AttentionItem) => void;
  onAskPanel: () => void;
  onResolveDraft: (draft: DoctorAgentDraft, decision: 'approved' | 'rejected') => void | Promise<void>;
};

function minutesUntil(date?: Date | string | null): string | null {
  if (!date) return null;
  const instant = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(instant.getTime())) return null;
  const diff = Math.round((instant.getTime() - Date.now()) / 60000);
  if (diff < -5) return null;
  if (diff <= 0) return 'Now';
  if (diff < 60) return `In ${diff} min`;
  const hours = Math.floor(diff / 60);
  return `In ${hours}h ${diff % 60}m`;
}

export function AyahCommandBoard({
  greeting,
  greetingName,
  firstName,
  snapshot,
  pendingDrafts,
  briefingLoading,
  onPrepareNext,
  onAttention,
  onAskPanel,
  onResolveDraft,
}: Props) {
  const next = snapshot.nextAppointment;
  const nextWhen = minutesUntil(next?.startAt ?? next?.scheduledAt ?? next?.date);
  const pendingActivation = snapshot.patients.filter((patient) => patient.status === 'pending').length;
  // Clinic setup drafts are saved on the setup form, not approved from here.
  const reviewableDrafts = pendingDrafts.filter((draft) => draft.type !== 'clinic_onboarding');
  const [resolvingIds, setResolvingIds] = useState<ReadonlySet<string>>(() => new Set());
  const resolve = (draft: DoctorAgentDraft, decision: 'approved' | 'rejected') => {
    // One click, one action: approving books, sends or adds for real.
    if (resolvingIds.has(draft.id)) return;
    setResolvingIds((prev) => new Set(prev).add(draft.id));
    void Promise.resolve(onResolveDraft(draft, decision)).finally(() =>
      setResolvingIds((prev) => {
        const next = new Set(prev);
        next.delete(draft.id);
        return next;
      }),
    );
  };
  const hasQueue = snapshot.attentionItems.length > 0 || reviewableDrafts.length > 0;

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
              Clinical copilot
            </p>
            <h1 className="truncate font-heading text-lg font-semibold tracking-tight text-[#1b2b2b]">
              {greeting}, {greetingName}
            </h1>
          </div>
        </div>
      </header>

      <div className="mx-5 mt-4 grid grid-cols-3 divide-x divide-[var(--glass-edge)] overflow-hidden rounded-xl border border-[var(--glass-border)] bg-white/85 shadow-sm backdrop-blur-sm">
        <Metric
          value={snapshot.todayAppointments.length}
          label="On today"
          loading={briefingLoading}
          to="/appointments"
        />
        <Metric
          value={snapshot.pendingAppointments}
          label="To confirm"
          loading={briefingLoading}
          to="/appointments"
          emphasize={snapshot.pendingAppointments > 0}
        />
        <Metric
          value={snapshot.pendingPatientRequests}
          label="To approve"
          loading={briefingLoading}
          to="/patients"
          emphasize={snapshot.pendingPatientRequests > 0}
        />
      </div>

      <div className="mx-5 mt-3 flex items-center justify-between gap-3 rounded-xl border border-[var(--glass-edge)] bg-white/70 px-3 py-2.5 shadow-sm">
        <button type="button" onClick={onAskPanel} className="min-w-0 text-left">
          <p className="text-sm font-semibold text-[#1b2b2b]">
            {briefingLoading ? '…' : snapshot.totalPatients} patients in your care
          </p>
          <p className="mt-0.5 text-xs text-[#65758b]">
            {pendingActivation > 0
              ? `${pendingActivation} pending activation`
              : 'Your full panel, not only today’s list'}
          </p>
        </button>
        <Link
          to="/patients"
          className="shrink-0 rounded-lg bg-[#eef4f1] px-2.5 py-1 text-xs font-semibold text-[#427160] ring-1 ring-[#427160]/15 transition hover:bg-[#e3ede8]"
        >
          Open list
        </Link>
      </div>

      <section className="mt-3 border-t border-[var(--glass-edge)] px-5 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#65758b]">
          Next
        </p>
        {next ? (
          <div className="mt-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-[#1b2b2b]">
                  {next.patientName || 'Patient'}
                </p>
                <p className="mt-0.5 text-sm text-[#65758b]">
                  {next.time || 'Scheduled'}
                  {next.consultType ? ` · ${next.consultType}` : ''}
                </p>
              </div>
              {nextWhen ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#eef4f1] px-2 py-0.5 text-[11px] font-semibold text-[#427160]">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {nextWhen}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onPrepareNext}
              className="mt-3 w-full rounded-xl bg-gradient-to-r from-[#427160] to-[#365c4e] px-3 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#427160]/25 transition hover:brightness-105"
            >
              Prepare this visit
            </button>
          </div>
        ) : (
          <p className="mt-2 text-sm text-[#65758b]">
            {briefingLoading ? 'Checking the diary…' : 'No one else is booked today.'}
          </p>
        )}
      </section>

      <section className="flex-1 border-t border-[var(--glass-edge)] px-5 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#65758b]">
          Needs you
        </p>
        <div className="mt-3 space-y-1">
          {!hasQueue ? (
            <p className="text-sm text-[#65758b]">Nothing waiting on you right now.</p>
          ) : null}

          {reviewableDrafts.slice(0, 3).map((draft) => (
            <div key={draft.id} className="rounded-xl bg-amber-50 px-3 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                {draft.type.replace(/_/g, ' ')}
              </p>
              <p className="mt-1 line-clamp-2 text-sm text-[#5b4a2a]">{draft.preview}</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={resolvingIds.has(draft.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#427160] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50"
                  onClick={() => resolve(draft, 'approved')}
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={resolvingIds.has(draft.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#65758b] ring-1 ring-[#e1e7ef] disabled:opacity-50"
                  onClick={() => resolve(draft, 'rejected')}
                >
                  <XCircleIcon className="h-3.5 w-3.5" />
                  Reject
                </button>
              </div>
            </div>
          ))}

          {snapshot.attentionItems.slice(0, 6).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onAttention(item)}
              className="flex w-full items-start gap-3 rounded-xl border border-transparent bg-white/50 px-3 py-2.5 text-left transition hover:border-[var(--glass-edge)] hover:bg-white hover:shadow-sm"
            >
              {item.tone !== 'routine' ? (
                <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#427160]" />
              )}
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#1b2b2b]">{item.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[#65758b]">
                  {item.detail}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <p className="mx-5 mb-4 mt-auto rounded-xl border border-[#427160]/10 bg-[#eef4f1]/80 px-3 py-2.5 text-center text-[11px] leading-relaxed text-[#5a6b64]">
        Ayah monitors and proposes. You make every clinical decision.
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
}: {
  value: number;
  label: string;
  loading: boolean;
  to: string;
  emphasize?: boolean;
}) {
  return (
    <Link
      to={to}
      className={clsx(
        'px-2 py-3 text-center transition hover:bg-[#f8faf9]',
        emphasize && 'bg-amber-50/90 hover:bg-amber-50',
      )}
    >
      <p
        className={clsx(
          'text-xl font-semibold tabular-nums',
          emphasize ? 'text-amber-900' : 'text-[#1b2b2b]',
        )}
      >
        {loading ? '…' : value}
      </p>
      <p className="mt-0.5 text-[11px] font-medium text-[#65758b]">{label}</p>
    </Link>
  );
}
