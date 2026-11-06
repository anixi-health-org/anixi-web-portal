import { ArrowTopRightOnSquareIcon, EyeIcon, XMarkIcon } from '@heroicons/react/24/outline';
import clsx from 'clsx';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAskAnixi } from '../../context/AskAnixiContext';
import { useAuth } from '../../hooks/useAuth';
import { usePageContext } from '../../hooks/usePageContext';
import { persistClinicalReportDraftForAppointment } from '../../lib/clinicalReportAyahBridge';
import { isClinicOwner, usesClinicAdminPortal } from '../../lib/doctorAccess';
import { formatAyahReply } from '../../lib/formatAyahReply';
import { describePageContext, isAyahDrawerHidden } from '../../lib/pageContext';
import { resolveClinicAnchors } from '../../lib/buildCompanionContext';
import {
  formatAskAnixiError,
  listDoctorPendingDrafts,
  resolveDoctorDraft,
  streamAskAnixi,
  type AskAnixiContext,
  type DoctorAgentDraft,
} from '../../services/askAnixiService';
import { AyahAvatar } from './AyahAvatar';
import { AyahComposer } from './AyahComposer';
import { AyahDraftReview } from './AyahDraftReview';

type DrawerMessage = { id: string; role: 'user' | 'assistant'; content: string };

const DISCLAIMER_KEY = 'ayah_ai_disclaimer_accepted';
const DRAFT_POLL_MS = 60_000;

