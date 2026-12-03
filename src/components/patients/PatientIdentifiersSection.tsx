import React, { useEffect, useState } from 'react';
import { identifierLabel, type PatientIdentifier } from '../../lib/mpiMappers';
import { addPatientIdentifier, listPatientIdentifiers } from '../../services/mpiService';

const SYSTEMS = ['practice_mrn', 'national_id', 'passport', 'medical_aid', 'legacy_chart'] as const;

type Props = {
  patientId: string;
  practiceId?: string;
  canManage?: boolean;
};

export function PatientIdentifiersSection({ patientId, practiceId, canManage }: Props) {
  const [rows, setRows] = useState<PatientIdentifier[]>([]);
  const [system, setSystem] = useState<string>('practice_mrn');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = () =>
    listPatientIdentifiers(patientId, practiceId)
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load identifiers.'));

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId, practiceId]);

  return (
    <section className="clinic-panel-pad p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">Identifiers</p>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      <ul className="mt-3 space-y-1 text-sm text-[#344256]">
        {rows.length === 0 ? <li className="text-[#94a3b8]">No identifiers yet.</li> : null}
        {rows.map((row) => (
          <li key={row.id}>
            <span className="font-medium">{identifierLabel(row.system)}</span>: {row.value}
            {row.issuer ? ` (${row.issuer})` : ''}
          </li>
        ))}
      </ul>
      {canManage ? (
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void addPatientIdentifier(patientId, {
              system,
              value: system === 'practice_mrn' ? value : value.trim(),
              practiceId,
            })
              .then(() => {
                setValue('');
                return load();
              })
              .catch((err) => setError(err instanceof Error ? err.message : 'Could not add that identifier.'));
          }}
        >
          <select
            className="rounded-xl border border-[#e1e7ef] px-3 py-2 text-sm"
            value={system}
            onChange={(e) => setSystem(e.target.value)}
          >
            {SYSTEMS.map((item) => (
              <option key={item} value={item}>
                {identifierLabel(item)}
              </option>
            ))}
          </select>
          <input
            className="rounded-xl border border-[#e1e7ef] px-3 py-2 text-sm"
            placeholder={system === 'practice_mrn' ? 'Leave blank to allocate' : 'Value'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button type="submit" className="rounded-full bg-anixi-green px-4 py-2 text-sm font-semibold text-white">
            Add
          </button>
        </form>
      ) : null}
    </section>
  );
}
