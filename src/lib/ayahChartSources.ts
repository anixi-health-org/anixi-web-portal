export type ChartSource = {
  id?: string;
  label: string;
};

export function parseChartSourcesLine(line: string): string[] | null {
  const trimmed = line.trim();
  const payload = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed;
  if (!payload.startsWith('{') || !payload.includes('"sources"')) return null;
  try {
    const event = JSON.parse(payload) as { type?: string; sources?: unknown; ids?: unknown };
    if (event.type !== 'sources') return null;
    if (Array.isArray(event.sources) && event.sources.length) {
      return event.sources.map((item) => String(item)).filter(Boolean).slice(0, 8);
    }
    if (Array.isArray(event.ids) && event.ids.length) {
      return event.ids.map((id) => `Record ${id}`).slice(0, 8);
    }
    return [];
  } catch {
    return null;
  }
}
