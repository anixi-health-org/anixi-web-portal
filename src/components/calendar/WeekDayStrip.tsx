import React from 'react';
import clsx from 'clsx';
import { toDateKey } from './calendarDateUtils';

export type WeekDayStripProps = {
  weekDays: Date[];
  selectedDateKey: string;
  todayKey: string;
  visitCountByDay: (day: Date) => number;
  onSelectDay: (dateKey: string) => void;
  onPreviousWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
  monthLabel: string;
};

export const WeekDayStrip: React.FC<WeekDayStripProps> = ({
  weekDays,
  selectedDateKey,
  todayKey,
  visitCountByDay,
  onSelectDay,
  onPreviousWeek,
  onNextWeek,
  onToday,
  monthLabel,
}) => (
  <div className="rounded-2xl border border-[#e1e7ef] bg-white p-4 shadow-sm sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8FA0B6]">
          Week of
        </p>
        <h2 className="text-base font-semibold text-[#0E2340] sm:text-lg">{monthLabel}</h2>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onPreviousWeek}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e1e7ef] bg-white text-lg text-[#65758b] transition hover:border-anixi-green/40 hover:text-anixi-green"
          aria-label="Previous week"
        >
          ‹
        </button>
        <button
          type="button"
          onClick={onToday}
          className="inline-flex h-9 items-center rounded-lg border border-[#e1e7ef] bg-[#f8fafc] px-3 text-xs font-semibold text-[#344256] transition hover:border-anixi-green/40 hover:text-anixi-green"
        >
          Today
        </button>
        <button
          type="button"
          onClick={onNextWeek}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#e1e7ef] bg-white text-lg text-[#65758b] transition hover:border-anixi-green/40 hover:text-anixi-green"
          aria-label="Next week"
        >
          ›
        </button>
      </div>
    </div>

    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
      {weekDays.map((day) => {
        const key = toDateKey(day);
        const isSelected = key === selectedDateKey;
        const isToday = key === todayKey;
        const count = visitCountByDay(day);
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelectDay(key)}
            className={clsx(
              'group flex min-h-[4.5rem] flex-col items-center justify-center rounded-xl border px-1 py-2.5 transition sm:min-h-[5rem] sm:py-3',
              isSelected
                ? 'border-anixi-green bg-anixi-green text-white shadow-md shadow-anixi-green/20'
                : isToday
                  ? 'border-anixi-green/50 bg-anixi-green/5 ring-1 ring-anixi-green/25'
                  : 'border-[#eef2f6] bg-[#fafbfc] hover:border-anixi-green/35 hover:bg-white',
            )}
          >
            <span
              className={clsx(
                'text-[10px] font-semibold uppercase tracking-wide sm:text-[11px]',
                isSelected ? 'text-white/85' : 'text-[#8FA0B6]',
              )}
            >
              {day.toLocaleDateString('en-ZA', { weekday: 'short' })}
            </span>
            <span
              className={clsx(
                'mt-1 text-xl font-bold tabular-nums sm:text-2xl',
                isSelected ? 'text-white' : isToday ? 'text-anixi-green' : 'text-[#0E2340]',
              )}
            >
              {day.getDate()}
            </span>
            {count > 0 ? (
              <span
                className={clsx(
                  'mt-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums',
                  isSelected ? 'bg-white/20 text-white' : 'bg-anixi-green/10 text-anixi-green',
                )}
              >
                {count} visit{count === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="mt-1 h-[18px]" aria-hidden />
            )}
          </button>
        );
      })}
    </div>
  </div>
);

export default WeekDayStrip;
