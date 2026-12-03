import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, PageShell } from '../../components/page-layout';
import { clinicButtonClasses } from '../../components/clinic/clinicButtonStyles';
import { useAuth } from '../../hooks/AuthContext';
import type { DuplicatePair, PatientMerge } from '../../lib/mpiMappers';
import {
  listDuplicatePairs,
  listMerges,
  previewMerge,
  runMerge,
  undoMerge,
} from '../../services/mpiService';

export const ClinicDuplicatesPage: React.FC = () => {
  const { practiceSession } = useAuth();
  const practice = practiceSession?.practice;
  const [pairs, setPairs] = useState<DuplicatePair[]>([]);
  const [merges, setMerges] = useState<PatientMerge[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Record<string, number> | null>(null);
  const [selected, setSelected] = useState<DuplicatePair | null>(null);
  const [survivorId, setSurvivorId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!practice?.id) return;
    const [nextPairs, nextMerges] = await Promise.all([listDuplicatePairs(practice.id), listMerges(practice.id)]);
    setPairs(nextPairs);
    setMerges(nextMerges);
  };

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Could not load duplicates.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practice?.id]);

  if (!practice) return null;

  const duplicateId =
    selected && survivorId ? selected.patientIds.find((id) => id !== survivorId) || '' : '';

  return (
    <PageShell maxWidth="full" className="py-6 sm:py-8">
      <PageHeader
        title="Duplicate records"
        description="People on this roster who look like the same person. Merge only after a dry run, and keep a reason."
      />
      {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

      <ul className="mt-6 space-y-3">
        {pairs.length === 0 ? (
          <li className="text-sm text-[#65758b]">No likely duplicates right now.</li>
        ) : (
          pairs.map((pair) => (
            <li key={pair.patientIds.join('-')} className="rounded-2xl border border-[#e1e7ef] bg-white p-4">
              <p className="text-sm font-semibold text-[#0E2340]">
                {pair.names[0] || pair.patientIds[0]} and {pair.names[1] || pair.patientIds[1]}
              </p>
              <p className="text-xs text-[#65758b]">{pair.reasons.join(', ') || 'Possible match'}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs">
                {pair.patientIds.map((id, index) => (
                  <Link key={id} className="font-semibold text-[#427160]" to={`/clinic/patients/${id}`}>
                    Open {pair.names[index] || 'record'}
                  </Link>
                ))}
                <button
                  type="button"
                  className="font-semibold text-[#427160]"
                  onClick={() => {
                    setSelected(pair);
                    setSurvivorId(pair.patientIds[0]);
                    setPreview(null);
                    setReason('');
                  }}
                >
                  Merge
                </button>
              </div>
            </li>
          ))
        )}
      </ul>

      {selected ? (
        <section className="mt-8 rounded-2xl border border-[#427160]/20 bg-[#f8fafc] p-5">
          <p className="text-sm font-semibold text-[#0E2340]">Merge wizard</p>
          <label className="mt-3 block text-xs font-medium text-[#65758b]">
            Record to keep
            <select
              className="mt-1 w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm"
              value={survivorId}
              onChange={(e) => setSurvivorId(e.target.value)}
            >
              {selected.patientIds.map((id, index) => (
                <option key={id} value={id}>
                  {selected.names[index] || id}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block text-xs font-medium text-[#65758b]">
            Why these are the same person
            <input
              className="mt-1 w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="same ID number"
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={clinicButtonClasses('secondary')}
              disabled={busy || !duplicateId}
              onClick={() => {
                setBusy(true);
                previewMerge(practice.id, survivorId, duplicateId)
                  .then(setPreview)
                  .catch((err) => setError(err instanceof Error ? err.message : 'Dry run failed.'))
                  .finally(() => setBusy(false));
              }}
            >
              Dry run
            </button>
            <button
              type="button"
              className={clinicButtonClasses('primary')}
              disabled={busy || !reason.trim() || !preview}
              onClick={() => {
                setBusy(true);
                runMerge(practice.id, { survivorId, duplicateId, reason: reason.trim() })
                  .then(() => {
                    setSelected(null);
                    setPreview(null);
                    return load();
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : 'Merge failed.'))
                  .finally(() => setBusy(false));
              }}
            >
              Merge for real
            </button>
          </div>
          {preview ? (
            <pre className="mt-3 overflow-auto rounded-lg bg-white p-3 text-xs text-[#344256]">
              {JSON.stringify(preview, null, 2)}
            </pre>
          ) : null}
        </section>
      ) : null}

      <section className="mt-10">
        <p className="text-sm font-semibold text-[#0E2340]">Recent merges</p>
        <ul className="mt-3 space-y-2">
          {merges.map((merge) => (
            <li key={merge.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {merge.reason || 'Merge'} · {merge.mergedAt?.slice(0, 10)}
                {merge.undone ? ' (undone)' : ''}
              </span>
              {!merge.undone ? (
                <button
                  type="button"
                  className="text-xs font-semibold text-[#427160]"
                  onClick={() => {
                    void undoMerge(practice.id, merge.id)
                      .then(() => load())
                      .catch((err) => setError(err instanceof Error ? err.message : 'Undo failed.'));
                  }}
                >
                  Undo
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </PageShell>
  );
};

export default ClinicDuplicatesPage;
