import {
  missingDependencies,
  modulesForType,
  optionalOffCount,
  suggestedModules,
  type ExplorerModule,
} from './moduleExplorer';

const catalogue: ExplorerModule[] = [
  { key: 'patients', name: 'Patients', category: 'core', required: true, status: 'active', defaultFor: [] },
  {
    key: 'front_desk',
    name: 'Front desk',
    category: 'clinic',
    required: false,
    status: 'active',
    defaultFor: ['solo', 'clinic', 'hospital'],
  },
  {
    key: 'imaging',
    name: 'Imaging',
    category: 'clinic',
    required: false,
    status: 'off',
    defaultFor: [],
  },
  {
    key: 'adt',
    name: 'Admissions and beds',
    category: 'hospital',
    required: false,
    status: 'off',
    defaultFor: ['hospital'],
  },
  {
    key: 'wards',
    name: 'Wards',
    category: 'hospital',
    required: false,
    status: 'off',
    dependsOn: ['adt', 'patients'],
    defaultFor: ['hospital'],
  },
  {
    key: 'screening',
    name: 'Screening',
    category: 'public_health',
    required: false,
    status: 'off',
    defaultFor: [],
  },
];

describe('modulesForType', () => {
  it('shows a clinic the clinic defaults and hides hospital modules', () => {
    const { suggested, more } = modulesForType(catalogue, 'clinic', 'optional');
    expect(suggested.map((item) => item.key)).toEqual(['front_desk']);
    expect(more.map((item) => item.key)).toEqual(['imaging', 'screening']);
  });

  it('shows hospital modules only while browsing Hospital', () => {
    const clinic = modulesForType(catalogue, 'clinic', 'hospital');
    expect(clinic.suggested).toEqual([]);
    expect(clinic.more).toEqual([]);

    const hospital = modulesForType(catalogue, 'hospital', 'hospital');
    expect(hospital.suggested.map((item) => item.key)).toEqual(['adt', 'wards']);
    expect(hospital.more).toEqual([]);
  });

  it('keeps a category tab inside the type view', () => {
    const { suggested, more } = modulesForType(catalogue, 'hospital', 'clinic');
    expect(suggested.map((item) => item.key)).toEqual(['front_desk']);
    expect(more.map((item) => item.key)).toEqual(['imaging']);
  });

  it('counts only modules that are off', () => {
    expect(optionalOffCount(catalogue, 'clinic')).toBe(2);
    expect(optionalOffCount(catalogue, 'hospital')).toBe(4);
  });
});

describe('suggestedModules', () => {
  it('uses the server defaults and leaves out modules every clinic has', () => {
    expect(suggestedModules(catalogue, 'solo').map((item) => item.key)).toEqual(['front_desk']);
    expect(suggestedModules(catalogue, 'hospital').map((item) => item.key)).toEqual([
      'front_desk',
      'adt',
      'wards',
    ]);
  });
});

describe('missingDependencies', () => {
  it('names dependencies that are still off and skips modules that are always on', () => {
    expect(missingDependencies(catalogue, 'wards').map((item) => item.name)).toEqual([
      'Admissions and beds',
    ]);
    expect(missingDependencies(catalogue, 'front_desk')).toEqual([]);
  });
});
