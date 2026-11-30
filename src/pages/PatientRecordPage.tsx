import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageHeader, PageShell } from '../components/page-layout';
import { djangoRequest } from '../services/djangoApiService';

type Trust = 'verified' | 'recorded' | 'reported' | 'imported' | 'suggested';

interface Fact {
  id: string;
  type: string;
  text: string;
  trust: Trust;
  recordedAt?: string;
  icd10?: string;
  category?: string;
  status?: string;
  reaction?: string;
  severity?: string;
  admitted?: string;
  discharged?: string;
  studyDate?: string;
  conclusion?: string;
  givenOn?: string;
  orderedAt?: string;
  dueBy?: string;
  performedOn?: string;
  relation?: string;
}

interface Lab {
  id: string;
  test: string;
  value: number | string;
  unit?: string;
  flag?: string;
  at?: string;
  previous?: number | null;
  change?: number | null;
  stale?: boolean;
  trust: Trust;
}

interface Flagged {
  id: string;
  kind: string;
  text: string;
}

interface RecordSummary {
  facts: Record<string, Fact[]>;
  labs: Lab[];
  conflicts: Flagged[];
  careGaps: Flagged[];
  trends: Flagged[];
  missing: string[];
  canVerify: boolean;
}

const TRUST_STYLE: Record<Trust, { label: string; className: string }> = {
  verified: { label: 'Verified', className: 'bg-teal-50 text-teal-800 ring-teal-200' },
  recorded: { label: 'Clinic record', className: 'bg-slate-50 text-slate-700 ring-slate-200' },
  reported: { label: 'Patient-reported', className: 'bg-amber-50 text-amber-800 ring-amber-200' },
  imported: { label: 'Older record, unconfirmed', className: 'bg-slate-50 text-slate-600 ring-slate-200' },
  suggested: { label: 'Ayah suggestion', className: 'bg-violet-50 text-violet-800 ring-violet-200' },
};

// The record types a clinician can verify or refute, keyed by the fact type in the summary.
const KIND_FOR_TYPE: Record<string, string> = {
  condition: 'conditions',
  allergy: 'allergies',
  procedure: 'procedures',
  family_history: 'family-history',
  hospitalisation: 'hospitalisations',
  imaging: 'imaging',
  immunisation: 'immunizations',
  order: 'orders',
};

const SECTIONS: { key: string; title: string }[] = [
  { key: 'allergies', title: 'Allergies' },
  { key: 'conditions', title: 'Conditions' },
  { key: 'orders', title: 'Tests ordered' },
  { key: 'hospitalisations', title: 'Hospital stays' },
  { key: 'procedures', title: 'Procedures and operations' },
  { key: 'imaging', title: 'Imaging' },
  { key: 'immunisations', title: 'Vaccines' },
  { key: 'familyHistory', title: 'Family history' },
];

const ICD10 = /^[A-TV-Z][0-9][0-9AB](\.[0-9A-TV-Z]{1,4})?$/i;

