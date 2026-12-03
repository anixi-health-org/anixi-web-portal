import type {
  DoctorDashboardBoard,
  DoctorDashboardWidget,
  DoctorDashboardWorkspace,
} from '../types/doctorDashboard';
import {
  DASHBOARD_PANELS,
  DASHBOARD_STATS,
  matchTopics,
  panelWidget,
  type DashboardPanelKey,
  type DashboardStatKey,
  type DashboardTopic,
} from './dashboardCatalog';
import { classifyDashboardIntent, type DashboardIntent } from './dashboardIntent';
import { normalizeDashboardLayout } from './dashboardLayout';
import { boardFromParts, presetParts, topicParts, type BoardParts } from './dashboardPresets';

/**
 * Turns a plain-language dashboard request into a concrete workspace change.
 * Pure: it reads the current workspace and returns the next one plus Ayah's reply,
 * so every request is predictable and testable. Requests it cannot place go to Ayah.
 */

export type DashboardReply = {
  tone: 'success' | 'info' | 'warning';
  text: string;
  suggestions?: string[];
  sources?: string[];
};

export type DashboardPlan =
  | {
      action: 'save';
      workspace: DoctorDashboardWorkspace;
      reply: DashboardReply;
      operation: 'create' | 'add' | 'remove' | 'move' | 'rename' | 'delete-board' | 'reset' | 'switch';
    }
  | { action: 'reply'; reply: DashboardReply }
  | { action: 'ayah'; intent: DashboardIntent };

export const DASHBOARD_SUGGESTIONS = [
  'Show patients with uncontrolled BP',
  'Revenue and invoices this month',
  'Add a follow-up tracker',
  'Build a morning briefing',
];

const MAX_TITLE = 40;

const BOARD_NOUN = /\b(dashboards?|boards?|workspaces?|tabs?|pages?)\b/i;
const WIDGET_NOUN = /\b(widgets?|cards?|tiles?|panels?|sections?|blocks?|kpis?|modules?)\b/i;
const NEW_BOARD = /\b(new|separate|another|second|own)\s+(dashboard|board|workspace|tab|page)\b/i;
const ADD_VERB =
  /^\s*(?:please\s+|can you\s+|could you\s+|ayah,?\s+)?(add|include|append|also show|also add|plus|stick|throw in|bring in|put)\b/i;
const ALSO = /\b(also|as well|too|next to|alongside)\b/i;

const REMOVE =
  /\b(?:remove|delete|drop|hide|get rid of|take (?:out|off|away)|lose|kill|clear)\b\s+(.+)$/i;
const MOVE =
  /\b(?:move|put|place|bring|shift|drag|push)\s+(.+?)\s+(to the (?:very )?top|to top|on top|at the top|up top|first|to the front|to the (?:very )?bottom|to bottom|at the bottom|to the end|last|(?:above|before|over|ahead of)\s+.+|(?:below|after|under|beneath|underneath)\s+.+)$/i;
const MAKE_FIRST = /\bmake\s+(.+?)\s+(?:the\s+)?(first|last)(?:\s+(?:one|widget|card|panel))?$/i;
const SWAP = /\bswap\s+(.+?)\s+(?:and|with)\s+(.+)$/i;

