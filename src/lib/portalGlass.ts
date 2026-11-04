/** Shared Tailwind + CSS class bundles for glassmorphism surfaces. */

export const glassPanel =
  'glass-panel rounded-2xl transition-[box-shadow,transform,border-color] duration-300 ease-out';

export const glassPanelInteractive =
  'glass-panel glass-panel--interactive rounded-2xl transition-[box-shadow,transform,border-color] duration-300 ease-out';

export const glassStat = 'glass-stat rounded-2xl p-5';

export const glassHeader = 'glass-header';

export const portalCanvas = 'portal-canvas relative min-h-full';

export const glassInput =
  'glass-input rounded-xl border px-4 py-2 text-base transition-all duration-200';

export const glassAuthPanel = 'glass-auth-panel rounded-2xl p-5 sm:p-6';

export const clinicPanelPad = 'clinic-panel-pad';

export const clinicTableShell = 'clinic-table-shell';

/** Keep page content inside the main column (avoids overlapping the sidebar). */
export const portalPageBounds = 'min-w-0 max-w-full';

/** Bottom padding so footers and primary actions clear the scroll viewport. */
export const portalPageScrollPad = 'pb-20 sm:pb-24';

/** Standard responsive KPI / metric card grid (never more than 4 columns). */
export const portalStatGrid =
  'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

export const portalStatGridLoose =
  'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
