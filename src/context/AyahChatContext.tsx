import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '../hooks/useAuth';
import { normalizeMemberRoles } from '../lib/practiceRoles';
import type { PracticeRole } from '../types';
import {
  applyDoctorWelcomeWhenIdle,
  buildAyahDoctorWelcomeMessage,
  isLegacyAutoBriefSession,
} from '../lib/ayahDoctorWelcome';
import { resolvePracticeMemberDisplayName } from '../lib/practiceMemberDisplay';
import { formatAyahMessageContent } from '../lib/formatAyahReply';
import { loadAyahChat, saveAyahChat, type StoredAyahMessage } from '../lib/ayahChatStorage';

type AyahChatContextValue = {
  messages: StoredAyahMessage[];
  hydrated: boolean;
  setMessages: React.Dispatch<React.SetStateAction<StoredAyahMessage[]>>;
  resetToWelcome: (options?: { displayName?: string; patientName?: string }) => void;
};

const AyahChatContext = createContext<AyahChatContextValue | null>(null);

function sanitizeMessages(messages: StoredAyahMessage[]): StoredAyahMessage[] {
  return messages.map((message) => ({
    ...message,
    content: formatAyahMessageContent(message.role, message.content),
  }));
}

export function AyahChatProvider({ children }: { children: ReactNode }) {
  const { user, practiceSession } = useAuth();
  const practiceMember = practiceSession?.member;
  const memberRolesKey = practiceMember?.roles?.join(',') ?? '';
  const practiceRoles = useMemo((): PracticeRole[] => {
    if (!practiceMember) return [];
    return normalizeMemberRoles(practiceMember.role, practiceMember.roles);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uid + role + roles key
  }, [practiceMember?.uid, practiceMember?.role, memberRolesKey]);
  const practiceTimezone =
    practiceSession?.practice?.timezone?.trim() || 'Africa/Johannesburg';
  const memberDisplayName = useMemo(
    () =>
      resolvePracticeMemberDisplayName({
        userDisplayName: user?.displayName,
        memberDisplayName: practiceMember?.displayName,
        memberEmail: practiceMember?.email,
        userEmail: user?.email,
      }),
    [
      practiceMember?.displayName,
      practiceMember?.email,
      user?.displayName,
      user?.email,
    ],
  );
  const [messages, setMessages] = useState<StoredAyahMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const resetToWelcome = useCallback(
    (options?: { displayName?: string; patientName?: string }) => {
      setMessages([
        buildAyahDoctorWelcomeMessage({
          displayName: options?.displayName ?? memberDisplayName,
          patientName: options?.patientName,
          practiceRoles,
          timeZone: practiceTimezone,
        }),
      ]);
    },
    [memberDisplayName, practiceRoles, practiceTimezone],
  );

  useEffect(() => {
    if (!user?.id) {
      setMessages([]);
      setHydrated(false);
      return;
    }

    const loaded = sanitizeMessages(loadAyahChat(user.id));
    const welcome = buildAyahDoctorWelcomeMessage({
      displayName: memberDisplayName,
      practiceRoles,
      timeZone: practiceTimezone,
    });
    if (loaded.length === 0 || isLegacyAutoBriefSession(loaded)) {
      setMessages([welcome]);
    } else {
      setMessages(applyDoctorWelcomeWhenIdle(loaded, welcome));
    }
    setHydrated(true);
  }, [memberDisplayName, practiceRoles, practiceTimezone, user?.id]);

  useEffect(() => {
    if (!user?.id || !hydrated) return;
    saveAyahChat(user.id, messages);
  }, [messages, user?.id, hydrated]);

  const value = useMemo(
    () => ({
      messages,
      hydrated,
      setMessages,
      resetToWelcome,
    }),
    [messages, hydrated, resetToWelcome],
  );

  return <AyahChatContext.Provider value={value}>{children}</AyahChatContext.Provider>;
}

export function useAyahChat() {
  const ctx = useContext(AyahChatContext);
  if (!ctx) {
    throw new Error('useAyahChat must be used within AyahChatProvider');
  }
  return ctx;
}
