import { mapFacility } from './facilityMappers';

describe('facility mappers', () => {
  it('maps a facility and its departments', () => {
    const mapped = mapFacility({
      id: 'f1',
      practiceId: 'p1',
      name: 'Main clinic',
      kind: 'clinic',
      facilityCode: 'ZA-1',
      address: '1 Loop St',
      phone: '021',
      country: 'ZA',
      timezone: 'Africa/Johannesburg',
      active: true,
      departments: [{ id: 'd1', facilityId: 'f1', name: 'Outpatients', kind: 'opd', bedCount: 0, active: true }],
    });
    expect(mapped.name).toBe('Main clinic');
    expect(mapped.departments).toHaveLength(1);
    expect(mapped.departments[0].name).toBe('Outpatients');
  });
});
