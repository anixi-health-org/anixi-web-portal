import clsx from 'clsx';
import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon, InboxIcon, NoSymbolIcon } from '@heroicons/react/24/outline';
import type { DashboardAccent, DoctorDashboardWidget } from '../../../types/doctorDashboard';
import {
  resolveWidgetList,
  resolveWidgetStat,
  type DashboardListItem,
  type DashboardResolvedData,
} from '../../../hooks/useDoctorDashboardData';
import { ayahWidgetClass, ayahWidgetStyle } from '../../ayah/AyahMotion';

export const DASHBOARD_CARD =
  'rounded-xl border border-[#e8eaed] bg-white shadow-[0_1px_2px_rgba(28,39,49,0.04)]';

const ACCENT_BAR: Record<DashboardAccent, string> = {
  green: 'bg-[#427160]',
  teal: 'bg-[#2f7f7a]',
  blue: 'bg-[#3b6ea5]',
  amber: 'bg-[#c58a1b]',
  rose: 'bg-[#c2414f]',
  slate: 'bg-[#8291a5]',
};

const SEE_ALL: Record<string, { href: string; label: string }> = {
  today_appointments: { href: '/appointments', label: 'Open appointments' },
  later_appointments: { href: '/appointments', label: 'Open appointments' },
  upcoming_appointments: { href: '/appointments', label: 'Open appointments' },
  week_appointments: { href: '/appointments', label: 'Open appointments' },
  all_appointments: { href: '/appointments', label: 'Open appointments' },
  pending_confirmation_appointments: { href: '/appointments', label: 'Review requests' },
  bp_uncontrolled_patients: { href: '/health-monitor', label: 'Open Health Monitor' },
  invoices_month: { href: '/invoices', label: 'Open invoices' },
  unpaid_invoices_month: { href: '/invoices', label: 'Open invoices' },
  pending_activation_list: { href: '/patients', label: 'Open patients' },
  recent_patients: { href: '/patients', label: 'Open patients' },
};

function accentBar(accent?: string) {
  return ACCENT_BAR[(accent as DashboardAccent) ?? 'slate'] ?? ACCENT_BAR.slate;
}

function toneBadge(tone?: DashboardListItem['tone']) {
  if (tone === 'urgent') return 'bg-rose-50 text-rose-700 ring-1 ring-rose-100';
  if (tone === 'soon') return 'bg-amber-50 text-amber-800 ring-1 ring-amber-100';
  if (tone === 'routine') return 'bg-[#eef4f1] text-[#427160] ring-1 ring-[#427160]/10';
  return 'bg-slate-50 text-slate-600 ring-1 ring-slate-100';
}

