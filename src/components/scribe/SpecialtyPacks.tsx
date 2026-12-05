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
    <section className="clinic-panel mx-auto max-w-6xl p-5">
      <h2 className="text-base font-semibold text-[#344256]">How Ayah writes for each specialty</h2>
      <p className="mt-1 text-sm text-[#65758b]">
        Ayah follows the specialty of the template you choose, or the specialty in your profile.
      </p>
      <ul className="mt-3 border-t border-[#e1e7ef]">
        {packs.map((pack) => {
          const expanded = open === pack.key;
          return (
            <li key={pack.key} className="border-b border-[#e1e7ef]">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? null : pack.key)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-sm font-medium text-[#344256] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#427160]/35"
              >
                <span className="min-w-0">{pack.name}</span>
                <span className="shrink-0 text-xs font-medium text-[#65758b]">{expanded ? 'Hide' : 'Show'}</span>
              </button>
              {expanded ? (
                <div className="mb-3 grid gap-2 rounded-lg bg-[#f4f7f5] px-3 py-2.5 text-sm">
                  <div>
                    <p className="text-xs font-semibold text-[#65758b]">Records</p>
                    <p className="mt-0.5 text-[#344256]">{pack.focus}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#65758b]">Examination headings</p>
                    <p className="mt-0.5 text-[#344256]">{pack.exam}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#65758b]">Coding</p>
                    <p className="mt-0.5 text-[#344256]">{pack.coding}</p>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
