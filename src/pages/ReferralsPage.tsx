import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useAuth } from '../hooks/useAuth';
import { Toast } from '../components/ui/Toast';
import { ListRowsSkeleton } from '../components/ui';
import {
  FieldError,
  PreventionModal,
  TonePill,
  fieldClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../components/prevention/PreventionModal';
import {
  canActClinically,
  formatDate,
  referralNextActions,
  referralStatusLabel,
  referralStatusTone,
  referralUrgencyLabel,
  replaceReferral,
} from '../lib/prevention';
import {
  listPracticeReferrals,
  updateReferral,
  type PreventionReferral,
  type ReferralListFilter,
} from '../services/preventionService';

type Filter = Extract<ReferralListFilter, 'open' | 'completed' | 'cancelled'>;

const FILTERS: ReadonlyArray<{ value: Filter; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const SOURCE_LABELS: Record<string, string> = {
  consult: 'Consultation',
  screening: 'Screening day',
  assessment: 'Health check',
  other: 'Other',
};

/** Tracked referrals for the practice, with overdue highlighting and status changes for clinicians. */
export const ReferralsTab: React.FC = () => {
  const { user, practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const canAct = canActClinically(practiceSession, user?.role);

  const [filter, setFilter] = useState<Filter>('open');
  const [rows, setRows] = useState<PreventionReferral[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<PreventionReferral | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const load = useCallback(async () => {
    if (!practiceId) return;
    setLoading(true);
    setLoadError(null);
    try {
      setRows(await listPracticeReferrals(practiceId, { status: filter }));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Referrals did not load.');
    } finally {
      setLoading(false);
    }
  }, [practiceId, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const overdueCount = useMemo(() => rows.filter((row) => row.overdue).length, [rows]);

  const applyUpdate = (updated: PreventionReferral) => {
    const stillMatches =
      filter === 'open' ? updated.status === 'sent' || updated.status === 'booked' : updated.status === filter;
    setRows((current) =>
      stillMatches ? replaceReferral(current, updated) : current.filter((row) => row.id !== updated.id),
    );
  };

  const changeStatus = async (referral: PreventionReferral, status: 'booked' | 'completed') => {
    if (!practiceId) return;
    setBusyId(referral.id);
    try {
      const updated = await updateReferral(practiceId, referral.id, { status });
      applyUpdate(updated);
      setToast({ type: 'success', message: `Marked ${referralStatusLabel(status).toLowerCase()}.` });
    } catch (err) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : 'The referral was not updated.' });
    } finally {
      setBusyId(null);
    }
  };

  if (!practiceId) {
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        Referrals belong to a practice. Your practice did not load. Refresh the page or ask your clinic admin to
        check your membership.
      </p>
    );
  }

  return (
    <>
      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2.5">
          <p className="text-xs font-semibold text-[#1a4d4d]">1. You refer</p>
        </div>
        <div className="rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2.5">
          <p className="text-xs font-semibold text-[#1a4d4d]">2. The patient is told</p>
        </div>
        <div className="rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-3 py-2.5">
          <p className="text-xs font-semibold text-[#1a4d4d]">3. You track it here</p>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Filter referrals" className="inline-flex rounded-xl border border-[#e1e7ef] bg-white p-1">
          {FILTERS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-sm font-semibold transition',
                filter === option.value ? 'bg-anixi-green text-white' : 'text-[#65758b] hover:text-[#0E2340]',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        {filter === 'open' && !loading && overdueCount > 0 ? (
          <p className="text-sm font-semibold text-red-700" role="status">
            {overdueCount} overdue
          </p>
        ) : null}
      </div>

      {!canAct ? (
        <p className="mb-4 rounded-xl border border-[#e1e7ef] bg-[#f8fafc] px-4 py-3 text-sm text-[#65758b]">
          Only clinicians can create referrals or change their status. You can view them here.
        </p>
      ) : null}

      {loadError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : loading ? (
        <ListRowsSkeleton />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#c5ced9] bg-white px-6 py-8 text-center">
          <p className="text-sm font-semibold text-[#344256]">
            {filter === 'open' ? 'No open referrals' : `No ${filter} referrals`}
          </p>
          {filter === 'open' ? (
            <Link
              to="/patients"
              className="mt-4 inline-flex rounded-full bg-[#425950] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Open a patient
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((referral) => {
            const actions = canAct ? referralNextActions(referral.status) : [];
            const busy = busyId === referral.id;
            return (
              <li
                key={referral.id}
                className={clsx(
                  'rounded-xl border bg-white px-4 py-4 shadow-sm sm:px-5',
                  referral.overdue ? 'border-red-300 ring-1 ring-red-200' : 'border-[#e1e7ef]',
                )}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/patient-profile/${referral.patientId}`}
                        className="text-[15px] font-semibold text-[#0E2340] hover:text-anixi-green hover:underline"
                      >
                        {referral.patientName || 'Patient'}
                      </Link>
                      <TonePill tone={referralStatusTone(referral.status, false)}>
                        {referralStatusLabel(referral.status)}
                      </TonePill>
                      {referral.overdue ? <TonePill tone="bad">Overdue</TonePill> : null}
                      {referral.urgency !== 'routine' ? (
                        <TonePill tone={referral.urgency === 'urgent' ? 'bad' : 'warn'}>
                          {referralUrgencyLabel(referral.urgency)}
                        </TonePill>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#344256]">
                      {referral.destinationLabel}
                      {referral.toName ? `: ${referral.toName}` : ''}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-sm text-[#65758b]">{referral.reason}</p>
                    <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#65758b]">
                      {referral.dueOn ? (
                        <div className={referral.overdue ? 'font-semibold text-red-700' : undefined}>
                          <dt className="inline">Due </dt>
                          <dd className="inline">{formatDate(referral.dueOn)}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt className="inline">Referred </dt>
                        <dd className="inline">
                          {formatDate(referral.createdAt)}
                          {referral.referredBy ? ` by ${referral.referredBy}` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline">From </dt>
                        <dd className="inline">{SOURCE_LABELS[referral.source] ?? referral.source}</dd>
                      </div>
                      {referral.bookedAt ? (
                        <div>
                          <dt className="inline">Booked </dt>
                          <dd className="inline">{formatDate(referral.bookedAt)}</dd>
                        </div>
                      ) : null}
                      {referral.completedAt ? (
                        <div>
                          <dt className="inline">Completed </dt>
                          <dd className="inline">{formatDate(referral.completedAt)}</dd>
                        </div>
                      ) : null}
                      {referral.cancelledReason ? (
                        <div>
                          <dt className="inline">Cancelled because </dt>
                          <dd className="inline">{referral.cancelledReason}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </div>
                  {actions.length > 0 ? (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {actions.includes('booked') ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void changeStatus(referral, 'booked')}
                          className={secondaryButtonClass}
                        >
                          Mark booked
                        </button>
                      ) : null}
                      {actions.includes('completed') ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void changeStatus(referral, 'completed')}
                          className={secondaryButtonClass}
                        >
                          Mark completed
                        </button>
                      ) : null}
                      {actions.includes('cancelled') ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setCancelling(referral)}
                          className="inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                        >
                          Cancel referral
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {cancelling ? (
        <CancelReferralModal
          practiceId={practiceId}
          referral={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={(updated) => {
            applyUpdate(updated);
            setCancelling(null);
            setToast({ type: 'success', message: 'Referral cancelled.' });
          }}
        />
      ) : null}

      {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
    </>
  );
};

const CancelReferralModal: React.FC<{
  practiceId: string;
  referral: PreventionReferral;
  onClose: () => void;
  onCancelled: (referral: PreventionReferral) => void;
}> = ({ practiceId, referral, onClose, onCancelled }) => {
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reason.trim()) {
      setFieldError('Say why the referral is cancelled');
      return;
    }
    setSaving(true);
    setServerError(null);
    try {
      onCancelled(await updateReferral(practiceId, referral.id, { status: 'cancelled', reason: reason.trim() }));
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'The referral was not cancelled.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PreventionModal
      title="Cancel referral"
      description={`${referral.destinationLabel} for ${referral.patientName || 'this Patient'}.`}
      onClose={onClose}
      busy={saving}
      maxWidth="max-w-md"
      footer={
        <>
          {serverError ? (
            <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {serverError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9]"
            >
              Keep referral
            </button>
            <button type="submit" form="cancel-referral-form" disabled={saving} className={primaryButtonClass}>
              {saving ? 'Cancelling…' : 'Cancel referral'}
            </button>
          </div>
        </>
      }
    >
      <form id="cancel-referral-form" onSubmit={(event) => void submit(event)} noValidate>
        <label htmlFor="cancel-referral-reason" className="mb-1.5 block text-sm font-semibold text-[#344256]">
          Reason
        </label>
        <input
          id="cancel-referral-reason"
          value={reason}
          maxLength={255}
          onChange={(event) => {
            setReason(event.target.value);
            setFieldError(undefined);
          }}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? 'cancel-referral-reason-error' : undefined}
          required
          placeholder="e.g. Seen elsewhere, no longer needed"
          className={fieldClass}
        />
        <FieldError id="cancel-referral-reason-error" message={fieldError} />
      </form>
    </PreventionModal>
  );
};

export default ReferralsTab;
