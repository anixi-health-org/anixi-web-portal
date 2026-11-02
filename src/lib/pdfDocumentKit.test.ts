import { fitLogo, letterheadLines } from './pdfDocumentKit';

describe('letterheadLines', () => {
  it('prints clinic name, practice number, address lines and contact details, skipping blanks', () => {
    const lines = letterheadLines({
      displayName: 'Dr Riaz Garda',
      practiceName: 'Garda Cardiology',
      practiceNumberBhf: '0180030569683',
      licenseNumber: 'MP 0534463',
      officeAddress: 'Suite 302A, 24 12th Avenue, Linksfield West',
      phoneNumber: '011 647 3429',
      email: '',
      vatNumber: '4100255035',
      brandingSource: 'practice',
    });
    expect(lines.title).toBe('Garda Cardiology');
    // A clinic letterhead does not carry one doctor's HPCSA number.
    expect(lines.registration).toBe('Practice no. 0180030569683');
    expect(lines.addressLines).toEqual(['Suite 302A', '24 12th Avenue', 'Linksfield West']);
    expect(lines.contactLines).toEqual(['Tel 011 647 3429', 'VAT no. 4100255035']);
  });

  it("names the doctor and HPCSA number on a doctor's own letterhead", () => {
    const lines = letterheadLines({
      displayName: 'Dr Riaz Garda',
      practiceName: 'Garda Rooms',
      specialty: 'Cardiologist',
      licenseNumber: 'MP 0534463',
      brandingSource: 'doctor',
    });
    expect(lines.subtitle).toBe('Dr Riaz Garda, Cardiologist');
    expect(lines.registration).toBe('HPCSA MP 0534463');
  });
});

describe('fitLogo', () => {
  it('keeps the aspect ratio inside the box', () => {
    expect(fitLogo({ data: '', format: 'PNG', width: 600, height: 300 })).toEqual({ w: 42, h: 21 });
    expect(fitLogo({ data: '', format: 'PNG', width: 100, height: 200 })).toEqual({ w: 12, h: 24 });
  });
});
