import type { PracticeRole } from '../types';
import type { StoredAyahMessage } from './ayahChatStorage';
import { formatClockTime, getTimeGreeting } from './greeting';
import { practiceMemberGreetingLabel } from './practiceMemberDisplay';

export const AYAH_WELCOME_MESSAGE_ID = 'welcome';

export function ayahChatHasUserMessages(messages: StoredAyahMessage[]): boolean {
  return messages.some((message) => message.role === 'user');
}

export function ayahDoctorGreeting(timeZone?: string, at: Date = new Date()): string {
  return getTimeGreeting(at, timeZone);
}

export function ayahDoctorWelcomeContent(options: {
  greeting?: string;
  displayName?: string;
  patientName?: string;
  practiceRoles?: PracticeRole[];
}): string {
  const greeting = options.greeting ?? ayahDoctorGreeting();
  const roles = options.practiceRoles ?? [];
  const nameLabel = practiceMemberGreetingLabel(options.displayName, roles);
  if (options.patientName) {
    const patientFirst = options.patientName.trim().split(/\s+/)[0];
    return `${greeting}, ${nameLabel}. I'm Ayah. I can help you prepare for ${patientFirst}, review the chart, or draft notes — just tell me what you need when you're ready.`;
  }
  return `${greeting}, ${nameLabel}. I'm Ayah, your clinical copilot. Ask about your panel, a patient, or today's visits — I'm here whenever you need me.`;
}

export function buildAyahDoctorWelcomeMessage(options: {
  displayName?: string;
  patientName?: string;
  practiceRoles?: PracticeRole[];
  timeZone?: string;
  at?: Date;
}): StoredAyahMessage {
  const at = options.at ?? new Date();
  return {
    id: AYAH_WELCOME_MESSAGE_ID,
    role: 'assistant',
    content: ayahDoctorWelcomeContent({
      ...options,
      greeting: options.timeZone ? getTimeGreeting(at, options.timeZone) : undefined,
    }),
    time: formatClockTime(at, options.timeZone),
  };
}

export function isAyahWelcomeMessage(message: StoredAyahMessage): boolean {
  return message.id === AYAH_WELCOME_MESSAGE_ID;
}

/** Sessions that only contain an auto-generated morning briefing (pre-welcome UX). */
/** Refresh the auto welcome when the user has not sent a message yet (keeps greeting in sync). */
export function applyDoctorWelcomeWhenIdle(
  messages: StoredAyahMessage[],
  welcome: StoredAyahMessage,
): StoredAyahMessage[] {
  if (ayahChatHasUserMessages(messages)) return messages;
  const rest = messages.filter((message) => message.id !== AYAH_WELCOME_MESSAGE_ID);
  return [welcome, ...rest];
}

export function isLegacyAutoBriefSession(messages: StoredAyahMessage[]): boolean {
  if (messages.length === 0) return false;
  if (messages.some((message) => message.role === 'user')) return false;
  if (messages.every(isAyahWelcomeMessage)) return false;

  const assistantText = messages
    .filter((message) => message.role === 'assistant')
    .map((message) => message.content)
    .join('\n')
    .trim();
  if (!assistantText) return false;

  return (
    /practice briefing/i.test(assistantText) ||
    (/\bTODAY\b/.test(assistantText) &&
      /\b(ATTENTION|UPCOMING|NEEDS YOU)\b/.test(assistantText))
  );
}
