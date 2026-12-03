import React, { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/AuthContext';
import type { PracticeFacility } from '../../lib/facilityMappers';
import { listFacilities } from '../../services/facilityService';

type Props = {
  value: string;
  onChange: (facilityId: string) => void;
  className?: string;
};

export function FacilityScopeSelect({ value, onChange, className }: Props) {
  const { practiceSession } = useAuth();
  const practiceId = practiceSession?.practice?.id;
  const [rows, setRows] = useState<PracticeFacility[]>([]);

  useEffect(() => {
    if (!practiceId) return;
    void listFacilities(practiceId)
      .then((list) => setRows(list.filter((row) => row.active)))
      .catch(() => setRows([]));
  }, [practiceId]);

  if (rows.length === 0) return null;

  return (
    <label className={className || 'text-xs font-medium text-[#65758b]'}>
      Facility
      <select
        className="mt-1 w-full rounded-xl border border-[#e1e7ef] bg-white px-3 py-2 text-sm text-[#344256]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All facilities</option>
        {rows.map((row) => (
          <option key={row.id} value={row.id}>
            {row.name}
          </option>
        ))}
      </select>
    </label>
  );
}
