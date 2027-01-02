import React, { useEffect } from 'react';
import { X, Globe, Code2, Sparkles, Layers, ExternalLink } from 'lucide-react';

interface DeveloperProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeveloperProfileModal: React.FC<DeveloperProfileModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dev-profile-title"
        className="relative z-10 w-full max-w-sm bg-white dark:bg-[#151922] rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-[#232a38] shadow-xl overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        {/* Royal Indigo Top Hairline */}
        <div className="h-1 w-full bg-indigo-600 dark:bg-indigo-500" />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close developer profile"
          className="absolute top-4 right-4 h-8 w-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1e2433] transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Body */}
        <div className="px-6 pt-7 pb-6">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-3.5">
              <div className="h-20 w-20 rounded-full ring-2 ring-indigo-600/25 dark:ring-indigo-400/30 p-0.5 bg-white dark:bg-[#0d1017]">
                <img
                  src="/developer.png"
                  alt="Muhammad Al-amin"
                  className="h-full w-full rounded-full object-cover"
                />
              </div>
              <span
                className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#151922]"
                title="Available"
              />
            </div>

            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/70 dark:border-indigo-500/25 mb-2">
              <Sparkles className="h-3 w-3" />
              Creator of Khabarly
            </span>

            <h3
              id="dev-profile-title"
              className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight"
            >
              Muhammad Al-amin
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Web &amp; App Developer · Software Automator · UI/UX Designer
            </p>
          </div>

          {/* Basic Info Grid */}
          <div className="mt-5 rounded-xl bg-slate-50 dark:bg-[#0d1017] border border-slate-200/80 dark:border-[#232a38] divide-y divide-slate-200/70 dark:divide-[#232a38] text-xs">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Code2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                Focus
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Full-Stack, Flutter &amp; Automation
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                App Stack
              </span>
              <span className="font-num font-semibold text-slate-800 dark:text-slate-200">
                React · TS · Firebase
              </span>
            </div>
          </div>

          {/* Links */}
          <div className="mt-5 flex flex-col gap-2.5 pb-safe">
            <a
              href="https://mdalamin.web.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <Globe className="h-4 w-4" />
              <span>Visit Portfolio Website</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>

            <a
              href="https://github.com/mdalamins20"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-10 px-4 rounded-xl bg-slate-100 dark:bg-[#0d1017] hover:bg-slate-200/70 dark:hover:bg-[#1e2433] border border-slate-200 dark:border-[#232a38] text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98]"
            >
              <svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.58.23 2.75.11 3.04.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
              </svg>
              <span>GitHub · @mdalamins20</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
