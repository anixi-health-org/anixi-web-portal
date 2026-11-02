import {
  memberUsesDoctorHonorific,
  practiceMemberGreetingLabel,
  practiceMemberHeaderLabel,
  practiceMemberSubtitle,
  resolvePracticeMemberDisplayName,
  workspaceRoleSubtitle,
} from './practiceMemberDisplay';

describe('practiceMemberDisplay', () => {
  it('shows practice role labels instead of Physician', () => {
    expect(practiceMemberSubtitle(['clinical_associate'])).toBe('Clinical Associate');
    expect(practiceMemberSubtitle(['receptionist', 'content_creator'])).toBe(
      'Receptionist, Content Creator',
    );
  });

  it('skips placeholder account labels when resolving a personal name', () => {
    expect(
      resolvePracticeMemberDisplayName({
        userDisplayName: 'Clinic',
        memberDisplayName: 'Dr Adama Jarjusey',
      }),
    ).toBe('Dr Adama Jarjusey');
    expect(
      resolvePracticeMemberDisplayName({
        userDisplayName: 'Clinic',
        userEmail: 'adama.jarjusey@example.com',
      }),
    ).toBe('Adama Jarjusey');
  });

  it('uses Dr honorific only for doctor and locum roles', () => {
    expect(memberUsesDoctorHonorific(['clinical_associate'])).toBe(false);
    expect(memberUsesDoctorHonorific(['doctor'])).toBe(true);
    expect(practiceMemberHeaderLabel('Amina Fall', ['clinical_associate'])).toBe('Amina');
    expect(practiceMemberHeaderLabel('Amina Fall', ['doctor'])).toBe('Dr. Amina');
    expect(practiceMemberGreetingLabel('Amina Fall', ['nurse'])).toBe('Amina');
    expect(practiceMemberGreetingLabel('Amina Fall', ['doctor'])).toBe('Dr. Amina');
  });
});

describe('workspaceRoleSubtitle', () => {
  it('shows the role for the workspace the user is in', () => {
    expect(workspaceRoleSubtitle(['owner', 'doctor'], 'clinic', 'AfriMed Clinic')).toBe('Owner · AfriMed Clinic');
    expect(workspaceRoleSubtitle(['owner', 'doctor'], 'clinical', 'AfriMed Clinic')).toBe('Doctor · AfriMed Clinic');
  });

  it('labels an owner marked as clinician in the clinical workspace', () => {
    expect(workspaceRoleSubtitle(['owner'], 'clinical', 'AfriMed', { isClinician: true })).toBe('Clinician · AfriMed');
  });

  it('falls back to all roles and handles no practice name', () => {
    expect(workspaceRoleSubtitle(['receptionist'], 'clinical')).toBe('Receptionist');
    expect(workspaceRoleSubtitle([], 'clinic', 'X')).toBeNull();
  });
});
