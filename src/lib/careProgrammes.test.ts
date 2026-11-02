import { careProgrammeLabel, normalizeCareProgrammes, programmeCounts } from './careProgrammes';

describe('careProgrammes', () => {
  it('labels known and unknown programmes', () => {
    expect(careProgrammeLabel('hiv')).toBe('HIV');
    expect(careProgrammeLabel('new_programme')).toBe('new programme');
  });

  it('keeps only string ids', () => {
    expect(normalizeCareProgrammes(['diabetes', 3, '', null])).toEqual(['diabetes']);
    expect(normalizeCareProgrammes(undefined)).toEqual([]);
  });

  it('counts programmes in catalogue order', () => {
    expect(
      programmeCounts([
        { careProgrammes: ['diabetes', 'hypertension'] },
        { careProgrammes: ['hypertension'] },
        {},
      ]),
    ).toEqual([
      { id: 'hypertension', label: 'Hypertension', count: 2 },
      { id: 'diabetes', label: 'Diabetes', count: 1 },
    ]);
  });
});
