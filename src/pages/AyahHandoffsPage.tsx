import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, PageShell } from '../components/page-layout';
import { isEmergencyHandoff, sortHandoffs, useAyahHandoffs } from '../hooks/useAyahHandoffs';
import type { PracticeHandoff } from '../services/djangoApiService';

function urgencyLabel(urgency: string): string {
  if (urgency === 'emergency') return 'Emergency';
  if (urgency === 'urgent') return 'Needs a person today';
  return 'When you can';
}

function sourceLabel(source: string): string {
  return source === 'crisis_detector' ? 'Ayah safety check' : 'Warrior asked';
}

function whenLabel(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' });
}

const AyahHandoffsPage: React.FC = () => {
  const { handoffs, loading, error, refresh, resolve } = useAyahHandoffs();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const act = async (row: PracticeHandoff, decision: 'acknowledge' | 'close') => {
    setBusyId(row.handoffId);
    setActionError(null);
    try {
      await resolve(row.handoffId, decision);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update this request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Ayah handoffs"
        description="Warriors who asked Ayah for a person, or whose chat triggered a safety check. Contact them, then close the request."
        actions={
          <button type="button" className="text-sm font-medium text-[#0f766e] underline" onClick={() => void refresh()}>
            Refresh
          </button>
        }
      />
      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}
      {actionError ? <p className="mb-4 text-sm text-red-700">{actionError}</p> : null}
      {loading && handoffs.length === 0 ? (
        <p className="text-sm text-[#65758b]">Loading…</p>
      ) : handoffs.length === 0 ? (
        <p className="text-sm text-[#65758b]">No open requests. Ayah will list them here when a Warrior needs a person.</p>
      ) : (
        <ul className="space-y-3">
          {sortHandoffs(handoffs).map((row) => (
            <li
              key={row.handoffId}
              className={`rounded-2xl border p-4 shadow-sm ${
                isEmergencyHandoff(row) ? 'border-red-300 bg-red-50' : 'border-[#e1e7ef] bg-white'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#14221c]">
                    {row.patientId ? (
                      <Link className="underline" to={`/patient-profile/${row.patientId}`}>
                        {row.patientName}
                      </Link>
                    ) : (
                      row.patientName
                    )}
                  </p>
                  <p className="mt-1 text-sm text-[#425950]">{row.summary || 'Asked for a person.'}</p>
                  <p className="mt-1 text-xs text-[#65758b]">
                    {urgencyLabel(row.urgency)} · {sourceLabel(row.source)} · {whenLabel(row.createdAt)}
                    {row.status === 'acknowledged' ? ' · Seen' : ''}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {row.status === 'open' ? (
                    <button
                      type="button"
                      disabled={busyId === row.handoffId}
                      onClick={() => void act(row, 'acknowledge')}
                      className="rounded-full border border-[#cfd8e3] px-3 py-1.5 text-sm font-medium text-[#14221c]"
                    >
                      Mark seen
                    </button>
                  ) : null}
                  <button
                    type="button"
                    disabled={busyId === row.handoffId}
                    onClick={() => void act(row, 'close')}
                    className="rounded-full bg-[#0f766e] px-3 py-1.5 text-sm font-semibold text-white"
                  >
                    Close
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
};

export default AyahHandoffsPage;
