import React, { useEffect, useState } from 'react';
import { scribeApi, type SpecialtyPack } from '../../services/scribeService';

/**
 * What Ayah records for each specialty. Chosen from the template's specialty, else from yours in
 * your profile, so a paediatric note records weight and milestones and a mental health note the
 * mental state examination.
 */
export function SpecialtyPacks() {
  const [packs, setPacks] = useState<SpecialtyPack[]>([]);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    void scribeApi.specialties().then(setPacks).catch(() => setPacks([]));
  }, []);

  if (!packs.length) return null;
  return (
    <section className="clinic-panel p-5">
      <h2 className="text-base font-semibold text-[#344256]">How Ayah writes for each specialty</h2>
      <p className="mt-1 text-sm text-[#65758b]">
        Ayah follows the specialty of the template you choose, or the specialty in your profile.
      </p>
      <ul className="mt-3 divide-y divide-[#e1e7ef]">
        {packs.map((pack) => (
          <li key={pack.key}>
            <button
              type="button"
              aria-expanded={open === pack.key}
              onClick={() => setOpen(open === pack.key ? null : pack.key)}
              className="flex w-full items-center justify-between py-2.5 text-left text-sm font-medium text-[#344256]"
            >
              {pack.name}
              <span className="text-xs text-[#65758b]">{open === pack.key ? 'Hide' : 'Show'}</span>
            </button>
            {open === pack.key ? (
              <dl className="mb-3 space-y-1.5 text-sm">
                <div>
                  <dt className="text-xs font-semibold text-[#65758b]">Records</dt>
                  <dd className="text-[#344256]">{pack.focus}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-[#65758b]">Examination headings</dt>
                  <dd className="text-[#344256]">{pack.exam}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-[#65758b]">Coding</dt>
                  <dd className="text-[#344256]">{pack.coding}</dd>
                </div>
              </dl>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
