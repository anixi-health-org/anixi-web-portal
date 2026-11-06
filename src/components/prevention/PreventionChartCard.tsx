import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import {
  describeScreeningResults,
  findriscTone,
  followUpLabel,
  formatDate,
  healthFlagLabel,
  referralStatusLabel,
  referralStatusTone,
  referralUrgencyLabel,
} from '../../lib/prevention';
import { getPatientPreventionSummary, type PatientPreventionSummary } from '../../services/preventionService';
import { TonePill, secondaryButtonClass } from './PreventionModal';
import { ReferralFormModal } from './ReferralFormModal';

interface PreventionChartCardProps {
  patientId: string;
  patientName?: string | null;
  practiceId?: string | null;
  /** Clinical members may refer; the server enforces the same rule. */
  canRefer: boolean;
}

/** Chart card: the Warrior's latest health check, screening results and referrals. */
export const PreventionChartCard: React.FC<PreventionChartCardProps> = ({
  patientId,
  patientName,
  practiceId,
  canRefer,
}) => {
  const [summary, setSummary] = useState<PatientPreventionSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [referOpen, setReferOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await getPatientPreventionSummary(patientId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prevention details did not load.');
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    void load();
  }, [load]);

  const healthCheck = summary?.healthCheck ?? null;
  const screenings = summary?.screenings ?? [];
  const referrals = summary?.referrals ?? [];
  const empty = !loading && !error && !healthCheck && screenings.length === 0 && referrals.length === 0;

  return (
    <section
      aria-labelledby="prevention-card-title"
      className="overflow-hidden rounded-xl border border-[#e1e7ef] bg-white shadow-sm"
    >
      <div className="flex flex-col gap-3 border-b border-[#e1e7ef] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <h3 id="prevention-card-title" className="flex items-center gap-2 text-[15px] font-semibold text-[#0E2340]">
            <ShieldCheckIcon className="h-5 w-5 text-anixi-green" aria-hidden="true" />
            Prevention
          </h3>
          <p className="mt-1 text-[13px] text-[#65758b]">Health check, screening results and referrals.</p>
        </div>
        {canRefer && practiceId ? (
          <button type="button" onClick={() => setReferOpen(true)} className={secondaryButtonClass}>
            Refer
          </button>
        ) : null}
      </div>

      <div className="space-y-5 p-4 sm:p-6">
        {notice ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800" role="status">
            {notice}
          </p>
        ) : null}

        {loading ? (
          <p className="text-sm text-[#65758b]" role="status">
            Loading prevention details…
          </p>
        ) : error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {error}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">
              Try again
            </button>
          </p>
        ) : empty ? (
          <p className="text-sm text-[#65758b]">No health check, screening results or referrals yet.</p>
        ) : (
          <>
            <div>
              <h4 className="text-sm font-semibold text-[#344256]">Latest health check</h4>
              {healthCheck ? (
                <div className="mt-2 rounded-lg border border-[#e1e7ef] bg-[#f8fafc] p-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-[#344256]">
                    <span>Diabetes risk (FINDRISC)</span>
                    <TonePill tone={findriscTone(healthCheck.findrisc.band)}>
                      {healthCheck.findrisc.bandLabel} · score {healthCheck.findrisc.score}
                    </TonePill>
                    {healthCheck.bmi != null ? <span>BMI {healthCheck.bmi}</span> : null}
                  </div>
                  <p className="mt-1 text-xs text-[#65758b]">
                    10-year risk {healthCheck.findrisc.tenYearRisk}. Completed {formatDate(healthCheck.completedAt)} by
                    the Warrior.
                  </p>
                  {healthCheck.flags.length > 0 ? (
                    <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Health check flags">
                      {healthCheck.flags.map((flag) => (
                        <li key={flag}>
                          <TonePill tone="neutral">{healthFlagLabel(flag)}</TonePill>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1 text-sm text-[#65758b]">Not done yet.</p>
              )}
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#344256]">Screening results</h4>
              {screenings.length === 0 ? (
                <p className="mt-1 text-sm text-[#65758b]">None recorded.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {screenings.map((row) => (
                    <li key={row.id} className="rounded-lg border border-[#e1e7ef] p-3">
                      <p className="text-sm font-medium text-[#0E2340]">
                        {row.event.name}{' '}
                        <span className="font-normal text-[#65758b]">· {formatDate(row.event.startsAt)}</span>
                      </p>
                      <ul className="mt-1 text-sm text-[#344256]">
                        {describeScreeningResults(row.results).map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {row.followUp.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {row.followUp.map((flag) => (
                            <TonePill key={flag} tone="warn">
                              {followUpLabel(flag)}
                            </TonePill>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#344256]">Referrals</h4>
                {referrals.length > 0 ? (
                  <Link to="/invoices?tab=referrals" className="text-xs font-semibold text-anixi-green hover:underline">
                    All practice referrals
                  </Link>
                ) : null}
              </div>
              {referrals.length === 0 ? (
                <p className="mt-1 text-sm text-[#65758b]">None.</p>
              ) : (
                <ul className="mt-2 divide-y divide-[#e1e7ef] rounded-lg border border-[#e1e7ef]">
                  {referrals.map((referral) => (
                    <li key={referral.id} className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#0E2340]">
                          {referral.destinationLabel}
                          {referral.toName ? `: ${referral.toName}` : ''}
                        </p>
                        <p className="truncate text-xs text-[#65758b]" title={referral.reason}>
                          {referral.reason}
                        </p>
                        <p className="text-xs text-[#65758b]">
                          {referralUrgencyLabel(referral.urgency)}
                          {referral.dueOn ? ` · due ${formatDate(referral.dueOn)}` : ''}
                          {referral.practiceName ? ` · ${referral.practiceName}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <TonePill tone={referralStatusTone(referral.status, false)}>
                          {referralStatusLabel(referral.status)}
                        </TonePill>
                        {referral.overdue ? <TonePill tone="bad">Overdue</TonePill> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>

      {referOpen && practiceId ? (
        <ReferralFormModal
          practiceId={practiceId}
          patientId={patientId}
          patientName={patientName}
          onClose={() => setReferOpen(false)}
          onCreated={() => {
            setReferOpen(false);
            setNotice('Referral created.');
            void load();
          }}
        />
      ) : null}
    </section>
  );
};
