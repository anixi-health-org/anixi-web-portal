import type { DoctorDashboardWorkspace, DoctorDashboardWidget } from '../types/doctorDashboard';
import { planDashboardRequest, shortAyahText, type DashboardPlan } from './dashboardCompiler';
import { normalizeDashboardLayout, packPanelSpans } from './dashboardLayout';
import { presetForIntent } from './dashboardPresets';

const EMPTY: DoctorDashboardWorkspace = { activeBoardId: null, boards: [] };

function saved(plan: DashboardPlan) {
  if (plan.action !== 'save') {
    throw new Error(`Expected a save, got ${plan.action}: ${JSON.stringify(plan)}`);
  }
  return plan;
}

function replyOf(plan: DashboardPlan) {
  if (plan.action !== 'reply') {
    throw new Error(`Expected a reply, got ${plan.action}: ${JSON.stringify(plan)}`);
  }
  return plan.reply;
}

function active(plan: DashboardPlan) {
  const { workspace } = saved(plan);
  const board = workspace.boards.find((entry) => entry.id === workspace.activeBoardId);
  if (!board) throw new Error('No active board');
  return board;
}

function bindings(widgets: DoctorDashboardWidget[]) {
  return widgets.filter((widget) => widget.type !== 'stat_row').map((widget) => widget.dataBinding);
}

function statBindings(widgets: DoctorDashboardWidget[]) {
  const row = widgets.find((widget) => widget.type === 'stat_row');
  return ((row?.config?.stats as Array<{ dataBinding?: string }>) ?? []).map((stat) => stat.dataBinding);
}

/** Every number and row on a board must come from a live binding, never static config. */
function expectOnlyLiveData(widgets: DoctorDashboardWidget[]) {
  for (const widget of widgets) {
    if (widget.type === 'stat_row') {
      for (const stat of widget.config?.stats as Array<Record<string, unknown>>) {
        expect(stat.dataBinding).toBeTruthy();
        expect(stat.value).toBeUndefined();
      }
    } else {
      expect(widget.dataBinding).toBeTruthy();
      expect(widget.config?.items).toBeUndefined();
      expect(widget.config?.points).toBeUndefined();
    }
  }
}

function withBoard(prompt: string): DoctorDashboardWorkspace {
  return saved(planDashboardRequest(prompt, EMPTY)).workspace;
}

