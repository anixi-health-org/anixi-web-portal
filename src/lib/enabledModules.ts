/** Module keys the practice has switched on. A missing payload means none. */
export function readEnabledModules(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((key): key is string => typeof key === 'string' && key.length > 0);
}

/** True only when this practice has the module on. A missing list means off. */
export function moduleIsOn(enabledModules: readonly string[] | null | undefined, key: string): boolean {
  return Array.isArray(enabledModules) && enabledModules.includes(key);
}
