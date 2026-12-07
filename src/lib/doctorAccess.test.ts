import type { Practice } from '../types';
import type { ProfessionalProfileFormData } from '../types/doctorProfile';
import { EMPTY_PROFILE_FORM } from '../types/doctorProfile';
import {
  inheritClinicPracticeFields,
  isClinicEmployedClinician,
  isPracticeClinician,
  isOnboardingFormComplete,
  mergeDoctorWithClinicPractice,
  professionalHomePath,
  practiceModulesPath,
  usesClinicAdminPortal,
} from './doctorAccess';
import type { Doctor } from '../types';

const personalAndProfessional: ProfessionalProfileFormData = {
  ...EMPTY_PROFILE_FORM,
  title: 'Dr',
  fullName: 'Dr Jarjusey',
  gender: 'male',
  idOrPassport: 'A12345678',
  nationality: 'Gambian',
  phoneNumber: '0820000000',
  emailAddress: 'jarjuadama101@gmail.com',
  hpcsaRegistrationNumber: 'MP1234567',
  medicalSpecialty: 'General Practice',
  yearsOfExperience: '8',
};

const clinic: Practice = {
  id: 'clinic-1',
  name: 'AfriMed Hospital',
  tradingName: 'AfriMed',
  timezone: 'Africa/Casablanca',
  ownerId: 'owner-1',
  orgType: 'clinic',
  bhfPracticeNumber: 'BHF-100',
  logoUrl: 'https://cdn.example/afrimed.png',
  locations: [
    {
      id: 'loc-1',
      name: 'Main campus',
      address: '12 Long Street, Cape Town',
      type: 'hospital',
    },
  ],
  consultTypes: [],
  publicListing: { published: true, city: 'Cape Town', province: 'Western Cape' },
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('inheritClinicPracticeFields', () => {
  it('copies clinic name, timezone, BHF, address, and listing location onto the doctor form', () => {
    const inherited = inheritClinicPracticeFields(clinic);
    expect(inherited.practiceName).toBe('AfriMed');
    expect(inherited.practiceType).toBe('Hospital-based');
    expect(inherited.practiceFacility).toBe('Private Hospital');
    expect(inherited.timezone).toBe('Africa/Casablanca');
    expect(inherited.practiceNumber).toBe('BHF-100');
    expect(inherited.practiceAddress).toBe('12 Long Street, Cape Town');
    expect(inherited.city).toBe('Cape Town');
    expect(inherited.province).toBe('western cape');
    expect(inherited.logoUrl).toBe('https://cdn.example/afrimed.png');
    expect(inherited.vatNumber).toBe('');
  });
});

describe('mergeDoctorWithClinicPractice', () => {
  it('overlays clinic branding onto the physician profile', () => {
    const doctor: Doctor = {
      id: 'doc-1',
      email: 'jarju@example.test',
      displayName: 'Dr Jarjusey',
      role: 'doctor',
      practiceName: 'Old solo name',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const merged = mergeDoctorWithClinicPractice(doctor, clinic);
    expect(merged.practiceName).toBe('AfriMed');
    expect(merged.logoUrl).toBe('https://cdn.example/afrimed.png');
    expect(merged.practiceNumberBhf).toBe('BHF-100');
  });
});

describe('isOnboardingFormComplete', () => {
  it('still requires practice fields for independent doctors', () => {
    expect(isOnboardingFormComplete(personalAndProfessional)).toBe(false);
  });

  it('does not require practice fields when the clinic already owns them', () => {
    expect(
      isOnboardingFormComplete(personalAndProfessional, { inheritPracticeFromClinic: true }),
    ).toBe(true);
  });
});

describe('professionalHomePath', () => {
  it('sends marketplace partners to the partner portal', () => {
    expect(
      professionalHomePath(
        { id: '1', role: 'staff', email: 'partner@example.com', displayName: 'Partner' } as never,
        { joinIntent: 'market_partner', hasPractice: false, practiceSession: null },
      ),
    ).toBe('/partner');
  });

  it('still sends clinic staff without a practice to pending invites', () => {
    expect(
      professionalHomePath(
        { id: '2', role: 'staff', email: 'desk@clinic.com', displayName: 'Desk' } as never,
        { joinIntent: 'invite', hasPractice: false, practiceSession: null },
      ),
    ).toBe('/invites/pending');
  });
});

describe('clinic vs clinical membership', () => {
  const session = (member: Record<string, unknown>, orgType: 'clinic' | 'solo' = 'clinic') =>
    ({ practice: { ...clinic, orgType }, member }) as never;

  it('keeps clinic admins in the admin portal even when they also see patients', () => {
    const admin = session({ role: 'owner', roles: ['owner'], isClinician: false });
    expect(isPracticeClinician(admin)).toBe(false);
    expect(usesClinicAdminPortal(admin)).toBe(true);
    expect(isClinicEmployedClinician(admin)).toBe(false);

    const ownerClinician = session({ role: 'owner', roles: ['owner', 'doctor'], isClinician: true });
    expect(usesClinicAdminPortal(ownerClinician)).toBe(true);
    expect(isClinicEmployedClinician(ownerClinician)).toBe(false);
  });

  it('treats front desk as non-clinical and a private practice owner as the doctor', () => {
    expect(isPracticeClinician(session({ role: 'receptionist', roles: ['receptionist'] }))).toBe(false);
    expect(isPracticeClinician(session({ role: 'owner', roles: ['owner'] }, 'solo'))).toBe(true);
  });

  it('opens modules in the doctor portal for a solo practice', () => {
    expect(practiceModulesPath(session({ role: 'owner', roles: ['owner'] }, 'solo'))).toBe('/modules');
    expect(practiceModulesPath(session({ role: 'owner', roles: ['owner'] }))).toBe(
      '/clinic/settings/modules',
    );
  });
});
