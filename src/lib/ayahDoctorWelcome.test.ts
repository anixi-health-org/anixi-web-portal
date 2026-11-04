import {
  applyDoctorWelcomeWhenIdle,
  ayahDoctorWelcomeContent,
} from './ayahDoctorWelcome';
import { AYAH_WELCOME_MESSAGE_ID } from './ayahDoctorWelcome';
import type { StoredAyahMessage } from './ayahChatStorage';

describe('ayahDoctorWelcomeContent', () => {
  it('uses practice timezone for greeting when provided', () => {
    const at = new Date('2026-03-02T18:31:00.000Z');
    const content = ayahDoctorWelcomeContent({
      greeting: 'Good evening',
      displayName: 'Dr Adama Jarjusey',
      practiceRoles: ['doctor'],
    });
    expect(content).toContain('Good evening, Dr. Adama');
    expect(content).toContain('clinical copilot');
    expect(content).not.toContain('Clinic operations');
  });
});

describe('applyDoctorWelcomeWhenIdle', () => {
  const welcome: StoredAyahMessage = {
    id: AYAH_WELCOME_MESSAGE_ID,
    role: 'assistant',
    content: 'Good evening, Dr. Adama.',
    time: '8:31 PM',
  };

  it('replaces stale welcome when the user has not replied', () => {
    const stale: StoredAyahMessage[] = [
      {
        id: AYAH_WELCOME_MESSAGE_ID,
        role: 'assistant',
        content: 'Good morning, there.',
        time: '9:00 AM',
      },
    ];
    expect(applyDoctorWelcomeWhenIdle(stale, welcome)).toEqual([welcome]);
  });

  it('preserves the thread after the user has sent a message', () => {
    const thread: StoredAyahMessage[] = [
      welcome,
      { id: 'u1', role: 'user', content: 'Hello', time: '9:01 AM' },
    ];
    expect(applyDoctorWelcomeWhenIdle(thread, welcome)).toEqual(thread);
  });
});
