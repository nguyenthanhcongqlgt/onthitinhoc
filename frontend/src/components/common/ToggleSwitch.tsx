import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: 'blue' | 'emerald' | 'amber' | 'indigo' | 'purple';
  disabled?: boolean;
  compact?: boolean;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  icon,
  accent = 'indigo',
  disabled = false,
  compact = false,
}) => {
  const trackActiveClass =
    accent === 'emerald'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : accent === 'amber'
      ? 'bg-amber-500 dark:bg-amber-500'
      : accent === 'blue'
      ? 'bg-teal-600 dark:bg-blue-600'
      : accent === 'purple'
      ? 'bg-purple-600 dark:bg-purple-500'
      : 'bg-teal-600 dark:bg-indigo-600';

  const switchEl = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked
          ? trackActiveClass
          : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-4.5' : 'translate-x-0.5'
        }`}
        style={{ transform: checked ? 'translateX(18px)' : 'translateX(3px)' }}
      />
    </button>
  );

  if (!label) {
    return switchEl;
  }

  return (
    <div
      onClick={() => !disabled && onChange(!checked)}
      className={`flex items-center justify-between gap-3 rounded-xl border transition-colors select-none ${
        compact ? 'px-2.5 py-1.5' : 'p-2.5'
      } ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'border-teal-500/40 dark:border-indigo-500/40 bg-teal-50/60 dark:bg-indigo-950/30'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 hover:border-slate-300 dark:hover:border-slate-700'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs sm:text-[13px] font-semibold text-slate-800 dark:text-slate-200">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="leading-snug">{label}</span>
        </div>
        {description && (
          <p className="mt-0.5 text-[11.5px] text-slate-500 dark:text-slate-400 leading-snug">
            {description}
          </p>
        )}
      </div>
      <div onClick={(e) => e.stopPropagation()} className="shrink-0">
        {switchEl}
      </div>
    </div>
  );
};
