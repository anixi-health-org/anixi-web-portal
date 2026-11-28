import {
  addPrescriptionItem,
  emptyPrescriptionItem,
  prescriptionItemPdfLine,
  formatPrescriptionBody,
  formatPrescriptionItemLine,
  itemsFromPrescriptionText,
  MAX_PRESCRIPTION_ITEMS,
  MAX_PRESCRIPTION_NAME_LENGTH,
  normalizePrescriptionItems,
  parseCodeList,
  removePrescriptionItem,
  summarizePrescriptionItems,
  toPrescriptionItem,
  updatePrescriptionItem,
  validatePrescriptionDraft,
  type PrescriptionItem,
} from './prescriptionItems';

const amlodipine: PrescriptionItem = {
  name: 'Amlodipine',
  strength: '5 mg',
  dose: '1 tablet',
  frequency: 'once daily',
  duration: '30 days',
  quantity: '30',
  repeats: '5',
  instructions: 'Take in the morning',
};

describe('prescriptionItems', () => {
  it('updates, adds and removes rows without mutating the input', () => {
    const start = [emptyPrescriptionItem()];
    const updated = updatePrescriptionItem(start, 0, 'name', 'Metformin');
    expect(start[0].name).toBe('');
    expect(updated[0].name).toBe('Metformin');
    const added = addPrescriptionItem(updated);
    expect(added).toHaveLength(2);
    expect(removePrescriptionItem(added, 0)).toEqual([emptyPrescriptionItem()]);
  });

  it('caps the number of rows', () => {
    const full = Array.from({ length: MAX_PRESCRIPTION_ITEMS }, () => emptyPrescriptionItem());
    expect(addPrescriptionItem(full)).toHaveLength(MAX_PRESCRIPTION_ITEMS);
  });

  it('drops blank rows and trims fields', () => {
    const rows = normalizePrescriptionItems([{ ...amlodipine, name: '  Amlodipine ' }, emptyPrescriptionItem()]);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('Amlodipine');
  });

  it('coerces API rows', () => {
    expect(toPrescriptionItem({ name: 'Aspirin', quantity: 28 })).toEqual({
      ...emptyPrescriptionItem(),
      name: 'Aspirin',
      quantity: '28',
    });
    expect(toPrescriptionItem(null)).toEqual(emptyPrescriptionItem());
  });

  it('parses code lists', () => {
    expect(parseCodeList('i10, E11.9;i10  ')).toEqual(['I10', 'E11.9']);
    expect(parseCodeList('')).toEqual([]);
  });

  it('validates drafts and issue', () => {
    expect(validatePrescriptionDraft([emptyPrescriptionItem()], '', '', false)).toEqual({ ok: true });
    expect(validatePrescriptionDraft([emptyPrescriptionItem()], '', '', true).ok).toBe(false);
    expect(validatePrescriptionDraft([{ ...amlodipine, name: '' }], '', '', false).ok).toBe(false);
    expect(validatePrescriptionDraft([amlodipine], 'I10', '7001234-001', true)).toEqual({ ok: true });
    const badIcd = validatePrescriptionDraft([amlodipine], 'hypertension', '', true);
    expect(badIcd.ok).toBe(false);
    const badNappi = validatePrescriptionDraft([amlodipine], '', 'abc', true);
    expect(badNappi.ok).toBe(false);
  });

  it('turns each non-empty line into a medicine name', () => {
    const items = itemsFromPrescriptionText('  Amlodipine 5 mg\n\nMetformin\n');
    expect(items).toHaveLength(2);
    expect(items[0].name).toBe('Amlodipine 5 mg');
    expect(items[0].dose).toBe('');
    expect(items[1].name).toBe('Metformin');
    const longLine = 'x'.repeat(MAX_PRESCRIPTION_NAME_LENGTH + 20);
    const capped = itemsFromPrescriptionText(longLine);
    expect(capped[0].name).toHaveLength(MAX_PRESCRIPTION_NAME_LENGTH);
    const many = itemsFromPrescriptionText(
      Array.from({ length: MAX_PRESCRIPTION_ITEMS + 2 }, (_, i) => `Med ${i}`).join('\n'),
    );
    expect(many).toHaveLength(MAX_PRESCRIPTION_ITEMS);
  });

  it('keeps directions with the medicine above instead of making them medicines', () => {
    const items = itemsFromPrescriptionText('Amlodipine 5 mg\nTake with food\n- Metformin 500 mg\nAvoid alcohol\n');
    expect(items.map((item) => item.name)).toEqual(['Amlodipine 5 mg', 'Metformin 500 mg']);
    expect(items[0].instructions).toBe('Take with food');
    expect(items[1].instructions).toBe('Avoid alcohol');
    expect(itemsFromPrescriptionText('Take with food')).toHaveLength(0);
  });

  it('formats a printable line', () => {
    expect(formatPrescriptionItemLine(amlodipine)).toBe(
      'Amlodipine 5 mg: 1 tablet once daily for 30 days. Qty 30, 5 repeats. Take in the morning',
    );
    expect(formatPrescriptionItemLine({ ...emptyPrescriptionItem(), name: 'Paracetamol', repeats: '1' })).toBe(
      'Paracetamol. 1 repeat.',
    );
  });

  it('formats the PDF body and list summary', () => {
    const metformin = { ...emptyPrescriptionItem(), name: 'Metformin', strength: '500 mg' };
    expect(formatPrescriptionBody([amlodipine, metformin], 'Review in 4 weeks')).toBe(
      [
        '1. Amlodipine 5 mg: 1 tablet once daily for 30 days. Qty 30, 5 repeats. Take in the morning',
        '2. Metformin 500 mg.',
        'Notes: Review in 4 weeks',
      ].join('\n'),
    );
    expect(summarizePrescriptionItems([amlodipine, metformin, { ...metformin, name: 'Aspirin' }])).toBe(
      'Amlodipine 5 mg, Metformin 500 mg +1 more',
    );
    expect(summarizePrescriptionItems([])).toBe('No medicines yet');
  });
});

describe('prescriptionItemPdfLine', () => {
  it('separates the medicine name from its directions', () => {
    const item = { ...emptyPrescriptionItem(), name: 'Amlodipine', strength: '5 mg', dose: '1 tablet', frequency: 'once daily', duration: '30 days', quantity: '30' };
    expect(prescriptionItemPdfLine(item)).toEqual({ name: 'Amlodipine 5 mg', detail: '1 tablet once daily for 30 days. Qty 30.' });
  });

  it('has no detail when only the name is given', () => {
    expect(prescriptionItemPdfLine({ ...emptyPrescriptionItem(), name: 'Paracetamol' })).toEqual({ name: 'Paracetamol', detail: '' });
  });
});
