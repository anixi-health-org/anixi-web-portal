import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Inbox,
  XCircle,
} from 'lucide-react';
import { IncomingSharingRequest } from '../../services/sharing';

interface SharingRequestsListProps {
  requests: IncomingSharingRequest[];
  loading: boolean;
  doctorId: string;
  onAccept: (patientId: string, doctorId: string, requestId: string) => Promise<void>;
  onReject: (patientId: string, doctorId: string, requestId: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
  refreshing?: boolean;
}

const formatSentDate = (date: Date): string =>
  date.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

export const SharingRequestsList: React.FC<SharingRequestsListProps> = ({
  requests,
  loading,
  doctorId,
  onAccept,
  onReject,
  onRefresh: _onRefresh,
  refreshing: _refreshing = false,
}) => {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'accept' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ patientId: string; requestId: string } | null>(
    null
  );
  const [acceptTarget, setAcceptTarget] = useState<{ patientId: string; requestId: string } | null>(
    null
  );

  const pendingRequests = useMemo(
    () => requests.filter((req) => req.status === 'pending'),
    [requests]
  );

  const handleAccept = async (patientId: string, requestId: string) => {
    try {
      setError(null);
      setActionType('accept');
      setLoadingId(requestId);
      await onAccept(patientId, doctorId, requestId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept request');
    } finally {
      setLoadingId(null);
      setActionType(null);
    }
  };

  const handleReject = async (patientId: string, requestId: string) => {
    try {
      setError(null);
      setActionType('reject');
      setLoadingId(requestId);
      await onReject(patientId, doctorId, requestId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject request');
    } finally {
      setLoadingId(null);
      setActionType(null);
    }
  };

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-[#65758b]">Loading requests…</div>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      ) : null}

      {pendingRequests.length === 0 ? (
        <div className="px-2 py-10 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#eef4f0] text-[#427160]">
            <Inbox className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-semibold text-[#344256]">No one is waiting</h3>
          <p className="mt-1 text-sm text-[#65758b]">When a patient asks to share their record, they appear here.</p>
        </div>
      ) : null}

      {pendingRequests.map((request) => {
        const patientName = personName(request.patientName || request.patientEmail || 'Patient');
        const dateLabel = formatSentDate(request.createdAt);
        const isProcessing = loadingId === request.id;
        const note = request.message?.trim();
        const initials = patientName
          .split(' ')
          .map((part) => part[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();

        return (
          <article key={request.id} className="rounded-xl border border-[#e1e7ef] bg-white px-4 py-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#eef4f1] text-[11px] font-semibold text-[#427160]">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <p className="text-sm font-semibold text-[#344256]">{patientName}</p>
                  <p className="text-xs text-[#65758b]">Sent {dateLabel}</p>
                </div>
                <p className="mt-0.5 text-xs text-[#65758b]">
                  {[request.patientEmail, request.patientPhone].filter(Boolean).join(' · ') || 'No contact on the request'}
                </p>
                <p className="mt-1 text-sm text-[#344256]">
                  {note || 'Wants to share their health record with you.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAcceptTarget({ patientId: request.patientId, requestId: request.id })}
                    disabled={isProcessing}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#425950] px-3 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isProcessing && actionType === 'accept' ? 'Accepting…' : 'Accept'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectTarget({ patientId: request.patientId, requestId: request.id })}
                    disabled={isProcessing}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e1e7ef] bg-white px-3 text-xs font-semibold text-[#344256] disabled:opacity-60"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    {isProcessing && actionType === 'reject' ? 'Declining…' : 'Decline'}
                  </button>
                </div>
              </div>
            </div>
          </article>
        );
      })}

      {acceptTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#344256]">Accept this request?</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#65758b]">
              Their chart will show under Your patients. You can open it from there.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcceptTarget(null)}
                disabled={loadingId === acceptTarget.requestId}
                className="h-9 rounded-lg px-3 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleAccept(acceptTarget.patientId, acceptTarget.requestId);
                  setAcceptTarget(null);
                }}
                disabled={loadingId === acceptTarget.requestId}
                className="h-9 rounded-lg bg-[#425950] px-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                Accept
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rejectTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-[#344256]">Decline this request?</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#65758b]">
              They stay off your list. They can send a new request later.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                disabled={loadingId === rejectTarget.requestId}
                className="h-9 rounded-lg px-3 text-sm font-semibold text-[#65758b] hover:bg-[#f1f5f9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleReject(rejectTarget.patientId, rejectTarget.requestId);
                  setRejectTarget(null);
                }}
                disabled={loadingId === rejectTarget.requestId}
                className="h-9 rounded-lg border border-red-200 bg-white px-3 text-sm font-semibold text-red-700 disabled:opacity-60"
              >
                Decline
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

function personName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed !== trimmed.toUpperCase() || !/[A-Z]/.test(trimmed)) return trimmed;
  return trimmed
    .toLowerCase()
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