function readDisclaimerAccepted(): boolean {
  try {
    return localStorage.getItem(DISCLAIMER_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Confirm cards the drawer can approve. Clinic setup drafts are saved on the setup form instead. */
function reviewableDrafts(drafts: DoctorAgentDraft[]): DoctorAgentDraft[] {
  return drafts.filter((draft) => draft.type !== 'clinic_onboarding');
}

/**
 * "Ask Ayah" on every portal screen: a floating launcher and a right-side drawer that sends the
 * open screen as `pageContext` and shows Ayah's confirm cards. Ayah never acts without a card.
 */
export function AyahDrawer() {
  const { user, practiceSession } = useAuth();
  const {
    drawerOpen,
    openDrawer,
    closeDrawer,
    drawerRequest,
    consumeDrawerRequest,
    openAskAnixi,
    notifyDraftApproved,
  } = useAskAnixi();
  const page = usePageContext();
  const hidden = isAyahDrawerHidden(page.route);
  const clinicPortal = isClinicOwner(practiceSession) || usesClinicAdminPortal(practiceSession);
  const practiceId = practiceSession?.practice?.id;

  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [drafts, setDrafts] = useState<DoctorAgentDraft[]>([]);
  const [callerContext, setCallerContext] = useState<AskAnixiContext>({});
  const [shareScreen, setShareScreen] = useState(true);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(readDisclaimerAccepted);
  const [queuedPrompt, setQueuedPrompt] = useState<string | null>(null);

  const threadIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef(page);
  pageRef.current = page;

  const reviewable = useMemo(() => reviewableDrafts(drafts), [drafts]);

  const loadDrafts = useCallback(async () => {
    if (!user) return;
    try {
      setDrafts(await listDoctorPendingDrafts());
    } catch {
      setDrafts([]);
    }
  }, [user]);

  // Pending cards: on sign-in, whenever the drawer opens, and every minute while the tab is visible.
  useEffect(() => {
    if (!user || hidden) return undefined;
    void loadDrafts();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadDrafts();
    }, DRAFT_POLL_MS);
    return () => window.clearInterval(timer);
  }, [user, hidden, loadDrafts]);

  useEffect(() => {
    if (drawerOpen && !hidden) void loadDrafts();
  }, [drawerOpen, hidden, loadDrafts]);

  // A new screen is new context: show it again even if it was cleared on the last one.
  useEffect(() => {
    setShareScreen(true);
  }, [page.route]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, drafts]);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || !user || streaming) return;
      if (!threadIdRef.current) threadIdRef.current = `${user.id}:ayah-drawer:${Date.now()}`;

      const current = pageRef.current;
      const requestContext: AskAnixiContext = {
        ...(practiceId ? { practiceId } : {}),
        ...callerContext,
        ...(shareScreen ? { pageContext: current } : {}),
        ...resolveClinicAnchors(),
        clientSurface: clinicPortal ? 'clinic-ayah-drawer' : 'doctor-ayah-drawer',
      };

      const stamp = Date.now();
      const assistantId = `${stamp}-a`;
      setMessages((prev) => [
        ...prev,
        { id: `${stamp}-u`, role: 'user', content: trimmed },
        { id: assistantId, role: 'assistant', content: '' },
      ]);
      setInput('');
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let accumulated = '';
      const show = (content: string) =>
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, content } : m)));

      try {
        await streamAskAnixi({
          message: trimmed,
          context: requestContext,
          threadId: threadIdRef.current,
          ...(clinicPortal ? { agentId: 'clinic-admin' } : {}),
          signal: controller.signal,
          onChunk: (chunk) => {
            accumulated += chunk;
            show(formatAyahReply(accumulated));
          },
        });
        show(formatAyahReply(accumulated) || 'I had nothing to add. Try asking another way.');
      } catch (err) {
        show(formatAyahReply(formatAskAnixiError(err)));
      } finally {
        setStreaming(false);
        abortRef.current = null;
        void loadDrafts();
      }
    },
    [user, streaming, practiceId, callerContext, shareScreen, clinicPortal, loadDrafts],
  );

  // A button elsewhere (pre-visit card, draft reply, post-consult) handed the drawer a prompt.
  useEffect(() => {
    if (!drawerRequest) return;
    consumeDrawerRequest(drawerRequest.id);
    setCallerContext(drawerRequest.context);
    if (drawerRequest.autoSend && drawerRequest.prompt.trim()) {
      setQueuedPrompt(drawerRequest.prompt);
    } else if (drawerRequest.prompt) {
      setInput(drawerRequest.prompt);
    }
  }, [drawerRequest, consumeDrawerRequest]);

  // Send a handed-over prompt once it really can go (disclaimer accepted, nothing streaming).
  useEffect(() => {
    if (!queuedPrompt || !disclaimerAccepted || streaming || !user) return;
    setQueuedPrompt(null);
    void sendMessage(queuedPrompt);
  }, [queuedPrompt, disclaimerAccepted, streaming, user, sendMessage]);

  const close = useCallback(() => {
    closeDrawer();
    launcherRef.current?.focus();
  }, [closeDrawer]);

  // Esc closes; Cmd/Ctrl+K toggles (nothing else in the portal uses it).
  useEffect(() => {
    if (hidden) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && drawerOpen) {
        event.preventDefault();
        close();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (drawerOpen) close();
        else openDrawer();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hidden, drawerOpen, close, openDrawer]);

  useEffect(() => {
    if (!drawerOpen || hidden) return;
    panelRef.current?.querySelector('textarea')?.focus();
  }, [drawerOpen, hidden]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const addAssistantNote = (content: string) =>
    setMessages((prev) => [...prev, { id: `${Date.now()}-n`, role: 'assistant', content }]);

  const onResolveDraft = async (draft: DoctorAgentDraft, decision: 'approved' | 'rejected') => {
    let resolved: Awaited<ReturnType<typeof resolveDoctorDraft>>;
    try {
      resolved = await resolveDoctorDraft(draft.id, decision);
    } catch (err) {
      addAssistantNote(`That could not be done: ${err instanceof Error ? err.message : 'please try again.'}`);
      await loadDrafts();
      return;
    }
    if (decision === 'approved') {
      const type = resolved.type ?? draft.type;
      const payload = resolved.payload ?? draft.payload ?? {};
      const appointmentId = resolved.appointmentId ?? draft.appointmentId ?? null;
      const done = (payload.copy as { done?: unknown } | undefined)?.done;
      if (typeof done === 'string') addAssistantNote(done);
      if (type === 'message_reply' && resolved.sent) addAssistantNote('Message sent to the patient.');
      // Post-consult listens for this and fills the report. Elsewhere, keep it for when that page opens.
      if (
        type === 'clinical_report' &&
        appointmentId &&
        pageRef.current.route !== `/appointments/${appointmentId}/post-consult`
      ) {
        persistClinicalReportDraftForAppointment(String(appointmentId), payload);
        addAssistantNote('Report draft saved. Open the visit to review it before saving.');
      }
      notifyDraftApproved({
        draftId: draft.id,
        type,
        preview: resolved.preview ?? draft.preview ?? '',
        payload,
        patientId: resolved.patientId ?? draft.patientId ?? null,
        appointmentId,
      });
    }
    await loadDrafts();
  };

  const acceptDisclaimer = () => {
    try {
      localStorage.setItem(DISCLAIMER_KEY, 'true');
    } catch {
      // Private mode: accepted for this session only.
    }
    setDisclaimerAccepted(true);
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    threadIdRef.current = null;
    setMessages([]);
    setCallerContext({});
    setInput('');
  };

  const openFullAyah = () => {
    const ids = pageRef.current.ids;
    openAskAnixi({
      fullPage: true,
      context: {
        ...callerContext,
        ...(shareScreen && ids.patientId && !callerContext.patientId ? { patientId: ids.patientId } : {}),
        ...(shareScreen && ids.appointmentId && !callerContext.appointmentId
          ? { appointmentId: ids.appointmentId }
          : {}),
      },
    });
  };

  if (!user || hidden) return null;

  const pendingCount = reviewable.length;

  return (
    <>
      {drawerOpen ? null : (
        <button
          ref={launcherRef}
          type="button"
          onClick={openDrawer}
          aria-label={pendingCount ? `Ask Ayah, ${pendingCount} waiting for review` : 'Ask Ayah'}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-1.5 shadow-[0_6px_24px_rgba(28,39,49,0.16)] ring-1 ring-[#e1e7ef] transition hover:shadow-[0_8px_28px_rgba(28,39,49,0.22)] sm:bottom-6 sm:right-6 sm:pr-4"
        >
          <span className="relative">
            <AyahAvatar size="md" />
            {pendingCount ? (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-white ring-2 ring-white">
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            ) : null}
          </span>
          <span className="hidden text-sm font-semibold text-[#344256] sm:inline">Ask Ayah</span>
        </button>
      )}

      {drawerOpen ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Ask Ayah"
          className="fixed inset-y-0 right-0 z-50 flex w-full flex-col bg-[#fbfaf7] shadow-[-8px_0_32px_rgba(28,39,49,0.14)] sm:max-w-md sm:border-l sm:border-[#eceae6]"
        >
          <header className="flex items-center gap-3 border-b border-[#eceae6] px-4 py-3">
            <AyahAvatar size="md" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#344256]">Ayah</p>
              <button
                type="button"
                onClick={openFullAyah}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#427160] hover:underline"
              >
                Open full Ayah
                <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            {messages.length ? (
              <button
                type="button"
                onClick={startNewChat}
                disabled={streaming}
                className="rounded-lg px-2 py-1 text-xs font-medium text-[#65758b] hover:bg-[#f1efe9] disabled:opacity-50"
              >
                New chat
              </button>
            ) : null}
            <button
              type="button"
              onClick={close}
              aria-label="Close Ayah"
              className="rounded-lg p-1.5 text-[#65758b] hover:bg-[#f1efe9]"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <AyahDraftReview drafts={reviewable} onResolve={onResolveDraft} />
            {reviewable.length > 3 ? (
              <p className="mb-3 text-xs text-[#65758b]">
                {reviewable.length - 3} more waiting in full Ayah.
              </p>
            ) : null}

            {!disclaimerAccepted ? (
              <div className="mb-3 rounded-xl bg-white px-3 py-3 text-sm text-[#465467] ring-1 ring-[#e1e7ef]">
                <p>
                  Ayah is an AI assistant. She suggests, she does not replace your judgement. Check
                  what she says before you act on it. Nothing is saved or sent until you approve it.
                </p>
                <button
                  type="button"
                  onClick={acceptDisclaimer}
                  className="mt-2 rounded-lg bg-[#427160] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  I understand
                </button>
              </div>
            ) : null}

            {messages.length === 0 && disclaimerAccepted ? (
              <p className="text-sm text-[#65758b]">
                Ask about what is on this screen, or anything in your practice.
              </p>
            ) : null}

            <ul className="space-y-3">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={clsx(
                    'max-w-[90%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-relaxed',
                    message.role === 'user'
                      ? 'ml-auto bg-[#427160] text-white'
                      : 'bg-white text-[#344256] ring-1 ring-[#eceae6]',
                  )}
                >
                  {message.content || (streaming ? 'Thinking...' : '')}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-[#eceae6] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {shareScreen ? (
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#eef4f1] py-0.5 pl-2 pr-1 text-xs text-[#365c4e]">
                  <EyeIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Ayah can see: {describePageContext(page)}</span>
                  <button
                    type="button"
                    onClick={() => setShareScreen(false)}
                    aria-label="Do not share this screen with Ayah"
                    className="rounded-full p-0.5 hover:bg-[#dbe8e2]"
                  >
                    <XMarkIcon className="h-3 w-3" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setShareScreen(true)}
                  className="rounded-full px-2 py-0.5 text-xs text-[#65758b] ring-1 ring-[#e1e7ef] hover:bg-white"
                >
                  Share this screen with Ayah
                </button>
              )}
              {callerContext.patientName ? (
                <span className="inline-flex max-w-full items-center rounded-full bg-[#f1efe9] px-2 py-0.5 text-xs text-[#465467]">
                  <span className="truncate">About {callerContext.patientName}</span>
                </span>
              ) : null}
            </div>
            <AyahComposer
              compact
              input={input}
              onInputChange={setInput}
              onSend={(text) => void sendMessage(text)}
              streaming={streaming || !disclaimerAccepted}
              placeholder="Ask Ayah"
            />
          </div>
        </div>
      ) : null}
    </>
  );
}
