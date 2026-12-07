import { moduleIsOn, readEnabledModules } from './enabledModules';

describe('enabledModules', () => {
  it('reads a string list and drops anything else', () => {
    expect(readEnabledModules(['wards', '', 1, 'adt'])).toEqual(['wards', 'adt']);
    expect(readEnabledModules(undefined)).toEqual([]);
  });

  it('treats a missing list as off', () => {
    expect(moduleIsOn(undefined, 'wards')).toBe(false);
    expect(moduleIsOn([], 'wards')).toBe(false);
    expect(moduleIsOn(['wards'], 'wards')).toBe(true);
    expect(moduleIsOn(['adt'], 'wards')).toBe(false);
  });
});