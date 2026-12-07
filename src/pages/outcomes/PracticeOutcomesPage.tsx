import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { PageHeader, PageShell } from '../../components/page-layout';
import { useAuth } from '../../hooks/AuthContext';
import {
  djangoGetPracticeOutcomes,
  type PracticeOutcomeMonth,
  type PracticeOutcomeRecord,
} from '../../services/djangoApiService';
import { outcomesCacheKey, readOutcomesCache, writeOutcomesCache } from '../../lib/clinicPageCache';

const BAR_HEIGHT = 160;

function percent(rate: number | null): string {
  return rate == null ? 'No data' : `${Math.round(rate * 1000) / 10}%`;
}

function monthLabel(key: string, short = true): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-ZA', {
    month: short ? 'short' : 'long',
    year: short ? '2-digit' : 'numeric',
  });
}

function readingDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', timeZone: 'Africa/Johannesburg' });
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 flex-[1_1_10rem] rounded-xl bg-white/70 px-4 py-3.5 ring-1 ring-[var(--glass-edge)]">
      <p className="text-2xl font-bold tabular-nums leading-none text-[#1c2731]">{value}</p>
      <p className="mt-1.5 text-xs font-medium text-[#475569]">{label}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-[#65758b]">{hint}</p> : null}
    </div>
  );
}

