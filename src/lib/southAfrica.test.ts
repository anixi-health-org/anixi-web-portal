import { normalizeSaProvince, saProvinceLabel } from './southAfrica';

describe('normalizeSaProvince', () => {
  it('accepts canonical slugs', () => {
    expect(normalizeSaProvince('gauteng')).toBe('gauteng');
  });

  it('maps legacy title-case labels from seeded listings', () => {
    expect(normalizeSaProvince('Gauteng')).toBe('gauteng');
    expect(normalizeSaProvince('Western Cape')).toBe('western cape');
  });
});

describe('saProvinceLabel', () => {
  it('returns display labels for slugs', () => {
    expect(saProvinceLabel('gauteng')).toBe('Gauteng');
  });
});
