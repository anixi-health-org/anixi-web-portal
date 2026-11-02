import {
  formatSaClinicLineDetails,
  invoiceTotals,
  resolveSaClinicIcd10Cell,
  splitLineCode,
} from './saClinicDocumentPdf';
import type { Invoice, InvoiceLineItem } from '../types';

describe('saClinicDocumentPdf formatters', () => {
  it('formats tariff lines like the clinic sample', () => {
    const item: InvoiceLineItem = {
      description: 'Consultation/visit',
      quantity: 1,
      amount: 1240,
      procedureCode: '0190',
    };
    expect(formatSaClinicLineDetails(item)).toBe('0190 Consultation/visit');
  });

  it('defaults consultation lines to 0190 when code missing', () => {
    expect(
      formatSaClinicLineDetails({
        description: 'Consultation',
        quantity: 1,
        amount: 100,
      }),
    ).toBe('0190 Consultation/visit');
  });

  it('prefers line ICD-10 then invoice diagnosis list', () => {
    const invoice = { diagnosisCodes: ['I10'] } as Invoice;
    expect(
      resolveSaClinicIcd10Cell(
        { description: 'x', quantity: 1, amount: 1, icd10Code: 'E11' },
        invoice,
      ),
    ).toBe('E11');
    expect(
      resolveSaClinicIcd10Cell({ description: 'x', quantity: 1, amount: 1 }, invoice),
    ).toBe('I10');
  });
});

describe('invoice layout helpers', () => {
  it('splits tariff and NAPPI codes into their own column', () => {
    expect(splitLineCode({ description: 'Adult Electrodes (12)', quantity: 12, amount: 8.5, nappiCode: '114127001' })).toEqual({
      code: 'NAPPI 114127001',
      description: 'Adult Electrodes (12)',
    });
    expect(splitLineCode({ description: 'Consultation', quantity: 1, amount: 1 })).toEqual({
      code: '0190',
      description: 'Consultation/visit',
    });
  });

  it('shows a balance due until the invoice is paid', () => {
    const base = { lineItems: [{ description: 'x', quantity: 2, amount: 100 }], vatRate: 0.15, totalAmount: 230 };
    expect(invoiceTotals({ ...base, status: 'issued' } as unknown as Invoice)).toMatchObject({
      subtotal: 200,
      vat: 30,
      total: 230,
      balance: 230,
    });
    expect(invoiceTotals({ ...base, status: 'paid' } as unknown as Invoice).balance).toBe(0);
  });
});
