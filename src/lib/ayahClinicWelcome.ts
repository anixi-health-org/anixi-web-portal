import type { PracticeRole } from '../types';
import type { StoredAyahMessage } from './ayahChatStorage';
import {
  AYAH_WELCOME_MESSAGE_ID,
  ayahChatHasUserMessages,
} from './ayahDoctorWelcome';
import { formatClockTime, getTimeGreeting } from './greeting';
import { practiceMemberGreetingLabel } from './practiceMemberDisplay';

export function ayahClinicWelcomeContent(options: {
  displayName?: string;
  practiceRoles?: PracticeRole[];
  practiceName?: string;
  timeZone?: string;
  greeting?: string;
  at?: Date;
}): string {
  const greeting = options.greeting ?? getTimeGreeting(options.at ?? new Date(), options.timeZone);
  const nameLabel = practiceMemberGreetingLabel(options.displayName, options.practiceRoles ?? []);
  const place = (options.practiceName || '').trim();
  const scope = place ? ` for ${place}` : '';
  return `${greeting}, ${nameLabel}. I'm Ayah${scope} — I can help with roster, team, schedule, rooms, billing, and more. Ready when you are.`;
}

export function buildAyahClinicWelcomeMessage(options: {
  displayName?: string;
  practiceRoles?: PracticeRole[];
  practiceName?: string;
  timeZone?: string;
  at?: Date;
}): StoredAyahMessage {
  return {
    id: AYAH_WELCOME_MESSAGE_ID,
    role: 'assistant',
    content: ayahClinicWelcomeContent(options),
    time: formatClockTime(options.at ?? new Date(), options.timeZone),
  };
}

/** Refresh the auto welcome when the user has not sent a message yet (keeps greeting in sync). */
export function applyClinicWelcomeWhenIdle(
  messages: StoredAyahMessage[],
  welcome: StoredAyahMessage,
): StoredAyahMessage[] {
  if (ayahChatHasUserMessages(messages)) return messages;
  const rest = messages.filter((message) => message.id !== AYAH_WELCOME_MESSAGE_ID);
  return [welcome, ...rest];
}
