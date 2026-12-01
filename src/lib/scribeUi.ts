/** Shared Tailwind bundles for Scribe surfaces (doctor portal). */

export const scribeFieldLabel = 'text-xs font-semibold uppercase tracking-wide text-[#65758b]';

export const scribeFieldHint = 'mt-1 block text-xs leading-relaxed text-[#65758b]';

/** Single hairline — matches portal glass inputs (no stacked ring + border). */
export const scribeInput =
  'glass-input mt-1.5 w-full rounded-xl border px-3 py-2.5 text-sm text-[#344256] shadow-none ring-0 focus:ring-0';

export const scribeTextarea =
  'glass-input mt-1.5 w-full resize-y rounded-xl border px-3 py-2.5 text-sm leading-relaxed text-[#344256] shadow-none ring-0 focus:ring-0 min-h-[5.5rem]';

export const scribeTextareaCompact =
  'glass-input mt-1 w-full resize-none rounded-xl border px-3 py-2 text-sm leading-snug text-[#344256] shadow-none ring-0 focus:ring-0 min-h-[2.75rem]';

/** Grouped blocks inside the main Scribe panel (patient row, visit type, etc.). */
export const scribeFieldGroup =
  'rounded-xl border border-[var(--glass-edge)] bg-white/40 p-4 sm:p-[1.125rem]';

/** Flat spacing for setup forms that must fit one viewport. */
export const scribeFieldGroupFlat = 'min-w-0 space-y-1';

export const scribeSectionTitle = 'font-heading text-lg font-semibold text-[#344256]';

export const scribeCard = 'clinic-panel-pad';

export const scribeChip =
  'inline-flex items-center rounded-full bg-[#eef4f1] px-2 py-0.5 text-[11px] font-medium text-[#427160]';

export const scribeBtnPrimary = 'btn-primary disabled:cursor-not-allowed disabled:opacity-60';

export const scribeBtnSecondary = 'btn-secondary disabled:cursor-not-allowed disabled:opacity-60';

export const scribeBtnGhost = 'btn-ghost text-anixi-green';

export const scribeBtnDanger =
  'btn-secondary border-red-200/80 text-red-700 hover:border-red-300 disabled:opacity-60';

export const scribeBtnSm = '!px-2.5 !py-1.5 !text-xs !rounded-lg';

/** Secondary actions on glass panels (Manage templates, Templates link). */
export const scribeOutlineBtn =
  'border border-[var(--glass-edge)] bg-white/75 shadow-sm ring-1 ring-black/[0.04] hover:border-anixi-green/35 hover:bg-white';

/** Visit-type tiles — same edge token as inputs; selection uses tint, not a heavy ring. */
export const scribeChoiceTile =
  'flex flex-col items-start rounded-xl border px-3.5 py-3.5 text-left transition-colors duration-200';

export const scribeChoiceTileIdle =
  'border-[var(--glass-edge)] bg-white/55 hover:border-anixi-green/30 hover:bg-white/80';

export const scribeChoiceTileSelected =
  'border-anixi-green/45 bg-[#f3f8f5] shadow-[inset_0_0_0_1px_rgba(66,113,96,0.12)]';