const RENAME_PATTERNS: RegExp[] = [
  /\brename\s+(?:the\s+|this\s+|my\s+|current\s+)?(.*?)\s*(?:to|as|into)\s+(.+)$/i,
  /\b(?:call|name|title)\s+(?:the\s+|this\s+|my\s+|current\s+)?(.*?(?:dashboard|board|workspace|tab|page|widget|card|panel|section|one))\s+(.+)$/i,
  /\bchange\s+the\s+(?:name|title)\s+of\s+(?:the\s+|this\s+|my\s+)?(.*?)\s+to\s+(.+)$/i,
  /\bchange\s+(?:the\s+|this\s+|my\s+)?(.*?)(?:'s)?\s+(?:name|title)\s+to\s+(.+)$/i,
];

const RESET = /\b(reset|start (?:fresh|over|again)|clear (?:the |my )?(?:whole )?(?:dashboard|workspace|everything)|wipe|blank slate|remove (?:all|everything)|delete (?:all|everything))\b/i;

const VAGUE =
  /\b(something|anything|whatever|useful|helpful|better|nicer|nice|good|great|cool|overview|general|surprise me|you (?:choose|pick|decide)|your call|best|default|standard|basic|simple|usual|important|need to know|at a glance|clinic dashboard|doctor dashboard|my dashboard)\b/i;
const BUILD = /\b(dashboard|board|layout|build|create|design|make|set ?up|show me|give me|i want|i need|can i (?:get|have))\b/i;

/** blocking: refuse the whole request rather than build the rest of it. */
type Unsupported = { match: RegExp; text: string; blocking?: boolean };

const UNSUPPORTED: Unsupported[] = [
  {
    match: /\b(fake|dummy|sample|demo|mock|made.?up|random|placeholder|test)\s+(data|numbers|patients|figures|values)\b/i,
    text: 'I only show real practice data, so I will not fill a board with sample numbers or patients.',
    blocking: true,
  },
  {
    match: /\b(weather|news|stocks?|share prices?|crypto|bitcoin|sports?|football|soccer|twitter|instagram|facebook|tiktok|social media|traffic)\b/i,
    text: 'That comes from outside Anixi, so I cannot put it on your practice dashboard.',
  },
  {
    match: /\b(lab results?|labs|pathology|hba1c|a1c|cholesterol|lipids?|creatinine|egfr|viral loads?|cd4|full blood count|fbc)\b/i,
    text: 'Lab values are stored as documents, not structured results, so I cannot chart them yet. Open a patient’s Medical Records to read them.',
  },
  {
    match: /\b(glucose|blood sugar|sugar levels?|diabetes control|weight|bmi|heart rate|pulse|steps|temperature|oxygen|spo2|sleep)\b/i,
    text: 'Blood pressure is the only vital I can roll up across your panel today. Other vitals are on each patient’s chart.',
  },
  {
    match: /\b(staff|team hours|rota|roster of staff|payroll|salar(?:y|ies)|shifts?|leave days|nurses? hours)\b/i,
    text: 'Staff hours and payroll are not tracked in Anixi, so there is nothing real to show.',
  },
  {
    match: /\b(predict\w*|forecast\w*|projections?|project(?:ed)? revenue|next (?:month|year)'?s? revenue|estimate\w*)\b/i,
    text: 'I only show recorded numbers, never projections or estimates.',
    blocking: true,
  },
  {
    match: /\b(claims?|medical aids?|insurers?|scheme)\b/i,
    text: 'Medical aid claims are not a dashboard widget yet. You can track them on the Invoices page.',
  },
  {
    match: /\b(colou?rs?|purple|blue theme|dark mode|font|bigger text|background|logo|branding)\b/i,
    text: 'I arrange widgets and data, but colours and fonts follow the Anixi theme.',
  },
];

const HELP =
  /^(?:help|\?)$|\b(what can you (?:do|build|show|add)|what (?:widgets|options|can i (?:add|ask|build))|how do(?:es)? (?:this|i)\b|which widgets)\b/i;

const TREND = /\b(trends?|charts?|graphs?|over time|history|line)\b/i;

// ---------- helpers ----------

function clean(text: string): string {
  return text.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
}

function stripQuotes(text: string): string {
  return clean(text)
    .replace(/^["“'‘]+|["”'’]+$/g, '')
    .trim();
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export function slugBoardId(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'board';
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word && !FILLER.has(word));
}

const FILLER = new Set([
  'the', 'a', 'an', 'my', 'this', 'that', 'these', 'those', 'of', 'for', 'on', 'in', 'to', 'from',
  'widget', 'widgets', 'card', 'cards', 'tile', 'tiles', 'panel', 'panels', 'section', 'sections',
  'one', 'please', 'board', 'dashboard', 'tab', 'workspace', 'box', 'list', 'it', 'and', 'with',
]);

function overlap(phrase: string, target: string): number {
  const a = words(phrase);
  const b = new Set(words(target));
  if (a.length === 0 || b.size === 0) return 0;
  return a.filter((word) => b.has(word)).length / a.length;
}

function activeBoard(workspace: DoctorDashboardWorkspace): DoctorDashboardBoard | null {
  if (!workspace.boards.length) return null;
  return workspace.boards.find((board) => board.id === workspace.activeBoardId) ?? workspace.boards[0];
}

function findBoard(workspace: DoctorDashboardWorkspace, phrase: string): DoctorDashboardBoard | null {
  const target = clean(phrase).toLowerCase();
  if (!target || /^(this|current|my|the)$/.test(target)) return activeBoard(workspace);
  const exact = workspace.boards.find((board) => board.title.toLowerCase() === target);
  if (exact) return exact;
  let best: { board: DoctorDashboardBoard; score: number } | null = null;
  for (const board of workspace.boards) {
    const score = overlap(target, board.title);
    if (score > (best?.score ?? 0)) best = { board, score };
  }
  return best && best.score >= 0.5 ? best.board : null;
}

function signature(widgets: DoctorDashboardWidget[]): string {
  return normalizeDashboardLayout(widgets)
    .map((widget) => {
      if (widget.type === 'stat_row') {
        const stats = (widget.config?.stats as Array<{ dataBinding?: string }>) ?? [];
        return `kpi:${stats.map((stat) => stat.dataBinding).sort().join(',')}`;
      }
      return `${widget.type}:${widget.dataBinding ?? widget.id}`;
    })
    .sort()
    .join('|');
}

function widgetLabel(widget: DoctorDashboardWidget): string {
  if (widget.type === 'stat_row') return 'key numbers';
  return widget.title ?? 'widget';
}

function listLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

function saveBoard(
  workspace: DoctorDashboardWorkspace,
  board: DoctorDashboardBoard,
): DoctorDashboardWorkspace {
  const exists = workspace.boards.some((entry) => entry.id === board.id);
  return {
    activeBoardId: board.id,
    boards: exists
      ? workspace.boards.map((entry) => (entry.id === board.id ? board : entry))
      : [...workspace.boards, board],
  };
}

function unsupportedNotes(text: string): { notes: string[]; blocking: boolean } {
  const hits = UNSUPPORTED.filter((entry) => entry.match.test(text));
  return { notes: hits.map((entry) => entry.text), blocking: hits.some((entry) => entry.blocking) };
}

// ---------- request parsing ----------

function explicitTitle(text: string): string | null {
  const named = /\b(?:called|named|titled|title it|name it|call it)\s+["“'‘]?([^"”'’]+?)["”'’]?\s*$/i.exec(text);
  if (!named) return null;
  return capitalize(stripQuotes(named[1])).slice(0, MAX_TITLE) || null;
}

function withoutTitleClause(text: string): string {
  return text.replace(/\b(?:called|named|titled|title it|name it|call it)\s+.+$/i, '');
}

function mergeParts(parts: BoardParts[], title: string | null): BoardParts {
  const stats: DashboardStatKey[] = [];
  const panels: DashboardPanelKey[] = [];
  for (const part of parts) {
    part.stats.forEach((key) => {
      if (!stats.includes(key)) stats.push(key);
    });
    part.panels.forEach((key) => {
      if (!panels.includes(key)) panels.push(key);
    });
  }
  const generated =
    parts.length === 1
      ? parts[0].title
      : capitalize(listLabels(parts.slice(0, 3).map((part, index) => (index === 0 ? part.title : part.title.toLowerCase()))));
  return {
    title: title ?? generated.slice(0, MAX_TITLE),
    subtitle: parts.length === 1 ? parts[0].subtitle : 'Built from your request',
    stats: stats.slice(0, 6),
    panels,
  };
}

/** Widgets on a board that a phrase like "the revenue widget" or "today's schedule" points at. */
export function findWidgets(
  board: DoctorDashboardBoard,
  phrase: string,
): { panels: DoctorDashboardWidget[]; statBindings: string[]; kpiRow: boolean } {
  const widgets = normalizeDashboardLayout(board.widgets);
  const target = clean(phrase);
  const result = { panels: [] as DoctorDashboardWidget[], statBindings: [] as string[], kpiRow: false };

  if (/\b(kpis?|key numbers|numbers|stats|statistics|metrics|counts|top row|number row|summary row|totals)\b/i.test(target)) {
    result.kpiRow = widgets.some((widget) => widget.type === 'stat_row');
    return result;
  }

  const panels = widgets.filter((widget) => widget.type !== 'stat_row');
  const row = widgets.find((widget) => widget.type === 'stat_row');
  const stats = ((row?.config?.stats as Array<{ label: string; dataBinding?: string }>) ?? []);
  const topics = matchTopics(target);
  const owned = new Set<string>(topics.flatMap((topic) => topic.owns ?? []));
  const ownedStats = stats
    .map((stat) => String(stat.dataBinding))
    .filter((binding) => owned.has(binding));

  const byTitle = panels
    .map((widget) => ({ widget, score: overlap(target, widget.title ?? '') }))
    .filter((entry) => entry.score >= 0.6)
    .sort((a, b) => b.score - a.score);
  if (byTitle.length) {
    const top = byTitle[0].score;
    result.panels = byTitle.filter((entry) => entry.score === top).map((entry) => entry.widget);
    result.statBindings = ownedStats;
    return result;
  }

  const statHits = stats.filter((stat) => overlap(target, stat.label) >= 0.6);
  if (statHits.length) {
    result.statBindings = statHits.map((stat) => String(stat.dataBinding));
    return result;
  }

  if (topics.length) {
    const bindings = new Set(
      topics.flatMap((topic) => topic.panels.map((key) => String(DASHBOARD_PANELS[key].dataBinding))),
    );
    result.panels = panels.filter((widget) => widget.dataBinding && bindings.has(widget.dataBinding));
    result.statBindings = ownedStats;
  }
  return result;
}

function boardSummary(board: DoctorDashboardBoard): string {
  const titles = normalizeDashboardLayout(board.widgets).map(widgetLabel);
  return titles.length ? `${board.title} has ${listLabels(titles)}.` : `${board.title} is empty.`;
}

// ---------- operations ----------

function planReset(): DashboardPlan {
  return {
    action: 'save',
    operation: 'reset',
    workspace: { activeBoardId: null, boards: [] },
    reply: { tone: 'success', text: 'Cleared your dashboards. Tell me what you want to see first.' },
  };
}

function planRename(text: string, workspace: DoctorDashboardWorkspace): DashboardPlan | null {
  for (const pattern of RENAME_PATTERNS) {
    const match = pattern.exec(text);
    if (!match) continue;
    const from = clean(match[1] ?? '');
    const to = capitalize(stripQuotes(match[2] ?? '')).slice(0, MAX_TITLE);
    if (!to) continue;
    const current = activeBoard(workspace);
    if (!current) {
      return { action: 'reply', reply: { tone: 'info', text: 'There is no dashboard to rename yet. Ask me to build one first.', suggestions: DASHBOARD_SUGGESTIONS } };
    }

    const wantsWidget = WIDGET_NOUN.test(from) && !BOARD_NOUN.test(from);
    if (wantsWidget) {
      const { panels } = findWidgets(current, from);
      if (panels.length !== 1) {
        return { action: 'reply', reply: { tone: 'info', text: `I could not tell which widget to rename. ${boardSummary(current)}` } };
      }
      const board = {
        ...current,
        widgets: current.widgets.map((widget) => (widget.id === panels[0].id ? { ...widget, title: to } : widget)),
      };
      return {
        action: 'save',
        operation: 'rename',
        workspace: saveBoard(workspace, board),
        reply: { tone: 'success', text: `Renamed ${panels[0].title ?? 'that widget'} to ${to}.` },
      };
    }

    const boardPhrase = from.replace(BOARD_NOUN, '').trim();
    const target = boardPhrase ? findBoard(workspace, boardPhrase) : current;
    if (!target) {
      return {
        action: 'reply',
        reply: {
          tone: 'info',
          text: `I could not find a board called ${boardPhrase}. Your boards are ${listLabels(workspace.boards.map((board) => board.title))}.`,
        },
      };
    }
    if (target.title === to) {
      return { action: 'reply', reply: { tone: 'info', text: `That board is already called ${to}.` } };
    }
    return {
      action: 'save',
      operation: 'rename',
      workspace: {
        activeBoardId: target.id,
        boards: workspace.boards.map((board) => (board.id === target.id ? { ...board, title: to } : board)),
      },
      reply: { tone: 'success', text: `Renamed ${target.title} to ${to}.` },
    };
  }
  return null;
}

function planDeleteBoard(text: string, workspace: DoctorDashboardWorkspace): DashboardPlan | null {
  const match =
    /\b(?:remove|delete|close|drop|get rid of|discard)\s+(?:the\s+|my\s+)?(.*?)\s*\b(?:dashboard|board|workspace|tab|page)\b\s*$/i.exec(text);
  if (!match || WIDGET_NOUN.test(match[1]) || /\bfrom\b/i.test(match[1])) return null;
  const board = findBoard(workspace, match[1]);
  if (!board) {
    return {
      action: 'reply',
      reply: {
        tone: 'info',
        text: workspace.boards.length
          ? `I could not find that board. Your boards are ${listLabels(workspace.boards.map((entry) => entry.title))}.`
          : 'There are no boards to remove yet.',
      },
    };
  }
  const boards = workspace.boards.filter((entry) => entry.id !== board.id);
  return {
    action: 'save',
    operation: 'delete-board',
    workspace: {
      activeBoardId: workspace.activeBoardId === board.id ? boards[0]?.id ?? null : workspace.activeBoardId,
      boards,
    },
    reply: { tone: 'success', text: `Removed the ${board.title} board.` },
  };
}

function planRemoveWidget(text: string, workspace: DoctorDashboardWorkspace): DashboardPlan | null {
  const match = REMOVE.exec(text);
  if (!match) return null;
  const board = activeBoard(workspace);
  if (!board) {
    return { action: 'reply', reply: { tone: 'info', text: 'There is nothing on your dashboard to remove yet.' } };
  }
  const phrase = match[1].replace(/\s+from\s+(?:the\s+|this\s+|my\s+)?.*$/i, '');
  const { panels, statBindings, kpiRow } = findWidgets(board, phrase);
  if (!panels.length && !statBindings.length && !kpiRow) {
    return { action: 'reply', reply: { tone: 'info', text: `I could not find "${clean(phrase)}" on this board. ${boardSummary(board)}` } };
  }

  const removeIds = new Set(panels.map((widget) => widget.id));
  const normalized = normalizeDashboardLayout(board.widgets);
  const widgets = normalized
    .filter((widget) => !removeIds.has(widget.id))
    .filter((widget) => !(kpiRow && widget.type === 'stat_row'))
    .map((widget) => {
      if (widget.type !== 'stat_row' || !statBindings.length) return widget;
      const stats = (widget.config?.stats as Array<{ dataBinding?: string }>).filter(
        (stat) => !statBindings.includes(String(stat.dataBinding)),
      );
      return { ...widget, config: { ...widget.config, stats } };
    })
    .filter((widget) => widget.type !== 'stat_row' || ((widget.config?.stats as unknown[]) ?? []).length > 0);

  const removed = kpiRow
    ? ['the key numbers']
    : panels.length
      ? panels.map(widgetLabel)
      : statBindings.map((key) => DASHBOARD_STATS[key as DashboardStatKey]?.label ?? key);

  if (widgets.length === 0) {
    const boards = workspace.boards.filter((entry) => entry.id !== board.id);
    return {
      action: 'save',
      operation: 'remove',
      workspace: { activeBoardId: boards[0]?.id ?? null, boards },
      reply: { tone: 'success', text: `Removed ${listLabels(removed)}. ${board.title} had nothing left, so I closed that board.` },
    };
  }

  return {
    action: 'save',
    operation: 'remove',
    workspace: saveBoard(workspace, { ...board, widgets: normalizeDashboardLayout(widgets) }),
    reply: { tone: 'success', text: `Removed ${listLabels(removed)} from ${board.title}.` },
  };
}

function planMove(text: string, workspace: DoctorDashboardWorkspace): DashboardPlan | null {
  const swap = SWAP.exec(text);
  const move = MOVE.exec(text);
  const makeFirst = MAKE_FIRST.exec(text);
  if (!swap && !move && !makeFirst) return null;
  const board = activeBoard(workspace);
  if (!board) return null;

  const widgets = normalizeDashboardLayout(board.widgets);
  const panels = widgets.filter((widget) => widget.type !== 'stat_row');
  const kpis = widgets.filter((widget) => widget.type === 'stat_row');

  const pick = (phrase: string) => {
    const found = findWidgets(board, phrase);
    if (found.panels.length) return panels.find((widget) => widget.id === found.panels[0].id) ?? null;
    if (found.kpiRow || found.statBindings.length) return 'kpi' as const;
    return null;
  };

  const notFound = (phrase: string): DashboardPlan => ({
    action: 'reply',
    reply: { tone: 'info', text: `I could not find "${clean(phrase)}" on this board. ${boardSummary(board)}` },
  });
  const kpiFixed: DashboardPlan = {
    action: 'reply',
    reply: { tone: 'info', text: 'Key numbers always sit at the top of a board. I can move any of the panels below them.' },
  };

  let order = [...panels];
  let moved: DoctorDashboardWidget;
  let where: string;

  if (swap) {
    const a = pick(swap[1]);
    const b = pick(swap[2]);
    if (a === 'kpi' || b === 'kpi') return kpiFixed;
    if (!a) return notFound(swap[1]);
    if (!b) return notFound(swap[2]);
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    order[ia] = b;
    order[ib] = a;
    moved = a;
    where = `swapped with ${widgetLabel(b)}`;
  } else {
    const phrase = move ? move[1] : makeFirst![1];
    const position = move ? move[2].toLowerCase() : makeFirst![2].toLowerCase();
    const target = pick(phrase);
    if (target === 'kpi') return kpiFixed;
    // "Put revenue at the top" when revenue is not on the board yet is an add, not a move.
    if (!target && matchTopics(phrase).length) return null;
    if (!target) return notFound(phrase);
    moved = target;
    order = order.filter((widget) => widget !== target);

    if (/top|first|front/.test(position)) {
      order.unshift(target);
      where = 'to the top';
    } else if (/bottom|end|last/.test(position)) {
      order.push(target);
      where = 'to the bottom';
    } else {
      const anchorPhrase = position.replace(/^(above|before|over|ahead of|below|after|under|beneath|underneath)\s+/, '');
      const anchor = pick(anchorPhrase);
      if (anchor === 'kpi') {
        order.unshift(target);
        where = 'to the top';
      } else if (!anchor || anchor === target) {
        return notFound(anchorPhrase);
      } else {
        const index = order.indexOf(anchor);
        const after = /^(below|after|under|beneath|underneath)/.test(position);
        order.splice(after ? index + 1 : index, 0, target);
        where = `${after ? 'below' : 'above'} ${widgetLabel(anchor)}`;
      }
    }
  }

  const next = normalizeDashboardLayout(
    [...kpis, ...order].map((widget, index) => ({ ...widget, order: index })),
  );
  return {
    action: 'save',
    operation: 'move',
    workspace: saveBoard(workspace, { ...board, widgets: next }),
    reply: { tone: 'success', text: swap ? `Done, ${widgetLabel(moved)} ${where}.` : `Moved ${widgetLabel(moved)} ${where}.` },
  };
}

function planAdd(
  parts: BoardParts,
  workspace: DoctorDashboardWorkspace,
  notes: string[],
): DashboardPlan {
  const board = activeBoard(workspace)!;
  const current = normalizeDashboardLayout(board.widgets);
  const haveBindings = new Set(current.map((widget) => widget.dataBinding).filter(Boolean));
  const row = current.find((widget) => widget.type === 'stat_row');
  const haveStats = new Set(
    ((row?.config?.stats as Array<{ dataBinding?: string }>) ?? []).map((stat) => stat.dataBinding),
  );

  const newPanels = parts.panels.filter((key) => !haveBindings.has(String(DASHBOARD_PANELS[key].dataBinding)));
  const newStats = parts.stats.filter((key) => !haveStats.has(key));

  if (!newPanels.length && !newStats.length) {
    return {
      action: 'reply',
      reply: {
        tone: 'info',
        text: [`${board.title} already shows that. ${boardSummary(board)}`, ...notes].join(' '),
      },
    };
  }

  const stats = row
    ? [
        ...((row.config?.stats as Array<Record<string, unknown>>) ?? []),
        ...newStats.map((key) => ({ label: DASHBOARD_STATS[key].label, accent: DASHBOARD_STATS[key].accent, hint: DASHBOARD_STATS[key].hint, dataBinding: key })),
      ]
    : newStats.map((key) => ({ label: DASHBOARD_STATS[key].label, accent: DASHBOARD_STATS[key].accent, hint: DASHBOARD_STATS[key].hint, dataBinding: key }));

  const panelsOnly = current.filter((widget) => widget.type !== 'stat_row');
  const added = newPanels.map((key, index) => ({ ...panelWidget(key), order: panelsOnly.length + index + 1 }));
  const widgets = normalizeDashboardLayout([
    ...(stats.length ? [{ id: row?.id ?? 'kpis', type: 'stat_row' as const, span: 12 as const, order: 0, config: { stats } }] : []),
    ...panelsOnly.map((widget, index) => ({ ...widget, order: index + 1 })),
    ...added,
  ]);

  const addedLabels = [
    ...newPanels.map((key) => DASHBOARD_PANELS[key].title ?? key),
    ...(newPanels.length ? [] : newStats.map((key) => DASHBOARD_STATS[key].label)),
  ];
  return {
    action: 'save',
    operation: 'add',
    workspace: saveBoard(workspace, { ...board, widgets }),
    reply: { tone: 'success', text: [`Added ${listLabels(addedLabels)} to ${board.title}.`, ...notes].join(' ') },
  };
}

function planCreate(
  parts: BoardParts,
  workspace: DoctorDashboardWorkspace,
  notes: string[],
): DashboardPlan {
  const built = boardFromParts(parts);
  const id = slugBoardId(built.title);
  const sig = signature(built.widgets);
  const twin = workspace.boards.find((board) => board.id !== id && signature(board.widgets) === sig);
  if (twin) {
    return {
      action: 'save',
      operation: 'switch',
      workspace: { ...workspace, activeBoardId: twin.id },
      reply: { tone: 'info', text: [`You already have this board as ${twin.title}, so I opened it.`, ...notes].join(' ') },
    };
  }
  const existing = workspace.boards.find((board) => board.id === id);
  const board: DoctorDashboardBoard = {
    id,
    title: built.title,
    subtitle: built.subtitle,
    theme: 'light',
    widgets: built.widgets,
    createdBy: 'ayah',
  };
  const panelTitles = built.widgets.filter((widget) => widget.type !== 'stat_row').map(widgetLabel);
  const hasKpis = built.widgets.some((widget) => widget.type === 'stat_row');
  const contents = listLabels([...(hasKpis ? ['key numbers'] : []), ...panelTitles]);
  return {
    action: 'save',
    operation: 'create',
    workspace: saveBoard(workspace, board),
    reply: {
      tone: 'success',
      text: [`${existing ? 'Rebuilt' : 'Built'} ${built.title}: ${contents}.`, ...notes].join(' '),
    },
  };
}

// ---------- entry point ----------

export function planDashboardRequest(
  prompt: string,
  workspace: DoctorDashboardWorkspace,
): DashboardPlan {
  const text = clean(prompt);
  if (!text) {
    return {
      action: 'reply',
      reply: { tone: 'info', text: 'Tell me what you want to see and I will build it.', suggestions: DASHBOARD_SUGGESTIONS },
    };
  }

  const hasBoard = workspace.boards.length > 0;

  if (HELP.test(text)) {
    return {
      action: 'reply',
      reply: {
        tone: 'info',
        text:
          'I can build boards from your schedule, bookings to confirm, follow-ups, caseload, blood pressure control, and invoices. I can also add, remove, move, or rename widgets and boards.',
        suggestions: DASHBOARD_SUGGESTIONS,
      },
    };
  }

  if (RESET.test(text) && !/\b(widget|card|panel)\b/i.test(text)) return planReset();

  if (hasBoard) {
    const rename = planRename(text, workspace);
    if (rename) return rename;
    const move = planMove(text, workspace);
    if (move) return move;
    const deleteBoard = planDeleteBoard(text, workspace);
    if (deleteBoard) return deleteBoard;
    const remove = planRemoveWidget(text, workspace);
    if (remove) return remove;
  } else if (REMOVE.test(text) || MOVE.test(text) || RENAME_PATTERNS.some((pattern) => pattern.test(text))) {
    return {
      action: 'reply',
      reply: { tone: 'info', text: 'You do not have a dashboard yet. Ask me to build one first.', suggestions: DASHBOARD_SUGGESTIONS },
    };
  }

  const title = explicitTitle(text);
  const body = withoutTitleClause(text);
  const { notes, blocking } = unsupportedNotes(body);
  const intent = classifyDashboardIntent(body);
  const topics = matchTopics(body);

  if (/\b(stable|critical)\b/i.test(body)) {
    notes.push('Anixi does not record clinical stability, so I used blood pressure control and activation instead.');
  }
  if (TREND.test(body) && topics.length) {
    notes.push('Trend charts need stored history, so I show the latest real numbers.');
  }

  const parts: BoardParts[] = [];
  const presetKind = intent.kind !== 'custom' && intent.kind !== 'reset' ? intent.kind : null;
  if (presetKind) parts.push(presetParts(presetKind));
  const covered = new Set(parts.flatMap((part) => part.panels));
  const coveredStats = new Set(parts.flatMap((part) => part.stats));
  topics.forEach((topic: DashboardTopic) => {
    const part = topicParts(topic);
    const primary = part.panels[0];
    const alreadyThere = primary ? covered.has(primary) : part.stats.every((key) => coveredStats.has(key));
    if (alreadyThere) return;
    parts.push(part);
    part.panels.forEach((key) => covered.add(key));
    part.stats.forEach((key) => coveredStats.add(key));
  });

  if (parts.length === 0 || blocking) {
    if (notes.length) {
      return {
        action: 'reply',
        reply: { tone: 'warning', text: `${notes.join(' ')} Here is what I can build:`, suggestions: DASHBOARD_SUGGESTIONS },
      };
    }
    if (VAGUE.test(body) || (BUILD.test(body) && words(body).length <= 4)) {
      const fallback = presetParts('morning');
      const existing = workspace.boards.find((board) => board.id === slugBoardId(fallback.title));
      if (existing) {
        // Do not rebuild a board the doctor may have tailored; open it and offer specifics.
        return {
          action: 'save',
          operation: 'switch',
          workspace: { ...workspace, activeBoardId: existing.id },
          reply: {
            tone: 'info',
            text: `I opened ${existing.title}, your overview board. Tell me what to add, for example:`,
            suggestions: DASHBOARD_SUGGESTIONS,
          },
        };
      }
      const plan = planCreate(fallback, workspace, [
        'You did not name anything specific, so I started with a morning overview. Ask for revenue, BP control, or follow-ups to change it.',
      ]);
      return plan;
    }
    return { action: 'ayah', intent };
  }

  const merged = mergeParts(parts, title);
  const wantsAdd =
    hasBoard &&
    !NEW_BOARD.test(body) &&
    !title &&
    (ADD_VERB.test(body) || ALSO.test(body) || (WIDGET_NOUN.test(body) && !BOARD_NOUN.test(body)));

  return wantsAdd ? planAdd(merged, workspace, notes) : planCreate(merged, workspace, notes);
}

const NARRATION = /^(i'll|i will|let me|first,|now i|next,? i|checking|reading|looking)\b/i;

/** Ayah's closing answer as a sentence or two of plain text, without tool narration. */
export function shortAyahText(text: string): string {
  const plain = text
    .replace(/[*#`_>]/g, '')
    .replace(/\s*\u2014\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = (plain.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !NARRATION.test(sentence));
  const kept: string[] = [];
  let length = 0;
  for (let index = sentences.length - 1; index >= 0; index -= 1) {
    const next = sentences[index];
    if (kept.length > 0 && length + next.length > 280) break;
    kept.unshift(next);
    length += next.length + 1;
  }
  return kept.join(' ');
}
