import React, { useState, useEffect } from 'react';
import { Sidebar, BottomNav } from './Sidebar';
import { Settings, LogOut, Moon, Sun } from 'lucide-react';
import { useNavigate, useLocation } from 'react-router-dom';
import { auth } from '../firebase';
import { InstallPWA } from './InstallPWA';
import { useSettings, useAuth } from '../contexts';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { messName, loading } = useSettings();
  const { user } = useAuth();
  const [isDark, setIsDark] = useState(() => localStorage.getItem('theme') === 'dark');

  useEffect(() => {
    const root = window.document.documentElement;
    const body = window.document.body;
    if (isDark) {
      root.classList.add('dark');
      body.classList.add('dark');
      body.classList.remove('light');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      body.classList.remove('dark');
      body.classList.add('light');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark(!isDark);
  const isLoginPage = location.pathname === '/login';

  if (loading) {
    return (
      <div className="fixed inset-0 z-[100] bg-[#f7f8fa] dark:bg-[#0d1017] flex flex-col items-center justify-center">
        <div className="flex flex-col items-center gap-5 animate-in fade-in duration-300">
          <div className="h-16 w-16 rounded-2xl border border-slate-200 dark:border-[#232a38] shadow-xs overflow-hidden flex items-center justify-center">
            <img src="/logo-light.png" alt="Khabarly Logo" className="h-full w-full object-cover dark:hidden" />
            <img src="/logo-dark.png" alt="Khabarly Logo" className="h-full w-full object-cover hidden dark:block" />
          </div>
          <div className="text-center">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              Khabar<span className="text-indigo-600 dark:text-indigo-400">ly</span>
            </h1>
          </div>
          <div className="w-36 h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full w-1/3 bg-indigo-600 dark:bg-indigo-400 rounded-full animate-[loading_1.2s_infinite_ease-in-out]"></div>
          </div>
        </div>
        <style>{`
          @keyframes loading {
            0% { transform: translateX(-100%); }
            100% { transform: translateX(300%); }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="h-screen overflow-hidden flex app-canvas transition-colors duration-200">
      {/* Desktop 72px Slim Icon-Rail */}
      {!isLoginPage && <Sidebar isDark={isDark} toggleTheme={toggleTheme} />}

      <main className={`flex-1 ${!isLoginPage ? 'md:ml-[72px]' : ''} h-full flex flex-col relative overflow-hidden`}>
        {/* Clean Minimal Mobile Header */}
        {!isLoginPage && (
          <header className="md:hidden bg-white/95 dark:bg-[#151922]/95 backdrop-blur-xl border-b border-slate-200 dark:border-[#232a38] px-4 py-2.5 pt-safe flex items-center justify-between z-40 shrink-0">
            <a
              href="https://mdalamins20.netlify.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5"
            >
              <div className="h-8 w-8 rounded-lg border border-slate-200 dark:border-[#232a38] overflow-hidden flex items-center justify-center">
                <img src="/logo-light.png" alt="Khabarly" className="w-full h-full object-cover dark:hidden" />
                <img src="/logo-dark.png" alt="Khabarly" className="w-full h-full object-cover hidden dark:block" />
              </div>
              <span className="font-display font-bold text-base text-slate-900 dark:text-white tracking-tight">
                {messName}
              </span>
            </a>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                {isDark ? <Sun className="h-4.5 w-4.5 text-amber-400" /> : <Moon className="h-4.5 w-4.5" />}
              </button>

              <InstallPWA className="text-[11px] py-1.5 px-2.5 font-semibold rounded-xl" />

              {user && (
                <>
                  <button
                    type="button"
                    onClick={() => navigate('/settings')}
                    aria-label="Open Settings"
                    className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    <Settings className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => { auth.signOut(); navigate('/reports'); }}
                    aria-label="Sign Out"
                    className="h-10 w-10 flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors"
                  >
                    <LogOut className="h-4.5 w-4.5" />
                  </button>
                </>
              )}
            </div>
          </header>
        )}

        {/* Main Content Canvas */}
        <div
          className={
            isLoginPage
              ? 'flex-1 flex items-center justify-center overflow-y-auto'
              : 'flex-1 overflow-y-auto'
          }
        >
          {isLoginPage ? (
            children
          ) : (
            <div className="px-4 md:px-8 pt-4 md:pt-7 pb-24 md:pb-10 max-w-[1440px] mx-auto w-full">
              {children}
            </div>
          )}
        </div>

        {/* Clean Flat Mobile Bottom Bar */}
        {!isLoginPage && <BottomNav />}
      </main>
    </div>
  );
};
