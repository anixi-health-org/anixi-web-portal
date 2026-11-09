/**
 * Ayah's structured answer (the AgentResponse protocol), as validated by Django in
 * `apps/companion/agent_response.py`. The source schema is
 * `anixi-agents/src/mastra/lib/agent-response.ts`.
 */
export type AyahTone = 'info' | 'success' | 'warning' | 'critical';

export type AyahResponse = {
  status: 'success' | 'partial_success' | 'needs_confirmation' | 'failed' | 'info';
  title: string;
  lead: string | null;
  metrics: Array<{ label: string; value: string; hint: string | null; tone: AyahTone | null }>;
  findings: Array<{ heading: string; detail: string; tone: AyahTone | null }>;
  table: { caption: string | null; columns: string[]; rows: string[][] } | null;
  checks: Array<{ step: string; status: 'done' | 'failed' | 'skipped' }>;
  limitations: string[];
  nextAction: {
    question: string;
    options: Array<{ label: string; prompt: string }>;
    submitLabel: string | null;
  } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Read an `ayah-response` event, or null for any other event or a card without a title. */
export function readAyahResponse(event: unknown): AyahResponse | null {
  if (!isRecord(event) || event.type !== 'ayah-response' || !isRecord(event.response)) return null;
  const response = event.response as Partial<AyahResponse>;
  if (typeof response.title !== 'string' || !response.title) return null;
  return {
    status: response.status ?? 'info',
    title: response.title,
    lead: response.lead ?? null,
    metrics: Array.isArray(response.metrics) ? response.metrics : [],
    findings: Array.isArray(response.findings) ? response.findings : [],
    table: response.table ?? null,
    checks: Array.isArray(response.checks) ? response.checks : [],
    limitations: Array.isArray(response.limitations) ? response.limitations : [],
    nextAction: response.nextAction ?? null,
  };
}

/** Pull an `ayah-response` card out of one SSE line, if it carries one. */
export function parseAyahResponseLine(line: string): AyahResponse | null {
  const trimmed = line.trim();
  const payload = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed;
  if (!payload.startsWith('{') || !payload.includes('"ayah-response"')) return null;
  try {
    return readAyahResponse(JSON.parse(payload));
  } catch {
    return null;
  }
}
