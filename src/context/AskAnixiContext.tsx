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
import { AyahDrawer } from '../components/ayah/AyahDrawer';
import { useAuth } from '../hooks/useAuth';
import { isClinicOwner, usesClinicAdminPortal } from '../lib/doctorAccess';
import { isAyahDrawerHidden } from '../lib/pageContext';
import type { AskAnixiContext } from '../services/askAnixiService';

type AskAnixiOpenOptions = {
  prompt?: string;
  context?: AskAnixiContext;
  autoSend?: boolean;
  /** Go to the full Ayah page instead of opening the drawer over the current screen. */
  fullPage?: boolean;
};

/** A prompt handed to the drawer by a button elsewhere in the portal. */
export type AyahDrawerRequest = {
  id: number;
  prompt: string;
  context: AskAnixiContext;
  autoSend: boolean;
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
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  drawerRequest: AyahDrawerRequest | null;
  consumeDrawerRequest: (id: number) => void;
};

const Ctx = createContext<AskAnixiContextValue | null>(null);

export function AskAnixiProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { practiceSession } = useAuth();
  const [context, setContext] = useState<AskAnixiContext>({});
  const [initialPrompt, setInitialPrompt] = useState('');
  const [autoSend, setAutoSend] = useState(false);
  const draftListenersRef = useRef(new Set<DraftApprovalListener>());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerRequest, setDrawerRequest] = useState<AyahDrawerRequest | null>(null);
  const drawerRequestIdRef = useRef(0);

  const openAskAnixi = useCallback(
    (options?: AskAnixiOpenOptions) => {
      const practiceId = options?.context?.practiceId ?? practiceSession?.practice?.id;
      // Ayah opens over the screen the person is on, unless the caller wants the full page
      // or this screen has no drawer (it already is Ayah, or a setup gate).
      if (!options?.fullPage && !isAyahDrawerHidden(pathname)) {
        drawerRequestIdRef.current += 1;
        setDrawerRequest({
          id: drawerRequestIdRef.current,
          prompt: options?.prompt ?? '',
          context: { ...(practiceId ? { practiceId } : {}), ...(options?.context ?? {}) },
          autoSend: options?.autoSend ?? Boolean(options?.prompt),
        });
        setDrawerOpen(true);
        return;
      }
      setContext({
        ...(practiceId ? { practiceId } : {}),
        ...(options?.context ?? {}),
      });
      setInitialPrompt(options?.prompt ?? '');
      setAutoSend(options?.autoSend ?? Boolean(options?.prompt));
      // Clinic owners and admins work in the clinic portal; ProtectedRoute sends them away from /ayah.
      const clinicPortal = isClinicOwner(practiceSession) || usesClinicAdminPortal(practiceSession);
      setDrawerOpen(false);
      navigate(clinicPortal ? '/clinic/ayah' : '/ayah');
    },
    [navigate, pathname, practiceSession],
  );

  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const consumeDrawerRequest = useCallback((id: number) => {
    setDrawerRequest((current) => (current?.id === id ? null : current));
  }, []);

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
      drawerOpen,
      openDrawer,
      closeDrawer,
      drawerRequest,
      consumeDrawerRequest,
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
      drawerOpen,
      openDrawer,
      closeDrawer,
      drawerRequest,
      consumeDrawerRequest,
    ],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <AyahDrawer />
    </Ctx.Provider>
  );
}

export function useAskAnixiOptional() {
  return useContext(Ctx);
}

export function useAskAnixi() {
  const ctx = useAskAnixiOptional();
  if (!ctx) throw new Error('useAskAnixi must be used within AskAnixiProvider');
  return ctx;
}
