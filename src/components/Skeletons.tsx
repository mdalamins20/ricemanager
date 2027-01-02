import React from 'react';

export const ReportSkeleton: React.FC = () => (
  <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading monthly report">
    <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
    <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-[#232a38] overflow-hidden bg-white dark:bg-[#151922]">
      <div className="h-11 bg-slate-50 dark:bg-[#1c222e]" />
      <div className="divide-y divide-slate-100 dark:divide-[#232a38]">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="h-14 px-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-44">
              <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 flex-1 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
            {[...Array(5)].map((__, j) => (
              <div key={j} className="h-3.5 w-12 rounded bg-slate-200/80 dark:bg-slate-800/80" />
            ))}
          </div>
        ))}
      </div>
    </div>
    <div className="md:hidden space-y-3">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="h-32 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
      ))}
    </div>
  </div>
);

export const CardListSkeleton: React.FC<{ count?: number }> = ({ count = 5 }) => (
  <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading records">
    {[...Array(count)].map((_, i) => (
      <div key={i} className="h-18 rounded-2xl bg-slate-200/70 dark:bg-slate-800/70" />
    ))}
  </div>
);
