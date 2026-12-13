import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import {
  loginProfessional,
  completeProfessionalMfa,
  logoutDoctor,
  getCurrentProfessionalFromSession,
} from '../services/authService';
import {
  SessionUnavailableError,
  djangoGetMe,
  onSessionEnded,
  readClinicOnboardingComplete,
  storedSessionUserId,
} from '../services/djangoApiService';
import { clearRecentPatients } from '../services/recentPatientsService';
import { getOfflinePatientStore } from '../services/offlinePatientStore';
import { loadDjangoPracticeSession } from '../services/djangoPracticeSession';
import type { PracticeSession, ProfessionalUser } from '../types';
import { AuthRole, JoinPath, parseJoinPath } from '../types/auth';

export type AuthContextType = {
  user: ProfessionalUser | null;
  practiceSession: PracticeSession | null;
  joinIntent: JoinPath | null;
  clinicOnboardingComplete: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, role?: AuthRole) => Promise<ProfessionalUser | null>;
  completeMfaLogin: (mfaToken: string, code: string, role?: AuthRole) => Promise<ProfessionalUser | null>;
  logout: () => Promise<void>;
  refreshPracticeSession: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const readUserFlags = async (): Promise<{
  joinIntent: JoinPath | null;
  clinicOnboardingComplete: boolean;
}> => {
  try {
    const me = await djangoGetMe();
    if (!me) return { joinIntent: null, clinicOnboardingComplete: false };
    const userId = String(me.id ?? '');
    return {
      joinIntent: parseJoinPath(typeof me.joinIntent === 'string' ? me.joinIntent : null),
      clinicOnboardingComplete:
        Boolean(me.clinicOnboardingComplete ?? me.clinic_onboarding_complete) ||
        (userId ? readClinicOnboardingComplete(userId) : false),
    };
  } catch {
    return { joinIntent: null, clinicOnboardingComplete: false };
  }
};

const shouldLoadPracticeSession = (user: ProfessionalUser | null): boolean =>
  Boolean(user && (user.role === 'doctor' || user.role === 'staff'));

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<ProfessionalUser | null>(null);
  const [practiceSession, setPracticeSession] = useState<PracticeSession | null>(null);
  const [joinIntent, setJoinIntent] = useState<JoinPath | null>(null);
  const [clinicOnboardingComplete, setClinicOnboardingComplete] = useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const syncSessionForUser = async (professional: ProfessionalUser | null) => {
    if (!professional) {
      setUser(null);
      setPracticeSession(null);
      setJoinIntent(null);
      setClinicOnboardingComplete(false);
      return;
    }

    setUser(professional);
    const flagsPromise = readUserFlags();

    const sessionPromise = shouldLoadPracticeSession(professional)
      ? loadDjangoPracticeSession(professional.id).catch(() => null)
      : Promise.resolve(null);

    const [flags, session] = await Promise.all([flagsPromise, sessionPromise]);
    setJoinIntent(flags.joinIntent);
    setClinicOnboardingComplete(flags.clinicOnboardingComplete);
    setPracticeSession(session);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      try {
        // A deploy or brief outage should not sign people out: retry before giving up.
        let professional: ProfessionalUser | null = null;
        for (let attempt = 0; ; attempt += 1) {
          try {
            professional = await getCurrentProfessionalFromSession();
            break;
          } catch (err) {
            if (!(err instanceof SessionUnavailableError) || attempt >= 3 || cancelled) throw err;
            await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
          }
        }
        if (cancelled) return;
        await syncSessionForUser(professional);
      } catch (err) {
        console.error('[AuthContext] session bootstrap failed:', err);
        if (!cancelled) await syncSessionForUser(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // A refused refresh cookie ends the session here. ProtectedRoute then opens /login.
  // Logout is not called: the access token is already cleared, and logout would hit the API again.
  useEffect(() => {
    return onSessionEnded(() => {
      setUser(null);
      setPracticeSession(null);
      setJoinIntent(null);
      setClinicOnboardingComplete(false);
      setIsLoading(false);
    });
  }, []);

  // Every tab shares the stored tokens. When another tab signs in as someone else or signs
  // out, this tab would keep showing the old account while its requests go out as the new
  // one (a clinic admin screen saving as a doctor gets "Forbidden"), so reload to match.
  useEffect(() => {
    if (!user) return undefined;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== 'anixi_jwt_access') return;
      if (storedSessionUserId() !== String(user.id)) window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [user]);

  const login = async (
    email: string,
    password: string,
    role?: AuthRole,
  ): Promise<ProfessionalUser | null> => {
    setIsLoading(true);
    try {
      const professional = await loginProfessional(email, password, role);
      await syncSessionForUser(professional);
      return professional;
    } finally {
      setIsLoading(false);
    }
  };

  const completeMfaLogin = async (
    mfaToken: string,
    code: string,
    role?: AuthRole,
  ): Promise<ProfessionalUser | null> => {
    setIsLoading(true);
    try {
      const professional = await completeProfessionalMfa(mfaToken, code, role);
      await syncSessionForUser(professional);
      return professional;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    setIsLoading(true);
    const doctorId = user?.id;
    const practiceId = practiceSession?.practice?.id ?? null;
    try {
      await logoutDoctor();
      // Patient names and emails must not stay on a shared clinic computer after sign-out.
      clearRecentPatients();
      if (doctorId) {
        try {
          await getOfflinePatientStore().purgeDoctorScope(doctorId, practiceId);
        } catch (error) {
          console.warn('[auth] Failed to purge offline patient cache on logout', error);
        }
      }
      await syncSessionForUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const refreshPracticeSession = async (): Promise<void> => {
    if (!user || !shouldLoadPracticeSession(user)) return;
    try {
      const session = await loadDjangoPracticeSession(user.id);
      setPracticeSession(session);
    } catch {
      setPracticeSession(null);
    }
    const flags = await readUserFlags();
    setJoinIntent(flags.joinIntent);
    setClinicOnboardingComplete(flags.clinicOnboardingComplete);
  };

  const refreshUser = async (): Promise<void> => {
    const professional = await getCurrentProfessionalFromSession();
    await syncSessionForUser(professional);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        practiceSession,
        joinIntent,
        clinicOnboardingComplete,
        isLoading,
        isAuthenticated: !!user,
        login,
        completeMfaLogin,
        logout,
        refreshPracticeSession,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