function badgeLabel(badge: string): string {
  const text = badge.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Props = {
  widget: DoctorDashboardWidget;
  resolved: DashboardResolvedData;
  firstName?: string;
};

export function KpiTile({
  label,
  accent,
  hint,
  binding,
  resolved,
  dense,
}: {
  label: string;
  accent?: string;
  hint?: string;
  binding?: string;
  resolved: DashboardResolvedData;
  dense?: boolean;
}) {
  const stat = resolveWidgetStat(binding, { hint }, resolved);
  return (
    <div
      className={clsx(
        DASHBOARD_CARD,
        'relative flex min-w-0 flex-col overflow-hidden',
        dense ? 'px-3 py-2.5' : 'px-4 py-3.5',
      )}
    >
      <span className={clsx('absolute inset-y-0 left-0 w-[3px]', accentBar(accent))} aria-hidden />
      <p className="text-[11px] font-medium uppercase leading-snug tracking-wide text-[#65758b]">
        {label}
      </p>
      {stat.state === 'loading' ? (
        <span className={clsx('mt-2 block animate-pulse rounded bg-[#eef2f6]', dense ? 'h-5 w-12' : 'h-7 w-16')} />
      ) : stat.state === 'unavailable' ? (
        <p className={clsx('mt-2 font-medium text-[#94a3b8]', dense ? 'text-xs' : 'text-sm')}>
          {stat.reason}
        </p>
      ) : (
        <p
          className={clsx(
            'mt-1.5 font-bold leading-none tracking-tight text-[#1c2731] tabular-nums',
            dense ? 'text-lg' : 'text-[26px]',
          )}
        >
          {stat.value}
        </p>
      )}
      {!dense && hint && stat.state === 'ready' ? (
        <p className="mt-1.5 text-[11px] leading-snug text-[#94a3b8]">{hint}</p>
      ) : null}
    </div>
  );
}

export function kpiGridClass(count: number): string {
  if (count <= 1) return 'grid-cols-1';
  if (count === 2) return 'grid-cols-2';
  if (count === 3) return 'grid-cols-1 sm:grid-cols-3';
  if (count === 4) return 'grid-cols-2 lg:grid-cols-4';
  if (count === 5) return 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-5';
  return 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6';
}

function PanelShell({
  title,
  subtitle,
  accent,
  count,
  children,
}: {
  title?: string;
  subtitle?: string;
  accent?: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className={clsx(DASHBOARD_CARD, 'flex h-full flex-col')}>
      <header className="flex items-start gap-3 border-b border-[#eef2f6] px-4 py-3">
        <span className={clsx('mt-1.5 h-2 w-2 shrink-0 rounded-full', accentBar(accent))} aria-hidden />
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-semibold leading-snug text-[#344256]">{title ?? 'Details'}</h3>
          {subtitle ? <p className="mt-0.5 text-xs leading-snug text-[#65758b]">{subtitle}</p> : null}
        </div>
        {count != null && count > 0 ? (
          <span className="shrink-0 rounded-full bg-[#f1f5f9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#475569]">
            {count}
          </span>
        ) : null}
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </section>
  );
}

function EmptyState({ label, unavailable }: { label: string; unavailable?: boolean }) {
  const Icon = unavailable ? NoSymbolIcon : InboxIcon;
  return (
    <div className="flex items-center gap-2.5 px-4 py-4 text-sm text-[#8a97a8]">
      <Icon className="h-4 w-4 shrink-0 text-[#b6c0cc]" aria-hidden />
      <span>{label}</span>
    </div>
  );
}

function LoadingRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3 px-4 py-4" aria-busy="true">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3">
          <span className="h-3 w-10 animate-pulse rounded bg-[#eef2f6]" />
          <span className="h-3 flex-1 animate-pulse rounded bg-[#eef2f6]" />
        </div>
      ))}
    </div>
  );
}