describe('planDashboardRequest: building boards', () => {
  it('builds a schedule board with today and later days, not two copies of today', () => {
    const board = active(planDashboardRequest('Make the schedule widget', EMPTY));
    expect(board.title).toBe('Schedule');
    expect(bindings(board.widgets)).toEqual(['today_appointments', 'later_appointments']);
    expect(statBindings(board.widgets)).toContain('today_appointment_count');
    expectOnlyLiveData(board.widgets);
  });

  it('builds a follow-up tracker around the open-items queue', () => {
    const board = active(planDashboardRequest('Make a follow-up tracker dashboard', EMPTY));
    expect(board.title).toBe('Follow-up tracker');
    expect(bindings(board.widgets)[0]).toBe('attention_items');
    expect(statBindings(board.widgets)).toEqual(
      expect.arrayContaining(['attention_count', 'pending_appointments']),
    );
  });

  it('builds revenue from invoices this month', () => {
    const board = active(planDashboardRequest('Show me revenue and invoices this month', EMPTY));
    expect(board.title).toBe('Revenue this month');
    expect(statBindings(board.widgets)).toEqual([
      'invoice_total_month',
      'invoice_paid_month',
      'invoice_outstanding_month',
      'invoice_count_month',
    ]);
    expect(bindings(board.widgets)).toEqual(['invoices_month', 'unpaid_invoices_month']);
  });

  it('builds a blood pressure board for uncontrolled BP', () => {
    const board = active(planDashboardRequest('Which patients have uncontrolled BP?', EMPTY));
    expect(board.title).toBe('Blood pressure control');
    expect(bindings(board.widgets)).toContain('bp_uncontrolled_patients');
    expect(statBindings(board.widgets)).toContain('bp_uncontrolled_count');
    expectOnlyLiveData(board.widgets);
  });

  it('maps a morning briefing to the command center', () => {
    const board = active(planDashboardRequest('Give me a morning briefing', EMPTY));
    expect(board.title).toBe('Morning command center');
    expect(bindings(board.widgets)).toEqual([
      'next_patient',
      'today_appointments',
      'attention_items',
      'bp_uncontrolled_patients',
    ]);
  });

  it('combines several topics into one board and honours an explicit name', () => {
    const board = active(
      planDashboardRequest('Build a board with my schedule and unpaid invoices called Front desk', EMPTY),
    );
    expect(board.title).toBe('Front desk');
    expect(bindings(board.widgets)).toEqual(
      expect.arrayContaining(['today_appointments', 'invoices_month']),
    );
  });

  it('keeps a minimal board minimal even when it names its parts', () => {
    const board = active(
      planDashboardRequest(
        'I want a minimalist dashboard, just today’s schedule and who needs attention',
        EMPTY,
      ),
    );
    expect(board.title).toBe("Today's clinic");
    expect(bindings(board.widgets)).toEqual(['today_appointments', 'attention_items']);
  });

  it('keeps the all-appointments board covering later days and pending requests', () => {
    const board = active(planDashboardRequest('Create a dashboard for all my appointments', EMPTY));
    expect(board.title).toBe('Appointments');
    expect(bindings(board.widgets)).toEqual([
      'today_appointments',
      'later_appointments',
      'pending_confirmation_appointments',
    ]);
  });

  it('turns a vague request into a sensible default and says so', () => {
    const plan = saved(planDashboardRequest('make me something useful', EMPTY));
    expect(active(plan).title).toBe('Morning command center');
    expect(plan.reply.text).toMatch(/did not name anything specific/);
  });

  it('opens the existing overview for a vague request instead of rebuilding it', () => {
    const workspace = withBoard('Build me a morning clinic command center');
    const tailored = saved(planDashboardRequest('Remove the up next card', workspace)).workspace;
    const plan = saved(planDashboardRequest('make it better', tailored));
    expect(plan.operation).toBe('switch');
    expect(bindings(active(plan).widgets)).not.toContain('next_patient');
  });

  it('is honest that clinical stability is not recorded', () => {
    const plan = saved(
      planDashboardRequest('Create a patient caseload overview with stable vs critical counts', EMPTY),
    );
    expect(active(plan).title).toBe('Caseload overview');
    expect(statBindings(active(plan).widgets)).not.toContain('critical_patients');
    expect(plan.reply.text).toMatch(/does not record clinical stability/);
  });

  it('opens an existing identical board instead of duplicating it', () => {
    const workspace = withBoard('Create a dashboard for all my appointments');
    const renamed = {
      ...workspace,
      boards: workspace.boards.map((board) => ({ ...board, title: 'My bookings', id: 'my-bookings' })),
      activeBoardId: 'my-bookings',
    };
    const plan = saved(planDashboardRequest('Show all my appointments', renamed));
    expect(plan.operation).toBe('switch');
    expect(plan.workspace.boards).toHaveLength(1);
  });

  it('rebuilds a board with the same title in place', () => {
    const workspace = withBoard('Make a follow-up tracker dashboard');
    const plan = saved(planDashboardRequest('Make a follow-up tracker dashboard', workspace));
    expect(plan.workspace.boards).toHaveLength(1);
  });
});

