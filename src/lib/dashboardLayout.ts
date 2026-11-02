import type { DoctorDashboardWidget } from '../types/doctorDashboard';
import { DASHBOARD_PANELS, DASHBOARD_STATS, type PanelSize } from './dashboardCatalog';

const PANEL_TYPES = new Set(['schedule', 'attention', 'list', 'progress', 'note']);
const LIST_TYPES = new Set(['schedule', 'attention', 'list']);
const MAX_KPIS = 6;

/** Bindings the portal can resolve. Anything else would render as a blank or a made-up value. */
export const KNOWN_BINDINGS = new Set<string>([
  ...Object.keys(DASHBOARD_STATS),
  ...Object.values(DASHBOARD_PANELS).map((panel) => String(panel.dataBinding)),
  'today_appointments',
  'upcoming_appointments',
  'week_appointments',
  'all_appointments',
  'recent_patients',
  'stable_patients',
  'critical_patients',
  'inactive_patients',
  'attendance_rate',
]);

type StatTile = { label: string; accent?: string; hint?: string; dataBinding?: string };

function panelSize(widget: DoctorDashboardWidget): PanelSize {
  const declared = widget.config?.size;
  if (declared === 'compact' || declared === 'standard') return declared;
  if (widget.type === 'progress' || widget.type === 'note') return 'compact';
  if (widget.dataBinding === 'next_patient') return 'compact';
  return 'standard';
}

/** Keep only live-bound content. Static numbers and hand-written patient rows are dropped. */
function sanitizeWidget(widget: DoctorDashboardWidget): DoctorDashboardWidget | null {
  const binding = widget.dataBinding;
  const bound = Boolean(binding && KNOWN_BINDINGS.has(binding));

  if (widget.type === 'hero') return null;
  if (widget.type === 'divider') return widget.title ? widget : null;
  if (widget.type === 'note') {
    const body = String(widget.config?.body ?? '').trim();
    return body ? widget : null;
  }
  if (widget.type === 'sparkline' || widget.type === 'stat') {
    // Trend points are never stored with real history, so a sparkline becomes its KPI.
    return bound ? { ...widget, type: 'stat', config: undefined } : null;
  }
  if (widget.type === 'progress') {
    return bound ? widget : null;
  }
  if (LIST_TYPES.has(widget.type)) {
    if (!bound) return null;
    const { items: _items, ...config } = widget.config ?? {};
    return { ...widget, config };
  }
  if (widget.type === 'stat_row') return widget;
  return null;
}

function statTiles(widget: DoctorDashboardWidget): StatTile[] {
  if (widget.type === 'stat') {
    return [
      {
        label: widget.title ?? DASHBOARD_STATS[widget.dataBinding as keyof typeof DASHBOARD_STATS]?.label ?? 'Metric',
        accent: widget.accent,
        hint: widget.subtitle,
        dataBinding: widget.dataBinding,
      },
    ];
  }
  const stats = Array.isArray(widget.config?.stats) ? (widget.config?.stats as StatTile[]) : [];
  return stats.filter((stat) => stat.dataBinding && KNOWN_BINDINGS.has(stat.dataBinding));
}

/**
 * Pack panels into rows of 12 columns, then widen each row so it is full:
 * one panel takes the row, a compact panel sits at 4 beside an 8, two standard panels split 6/6.
 */
export function packPanelSpans(sizes: PanelSize[]): Array<4 | 6 | 8 | 12> {
  const rows: number[][] = [];
  let row: number[] = [];
  let used = 0;
  sizes.forEach((size, index) => {
    const width = size === 'compact' ? 4 : 6;
    if (used + width > 12) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(index);
    used += width;
  });
  if (row.length) rows.push(row);

  const spans: Array<4 | 6 | 8 | 12> = new Array(sizes.length).fill(12);
  for (const members of rows) {
    if (members.length === 1) {
      spans[members[0]] = 12;
      continue;
    }
    if (members.length === 3) {
      members.forEach((index) => {
        spans[index] = 4;
      });
      continue;
    }
    const [a, b] = members;
    const compactA = sizes[a] === 'compact';
    const compactB = sizes[b] === 'compact';
    if (compactA === compactB) {
      spans[a] = 6;
      spans[b] = 6;
    } else {
      spans[a] = compactA ? 4 : 8;
      spans[b] = compactB ? 4 : 8;
    }
  }
  return spans;
}

/** Merge KPI tiles into one row, drop duplicates and unbound content, and size panels. */
export function normalizeDashboardLayout(widgets: DoctorDashboardWidget[]): DoctorDashboardWidget[] {
  const sorted = [...widgets]
    .map(sanitizeWidget)
    .filter((widget): widget is DoctorDashboardWidget => widget !== null)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const tiles: StatTile[] = [];
  const seenTiles = new Set<string>();
  let kpiId: string | null = null;
  const panels: DoctorDashboardWidget[] = [];
  const seenPanels = new Set<string>();

  for (const widget of sorted) {
    if (widget.type === 'stat' || widget.type === 'stat_row') {
      kpiId = kpiId ?? widget.id;
      for (const tile of statTiles(widget)) {
        const key = tile.dataBinding ?? tile.label;
        if (seenTiles.has(key)) continue;
        seenTiles.add(key);
        tiles.push(tile);
      }
      continue;
    }
    const key = PANEL_TYPES.has(widget.type) && widget.dataBinding
      ? `${widget.type}:${widget.dataBinding}`
      : widget.id;
    if (seenPanels.has(key)) continue;
    seenPanels.add(key);
    panels.push(widget);
  }

  const out: DoctorDashboardWidget[] = [];
  if (tiles.length > 0) {
    out.push({
      id: kpiId ?? 'kpis',
      type: 'stat_row',
      span: 12,
      config: { stats: tiles.slice(0, MAX_KPIS) },
    });
  }

  // Dividers break packing: each run of panels between dividers is packed on its own.
  let run: DoctorDashboardWidget[] = [];
  const flush = () => {
    const spans = packPanelSpans(run.map(panelSize));
    run.forEach((widget, index) => out.push({ ...widget, span: spans[index] }));
    run = [];
  };
  for (const widget of panels) {
    if (widget.type === 'divider') {
      flush();
      out.push({ ...widget, span: 12 });
    } else {
      run.push(widget);
    }
  }
  flush();

  return out.map((widget, index) => ({ ...widget, order: index }));
}
