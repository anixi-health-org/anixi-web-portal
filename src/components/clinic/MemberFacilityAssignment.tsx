import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/AuthContext';
import type { PracticeFacility } from '../../lib/facilityMappers';
import { getMemberFacilities, listFacilities, setMemberFacilities } from '../../services/facilityService';

type Props = {
  memberId: string;
  canManage: boolean;
};

export function MemberFacilityAssignment({ memberId, canManage }: Props) {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [rows, setRows] = useState<PracticeFacility[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!practiceId || !memberId) return;
    void Promise.all([listFacilities(practiceId), getMemberFacilities(practiceId, memberId)])
      .then(([facilities, ids]) => {
        setRows(facilities.filter((row) => row.active));
        setSelected(ids);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load facilities.'));
  }, [practiceId, memberId]);

  if (!practiceId || rows.length === 0) return null;

  return (
    <section className="clinic-panel-pad p-5">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">Facilities</p>
      <p className="mt-1 text-xs text-[#65758b]">
        Empty means every site. Tick sites to limit this person to those facilities.
      </p>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
      {saved ? <p className="mt-2 text-sm text-emerald-800">Facility access saved.</p> : null}
      <ul className="mt-3 space-y-2">
        {rows.map((row) => {
          const checked = selected.includes(row.id);
          return (
            <li key={row.id}>
              <label className="flex items-center gap-2 text-sm text-[#344256]">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={checked}
                  onChange={() => {
                    const next = checked ? selected.filter((id) => id !== row.id) : [...selected, row.id];
                    setSelected(next);
                    setSaved(false);
                    void setMemberFacilities(practiceId, memberId, next)
                      .then(() => setSaved(true))
                      .catch((err) => setError(err instanceof Error ? err.message : 'Could not save facilities.'));
                  }}
                />
                {row.name}
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
