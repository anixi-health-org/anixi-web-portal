import { applyClinicWelcomeWhenIdle, ayahClinicWelcomeContent } from './ayahClinicWelcome';
import { AYAH_WELCOME_MESSAGE_ID } from './ayahDoctorWelcome';
import type { StoredAyahMessage } from './ayahChatStorage';

describe('ayahClinicWelcomeContent', () => {
  it('uses the member name, practice, and time-of-day in the practice timezone', () => {
    const at = new Date('2026-03-02T18:31:00.000Z');
    const content = ayahClinicWelcomeContent({
      displayName: 'Dr Adama Jarjusey',
      practiceRoles: ['owner', 'doctor'],
      practiceName: 'Dr. Garda Cardiology Practice',
      timeZone: 'Africa/Johannesburg',
      greeting: 'Good evening',
      at,
    });
    expect(content).toContain('Good evening, Dr. Adama');
    expect(content).toContain('Dr. Garda Cardiology Practice');
    expect(content).not.toContain('Clinic operations');
  });
});

describe('applyClinicWelcomeWhenIdle', () => {
  const welcome: StoredAyahMessage = {
    id: AYAH_WELCOME_MESSAGE_ID,
    role: 'assistant',
    content: 'Good evening, Dr. Adama.',
    time: '8:31 PM',
  };

  it('replaces a stale welcome when the user has not replied', () => {
    const stale: StoredAyahMessage[] = [
      {
        id: AYAH_WELCOME_MESSAGE_ID,
        role: 'assistant',
        content: 'Good morning, Clinic.',
        time: '9:00 AM',
      },
    ];
    expect(applyClinicWelcomeWhenIdle(stale, welcome)).toEqual([welcome]);
  });

  it('leaves the thread alone after the user has sent a message', () => {
    const thread: StoredAyahMessage[] = [
      {
        id: AYAH_WELCOME_MESSAGE_ID,
        role: 'assistant',
        content: 'Good morning, Clinic.',
        time: '9:00 AM',
      },
      { id: 'u1', role: 'user', content: 'Hello', time: '9:01 AM' },
    ];
    expect(applyClinicWelcomeWhenIdle(thread, welcome)).toEqual(thread);
  });
});
