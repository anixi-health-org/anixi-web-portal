import { CheckIcon, PencilSquareIcon, XCircleIcon } from '@heroicons/react/24/outline';
import React, { useRef, useState } from 'react';
import type { DoctorAgentDraft, DraftDecisionDetails } from '../../services/askAnixiService';

type Props = {
  drafts: DoctorAgentDraft[];
  /** Return the promise so the buttons stay disabled until the decision is saved. */
  onResolve: (
    draft: DoctorAgentDraft,
    decision: 'approved' | 'rejected',
    details?: DraftDecisionDetails,
  ) => void | Promise<unknown>;
};

/** Wording the server attaches to Ayah's practice actions (move a visit, sick note, ...). */
function actionCopy(draft: DoctorAgentDraft): { title?: string; action?: string } {
  const copy = draft.payload?.copy as { title?: unknown; action?: unknown } | undefined;
  return {
    title: typeof copy?.title === 'string' ? copy.title : undefined,
    action: typeof copy?.action === 'string' ? copy.action : undefined,
  };
}

function draftLabel(type: string): string {
  if (type === 'clinical_report') return 'Consultation report (H&P)';
  if (type === 'clinical_note') return 'Clinical note (SOAP)';
  if (type === 'message_reply') return 'Message reply';
  if (type === 'confirm_appointment') return 'Confirm visit request';
  return type.replace(/_/g, ' ');
}

function approveLabel(type: string): string {
  if (type === 'message_reply') return 'Approve & send';
  if (type === 'clinical_report') return 'Apply to report';
  if (type === 'clinical_note') return 'Apply to note';
  if (type === 'schedule_appointment') return 'Approve & book';
  if (type === 'add_patient') return 'Approve & add';
  if (type === 'invite_member') return 'Approve & invite';
  if (type === 'patient_instructions') return 'Approve & send';
  if (type === 'confirm_appointment') return 'Confirm visit';
  return 'Approve';
}

export function AyahDraftReview({ drafts, onResolve }: Props) {
  // Approving books, sends or adds for real: one click, one action.
  const [resolving, setResolving] = useState<ReadonlySet<string>>(() => new Set());
  const inFlightRef = useRef(new Set<string>());
  // One draft open at a time: its edited wording, or the reason for discarding it.
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [discarding, setDiscarding] = useState<{ id: string; reason: string } | null>(null);

  // Clinic setup drafts fill in the setup form; they are saved there, not approved here.
  const reviewable = drafts.filter((draft) => draft.type !== 'clinic_onboarding');
  if (reviewable.length === 0) return null;

  const resolve = async (
    draft: DoctorAgentDraft,
    decision: 'approved' | 'rejected',
    details?: DraftDecisionDetails,
  ) => {
    // The ref catches a second click that lands before React re-renders the disabled buttons.
    if (inFlightRef.current.has(draft.id)) return;
    inFlightRef.current.add(draft.id);
    setResolving((prev) => new Set(prev).add(draft.id));
    try {
      await onResolve(draft, decision, details);
      setEditing(null);
      setDiscarding(null);
    } finally {
      inFlightRef.current.delete(draft.id);
      setResolving((prev) => {
        const next = new Set(prev);
        next.delete(draft.id);
        return next;
      });
    }
  };

  return (
    <div className="mb-3 space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#65758b]">
        For your review
      </p>
      {reviewable.slice(0, 3).map((draft) => {
        const busy = resolving.has(draft.id);
        return (
          <article key={draft.id} className="rounded-xl bg-[#fff8eb] px-3 py-3 ring-1 ring-amber-100">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
              AI-generated draft · {actionCopy(draft).title ?? draftLabel(draft.type)}
            </p>
            {editing?.id === draft.id ? (
              <textarea
                value={editing.text}
                onChange={(event) => setEditing({ id: draft.id, text: event.target.value })}
                aria-label="Edit Ayah's draft"
                rows={5}
                className="mt-1.5 w-full resize-y rounded-lg bg-white px-2.5 py-2 text-sm leading-relaxed text-[#1c2731] ring-1 ring-amber-200 focus:outline-none focus:ring-[#427160]/50"
              />
            ) : (
              <p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-[#5b4a2a]">
                {draft.preview || 'Draft is ready. Open it before anything is saved or sent.'}
              </p>
            )}
            {discarding?.id === draft.id ? (
              <div className="mt-2 space-y-2">
                <input
                  value={discarding.reason}
                  onChange={(event) => setDiscarding({ id: draft.id, reason: event.target.value })}
                  placeholder="Why not? (optional, helps Ayah learn)"
                  aria-label="Reason for discarding"
                  maxLength={500}
                  className="w-full rounded-lg bg-white px-2.5 py-1.5 text-sm text-[#1c2731] ring-1 ring-amber-200 placeholder:text-[#94a3b8] focus:outline-none focus:ring-[#427160]/50"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1c2731] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
                    onClick={() => void resolve(draft, 'rejected', { reason: discarding.reason.trim() })}
                  >
                    <XCircleIcon className="h-3.5 w-3.5" />
                    Discard draft
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#65758b] hover:text-[#1c2731]"
                    onClick={() => setDiscarding(null)}
                  >
                    Keep it
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || (editing?.id === draft.id && !editing.text.trim())}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#427160] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
                  onClick={() =>
                    void resolve(
                      draft,
                      'approved',
                      editing?.id === draft.id ? { content: editing.text } : undefined,
                    )
                  }
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                  {actionCopy(draft).action ?? approveLabel(draft.type)}
                </button>
                {draft.editable && editing?.id !== draft.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#1c2731] ring-1 ring-[#e1e7ef] disabled:opacity-60"
                    onClick={() => {
                      setDiscarding(null);
                      setEditing({ id: draft.id, text: draft.preview ?? '' });
                    }}
                  >
                    <PencilSquareIcon className="h-3.5 w-3.5" />
                    Edit
                  </button>
                ) : null}
                {editing?.id === draft.id ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold text-[#65758b] hover:text-[#1c2731]"
                    onClick={() => setEditing(null)}
                  >
                    Undo edits
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#65758b] ring-1 ring-[#e1e7ef] disabled:opacity-60"
                    onClick={() => setDiscarding({ id: draft.id, reason: '' })}
                  >
                    <XCircleIcon className="h-3.5 w-3.5" />
                    Discard
                  </button>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
