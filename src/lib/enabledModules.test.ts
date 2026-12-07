import { moduleIsOn, moduleScreenVisible, readEnabledModules } from './enabledModules';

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

  it('keeps every screen for a doctor without a practice, and gates inside one', () => {
    expect(moduleScreenVisible(false, undefined, 'ayah_clinician')).toBe(true);
    expect(moduleScreenVisible(true, undefined, 'ayah_clinician')).toBe(false);
    expect(moduleScreenVisible(true, ['scribe'], 'ayah_clinician')).toBe(false);
    expect(moduleScreenVisible(true, ['ayah_clinician'], 'ayah_clinician')).toBe(true);
    expect(moduleScreenVisible(true, [], undefined)).toBe(true);
  });
});