describe('planDashboardRequest: editing the active board', () => {
  it('adds widgets to the open board instead of making a new one', () => {
    const workspace = withBoard('Make the schedule widget');
    const plan = saved(planDashboardRequest('Add a follow-up tracker next', workspace));
    expect(plan.operation).toBe('add');
    expect(plan.workspace.boards).toHaveLength(1);
    expect(bindings(active(plan).widgets)).toEqual(
      expect.arrayContaining(['today_appointments', 'attention_items']),
    );
  });

  it('says when the open board already has what was asked for', () => {
    const workspace = withBoard('Make the schedule widget');
    const plan = planDashboardRequest('add the schedule widget', workspace);
    expect(plan.action).toBe('reply');
  });

  it('starts a separate board when asked for a new one', () => {
    const workspace = withBoard('Make the schedule widget');
    const plan = saved(planDashboardRequest('Add a new board for revenue', workspace));
    expect(plan.operation).toBe('create');
    expect(plan.workspace.boards.map((board) => board.title)).toEqual(['Schedule', 'Revenue this month']);
  });

  it('removes a widget by name', () => {
    const workspace = withBoard('Build me a morning clinic command center');
    const plan = saved(planDashboardRequest('Remove the up next card', workspace));
    expect(bindings(active(plan).widgets)).not.toContain('next_patient');
    expect(plan.reply.text).toBe('Removed Up next from Morning command center.');
  });

  it('removes a topic along with its key numbers', () => {
    const workspace = withBoard('Build me a morning clinic command center');
    const board = active(planDashboardRequest('get rid of the blood pressure stuff', workspace));
    expect(bindings(board.widgets)).not.toContain('bp_uncontrolled_patients');
    expect(statBindings(board.widgets)).not.toContain('bp_uncontrolled_count');
  });

  it('replies with what is on the board when the target is not there', () => {
    const workspace = withBoard('Make the schedule widget');
    const reply = replyOf(planDashboardRequest('remove the weather widget', workspace));
    expect(reply.text).toMatch(/Schedule has/);
  });

  it('moves a widget to the top', () => {
    const workspace = withBoard('Build me a morning clinic command center');
    const board = active(planDashboardRequest('Move needs your attention to the top', workspace));
    expect(bindings(board.widgets)[0]).toBe('attention_items');
  });

  it('moves a widget below another', () => {
    const workspace = withBoard('Build me a morning clinic command center');
    const board = active(
      planDashboardRequest('put the up next card below the blood pressure list', workspace),
    );
    const order = bindings(board.widgets);
    expect(order.indexOf('next_patient')).toBe(order.indexOf('bp_uncontrolled_patients') + 1);
  });

  it('swaps two widgets', () => {
    const workspace = withBoard('Create a dashboard for all my appointments');
    const board = active(planDashboardRequest("swap coming up and today's schedule", workspace));
    expect(bindings(board.widgets).slice(0, 2)).toEqual(['later_appointments', 'today_appointments']);
  });

  it('renames the open workspace', () => {
    const workspace = withBoard('Make the schedule widget');
    const plan = saved(planDashboardRequest('Rename this workspace to "Monday clinic"', workspace));
    expect(active(plan).title).toBe('Monday clinic');
    expect(active(plan).id).toBe('schedule');
  });

  it('renames a named board', () => {
    const first = withBoard('Make the schedule widget');
    const workspace = saved(planDashboardRequest('Add a new board for revenue', first)).workspace;
    const plan = saved(planDashboardRequest('rename the schedule board to Clinic day', workspace));
    expect(plan.workspace.boards.map((board) => board.title)).toEqual(['Clinic day', 'Revenue this month']);
  });

  it('renames a single widget', () => {
    const workspace = withBoard('Make the schedule widget');
    const board = active(planDashboardRequest('rename the coming up widget to Later this week', workspace));
    expect(board.widgets.find((widget) => widget.dataBinding === 'later_appointments')?.title).toBe(
      'Later this week',
    );
  });

  it('deletes a whole board', () => {
    const first = withBoard('Make the schedule widget');
    const workspace = saved(planDashboardRequest('Add a new board for revenue', first)).workspace;
    const plan = saved(planDashboardRequest('delete the revenue board', workspace));
    expect(plan.workspace.boards.map((board) => board.title)).toEqual(['Schedule']);
    expect(plan.workspace.activeBoardId).toBe('schedule');
  });

  it('resets everything', () => {
    const workspace = withBoard('Make the schedule widget');
    const plan = saved(planDashboardRequest('Reset my dashboard and start fresh', workspace));
    expect(plan.workspace.boards).toHaveLength(0);
  });
});

