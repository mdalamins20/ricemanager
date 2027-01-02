import React, { useMemo, useState } from 'react';
import { Member } from '../../types';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, parseISO } from 'date-fns';
import { X, SunMedium, MoonStar, Utensils, Wallet, TrendingUp, TrendingDown } from 'lucide-react';
import { useMeals, useDeposits, useSettings } from '../../contexts';
import { MonthPicker } from '../MonthPicker';
import { getMealRateForMonth, calculateMealCost, formatMealRate } from '../../utils/pricing';

interface MemberHistoryProps {
  member: Member;
  initialMonth?: string;
  onClose: () => void;
}

const formatSignedBDT = (amount: number) =>
  `${amount > 0 ? '+' : amount < 0 ? '-' : ''}৳${Math.abs(amount).toLocaleString()}`;

export const MemberHistory: React.FC<MemberHistoryProps> = ({ member, initialMonth, onClose }) => {
  const [selectedMonth, setSelectedMonth] = useState(initialMonth || format(new Date(), 'yyyy-MM'));
  const [filterType, setFilterType] = useState<'all' | 'meals' | 'off'>('all');

  const { allMeals, loading: mealsLoading } = useMeals();
  const { allDeposits, loading: depositsLoading } = useDeposits();
  const { settings, loading: settingsLoading } = useSettings();
  const dataLoading = settingsLoading || mealsLoading || depositsLoading;

  const currentPrice = getMealRateForMonth(settings, selectedMonth);

  const historyData = useMemo(() => {
    if (dataLoading) return null;

    const [year, month] = selectedMonth.split('-').map(Number);
    const startDate = startOfMonth(new Date(year, month - 1));
    const endDate = endOfMonth(new Date(year, month - 1));
    const startStr = format(startDate, 'yyyy-MM-dd');
    const daysInMonth = eachDayOfInterval({ start: startDate, end: endDate });

    let prevDeposits = 0;
    let prevMealCost = 0;
    allDeposits.forEach((d) => {
      if (d.memberId === member.id && d.date < startStr) {
        prevDeposits += d.amount;
      }
    });
    allMeals.forEach((mDoc) => {
      if (mDoc.date < startStr) {
        const entry = mDoc.entries?.[member.id];
        if (entry) {
          const meals =
            (entry.lunch ? 1 : 0) +
            (entry.dinner ? 1 : 0) +
            (Number(entry.guestLunch) || 0) +
            (Number(entry.guestDinner) || 0);
          const pastRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
          prevMealCost += calculateMealCost(meals, pastRate);
        }
      }
    });
    const prevBalance = Math.round(prevDeposits - prevMealCost);

    let monthAdvance = 0;
    let monthFinal = 0;
    allDeposits.forEach((d) => {
      if (d.memberId === member.id && d.date.startsWith(selectedMonth)) {
        if (d.type === 'final') monthFinal += d.amount;
        else monthAdvance += d.amount;
      }
    });
    const totalMonthDeposit = monthAdvance + monthFinal;

    let monthLunch = 0;
    let monthDinner = 0;
    let monthGuest = 0;
    let monthMealsCount = 0;

    const dailyData = daysInMonth.map((day) => {
      const dateStr = format(day, 'yyyy-MM-dd');
      const mealDoc = allMeals.find((m) => m.date === dateStr);
      let lunch = false;
      let dinner = false;
      let guestLunch = 0;
      let guestDinner = 0;

      if (mealDoc && mealDoc.entries?.[member.id]) {
        const entry = mealDoc.entries[member.id];
        lunch = Boolean(entry.lunch);
        dinner = Boolean(entry.dinner);
        guestLunch = Number(entry.guestLunch) || 0;
        guestDinner = Number(entry.guestDinner) || 0;
      }

      const guestTotal = guestLunch + guestDinner;
      const dailyTotal = (lunch ? 1 : 0) + (dinner ? 1 : 0) + guestTotal;

      if (lunch) monthLunch++;
      if (dinner) monthDinner++;
      monthGuest += guestTotal;
      monthMealsCount += dailyTotal;

      return {
        date: day,
        dateStr,
        lunch,
        dinner,
        guestLunch,
        guestDinner,
        guestTotal,
        dailyTotal,
        cost: calculateMealCost(dailyTotal, currentPrice),
      };
    });

    const monthTotalCost = calculateMealCost(monthMealsCount, currentPrice);
    const availableFunds = prevBalance + totalMonthDeposit;
    const monthClosingBalance = availableFunds - monthTotalCost;

    return {
      prevBalance,
      totalMonthDeposit,
      monthLunch,
      monthDinner,
      monthGuest,
      monthMealsCount,
      monthTotalCost,
      monthClosingBalance,
      dailyData,
    };
  }, [selectedMonth, member.id, allMeals, allDeposits, currentPrice, settings, dataLoading]);

  const filteredDays = useMemo(() => {
    if (!historyData) return [];
    if (filterType === 'meals') return historyData.dailyData.filter((d) => d.dailyTotal > 0);
    if (filterType === 'off') return historyData.dailyData.filter((d) => d.dailyTotal === 0);
    return historyData.dailyData;
  }, [historyData, filterType]);

  const activeDaysCount = useMemo(
    () => historyData?.dailyData.filter((d) => d.dailyTotal > 0).length || 0,
    [historyData]
  );
  const offDaysCount = useMemo(
    () => historyData?.dailyData.filter((d) => d.dailyTotal === 0).length || 0,
    [historyData]
  );

  const closingBalance = historyData?.monthClosingBalance || 0;
  const isDue = closingBalance < 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-2xl lg:max-w-3xl bg-[#f7f8fa] dark:bg-[#0d1017] rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-[#232a38] shadow-xl flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200">
        {/* Modal Top Header */}
        <div className="flex-none bg-white dark:bg-[#151922] px-5 py-4 border-b border-slate-200/80 dark:border-[#232a38] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="h-11 w-11 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 text-base font-bold overflow-hidden">
                {member.photoBase64 ? (
                  <img
                    src={member.photoBase64}
                    alt={member.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  member.fullName.charAt(0).toUpperCase()
                )}
              </div>
              <span
                className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#151922] ${
                  member.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {member.fullName}
                </h3>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full border ${
                    member.status === 'active'
                      ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                      : 'bg-slate-100 dark:bg-[#1e2433] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-[#232a38]'
                  }`}
                >
                  {member.status}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Monthly meal &amp; billing log
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close member history"
            onClick={onClose}
            className="h-9 w-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1e2433] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Month Selector Bar */}
        <div className="flex-none px-5 py-3 bg-white dark:bg-[#151922] border-b border-slate-200/80 dark:border-[#232a38] flex items-center justify-between gap-3">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          <div className="text-right">
            <span className="text-[11px] font-medium text-slate-400 block">Rate / Meal</span>
            <span className="font-num text-sm font-bold text-indigo-600 dark:text-indigo-400">
              ৳{formatMealRate(currentPrice)}
            </span>
          </div>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 no-scrollbar">
          {/* Flat 4-Col KPI Strip */}
          <div className="surface-card rounded-2xl grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#232a38] overflow-hidden">
            <div className="p-3.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Meals
                </span>
                <Utensils className="h-3.5 w-3.5 text-indigo-500" />
              </div>
              <div className="font-num text-xl font-bold text-slate-900 dark:text-white">
                {historyData?.monthMealsCount || 0}
              </div>
              <div className="font-num text-[11px] text-slate-400 mt-0.5 truncate">
                L: {historyData?.monthLunch || 0} · D: {historyData?.monthDinner || 0}
                {(historyData?.monthGuest || 0) > 0 && ` · G: ${historyData?.monthGuest}`}
              </div>
            </div>

            <div className="p-3.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Meal Cost
                </span>
                <TrendingDown className="h-3.5 w-3.5 text-indigo-500" />
              </div>
              <div className="font-num text-xl font-bold text-indigo-600 dark:text-indigo-400">
                ৳{(historyData?.monthTotalCost || 0).toLocaleString()}
              </div>
              <div className="font-num text-[11px] text-slate-400 mt-0.5">
                {historyData?.monthMealsCount || 0} × ৳{formatMealRate(currentPrice)}
              </div>
            </div>

            <div className="p-3.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Deposits
                </span>
                <Wallet className="h-3.5 w-3.5 text-emerald-500" />
              </div>
              <div className="font-num text-xl font-bold text-emerald-600 dark:text-emerald-400">
                ৳{(historyData?.totalMonthDeposit || 0).toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">Month total</div>
            </div>

            <div className="p-3.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isDue ? 'Net Due' : 'Net Surplus'}
                </span>
                {isDue ? (
                  <TrendingDown className="h-3.5 w-3.5 text-rose-500" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-500" />
                )}
              </div>
              <div
                className={`font-num text-xl font-bold ${
                  isDue
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {formatSignedBDT(closingBalance)}
              </div>
              <div className="font-num text-[11px] text-slate-400 mt-0.5 truncate">
                Prev: {formatSignedBDT(historyData?.prevBalance || 0)}
              </div>
            </div>
          </div>

          {/* Daily Breakdown Header & Filter Tabs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div>
              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Daily Breakdown
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {format(parseISO(`${selectedMonth}-01`), 'MMMM yyyy')}
              </p>
            </div>

            <div className="inline-flex items-center p-1 bg-white dark:bg-[#151922] rounded-xl border border-slate-200 dark:border-[#232a38] self-start sm:self-auto">
              {[
                { key: 'all' as const, label: `All (${historyData?.dailyData.length || 0})` },
                { key: 'meals' as const, label: `Meals (${activeDaysCount})` },
                { key: 'off' as const, label: `Off (${offDaysCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    filterType === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Daily List Items */}
          <div className="space-y-2 pb-1">
            {filteredDays.map((day) => {
              const hasMeals = day.dailyTotal > 0;
              return (
                <div
                  key={day.dateStr}
                  className={`flex items-center justify-between px-3.5 py-3 rounded-xl border transition-colors ${
                    hasMeals
                      ? 'bg-white dark:bg-[#151922] border-slate-200/80 dark:border-[#232a38]'
                      : 'bg-slate-100/70 dark:bg-[#151922]/40 border-slate-200/50 dark:border-[#232a38]/50 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-10 w-10 rounded-xl flex flex-col items-center justify-center shrink-0 border ${
                        hasMeals
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200/70 dark:border-indigo-500/25 text-indigo-700 dark:text-indigo-300'
                          : 'bg-white dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-400'
                      }`}
                    >
                      <span className="font-num text-xs font-bold leading-none">
                        {format(day.date, 'dd')}
                      </span>
                      <span className="text-[9px] uppercase font-semibold leading-none mt-1">
                        {format(day.date, 'MMM')}
                      </span>
                    </div>

                    <div>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white block leading-tight">
                        {format(day.date, 'EEEE')}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {hasMeals
                          ? `${day.dailyTotal} meal${day.dailyTotal > 1 ? 's' : ''}`
                          : 'No meal recorded'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <div
                        className={`h-7 px-2 rounded-lg flex items-center gap-1 text-xs font-semibold border ${
                          day.lunch
                            ? 'bg-indigo-600 dark:bg-indigo-500 border-indigo-600 dark:border-indigo-500 text-white'
                            : 'bg-slate-50 dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-400'
                        }`}
                        title={day.lunch ? 'Lunch eaten' : 'Lunch off'}
                      >
                        <SunMedium className="h-3 w-3 shrink-0" />
                        <span className="text-[11px]">L</span>
                      </div>
                      {day.guestLunch > 0 && (
                        <span className="font-num text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                          +{day.guestLunch}G
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <div
                        className={`h-7 px-2 rounded-lg flex items-center gap-1 text-xs font-semibold border ${
                          day.dinner
                            ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                            : 'bg-slate-50 dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-400'
                        }`}
                        title={day.dinner ? 'Dinner eaten' : 'Dinner off'}
                      >
                        <MoonStar className="h-3 w-3 shrink-0" />
                        <span className="text-[11px]">D</span>
                      </div>
                      {day.guestDinner > 0 && (
                        <span className="font-num text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                          +{day.guestDinner}G
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right w-14 shrink-0">
                    <span
                      className={`font-num text-sm font-bold ${
                        hasMeals
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      {hasMeals ? `৳${day.cost}` : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex-none bg-white dark:bg-[#151922] px-5 py-3.5 border-t border-slate-200/80 dark:border-[#232a38] flex items-center justify-between pb-safe">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Meals:{' '}
              <strong className="font-num text-slate-900 dark:text-white">
                {historyData?.monthMealsCount || 0}
              </strong>
            </span>
            <span>·</span>
            <span>
              Bill:{' '}
              <strong className="font-num text-indigo-600 dark:text-indigo-400">
                ৳{(historyData?.monthTotalCost || 0).toLocaleString()}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold transition-colors active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
