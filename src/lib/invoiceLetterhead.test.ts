import {
  buildDoctorLetterheadFromUser,
  buildInvoiceLetterhead,
  buildPracticeLetterhead,
  getMissingClinicLetterheadFields,
  letterheadFromApi,
} from './invoiceLetterhead';

describe('invoice letterhead branding', () => {
  const doctor = {
    id: 'doc-1',
    displayName: 'Dr Molefe',
    licenseNumber: 'MP0123456',
    practiceNumberBhf: 'DOC-BHF',
    practiceName: 'Molefe Rooms',
    logoUrl: 'https://cdn.example/doctor-logo.png',
    officeAddress: 'Sandton',
  };

  const clinic = {
    orgType: 'clinic' as const,
    name: 'Cape Heart Clinic',
    tradingName: 'Cape Heart',
    logoUrl: 'https://cdn.example/clinic-logo.png',
    bhfPracticeNumber: 'CLINIC-BHF',
    locations: [{ address: 'Sea Point, Cape Town' }],
  };

  it('uses the doctor profile for independent / private practice', () => {
    const letterhead = buildInvoiceLetterhead({
      doctor,
      practice: { orgType: 'solo', name: 'Molefe Rooms' },
    });
    expect(letterhead.brandingSource).toBe('doctor');
    expect(letterhead.practiceName).toBe('Molefe Rooms');
    expect(letterhead.logoUrl).toBe(doctor.logoUrl);
    expect(letterhead.practiceNumberBhf).toBe('DOC-BHF');
  });

  it('uses clinic organisation branding for hospital/clinic invoices', () => {
    const letterhead = buildPracticeLetterhead(clinic, doctor, 'Dr Patel');
    expect(letterhead.brandingSource).toBe('practice');
    expect(letterhead.practiceName).toBe('Cape Heart');
    expect(letterhead.logoUrl).toBe(clinic.logoUrl);
    expect(letterhead.practiceNumberBhf).toBe('CLINIC-BHF');
    expect(letterhead.officeAddress).toBe('Sea Point, Cape Town');
    expect(letterhead.displayName).toBe('Dr Patel');
    expect(letterhead.licenseNumber).toBe('MP0123456');
  });

  it('selects clinic branding when orgType is clinic', () => {
    const letterhead = buildInvoiceLetterhead({ doctor, practice: clinic });
    expect(letterhead.brandingSource).toBe('practice');
    expect(letterhead.logoUrl).toBe(clinic.logoUrl);
  });

  it('falls back to the treating doctor name for independent letterhead', () => {
    expect(buildDoctorLetterheadFromUser(doctor).displayName).toBe('Dr Molefe');
  });

  it('requires clinic logo, name, and address', () => {
    expect(
      getMissingClinicLetterheadFields({
        id: 'p1',
        name: '',
        timezone: 'Africa/Johannesburg',
        ownerId: 'o1',
        orgType: 'clinic',
        locations: [],
        consultTypes: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      }).map((field) => field.key)
    ).toEqual(['logoUrl', 'practiceName', 'officeAddress']);
  });
});

describe('letterheadFromApi', () => {
  it('keeps the doctor own branding and marks it resolved so PDFs do not re-brand it', () => {
    const letterhead = letterheadFromApi(
      {
        source: 'doctor',
        doctorId: 'doc-1',
        displayName: 'Dr Naidoo',
        logoUrl: 'https://api.example/logo.png',
        practiceName: 'Sunrise Clinic',
        officeAddress: '1 Main Rd',
        practiceNumberBhf: '0123456',
        vatNumber: '',
      },
      'Dr K Naidoo',
    );
    expect(letterhead).toMatchObject({
      doctorId: 'doc-1',
      displayName: 'Dr K Naidoo',
      brandingSource: 'doctor',
      resolved: true,
      logoUrl: 'https://api.example/logo.png',
      practiceName: 'Sunrise Clinic',
      practiceNumberBhf: '0123456',
    });
    expect(letterhead.vatNumber).toBeUndefined();
  });

  it('maps an inherited clinic letterhead without a logo', () => {
    const letterhead = letterheadFromApi({ source: 'practice', doctorId: 'doc-1', logoUrl: null, practiceName: 'Sunrise' });
    expect(letterhead.brandingSource).toBe('practice');
    expect(letterhead.logoUrl).toBeUndefined();
    expect(letterhead.displayName).toBe('Clinician');
  });
});

describe('letterheadFromApi logo and footer', () => {
  it('keeps the embedded logo, website and footer line', () => {
    const letterhead = letterheadFromApi({
      source: 'practice',
      doctorId: 'doc-1',
      logoDataUrl: 'data:image/png;base64,AAAA',
      website: 'garda.test',
      documentFooter: 'Thank you',
    });
    expect([letterhead.logoDataUrl, letterhead.website, letterhead.documentFooter]).toEqual([
      'data:image/png;base64,AAAA',
      'garda.test',
      'Thank you',
    ]);
  });
});
