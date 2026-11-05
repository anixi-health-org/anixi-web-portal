import { CheckIcon, XCircleIcon } from '@heroicons/react/24/outline';
import React, { useRef, useState } from 'react';
import type { DoctorAgentDraft } from '../../services/askAnixiService';

type Props = {
  drafts: DoctorAgentDraft[];
  /** Return the promise so the buttons stay disabled until the decision is saved. */
  onResolve: (draft: DoctorAgentDraft, decision: 'approved' | 'rejected') => void | Promise<unknown>;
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
  return 'Approve';
}

export function AyahDraftReview({ drafts, onResolve }: Props) {
  // Approving books, sends or adds for real: one click, one action.
  const [resolving, setResolving] = useState<ReadonlySet<string>>(() => new Set());
  const inFlightRef = useRef(new Set<string>());

  // Clinic setup drafts fill in the setup form; they are saved there, not approved here.
  const reviewable = drafts.filter((draft) => draft.type !== 'clinic_onboarding');
  if (reviewable.length === 0) return null;

  const resolve = async (draft: DoctorAgentDraft, decision: 'approved' | 'rejected') => {
    // The ref catches a second click that lands before React re-renders the disabled buttons.
    if (inFlightRef.current.has(draft.id)) return;
    inFlightRef.current.add(draft.id);
    setResolving((prev) => new Set(prev).add(draft.id));
    try {
      await onResolve(draft, decision);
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
            <p className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-[#5b4a2a]">
              {draft.preview || 'Draft is ready. Open it before anything is saved or sent.'}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg bg-[#427160] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-60"
                onClick={() => void resolve(draft, 'approved')}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                {actionCopy(draft).action ?? approveLabel(draft.type)}
              </button>
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#65758b] ring-1 ring-[#e1e7ef] disabled:opacity-60"
                onClick={() => void resolve(draft, 'rejected')}
              >
                <XCircleIcon className="h-3.5 w-3.5" />
                Discard
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
