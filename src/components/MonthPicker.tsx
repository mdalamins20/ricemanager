import React from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';

interface MonthPickerProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  max?: string;
  min?: string;
}

export const MonthPicker: React.FC<MonthPickerProps> = ({
  value,
  onChange,
  className = '',
  max,
  min
}) => {
  const currentMonth = format(new Date(), 'yyyy-MM');
  const effectiveMax = max || currentMonth;

  const isNextDisabled = value >= effectiveMax;
  const isPrevDisabled = min ? value <= min : false;

  const handlePrev = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isPrevDisabled) return;
    const [y, m] = value.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const prevStr = format(prevDate, 'yyyy-MM');
    if (!min || prevStr >= min) onChange(prevStr);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isNextDisabled) return;
    const [y, m] = value.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const nextStr = format(nextDate, 'yyyy-MM');
    if (nextStr <= effectiveMax) onChange(nextStr);
  };

  return (
    <div
      className={`flex items-center gap-1 bg-white dark:bg-[#151922] px-1.5 py-1 rounded-xl border border-slate-200 dark:border-[#232a38] hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-colors ${className}`}
    >
      <button
        type="button"
        onClick={handlePrev}
        disabled={isPrevDisabled}
        aria-label="Previous Month"
        className={`h-8 w-8 flex items-center justify-center rounded-lg transition-colors shrink-0 ${
          isPrevDisabled
            ? 'opacity-25 cursor-not-allowed text-slate-300 dark:text-slate-600 pointer-events-none'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 cursor-pointer'
        }`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div className="flex items-center gap-1.5 px-1 flex-1 min-w-0">
        <Calendar className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
        <input
          type="month"
          aria-label="Select Month"
          value={value}
          max={effectiveMax}
          min={min}
          onChange={(e) => {
            const val = e.target.value;
            if (val) {
              if (val > effectiveMax) onChange(effectiveMax);
              else if (min && val < min) onChange(min);
              else onChange(val);
            }
          }}
          className="bg-transparent outline-none text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 cursor-pointer w-full min-w-[120px]"
        />
      </div>

      <button
        type="button"
        onClick={handleNext}
        disabled={isNextDisabled}
        aria-label="Next Month"
        className={`h-8 w-8 flex items-center justify-center rounded-lg transition-colors shrink-0 ${
          isNextDisabled
            ? 'opacity-25 cursor-not-allowed text-slate-300 dark:text-slate-600 pointer-events-none'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 cursor-pointer'
        }`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
};