function TrustBadge({ trust }: { trust: Trust }) {
  const style = TRUST_STYLE[trust] ?? TRUST_STYLE.recorded;
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${style.className}`}>
      {style.label}
    </span>
  );
}

function detailFor(fact: Fact): string {
  const parts = [
    fact.icd10,
    fact.reaction,
    fact.severity && fact.severity !== 'unknown' ? fact.severity : '',
    fact.status && fact.status !== 'active' ? fact.status : '',
    fact.admitted ? `admitted ${fact.admitted}` : '',
    fact.discharged ? `discharged ${fact.discharged}` : '',
    fact.studyDate,
    fact.conclusion,
    fact.givenOn,
    fact.performedOn,
    fact.relation,
    fact.orderedAt ? `ordered ${fact.orderedAt.slice(0, 10)}` : '',
    fact.dueBy ? `due ${fact.dueBy}` : '',
  ];
  return parts.filter(Boolean).join(' · ');
}

export default function PatientRecordPage() {
  const { patientId } = useParams<{ patientId: string }>();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<RecordSummary | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [newCondition, setNewCondition] = useState({ display: '', icd10Code: '', kind: 'chronic' });
  const [newAllergy, setNewAllergy] = useState({ substance: '', reaction: '' });

  const base = patientId ? `/api/v1/clinical/${patientId}/record` : '';

  const load = useCallback(async () => {
    if (!base) return;
    try {
      setSummary(await djangoRequest<RecordSummary>(`${base}/summary/`));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the record.');
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(key: string, work: () => Promise<unknown>, done: string) {
    setBusy(key);
    setError('');
    try {
      await work();
      setMessage(done);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That did not save.');
    } finally {
      setBusy(null);
    }
  }

  function decide(fact: Fact, decision: 'verify' | 'refute' | 'entered-in-error') {
    const kind = KIND_FOR_TYPE[fact.type];
    const itemId = fact.id.split(':')[1];
    if (!kind || !itemId) return;
    const words = { verify: 'Verified', refute: 'Marked as not correct', 'entered-in-error': 'Marked as entered in error' };
    void act(
      `${fact.id}:${decision}`,
      () => djangoRequest(`${base}/${kind}/${itemId}/${decision}/`, { method: 'POST' }),
      `${words[decision]}: ${fact.text}.`,
    );
  }

  const icdError = newCondition.icd10Code.trim() && !ICD10.test(newCondition.icd10Code.trim())
    ? 'Use an ICD-10 code such as I10 or E11.9, or leave it blank.'
    : '';

  return (
    <PageShell>
      <PageHeader
        title="Sourced record"
        description="Every fact shows where it came from. Verify what you have confirmed; mark anything wrong. Ayah follows this record."
      />
      <button type="button" className="mb-4 text-sm text-teal-800 underline" onClick={() => navigate(`/patient-profile/${patientId}`)}>
        Back to the patient
      </button>
      {error ? <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p> : null}
      {message ? <p className="mb-3 rounded-lg bg-teal-50 px-3 py-2 text-sm text-teal-800" role="status">{message}</p> : null}
      {!summary ? (
        <p className="text-sm text-slate-500">Loading the record…</p>
      ) : (
        <>
          {summary.conflicts.length + summary.careGaps.length > 0 ? (
            <section className="mb-6 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
              <h2 className="mb-2 text-base font-semibold text-slate-900">Needs attention</h2>
              <ul className="space-y-1 text-sm text-slate-800">
                {summary.conflicts.map((c) => (
                  <li key={c.id}>Conflict: {c.text}</li>
                ))}
                {summary.careGaps.map((g) => (
                  <li key={g.id}>Care gap: {g.text}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {summary.missing.length ? (
            <p className="mb-6 text-sm text-slate-600">Not recorded yet: {summary.missing.join(', ')}.</p>
          ) : null}

          {SECTIONS.map(({ key, title }) => {
            const rows = summary.facts[key] ?? [];
            return (
              <section key={key} className="mb-6">
                <h2 className="mb-2 text-base font-semibold text-slate-900">{title}</h2>
                {rows.length === 0 ? (
                  <p className="text-sm text-slate-500">None recorded.</p>
                ) : (
                  <ul className="divide-y rounded-xl border border-slate-200 bg-white">
                    {rows.map((fact) => (
                      <li key={fact.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900">{fact.text}</p>
                          {detailFor(fact) ? <p className="text-xs text-slate-500">{detailFor(fact)}</p> : null}
                        </div>
                        <div className="flex items-center gap-3">
                          <TrustBadge trust={fact.trust} />
                          {summary.canVerify && KIND_FOR_TYPE[fact.type] ? (
                            <>
                              {fact.trust !== 'verified' ? (
                                <button type="button" className="text-xs font-semibold text-teal-800 underline"
                                  disabled={busy !== null} onClick={() => decide(fact, 'verify')}>
                                  Verify
                                </button>
                              ) : null}
                              <button type="button" className="text-xs font-semibold text-red-700 underline"
                                disabled={busy !== null} onClick={() => decide(fact, 'refute')}>
                                Not correct
                              </button>
                            </>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}

          <section className="mb-6">
            <h2 className="mb-2 text-base font-semibold text-slate-900">Lab results</h2>
            {summary.labs.length === 0 ? (
              <p className="text-sm text-slate-500">No confirmed lab results.</p>
            ) : (
              <ul className="divide-y rounded-xl border border-slate-200 bg-white">
                {summary.labs.map((lab) => (
                  <li key={lab.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                    <span className="font-medium text-slate-900">{lab.test}</span>
                    <span className="text-slate-700">
                      {lab.value} {lab.unit}
                      {lab.flag ? ` (${lab.flag})` : ''}
                      {lab.change != null ? `, change ${lab.change > 0 ? '+' : ''}${lab.change}` : ''}
                      {lab.at ? ` · ${lab.at.slice(0, 10)}` : ''}
                      {lab.stale ? ' · out of date' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {summary.trends.length ? (
            <section className="mb-6">
              <h2 className="mb-2 text-base font-semibold text-slate-900">Patterns around medicines</h2>
              <ul className="space-y-1 text-sm text-slate-700">
                {summary.trends.map((t) => (
                  <li key={t.id}>{t.text}</li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-slate-500">Patterns only. They do not show that the medicine caused the change.</p>
            </section>
          ) : null}

          {summary.canVerify ? (
            <section className="mb-6 grid gap-6 md:grid-cols-2">
              <form
                className="space-y-2 rounded-xl border border-slate-200 bg-white p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!newCondition.display.trim() || icdError) return;
                  void act(
                    'add-condition',
                    () => djangoRequest(`${base}/conditions/`, { method: 'POST', body: newCondition }),
                    `Added ${newCondition.display.trim()} as verified.`,
                  ).then(() => setNewCondition({ display: '', icd10Code: '', kind: 'chronic' }));
                }}
              >
                <h3 className="font-semibold text-slate-900">Add a condition</h3>
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Condition"
                  aria-label="Condition" value={newCondition.display}
                  onChange={(e) => setNewCondition({ ...newCondition, display: e.target.value })} />
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="ICD-10 code (optional)"
                  aria-label="ICD-10 code" value={newCondition.icd10Code}
                  onChange={(e) => setNewCondition({ ...newCondition, icd10Code: e.target.value })} />
                {icdError ? <p className="text-xs text-red-700">{icdError}</p> : null}
                <select className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" aria-label="Kind"
                  value={newCondition.kind} onChange={(e) => setNewCondition({ ...newCondition, kind: e.target.value })}>
                  <option value="chronic">Chronic condition</option>
                  <option value="problem">Problem</option>
                  <option value="past">Past condition</option>
                </select>
                <button type="submit" className="rounded-full bg-[#1a4d4d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  disabled={busy !== null || !newCondition.display.trim() || Boolean(icdError)}>
                  Add condition
                </button>
              </form>
              <form
                className="space-y-2 rounded-xl border border-slate-200 bg-white p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!newAllergy.substance.trim()) return;
                  void act(
                    'add-allergy',
                    () => djangoRequest(`${base}/allergies/`, { method: 'POST', body: newAllergy }),
                    `Added an allergy to ${newAllergy.substance.trim()} as verified.`,
                  ).then(() => setNewAllergy({ substance: '', reaction: '' }));
                }}
              >
                <h3 className="font-semibold text-slate-900">Add an allergy</h3>
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Substance"
                  aria-label="Substance" value={newAllergy.substance}
                  onChange={(e) => setNewAllergy({ ...newAllergy, substance: e.target.value })} />
                <input className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" placeholder="Reaction (optional)"
                  aria-label="Reaction" value={newAllergy.reaction}
                  onChange={(e) => setNewAllergy({ ...newAllergy, reaction: e.target.value })} />
                <button type="submit" className="rounded-full bg-[#1a4d4d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  disabled={busy !== null || !newAllergy.substance.trim()}>
                  Add allergy
                </button>
              </form>
            </section>
          ) : null}
        </>
      )}
    </PageShell>
  );
}
