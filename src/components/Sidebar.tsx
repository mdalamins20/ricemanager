import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UsersRound,
  UtensilsCrossed,
  PieChart,
  Settings2,
  LogOut,
  ChefHat,
  WalletCards,
  Moon,
  Sun
} from 'lucide-react';
import { auth } from '../firebase';
import { useAuth } from '../contexts';
import { DeveloperProfileModal } from './DeveloperProfileModal';

const NavItems = [
  { icon: LayoutDashboard, label: 'Dashboard', shortLabel: 'Home', path: '/' },
  { icon: UsersRound, label: 'Members', shortLabel: 'Members', path: '/members' },
  { icon: UtensilsCrossed, label: 'Daily Meals', shortLabel: 'Meals', path: '/meals' },
  { icon: WalletCards, label: 'Deposits', shortLabel: 'Money', path: '/money' },
  { icon: PieChart, label: 'Reports', shortLabel: 'Report', path: '/reports' },
  { icon: ChefHat, label: 'Accounting', shortLabel: 'Vendor', path: '/accounting' },
];

interface SidebarProps {
  isDark?: boolean;
  toggleTheme?: () => void;
}

/**
 * 72px Apple/Linear Slim Icon-Rail Sidebar with crisp hover tooltip pills
 */
export const Sidebar: React.FC<SidebarProps> = ({ isDark, toggleTheme }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [showDevProfile, setShowDevProfile] = useState(false);

  const handleLogout = () => {
    auth.signOut();
    navigate('/reports');
  };

  const visibleNavItems = user ? NavItems : NavItems.filter(item => item.path === '/reports');

  return (
    <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-[72px] z-40 flex-col items-center justify-between py-4 bg-white dark:bg-[#151922] border-r border-slate-200 dark:border-[#232a38] transition-colors">
      {/* Top: Brand Monogram */}
      <a
        href="https://mdalamin.web.app/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Khabarly Home"
        className="group relative h-11 w-11 rounded-xl border border-slate-200 dark:border-[#232a38] overflow-hidden flex items-center justify-center hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
      >
        <img src="/logo-light.png" alt="Khabarly" className="h-full w-full object-cover dark:hidden" />
        <img src="/logo-dark.png" alt="Khabarly" className="h-full w-full object-cover hidden dark:block" />
        <span className="pointer-events-none absolute left-[62px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
          Khabarly
        </span>
      </a>

      {/* Center: Slim Icon Rail */}
      <nav aria-label="Main Navigation" className="flex flex-col items-center gap-1.5 w-full px-2.5">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            aria-label={item.label}
            className={({ isActive }) => `
              group relative h-11 w-11 rounded-xl flex items-center justify-center transition-all duration-150
              ${isActive
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'}
            `}
          >
            {({ isActive }) => (
              <>
                <item.icon className={`h-[19px] w-[19px] ${isActive ? 'stroke-[2.2px]' : 'stroke-[1.75px]'}`} />
                <span className="pointer-events-none absolute left-[56px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        ))}

        {user && (
          <>
            <div className="w-6 h-px bg-slate-200 dark:bg-[#232a38] my-1.5" />
            <NavLink
              to="/settings"
              aria-label="Settings"
              className={({ isActive }) => `
                group relative h-11 w-11 rounded-xl flex items-center justify-center transition-all duration-150
                ${isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'}
              `}
            >
              <Settings2 className="h-[19px] w-[19px] stroke-[1.8px]" />
              <span className="pointer-events-none absolute left-[56px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
                Settings
              </span>
            </NavLink>
          </>
        )}
      </nav>

      {/* Bottom: Developer Avatar, Theme & Sign Out */}
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={() => setShowDevProfile(true)}
          aria-label="Developer Profile"
          className="group relative h-10 w-10 rounded-full ring-2 ring-slate-200 dark:ring-[#232a38] hover:ring-indigo-500 dark:hover:ring-indigo-400 transition-all active:scale-95"
        >
          <img
            src="/developer.png"
            alt="Muhammad Al-amin"
            className="h-full w-full rounded-full object-cover"
          />
          <span className="pointer-events-none absolute left-[54px] top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
            Developer Profile
          </span>
        </button>

        {toggleTheme && (
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="group relative h-11 w-11 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {isDark ? <Sun className="h-[19px] w-[19px] text-amber-400" /> : <Moon className="h-[19px] w-[19px]" />}
            <span className="pointer-events-none absolute left-[56px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
              {isDark ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>
        )}

        {user && (
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign Out"
            className="group relative h-11 w-11 rounded-xl flex items-center justify-center text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            <LogOut className="h-[19px] w-[19px]" />
            <span className="pointer-events-none absolute left-[56px] px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all shadow-lg z-50">
              Sign Out
            </span>
          </button>
        )}
      </div>

      <DeveloperProfileModal
        isOpen={showDevProfile}
        onClose={() => setShowDevProfile(false)}
      />
    </aside>
  );
};

/**
 * Clean Apple-style Flat Mobile Bottom Tab Bar
 */
export const BottomNav: React.FC = () => {
  const { user } = useAuth();
  const visibleNavItems = user ? NavItems : NavItems.filter(item => item.path === '/reports');

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 md:hidden z-[100] bg-white/95 dark:bg-[#151922]/95 backdrop-blur-xl border-t border-slate-200 dark:border-[#232a38] pb-safe"
    >
      <div className="flex justify-around items-center h-15 px-1">
        {visibleNavItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => `
              flex flex-col items-center justify-center flex-1 h-full gap-1 transition-colors
              ${isActive
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}
            `}
          >
            {({ isActive }) => (
              <>
                <item.icon className={`h-5 w-5 ${isActive ? 'stroke-[2.3px]' : 'stroke-[1.7px]'}`} />
                <span className={`text-[10px] leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.shortLabel}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

export const MobileNav: React.FC = () => null;
