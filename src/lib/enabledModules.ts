/** Module keys the practice has switched on. A missing payload means none. */
export function readEnabledModules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((key): key is string => typeof key === 'string' && key.length > 0);
}

/** True only when this practice has the module on. A missing list means off. */
export function moduleIsOn(enabledModules: readonly string[] | null | undefined, key: string): boolean {
  return Array.isArray(enabledModules) && enabledModules.includes(key);
}

/**
 * Whether a screen tied to a module is shown. Same rule as ModuleRoute: with no practice session
 * (a doctor who has not joined or created a clinic) every screen stays; inside a practice, only the
 * modules that clinic has on, and a missing list means off.
 */
export function moduleScreenVisible(
  hasPracticeSession: boolean,
  enabledModules: readonly string[] | null | undefined,
  key: string | undefined,
): boolean {
  if (!key || !hasPracticeSession) return true;
  return moduleIsOn(enabledModules, key);
}
