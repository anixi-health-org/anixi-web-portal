export type PracticeType = 'solo' | 'clinic' | 'hospital';

export type ExplorerModule = {
  key: string;
  name: string;
  summary?: string;
  category: string;
  required: boolean;
  status?: string;
  dependsOn?: readonly string[];
  defaultFor?: readonly string[];
  needsSetup?: boolean;
  hasScreens?: boolean;
  settings?: Record<string, unknown>;
};

const ADDED = new Set(['active', 'needs_setup']);

export function isPracticeType(value: unknown): value is PracticeType {
  return value === 'solo' || value === 'clinic' || value === 'hospital';
}

export function moduleIsAdded(item: ExplorerModule): boolean {
  return item.required || ADDED.has(item.status ?? '');
}

function shownForType(item: ExplorerModule, type: PracticeType): boolean {
  if (item.category === 'hospital' && type !== 'hospital') return false;
  return true;
}

/** Modules to show for a practice type and a category tab, split into the type's defaults and the rest. */
export function modulesForType(
  catalogue: readonly ExplorerModule[],
  type: PracticeType,
  category: string,
): { suggested: ExplorerModule[]; more: ExplorerModule[] } {
  const visible = catalogue.filter((item) => {
    if (!shownForType(item, type)) return false;
    if (category === 'optional') return !item.required;
    return item.category === category;
  });
  const suggested = visible.filter(
    (item) => !item.required && (item.defaultFor ?? []).includes(type),
  );
  const suggestedKeys = new Set(suggested.map((item) => item.key));
  const more = visible.filter((item) => !suggestedKeys.has(item.key));
  return { suggested, more };
}

/** Defaults for a practice type, excluding modules every clinic already has. */
export function suggestedModules(
  catalogue: readonly ExplorerModule[],
  type: PracticeType,
): ExplorerModule[] {
  return catalogue.filter(
    (item) => !item.required && (item.defaultFor ?? []).includes(type),
  );
}

export function optionalOffCount(catalogue: readonly ExplorerModule[], type: PracticeType): number {
  const { suggested, more } = modulesForType(catalogue, type, 'optional');
  return [...suggested, ...more].filter((item) => !moduleIsAdded(item)).length;
}

/** Dependencies that are still off. Modules every clinic has are already on. */
export function missingDependencies(
  catalogue: readonly ExplorerModule[],
  key: string,
): ExplorerModule[] {
  const item = catalogue.find((row) => row.key === key);
  if (!item?.dependsOn?.length) return [];
  const byKey = new Map(catalogue.map((row) => [row.key, row]));
  const missing: ExplorerModule[] = [];
  for (const depKey of item.dependsOn) {
    const dependency = byKey.get(depKey);
    if (!dependency || dependency.required || moduleIsAdded(dependency)) continue;
    missing.push(dependency);
  }
  return missing;
}
