import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MonthPicker } from '../components/MonthPicker';
import {
  UsersRound,
  UtensilsCrossed,
  TrendingUp,
  TrendingDown,
  ChefHat,
  Sun,
  Moon,
  ArrowUpRight,
  Coffee,
  WalletCards,
  PieChart
} from 'lucide-react';
import { format } from 'date-fns';
import { useMembers, useMeals, useDeposits, useSettings, useVendorPayments } from '../contexts';
import { getMealRateForMonth, calculateMealCost, formatMealRate } from '../utils/pricing';

export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { members } = useMembers();
  const { allMeals } = useMeals();
  const { allDeposits } = useDeposits();
  const { vendorPayments } = useVendorPayments();
  const { settings } = useSettings();

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [yDash, mDash] = selectedMonth.split('-').map(Number);
  const currentMonthName = format(new Date(yDash, mDash - 1, 1), 'MMMM yyyy');

  const stats = useMemo(() => {
    const activeMemberIds = new Set(members.filter(m => m.status === 'active').map(m => m.id));
    const activeMembers = activeMemberIds.size;
    const mealPrice = getMealRateForMonth(settings, selectedMonth);

    let monthMealsCount = 0;
    allMeals.forEach(mDoc => {
      if (mDoc.date.startsWith(selectedMonth)) {
        Object.entries(mDoc.entries || {}).forEach(([memberId, entry]) => {
          if (!activeMemberIds.has(memberId)) return;
          if (entry.lunch) monthMealsCount++;
          if (entry.dinner) monthMealsCount++;
          if (entry.guestLunch) monthMealsCount += entry.guestLunch;
          if (entry.guestDinner) monthMealsCount += entry.guestDinner;
        });
      }
    });

    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const todayDoc = allMeals.find(m => m.date === todayStr);
    let todayLunch = 0;
    let todayDinner = 0;
    let todayGuest = 0;

    if (todayDoc) {
      Object.entries(todayDoc.entries || {}).forEach(([memberId, entry]) => {
        if (!activeMemberIds.has(memberId)) return;
        if (entry.lunch) todayLunch++;
        if (entry.dinner) todayDinner++;
        if (entry.guestLunch) todayGuest += entry.guestLunch;
        if (entry.guestDinner) todayGuest += entry.guestDinner;
      });
    }

    const startStr = `${selectedMonth}-01`;
    let prevTotalDeposit = 0;
    let prevTotalMealCost = 0;

    allDeposits.forEach(d => {
      if (activeMemberIds.has(d.memberId) && d.date < startStr) {
        prevTotalDeposit += d.amount;
      }
    });
    allMeals.forEach(mDoc => {
      if (mDoc.date < startStr && mDoc.entries) {
        const pastRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
        Object.entries(mDoc.entries).forEach(([memberId, entry]) => {
          if (!activeMemberIds.has(memberId)) return;
          const cnt =
            (entry.lunch ? 1 : 0) +
            (entry.dinner ? 1 : 0) +
            (Number(entry.guestLunch) || 0) +
            (Number(entry.guestDinner) || 0);
          if (cnt > 0) prevTotalMealCost += calculateMealCost(cnt, pastRate);
        });
      }
    });
    const prevBalanceTotal = Math.round(prevTotalDeposit - prevTotalMealCost);

    const monthDepositAmount = allDeposits
      .filter(d => activeMemberIds.has(d.memberId) && d.date.startsWith(selectedMonth))
      .reduce((sum, d) => sum + d.amount, 0);

    const monthVendorPaid = vendorPayments
      .filter(vp => {
        const vpMonth = (vp as any).forMonth || vp.date.substring(0, 7);
        return vpMonth === selectedMonth;
      })
      .reduce((sum, vp) => sum + vp.amount, 0);

    const monthBillAmount = calculateMealCost(monthMealsCount, mealPrice);
    const netBalance = (prevBalanceTotal + monthDepositAmount) - monthBillAmount;
    const cashInHand = monthDepositAmount - monthVendorPaid;
    const collectionRatio = monthBillAmount > 0 ? Math.min(100, Math.round((monthDepositAmount / monthBillAmount) * 100)) : 100;

    return {
      activeMembers,
      monthMeals: monthMealsCount,
      monthBill: monthBillAmount,
      monthDeposit: monthDepositAmount,
      monthVendorPaid,
      netBalance,
      cashInHand,
      mealPrice,
      todayLunch,
      todayDinner,
      todayGuest,
      collectionRatio
    };
  }, [members, allMeals, allDeposits, vendorPayments, settings, selectedMonth]);

  const recentTransactions = useMemo(() => {
    const memberNameMap = new Map(members.map(m => [m.id, m.fullName]));
    const getMs = (v: any, fb: string): number => {
      if (typeof v === 'string') {
        const m = Date.parse(v);
        if (!Number.isNaN(m)) return m;
      } else if (v?.seconds) {
        return v.seconds * 1000;
      }
      const f = Date.parse(fb);
      return Number.isNaN(f) ? 0 : f;
    };

    const deposits = allDeposits.map(d => ({
      id: d.id,
      type: 'deposit' as const,
      amount: d.amount,
      date: d.date,
      sortMs: getMs((d as any).createdAt, d.date),
      label: memberNameMap.get(d.memberId) || 'Member Deposit',
      tag: d.type === 'final' ? 'Final Deposit' : 'Advance Deposit'
    }));

    const payments = vendorPayments.map(vp => ({
      id: vp.id,
      type: 'payment' as const,
      amount: vp.amount,
      date: vp.date,
      sortMs: getMs((vp as any).createdAt, vp.date),
      label: 'Food Vendor',
      tag: 'Vendor Payment'
    }));

    return [...deposits, ...payments].sort((a, b) => b.sortMs - a.sortMs).slice(0, 6);
  }, [allDeposits, vendorPayments, members]);

  const quickLinks = [
    { label: 'Record Daily Meals', path: '/meals', icon: UtensilsCrossed },
    { label: 'Add Member Deposit', path: '/money', icon: WalletCards },
    { label: 'Monthly Report Ledger', path: '/reports', icon: PieChart },
    { label: 'Vendor Settlements', path: '/accounting', icon: ChefHat },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Crisp Apple/Linear Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-slate-200 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Dashboard
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {currentMonthName} · Meal rate <span className="font-num font-semibold text-indigo-600 dark:text-indigo-400">৳{formatMealRate(stats.mealPrice)}</span>/meal
          </p>
        </div>

        <div className="flex items-center gap-2">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
        </div>
      </div>

      {/* Flat Minimal Content */}
      <div className="space-y-5 pb-4">
        {/* ROW 1: Flat 4-Column Financial KPI Strip (Zero Gradients, Sharp Borders) */}
        <div className="surface-card rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#232a38] overflow-hidden">
          <div className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Net Standing</span>
              <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                stats.netBalance >= 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
              }`}>
                {stats.netBalance >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {stats.netBalance >= 0 ? 'Surplus' : 'Due'}
              </span>
            </div>
            <div className="font-num text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {stats.netBalance < 0 ? '-' : '+'}৳{Math.abs(stats.netBalance).toLocaleString()}
            </div>
          </div>

          <div className="p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-2">Month Collected</span>
            <div className="font-num text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              ৳{stats.monthDeposit.toLocaleString()}
            </div>
          </div>

          <div className="p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-2">Month Bill</span>
            <div className="font-num text-2xl sm:text-3xl font-bold text-indigo-600 dark:text-indigo-400 tracking-tight">
              ৳{stats.monthBill.toLocaleString()}
            </div>
          </div>

          <div className="p-5">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-2">Cash in Hand</span>
            <div className={`font-num text-2xl sm:text-3xl font-bold tracking-tight ${stats.cashInHand < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
              {stats.cashInHand < 0 ? '-' : ''}৳{Math.abs(stats.cashInHand).toLocaleString()}
            </div>
          </div>
        </div>

        {/* ROW 2: 12-Col Split (Summary Metrics + Today's Kitchen) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 7-Col Operational Metrics + Collection Progress */}
          <div className="lg:col-span-7 surface-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Collection Progress</h3>
                <span className="font-num text-xs font-bold text-indigo-600 dark:text-indigo-400">{stats.collectionRatio}%</span>
              </div>
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full transition-all duration-500"
                  style={{ width: `${stats.collectionRatio}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-[#232a38]">
              <div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Active Members</span>
                <span className="font-num text-xl font-bold text-slate-900 dark:text-white mt-1 block">{stats.activeMembers}</span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Month Meals</span>
                <span className="font-num text-xl font-bold text-slate-900 dark:text-white mt-1 block">{stats.monthMeals}</span>
              </div>
              <div>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">Paid to Vendor</span>
                <span className="font-num text-xl font-bold text-slate-900 dark:text-white mt-1 block">৳{stats.monthVendorPaid.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* 5-Col Flat Today's Kitchen */}
          <div className="lg:col-span-5 surface-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Today’s Kitchen</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{format(new Date(), 'EEEE, dd MMM')}</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/meals')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
              >
                Open Tally <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] p-3.5 text-center">
                <Sun className="h-4 w-4 text-amber-500 mx-auto mb-1.5" />
                <div className="font-num text-2xl font-bold text-slate-900 dark:text-white">{stats.todayLunch}</div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Lunch</span>
              </div>
              <div className="rounded-xl bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] p-3.5 text-center">
                <Moon className="h-4 w-4 text-indigo-500 mx-auto mb-1.5" />
                <div className="font-num text-2xl font-bold text-slate-900 dark:text-white">{stats.todayDinner}</div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Dinner</span>
              </div>
              <div className="rounded-xl bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] p-3.5 text-center">
                <UsersRound className="h-4 w-4 text-slate-500 mx-auto mb-1.5" />
                <div className="font-num text-2xl font-bold text-slate-900 dark:text-white">{stats.todayGuest}</div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Guests</span>
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: 12-Col Split (Quick Actions + Recent Transactions) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 4-Col Clean Action List */}
          <div className="lg:col-span-4 surface-card rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-3">Quick Shortcuts</h3>
            <div className="divide-y divide-slate-100 dark:divide-[#232a38]">
              {quickLinks.map((act) => (
                <button
                  key={act.path}
                  type="button"
                  onClick={() => navigate(act.path)}
                  className="w-full py-3 flex items-center justify-between text-left group hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-lg bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] flex items-center justify-center text-slate-600 dark:text-slate-300 group-hover:border-indigo-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      <act.icon className="h-4 w-4" />
                    </div>
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {act.label}
                    </span>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400" />
                </button>
              ))}
            </div>
          </div>

          {/* 8-Col Minimal Recent Activity Table */}
          <div className="lg:col-span-8 surface-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-[#232a38] flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">Recent Transactions</h3>
              <span className="text-xs text-slate-400">Latest 6</span>
            </div>

            {recentTransactions.length === 0 ? (
              <div className="p-10 text-center text-slate-400">
                <Coffee className="h-9 w-9 mx-auto mb-2 opacity-40" />
                <p className="text-sm font-medium">No transactions yet</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#232a38]">
                {recentTransactions.map((tx, idx) => (
                  <div
                    key={`${tx.id}-${idx}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#f7f8fa] dark:hover:bg-[#1c222e]/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{tx.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tx.tag} · {(() => {
                          const d = new Date(tx.date.includes('T') ? tx.date : `${tx.date}T00:00:00`);
                          return Number.isNaN(d.getTime()) ? tx.date : format(d, 'dd MMM yyyy');
                        })()}
                      </p>
                    </div>
                    <span
                      className={`font-num text-sm font-bold shrink-0 ${
                        tx.type === 'deposit'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tx.type === 'deposit' ? '+' : '-'}৳{tx.amount.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
