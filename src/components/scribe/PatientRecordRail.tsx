import React, { useEffect, useState } from 'react';
import { djangoRequest } from '../../services/djangoApiService';

type Trust = 'verified' | 'recorded' | 'reported' | 'imported' | 'suggested';
type Fact = { id: string; text: string; trust: Trust; icd10?: string; reaction?: string };
type Lab = { id: string; test: string; value: number | string | null; unit?: string; change?: number | null; stale?: boolean; at?: string };
type Summary = {
  facts: Record<string, Fact[]>;
  labs: Lab[];
  careGaps: { id: string; text: string }[];
  conflicts: { id: string; text: string }[];
};

const TRUST: Record<Trust, string> = {
  verified: 'verified',
  recorded: 'clinic record',
  reported: 'patient said',
  imported: 'older record',
  suggested: 'Ayah suggestion',
};

function Group({ title, children, empty }: { title: string; children: React.ReactNode; empty: string }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <div>
      <h3 className="text-xs font-semibold text-[#65758b]">{title}</h3>
      {items.length ? <ul className="mt-1 space-y-1">{items}</ul> : <p className="mt-1 text-sm text-[#98a2b3]">{empty}</p>}
    </div>
  );
}

/**
 * The patient's record beside the visit: allergies first, then conditions, what needs attention and
 * recent results, each with how it is known. What Ayah reads when she writes the note.
 */
export function PatientRecordRail({ patientId }: { patientId: string | null }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!patientId) return;
    let cancelled = false;
    djangoRequest<Summary>(`/api/v1/clinical/${patientId}/record/summary/`)
      .then((data) => !cancelled && setSummary(data))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  if (!patientId) {
    return <p className="text-sm text-[#65758b]">Link the patient to see their record here.</p>;
  }
  if (failed) return <p className="text-sm text-[#65758b]">The record could not be loaded.</p>;
  if (!summary) return <p className="text-sm text-[#65758b]">Loading the record...</p>;

  const allergies = summary.facts.allergies ?? [];
  const conditions = (summary.facts.conditions ?? []).slice(0, 8);
  const attention = [...summary.conflicts, ...summary.careGaps].slice(0, 5);
  return (
    <div className="space-y-4">
      <Group title="Allergies" empty="None recorded">
        {allergies.map((a) => (
          <li key={a.id} className="rounded-lg bg-red-50 px-2.5 py-1.5 text-sm text-red-900">
            <span className="font-semibold">{a.text}</span>
            {a.reaction ? `, ${a.reaction}` : ''}
            <span className="ml-1 text-xs text-red-800/70">({TRUST[a.trust]})</span>
          </li>
        ))}
      </Group>
      <Group title="Conditions" empty="None recorded">
        {conditions.map((c) => (
          <li key={c.id} className="text-sm text-[#344256]">
            {c.text}
            {c.icd10 ? <span className="ml-1 text-xs text-[#65758b]">{c.icd10}</span> : null}
            <span className="ml-1 text-xs text-[#65758b]">({TRUST[c.trust]})</span>
          </li>
        ))}
      </Group>
      {attention.length ? (
        <Group title="Needs attention" empty="">
          {attention.map((item) => (
            <li key={item.id} className="text-sm text-amber-900">
              {item.text}
            </li>
          ))}
        </Group>
      ) : null}
      <Group title="Recent results" empty="No confirmed results">
        {summary.labs.slice(0, 5).map((lab) => (
          <li key={lab.id} className="flex justify-between gap-2 text-sm text-[#344256]">
            <span>{lab.test}</span>
            <span className="text-right">
              {lab.value} {lab.unit}
              {lab.change != null && lab.change !== 0 ? (
                <span className="ml-1 text-xs text-[#65758b]">{lab.change > 0 ? `up ${lab.change}` : `down ${Math.abs(lab.change)}`}</span>
              ) : null}
              {lab.stale ? <span className="ml-1 text-xs text-amber-800">due</span> : null}
            </span>
          </li>
        ))}
      </Group>
    </div>
  );
}