function ListRow({ item, showRoutine }: { item: DashboardListItem; showRoutine: boolean }) {
  const badge =
    item.badge && (showRoutine || item.badge !== 'routine') ? badgeLabel(item.badge) : null;
  const body = (
    <>
      {item.meta ? (
        <span className="w-[60px] shrink-0 pt-px text-xs font-semibold tabular-nums text-[#344256]">
          {item.meta}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 break-words text-sm font-medium leading-snug text-[#1c2731]">
          {item.title}
        </p>
        {item.subtitle ? (
          <p className="mt-0.5 line-clamp-2 break-words text-xs leading-snug text-[#65758b]">
            {item.subtitle}
          </p>
        ) : null}
      </div>
      {badge ? (
        <span
          className={clsx(
            'shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold',
            toneBadge(item.tone),
          )}
        >
          {badge}
        </span>
      ) : null}
    </>
  );
  const rowClass = 'flex items-start gap-3 px-4 py-2.5';
  return item.href ? (
    <Link to={item.href} className={clsx(rowClass, 'transition-colors hover:bg-[#f8faf9]')}>
      {body}
    </Link>
  ) : (
    <div className={rowClass}>{body}</div>
  );
}

export function DashboardWidget({ widget, resolved }: Props) {
  const config = widget.config ?? {};

  if (widget.type === 'divider') {
    return (
      <div className="px-1 pt-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#65758b]">
          {widget.title}
        </p>
      </div>
    );
  }

  if (widget.type === 'hero' || widget.type === 'sparkline') {
    return null;
  }

  if (widget.type === 'note') {
    return (
      <PanelShell title={widget.title} subtitle={widget.subtitle} accent={widget.accent}>
        <p className="whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed text-[#344256]">
          {String(config.body ?? '')}
        </p>
      </PanelShell>
    );
  }

  if (widget.type === 'stat') {
    return (
      <KpiTile
        label={widget.title ?? 'Metric'}
        accent={widget.accent}
        hint={widget.subtitle}
        binding={widget.dataBinding}
        resolved={resolved}
      />
    );
  }

  if (widget.type === 'stat_row') {
    const stats = Array.isArray(config.stats)
      ? (config.stats as Array<{ label: string; accent?: string; hint?: string; dataBinding?: string }>)
      : [];
    return (
      <div className={clsx('grid gap-3', kpiGridClass(stats.length))}>
        {stats.map((stat) => (
          <KpiTile
            key={stat.dataBinding ?? stat.label}
            label={stat.label}
            accent={stat.accent}
            hint={stat.hint}
            binding={stat.dataBinding}
            resolved={resolved}
          />
        ))}
      </div>
    );
  }

  if (widget.type === 'progress') {
    const stat = resolveWidgetStat(widget.dataBinding, config, resolved);
    const captionKey = typeof config.captionBinding === 'string' ? config.captionBinding : undefined;
    const caption = captionKey ? resolved.notes[captionKey] : undefined;
    const value = stat.state === 'ready' ? Number(stat.value.replace('%', '')) : NaN;
    const clamped = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : null;

    return (
      <PanelShell title={widget.title ?? 'Progress'} subtitle={widget.subtitle} accent={widget.accent}>
        {stat.state === 'loading' ? (
          <LoadingRows rows={2} />
        ) : clamped == null ? (
          <EmptyState
            label={stat.state === 'unavailable' ? stat.reason : 'No data yet'}
            unavailable
          />
        ) : (
          <div className="px-4 py-4">
            <p className="text-[26px] font-bold leading-none tabular-nums text-[#1c2731]">{clamped}%</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#f1f5f9]">
              <div
                className={clsx('h-full rounded-full transition-all duration-700', accentBar(widget.accent))}
                style={{ width: `${clamped}%` }}
              />
            </div>
            {caption ? <p className="mt-2.5 text-xs leading-snug text-[#65758b]">{caption}</p> : null}
          </div>
        )}
      </PanelShell>
    );
  }

  const list = resolveWidgetList(widget.dataBinding, resolved);
  const isSchedule = widget.type === 'schedule';
  const emptyLabel =
    typeof config.emptyLabel === 'string'
      ? config.emptyLabel
      : isSchedule
        ? 'Nothing booked'
        : 'Nothing here right now';
  const limit = Number(config.limit);
  const max = Number.isFinite(limit) && limit > 0 ? limit : isSchedule ? 12 : 6;
  const items = list.state === 'ready' ? list.items : [];
  const visible = items.slice(0, max);
  const hidden = items.length - visible.length;
  const seeAll = widget.dataBinding ? SEE_ALL[widget.dataBinding] : undefined;

  return (
    <PanelShell
      title={widget.title}
      subtitle={widget.subtitle}
      accent={widget.accent}
      count={list.state === 'ready' && widget.dataBinding !== 'next_patient' ? items.length : undefined}
    >
      {list.state === 'loading' ? (
        <LoadingRows />
      ) : list.state === 'unavailable' ? (
        <EmptyState label={list.reason} unavailable />
      ) : visible.length === 0 ? (
        <EmptyState label={emptyLabel} />
      ) : (
        <div className="divide-y divide-[#f1f4f7]">
          {visible.map((item) => (
            <ListRow key={item.id} item={item} showRoutine={widget.type !== 'attention'} />
          ))}
        </div>
      )}
      {seeAll && (hidden > 0 || (visible.length > 0 && isSchedule)) ? (
        <Link
          to={seeAll.href}
          className="mt-auto flex items-center gap-1 border-t border-[#f1f4f7] px-4 py-2 text-xs font-medium text-[#427160] hover:text-[#365c4e]"
        >
          {hidden > 0 ? `${hidden} more` : seeAll.label}
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </Link>
      ) : null}
    </PanelShell>
  );
}

function spanClass(span: number, widget: DoctorDashboardWidget): string {
  if (widget.type === 'stat_row' || widget.type === 'divider') return 'col-span-12';
  const map: Record<number, string> = {
    3: 'col-span-12 sm:col-span-6 lg:col-span-3',
    4: 'col-span-12 lg:col-span-4',
    6: 'col-span-12 lg:col-span-6',
    8: 'col-span-12 lg:col-span-8',
    12: 'col-span-12',
  };
  return map[span] ?? 'col-span-12 lg:col-span-6';
}

export function DashboardWidgetGridItem({
  widget,
  resolved,
  firstName: _firstName,
  index = 0,
}: Props & { index?: number }) {
  return (
    <div
      className={ayahWidgetClass(index, spanClass(widget.span ?? 6, widget))}
      style={ayahWidgetStyle(index)}
    >
      <DashboardWidget widget={widget} resolved={resolved} />
    </div>
  );
}
