import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Clock, ChevronLeft, ChevronRight, X, Check } from 'lucide-react';

export interface DateTimePreset {
  label: string;
  getValue: () => string; // YYYY-MM-DDTHH:mm
}

interface DateTimePickerFieldProps {
  label: string;
  value: string; // YYYY-MM-DDTHH:mm or ''
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  accent?: 'blue' | 'amber' | 'indigo';
  minValue?: string; // YYYY-MM-DDTHH:mm for dimming earlier dates
  presets?: DateTimePreset[];
  error?: boolean;
  disabled?: boolean;
}

const WEEKDAYS_VN = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MINUTE_QUICK_STEPS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function toLocalDateTimeValue(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function parseLocalDateTimeValue(value: string): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value.trim());
  if (!match) {
    const fallback = new Date(value);
    return isNaN(fallback.getTime()) ? null : fallback;
  }
  const [, y, m, d, hh, mm] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
  return isNaN(date.getTime()) ? null : date;
}

export function formatDateTimeVN(value: string): string {
  const d = parseLocalDateTimeValue(value);
  if (!d) return '';
  const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return `${dayNames[d.getDay()]}, ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} • ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export const DateTimePickerField: React.FC<DateTimePickerFieldProps> = ({
  label,
  value,
  onChange,
  placeholder = 'Chọn ngày & giờ...',
  helperText,
  accent = 'blue',
  minValue,
  presets,
  error = false,
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 340,
  });

  const parsedValue = useMemo(() => parseLocalDateTimeValue(value), [value]);
  const parsedMin = useMemo(() => parseLocalDateTimeValue(minValue || ''), [minValue]);

  // Calendar view state (year, month 0-11)
  const [viewYear, setViewYear] = useState<number>(() => (parsedValue || parsedMin || new Date()).getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => (parsedValue || parsedMin || new Date()).getMonth());

  // Draft date/time inside popover (updates immediately when user picks)
  const [draftDate, setDraftDate] = useState<Date>(() => parsedValue || new Date());

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popWidth = Math.min(360, window.innerWidth - 16);
    const popHeight = 420;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < popHeight && rect.top > popHeight;

    let left = rect.left;
    if (left + popWidth > window.innerWidth - 8) {
      left = window.innerWidth - popWidth - 8;
    }
    if (left < 8) left = 8;

    const top = openAbove
      ? Math.max(8, rect.top - popHeight - 6)
      : Math.min(window.innerHeight - popHeight - 8, rect.bottom + 6);

    setCoords({ top: Math.max(8, top), left, width: popWidth });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const base = parsedValue || parsedMin || (() => {
      const now = new Date();
      now.setSeconds(0, 0);
      const roundedMin = Math.ceil(now.getMinutes() / 5) * 5;
      now.setMinutes(roundedMin);
      return now;
    })();
    setDraftDate(new Date(base));
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    updatePosition();

    const handleScrollOrResize = () => updatePosition();
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, parsedValue, parsedMin, updatePosition]);

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0, Sunday = 6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{ date: Date; inCurrentMonth: boolean }> = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      cells.push({
        date: new Date(viewYear, viewMonth - 1, daysInPrevMonth - i),
        inCurrentMonth: false,
      });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: new Date(viewYear, viewMonth, d),
        inCurrentMonth: true,
      });
    }
    while (cells.length % 7 !== 0) {
      const nextDay = cells.length - (startWeekday + daysInMonth) + 1;
      cells.push({
        date: new Date(viewYear, viewMonth + 1, nextDay),
        inCurrentMonth: false,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const commitDateTime = (next: Date) => {
    const normalized = new Date(
      next.getFullYear(),
      next.getMonth(),
      next.getDate(),
      Math.max(0, Math.min(23, next.getHours())),
      Math.max(0, Math.min(59, next.getMinutes())),
      0,
      0
    );
    setDraftDate(normalized);
    setViewYear(normalized.getFullYear());
    setViewMonth(normalized.getMonth());
    onChange(toLocalDateTimeValue(normalized));
  };

  const handleSelectDay = (day: Date) => {
    const next = new Date(draftDate);
    next.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
    commitDateTime(next);
  };

  const handleSelectHour = (h: number) => {
    const next = new Date(draftDate);
    next.setHours(h);
    commitDateTime(next);
  };

  const handleSelectMinute = (m: number) => {
    const next = new Date(draftDate);
    next.setMinutes(m);
    commitDateTime(next);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  const today = new Date();
  const displayStr = formatDateTimeVN(value);

  const labelColorClass =
    accent === 'amber'
      ? 'text-amber-700 dark:text-amber-300'
      : accent === 'indigo'
      ? 'text-indigo-700 dark:text-indigo-300'
      : 'text-slate-700 dark:text-slate-300';

  const triggerBorderClass = error
    ? 'border-red-500 ring-1 ring-red-500/40'
    : isOpen
    ? accent === 'amber'
      ? 'border-amber-500 ring-2 ring-amber-500/25'
      : 'border-indigo-500 ring-2 ring-indigo-500/25'
    : accent === 'amber'
    ? 'border-amber-300 dark:border-amber-500/40 hover:border-amber-400 dark:hover:border-amber-400'
    : 'border-slate-300 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500';

  const defaultPresets: DateTimePreset[] = useMemo(() => {
    if (presets && presets.length > 0) return presets;
    return [
      {
        label: 'Bây giờ',
        getValue: () => {
          const d = new Date();
          d.setSeconds(0, 0);
          return toLocalDateTimeValue(d);
        },
      },
      {
        label: '+15 phút',
        getValue: () => {
          const d = new Date(Date.now() + 15 * 60 * 1000);
          d.setSeconds(0, 0);
          return toLocalDateTimeValue(d);
        },
      },
      {
        label: 'Ngày mai 07:30',
        getValue: () => {
          const d = new Date();
          d.setDate(d.getDate() + 1);
          d.setHours(7, 30, 0, 0);
          return toLocalDateTimeValue(d);
        },
      },
    ];
  }, [presets]);

  const activeDayClass =
    accent === 'amber'
      ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
      : 'bg-indigo-600 text-white font-bold shadow-sm';

  return (
    <div className="min-w-0">
      <label className={`block text-[11px] font-semibold mb-1 ${labelColorClass}`}>
        {label}
      </label>

      <div className="relative">
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setIsOpen((o) => !o)}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border bg-white dark:bg-slate-950 text-left text-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${triggerBorderClass}`}
        >
          <span className="inline-flex items-center gap-2 min-w-0 flex-1">
            <Calendar
              className={`h-3.5 w-3.5 shrink-0 ${
                accent === 'amber'
                  ? 'text-amber-500 dark:text-amber-400'
                  : 'text-indigo-600 dark:text-indigo-400'
              }`}
            />
            <span
              className={`truncate font-mono text-[11px] ${
                displayStr
                  ? accent === 'amber'
                    ? 'text-amber-800 dark:text-amber-200 font-semibold'
                    : 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {displayStr || placeholder}
            </span>
          </span>
          {value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onChange('');
                }
              }}
              className="p-0.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors shrink-0"
              title="Xóa thời gian"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </div>

      {helperText && (
        <p className="text-[10px] text-slate-500 dark:text-slate-500 mt-1 leading-tight">
          {helperText}
        </p>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={popoverRef}
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-[100] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3.5 text-slate-900 dark:text-slate-100 select-none"
          >
            {/* Quick presets */}
            <div className="flex flex-wrap gap-1.5 mb-3 pb-2.5 border-b border-slate-200 dark:border-slate-800">
              {defaultPresets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    const nextVal = p.getValue();
                    if (!nextVal) return;
                    const parsed = parseLocalDateTimeValue(nextVal);
                    if (parsed) {
                      commitDateTime(parsed);
                    }
                  }}
                  className="px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-500/35 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 text-[10px] font-bold text-indigo-700 dark:text-indigo-200 transition-colors cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Month navigation */}
            <div className="flex items-center justify-between mb-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                aria-label="Tháng trước"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                Tháng {viewMonth + 1} / {viewYear}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                aria-label="Tháng sau"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Weekday headers */}
            <div className="grid grid-cols-7 gap-1 mb-1 text-center">
              {WEEKDAYS_VN.map((w, idx) => (
                <div
                  key={w}
                  className={`text-[10px] font-bold py-0.5 ${
                    idx >= 5 ? 'text-rose-500 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {w}
                </div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-1 mb-3">
              {calendarDays.map(({ date, inCurrentMonth }) => {
                const isSelected = Boolean(parsedValue) && isSameCalendarDay(date, parsedValue!);
                const isToday = isSameCalendarDay(date, today);
                const isBeforeMin =
                  Boolean(parsedMin) && startOfDay(date).getTime() < startOfDay(parsedMin!).getTime();

                return (
                  <button
                    key={date.toISOString()}
                    type="button"
                    onClick={() => handleSelectDay(date)}
                    className={`h-7 rounded-lg text-[11px] font-mono transition-colors cursor-pointer flex items-center justify-center ${
                      isSelected
                        ? activeDayClass
                        : isToday
                        ? 'border border-indigo-500 text-indigo-700 dark:text-indigo-300 font-bold bg-indigo-50/70 dark:bg-indigo-500/15'
                        : inCurrentMonth
                        ? isBeforeMin
                          ? 'text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        : 'text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            {/* Time selector */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  <Clock className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                  Chọn giờ &amp; phút
                </span>
                <div className="flex items-center gap-1">
                  <select
                    value={draftDate.getHours()}
                    onChange={(e) => handleSelectHour(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                    aria-label="Chọn giờ"
                  >
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={h}>
                        {pad2(h)} giờ
                      </option>
                    ))}
                  </select>
                  <span className="font-bold text-slate-400">:</span>
                  <select
                    value={draftDate.getMinutes()}
                    onChange={(e) => handleSelectMinute(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono font-bold text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none cursor-pointer"
                    aria-label="Chọn phút"
                  >
                    {Array.from({ length: 60 }, (_, m) => (
                      <option key={m} value={m}>
                        {pad2(m)} phút
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quick minute pills */}
              <div className="flex flex-wrap gap-1">
                {MINUTE_QUICK_STEPS.map((m) => {
                  const activeMin = draftDate.getMinutes() === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleSelectMinute(m)}
                      className={`px-1.5 py-0.5 rounded-md font-mono text-[10px] font-semibold border transition-colors cursor-pointer ${
                        activeMin
                          ? 'border-indigo-500 bg-indigo-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                      }`}
                    >
                      :{pad2(m)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Popover footer */}
            <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setIsOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer"
              >
                Xóa giờ
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!value) {
                    commitDateTime(draftDate);
                  }
                  setIsOpen(false);
                }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                Xong
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
