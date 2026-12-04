import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { isClinicOwner, usesClinicAdminPortal } from '../lib/doctorAccess';
import { derivePageContext, withPageIds } from '../lib/pageContext';
import type { AskAnixiContext, PageContextIds } from '../services/askAnixiService';

type AskAnixiOpenOptions = {
  prompt?: string;
  context?: AskAnixiContext;
  autoSend?: boolean;
  /** The record selected on the screen, added to the screen's own ids in `pageContext`. */
  pageIds?: PageContextIds;
};

export type ResolvedDoctorDraft = {
  draftId: string;
  type: string;
  preview: string;
  payload: Record<string, unknown>;
  patientId?: string | null;
  appointmentId?: string | null;
};

type DraftApprovalListener = (draft: ResolvedDoctorDraft) => void;

type AskAnixiContextValue = {
  context: AskAnixiContext;
  initialPrompt: string;
  autoSend: boolean;
  openAskAnixi: (options?: AskAnixiOpenOptions) => void;
  setContext: (context: AskAnixiContext) => void;
  clearSessionPrompt: () => void;
  subscribeDraftApproved: (listener: DraftApprovalListener) => () => void;
  notifyDraftApproved: (draft: ResolvedDoctorDraft) => void;
};

const Ctx = createContext<AskAnixiContextValue | null>(null);

export function AskAnixiProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { practiceSession } = useAuth();
  const [context, setContext] = useState<AskAnixiContext>({});
  const [initialPrompt, setInitialPrompt] = useState('');
  const [autoSend, setAutoSend] = useState(false);
  const draftListenersRef = useRef(new Set<DraftApprovalListener>());

  const openAskAnixi = useCallback(
    (options?: AskAnixiOpenOptions) => {
      const practiceId = options?.context?.practiceId ?? practiceSession?.practice?.id;
      // Ayah opens on the full page, knowing which screen the person came from.
      const merged: AskAnixiContext = {
        ...(practiceId ? { practiceId } : {}),
        pageContext: derivePageContext(location.pathname, location.search),
        ...(options?.context ?? {}),
      };
      setContext(
        options?.pageIds && merged.pageContext
          ? { ...merged, pageContext: withPageIds(merged.pageContext, options.pageIds) }
          : merged,
      );
      setInitialPrompt(options?.prompt ?? '');
      setAutoSend(options?.autoSend ?? Boolean(options?.prompt));
      // Clinic owners and admins work in the clinic portal; ProtectedRoute sends them away from /ayah.
      const clinicPortal = isClinicOwner(practiceSession) || usesClinicAdminPortal(practiceSession);
      navigate(clinicPortal ? '/clinic/ayah' : '/ayah');
    },
    [location.pathname, location.search, navigate, practiceSession],
  );

  const setAskContext = useCallback((next: AskAnixiContext) => {
    setContext(next);
  }, []);

  const clearSessionPrompt = useCallback(() => {
    setInitialPrompt('');
    setAutoSend(false);
  }, []);

  const subscribeDraftApproved = useCallback((listener: DraftApprovalListener) => {
    draftListenersRef.current.add(listener);
    return () => {
      draftListenersRef.current.delete(listener);
    };
  }, []);

  const notifyDraftApproved = useCallback((draft: ResolvedDoctorDraft) => {
    draftListenersRef.current.forEach((listener) => listener(draft));
  }, []);

  const value = useMemo(
    () => ({
      context,
      initialPrompt,
      autoSend,
      openAskAnixi,
      setContext: setAskContext,
      clearSessionPrompt,
      subscribeDraftApproved,
      notifyDraftApproved,
    }),
    [
      context,
      initialPrompt,
      autoSend,
      openAskAnixi,
      setAskContext,
      clearSessionPrompt,
      subscribeDraftApproved,
      notifyDraftApproved,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAskAnixiOptional() {
  return useContext(Ctx);
}

export function useAskAnixi() {
  const ctx = useAskAnixiOptional();
  if (!ctx) throw new Error('useAskAnixi must be used within AskAnixiProvider');
  return ctx;
}