/** One bar per month for the share at target. Months with no readings show an empty slot, not 0%. */
function ControlTrend({ months }: { months: PracticeOutcomeMonth[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover != null ? months[hover] : null;
  return (
    <div>
      <div className="relative" onMouseLeave={() => setHover(null)}>
        <div
          className="flex items-end gap-[2px] border-b border-[#cbd5e1]"
          style={{ height: BAR_HEIGHT }}
          role="img"
          aria-label="Share of Patients with a recent reading who are at target, by month"
        >
          {months.map((row, index) => {
            const height = row.controlRate == null ? 0 : Math.max(2, Math.round(row.controlRate * BAR_HEIGHT));
            return (
              <button
                key={row.month}
                type="button"
                onMouseEnter={() => setHover(index)}
                onFocus={() => setHover(index)}
                onBlur={() => setHover(null)}
                aria-label={`${monthLabel(row.month, false)}: ${percent(row.controlRate)} at target`}
                className="group flex h-full min-w-0 flex-1 items-end justify-center px-[2px] focus:outline-none"
              >
                <span
                  className={clsx(
                    'block w-full max-w-[44px] rounded-t-[4px] transition-colors',
                    row.current ? 'bg-[#427160]/55' : 'bg-[#427160]',
                    hover === index && 'bg-[#2f5a4b]',
                  )}
                  style={{ height }}
                />
              </button>
            );
          })}
        </div>
        {shown ? (
          <div
            className="pointer-events-none absolute -top-2 z-10 w-56 -translate-y-full rounded-lg bg-white px-3 py-2 text-xs text-[#1c2731] shadow-lg ring-1 ring-[#e2e8f0]"
            style={{ left: `clamp(0px, calc(${((hover ?? 0) + 0.5) / months.length} * 100% - 7rem), calc(100% - 14rem))` }}
          >
            <p className="font-semibold">
              {monthLabel(shown.month, false)}
              {shown.current ? ' (so far)' : ''}
            </p>
            <p className="mt-1 tabular-nums">At target: {percent(shown.controlRate)}</p>
            <p className="tabular-nums text-[#475569]">
              {shown.controlled.toLocaleString()} of {shown.withReadings.toLocaleString()} with a recent reading
            </p>
            <p className="tabular-nums text-[#475569]">Moved to target: {shown.newlyControlled.toLocaleString()}</p>
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 flex gap-[2px]">
        {months.map((row) => (
          <span key={row.month} className="min-w-0 flex-1 truncate text-center text-[10px] text-[#65758b]">
            {monthLabel(row.month)}
          </span>
        ))}
      </div>
    </div>
  );
}

const OUTCOMES_MONTHS = 12;

export default function PracticeOutcomesPage() {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id ?? '';
  const cacheKey = outcomesCacheKey(practiceId, OUTCOMES_MONTHS);
  const cached = practiceId ? readOutcomesCache<PracticeOutcomeRecord>(cacheKey) : null;
  const [record, setRecord] = useState<PracticeOutcomeRecord | null>(cached);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    if (!practiceId) return;
    let live = true;
    const hadCache = readOutcomesCache<PracticeOutcomeRecord>(cacheKey) != null;
    if (hadCache) setLoading(false);
    djangoGetPracticeOutcomes(OUTCOMES_MONTHS, practiceId)
      .then((data) => {
        if (!live) return;
        setRecord(data);
        writeOutcomesCache(cacheKey, data);
      })
      .catch((err) => {
        if (live && !hadCache) setError(err instanceof Error ? err.message : 'Could not load outcomes.');
      })
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [cacheKey, practiceId]);

  const latest = record?.months[record.months.length - 1];
  const thisMonthAyah = record?.ayah[record.ayah.length - 1];

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Outcomes"
        description={
          record
            ? `Blood pressure control at ${record.practice.name}, month by month, from recorded readings.`
            : 'Blood pressure control for your practice, month by month, from recorded readings.'
        }
      />

      {loading ? (
        <div className="clinic-panel h-64 animate-pulse" aria-busy="true" />
      ) : error || !record || !latest ? (
        <div className="clinic-panel px-5 py-8 text-sm text-[#475569]">{error || 'No outcome record yet.'}</div>
      ) : (
        <div className="space-y-6">
          <section className="clinic-panel space-y-5 px-5 py-5 sm:px-6">
            <div className="flex flex-wrap gap-3">
              <Stat
                label="At target this month"
                value={percent(latest.controlRate)}
                hint={`Below ${record.threshold.systolic}/${record.threshold.diastolic}`}
              />
              <Stat
                label="With a recent reading"
                value={latest.withReadings.toLocaleString()}
                hint={`of ${latest.patients.toLocaleString()} in the hypertension group`}
              />
              <Stat label="Above target now" value={latest.aboveTarget.toLocaleString()} />
              <Stat label="Moved to target this month" value={latest.newlyControlled.toLocaleString()} />
            </div>
            <div>
              <h2 className="mb-3 text-sm font-semibold text-[#1c2731]">Share at target, by month</h2>
              <ControlTrend months={record.months} />
              <p className="mt-3 text-[11px] leading-relaxed text-[#65758b]">{record.definition}</p>
            </div>
          </section>

          <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <section className="clinic-panel overflow-hidden">
              <div className="border-b border-[var(--glass-edge)] bg-white/35 px-5 py-4 sm:px-6">
                <h2 className="text-sm font-semibold text-[#1c2731]">Above target now</h2>
                <p className="mt-0.5 text-xs text-[#65758b]">Highest first, and what Ayah is doing about each.</p>
              </div>
              {record.aboveTarget == null ? (
                <p className="px-5 py-6 text-sm text-[#475569] sm:px-6">
                  Names are shown to clinicians who can read patient charts.
                </p>
              ) : record.aboveTarget.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[#475569] sm:px-6">
                  Nobody with a recent reading is above target.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white/40 text-left text-xs text-[#65758b]">
                      <tr>
                        <th scope="col" className="px-5 py-2 font-semibold sm:px-6">Patient</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Latest</th>
                        <th scope="col" className="px-3 py-2 font-semibold">Ayah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {record.aboveTarget.map((row) => (
                        <tr key={row.patientId} className="border-t border-[var(--glass-edge)]">
                          <td className="px-5 py-2.5 sm:px-6">
                            <Link to={`/patient-profile/${row.patientId}`} className="font-medium text-[#1c2731] hover:underline">
                              {row.displayName || 'Patient'}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-[#1c2731]">
                            {row.systolic}/{row.diastolic}
                            <span className="ml-1.5 text-xs text-[#65758b]">{readingDate(row.recordedAt)}</span>
                          </td>
                          <td className="px-3 py-2.5 text-[#475569]">{row.ayah}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="clinic-panel space-y-4 px-5 py-5 sm:px-6">
              <div>
                <h2 className="text-sm font-semibold text-[#1c2731]">What Ayah did this month</h2>
                {thisMonthAyah ? (
                  <dl className="mt-3 space-y-2 text-sm">
                    {[
                      ['Patients who messaged on WhatsApp', thisMonthAyah.warriorsOnWhatsApp],
                      ['Readings sent on WhatsApp', thisMonthAyah.readingsOnWhatsApp],
                      ['Reviews drafted for doctors', thisMonthAyah.reviewsDrafted],
                      ['Reviews approved', thisMonthAyah.reviewsApproved],
                      ['Reviews declined', thisMonthAyah.reviewsRejected],
                    ].map(([label, value]) => (
                      <div key={label as string} className="flex items-baseline justify-between gap-3">
                        <dt className="text-[#475569]">{label}</dt>
                        <dd className="font-semibold tabular-nums text-[#1c2731]">{Number(value).toLocaleString()}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
              <div className="border-t border-[var(--glass-edge)] pt-4">
                <h2 className="text-sm font-semibold text-[#1c2731]">Ayah's drafts, last 90 days</h2>
                {record.drafts.decided === 0 ? (
                  <p className="mt-2 text-sm text-[#475569]">No drafts decided yet.</p>
                ) : (
                  <dl className="mt-3 space-y-2 text-sm">
                    {[
                      ['Approved as drafted', record.drafts.approvedUnchanged],
                      ['Approved after an edit', record.drafts.approvedEdited],
                      ['Discarded', record.drafts.rejected],
                      ['Waiting', record.drafts.pending],
                    ].map(([label, value]) => (
                      <div key={label as string} className="flex items-baseline justify-between gap-3">
                        <dt className="text-[#475569]">{label}</dt>
                        <dd className="font-semibold tabular-nums text-[#1c2731]">{Number(value).toLocaleString()}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </section>
          </div>

          <section className="clinic-panel overflow-hidden">
            <div className="border-b border-[var(--glass-edge)] bg-white/35 px-5 py-4 sm:px-6">
              <h2 className="text-sm font-semibold text-[#1c2731]">Month by month</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-white/40 text-left text-xs text-[#65758b]">
                  <tr>
                    {['Month', 'In group', 'With reading', 'At target', 'Above target', 'Moved to target', 'Share at target'].map(
                      (column) => (
                        <th key={column} scope="col" className="whitespace-nowrap px-4 py-2 font-semibold first:pl-5 sm:first:pl-6">
                          {column}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {[...record.months].reverse().map((row) => (
                    <tr key={row.month} className="border-t border-[var(--glass-edge)] text-[#1c2731]">
                      <td className="whitespace-nowrap px-4 py-2 pl-5 sm:pl-6">
                        {monthLabel(row.month, false)}
                        {row.current ? <span className="ml-1 text-xs text-[#65758b]">(so far)</span> : null}
                      </td>
                      <td className="px-4 py-2">{row.patients.toLocaleString()}</td>
                      <td className="px-4 py-2">{row.withReadings.toLocaleString()}</td>
                      <td className="px-4 py-2">{row.controlled.toLocaleString()}</td>
                      <td className="px-4 py-2">{row.aboveTarget.toLocaleString()}</td>
                      <td className="px-4 py-2">{row.newlyControlled.toLocaleString()}</td>
                      <td className="px-4 py-2 font-semibold">{percent(row.controlRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </PageShell>
  );
}
