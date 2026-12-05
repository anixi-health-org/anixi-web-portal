import React from 'react';

type Props = {
  sources?: string[];
};

export function AyahChartSources({ sources }: Props) {
  const items = (sources ?? []).filter(Boolean);

  if (items.length === 0) return null;

  return (
    <div className="mb-3 rounded-lg border border-[#e8eaed] bg-[#fafafa] px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#94a3b8]">
        Chart sources
      </p>
      <ul className="mt-1 space-y-0.5">
        {items.slice(0, 4).map((source) => (
          <li key={source} className="text-xs text-[#65758b]">
            {source}
          </li>
        ))}
      </ul>
    </div>
  );
}
