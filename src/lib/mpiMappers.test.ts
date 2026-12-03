import { identifierLabel, mapDuplicatePair, mapIdentifier, mapMerge } from './mpiMappers';

describe('mpi mappers', () => {
  it('maps an identifier without mutating the source', () => {
    const raw = {
      id: 'i1',
      system: 'practice_mrn',
      value: 'ANXAB12C-000042',
      practiceId: 'p1',
      issuer: '',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    };
    expect(mapIdentifier(raw)).toEqual({
      id: 'i1',
      system: 'practice_mrn',
      value: 'ANXAB12C-000042',
      practiceId: 'p1',
      issuer: '',
      active: true,
      createdAt: '2026-01-01T00:00:00Z',
    });
    expect(raw.system).toBe('practice_mrn');
  });

  it('maps a duplicate pair and a merge', () => {
    expect(
      mapDuplicatePair({
        patientIds: ['a', 'b'],
        names: ['Ada', 'Ada'],
        reasons: ['national_id'],
      }),
    ).toEqual({
      patientIds: ['a', 'b'],
      names: ['Ada', 'Ada'],
      reasons: ['national_id'],
    });
    expect(mapMerge({ id: 'm1', survivorId: 'a', duplicateId: 'b', reason: 'same person', undoneAt: null })).toMatchObject({
      id: 'm1',
      survivorId: 'a',
      duplicateId: 'b',
      undone: false,
    });
  });

  it('labels identifier systems', () => {
    expect(identifierLabel('practice_mrn')).toContain('MRN');
    expect(identifierLabel('national_id')).toBe('National ID');
  });
});
