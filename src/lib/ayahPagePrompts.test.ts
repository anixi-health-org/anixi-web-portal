import { BILLING_CODES_PROMPT, claimAskPrompt, labsAskPrompt, shiftAskPrompt } from './ayahPagePrompts';
import { CLINIC_ADMIN_COMMANDS, PATIENT_COMMANDS, PRACTICE_COMMANDS } from './ayahCommands';

describe('Ask Ayah prompts on clinic work screens', () => {
  it('names the real billing tool, never search-icd10', () => {
    expect(BILLING_CODES_PROMPT).toContain('suggest-billing-codes');
    expect(BILLING_CODES_PROMPT).not.toContain('search-icd10');
    expect(claimAskPrompt({ invoiceId: 'inv-1' })).toContain('suggest-billing-codes');
    const all = JSON.stringify([PRACTICE_COMMANDS, PATIENT_COMMANDS, CLINIC_ADMIN_COMMANDS]);
    expect(all).not.toContain('search-icd10');
  });

  it('names the selected lab report, or the whole list when none is open', () => {
    expect(labsAskPrompt(null)).toMatch(/^Review the open lab reports\./);
    expect(labsAskPrompt({ id: 'r1', patientName: 'Thandi M' })).toMatch(/^Review lab report r1 for Thandi M\./);
    expect(labsAskPrompt({ id: 'r1', patientName: null })).toMatch(/^Review lab report r1\./);
  });

  it('names the claim and its invoice', () => {
    expect(claimAskPrompt({ invoiceId: 'inv-1', invoiceNumber: 'INV-0042', claimId: 'c-9' })).toContain(
      'claim c-9 (invoice INV-0042)',
    );
    expect(claimAskPrompt({ invoiceId: 'inv-1', invoiceNumber: null, claimId: null })).toContain('invoice inv-1');
  });

  it('names the shift', () => {
    expect(shiftAskPrompt('s-7')).toContain('shift s-7');
  });

  it('uses no em dashes', () => {
    for (const text of [BILLING_CODES_PROMPT, labsAskPrompt(null), claimAskPrompt({ invoiceId: 'x' }), shiftAskPrompt('s')]) {
      expect(text).not.toContain(String.fromCharCode(0x2014));
    }
  });
});