describe('planDashboardRequest: requests it cannot fulfil', () => {
  it.each([
    ['Show me the weather in Cape Town', /outside Anixi/],
    ['Chart HbA1c for my diabetics', /Lab values/],
    ['Fill the board with sample data', /only show real practice data/],
    ['Forecast next month’s revenue', /never projections/],
    ['Track nurse shifts', /Staff hours/],
  ])('replies helpfully to "%s" without changing the board', (prompt, expected) => {
    const reply = replyOf(planDashboardRequest(prompt, EMPTY));
    expect(reply.text).toMatch(expected);
    expect(reply.suggestions?.length).toBeGreaterThan(0);
  });

  it('answers a help question', () => {
    const plan = planDashboardRequest('What can you build?', EMPTY);
    expect(plan.action).toBe('reply');
  });

  it('explains edits when there is no board yet', () => {
    expect(planDashboardRequest('remove the schedule', EMPTY).action).toBe('reply');
  });

  it('hands open-ended requests it cannot place to Ayah', () => {
    expect(planDashboardRequest('Line up my diabetic patients by age band', EMPTY).action).toBe('ayah');
  });

  it('builds what it can and flags the part it cannot', () => {
    const plan = saved(planDashboardRequest('Revenue this month and the weather', EMPTY));
    expect(active(plan).title).toBe('Revenue this month');
    expect(plan.reply.text).toMatch(/outside Anixi/);
  });
});

describe('layout', () => {
  it('packs panels into full rows', () => {
    expect(packPanelSpans(['standard'])).toEqual([12]);
    expect(packPanelSpans(['standard', 'standard'])).toEqual([6, 6]);
    expect(packPanelSpans(['compact', 'standard'])).toEqual([4, 8]);
    expect(packPanelSpans(['compact', 'standard', 'standard', 'standard'])).toEqual([4, 8, 6, 6]);
    expect(packPanelSpans(['standard', 'standard', 'standard'])).toEqual([6, 6, 12]);
    expect(packPanelSpans(['compact', 'compact', 'compact'])).toEqual([4, 4, 4]);
  });

  it('drops invented content from saved boards', () => {
    const widgets = normalizeDashboardLayout([
      { id: 'a', type: 'stat', title: 'Revenue', config: { value: 'R 99 000' } },
      { id: 'b', type: 'list', title: 'Made up', config: { items: [{ title: 'Jane Doe' }] } },
      { id: 'c', type: 'sparkline', dataBinding: 'patient_growth', config: { points: [1, 2, 3] } },
      { id: 'd', type: 'schedule', dataBinding: 'today_appointments' },
      { id: 'e', type: 'schedule', dataBinding: 'today_appointments' },
      { id: 'f', type: 'list', dataBinding: 'made_up_binding' },
    ]);
    expect(widgets.map((widget) => widget.type)).toEqual(['stat_row', 'schedule']);
    expect(statBindings(widgets)).toEqual(['patient_growth']);
  });

  it('builds every starter preset from live bindings only', () => {
    (['morning', 'minimal', 'appointments', 'caseload', 'preClinic', 'followUps'] as const).forEach(
      (kind) => expectOnlyLiveData(presetForIntent(kind).widgets),
    );
  });
});

describe('shortAyahText', () => {
  it('keeps the closing answer and drops tool narration', () => {
    const text =
      "I'll start by reading the current dashboard so I keep any boards you still want. " +
      'No diabetic patients are recorded on your panel. Age bands are not available either.';
    expect(shortAyahText(text)).toBe(
      'No diabetic patients are recorded on your panel. Age bands are not available either.',
    );
  });
});
