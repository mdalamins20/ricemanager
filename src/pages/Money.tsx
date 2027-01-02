import React, { useEffect, useState, useMemo, useDeferredValue } from 'react';
import { db } from '../firebase';
import { Button } from '../components/Button';
import { Plus, Trash2, AlertTriangle, X, Banknote, Search, ChevronDown } from 'lucide-react';
import { Deposit } from '../types';
import { format } from 'date-fns';
import { useAuth, useMembers, useMeals, useDeposits, useSettings } from '../contexts';
import { MonthPicker } from '../components/MonthPicker';
import { getMealRateForMonth, calculateMealCost, formatMealRate } from '../utils/pricing';
import { formatWhatsAppPhone } from '../utils/phone';
import { Toast } from '../components/Toast';
import { getWhatsAppApiUrl, getApiHeaders } from '../utils/apiConfig';
import { CardListSkeleton } from '../components/Skeletons';

export const Money: React.FC = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearch = useDeferredValue(searchQuery);
  const [toast, setToast] = useState<{
    show: boolean;
    type: 'success' | 'error' | 'warning' | 'info';
    message: string;
  }>({
    show: false,
    type: 'success',
    message: '',
  });

  const showToast = (type: 'success' | 'error' | 'warning' | 'info', message: string) => {
    setToast({ show: true, type, message });
  };

  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    deposit: (Deposit & { memberName: string }) | null;
  }>({ isOpen: false, deposit: null });

  const [formData, setFormData] = useState({
    memberId: '',
    amount: '',
    targetMonth: format(new Date(), 'yyyy-MM'),
    type: 'advance' as 'advance' | 'final',
    note: '',
  });

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  const { user } = useAuth();
  const { members, loading: membersLoading } = useMembers();
  const { allMeals, loading: mealsLoading } = useMeals();
  const { allDeposits, loading: depositsLoading } = useDeposits();
  const { settings, loading: settingsLoading } = useSettings();
  const dataLoading = membersLoading || mealsLoading || depositsLoading || settingsLoading;

  const selectedMemberStats = useMemo(() => {
    if (!formData.memberId) return null;
    const targetMonth = formData.targetMonth || selectedMonth;
    const price = getMealRateForMonth(settings, targetMonth);
    const startStr = `${targetMonth}-01`;

    let prevTotalDeposit = 0;
    let prevMealCost = 0;
    allDeposits.forEach((d) => {
      if (d.memberId === formData.memberId && d.date < startStr) {
        prevTotalDeposit += d.amount;
      }
    });
    allMeals.forEach((mDoc) => {
      if (mDoc.date < startStr) {
        const entry = mDoc.entries?.[formData.memberId];
        if (entry) {
          let docMeals = 0;
          if (entry.lunch) docMeals++;
          if (entry.dinner) docMeals++;
          docMeals += Number(entry.guestLunch) || 0;
          docMeals += Number(entry.guestDinner) || 0;
          const docRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
          prevMealCost += calculateMealCost(docMeals, docRate);
        }
      }
    });
    const prevBalance = Math.round(prevTotalDeposit - prevMealCost);

    let monthDeposit = 0;
    let advanceDeposit = 0;
    let finalDeposit = 0;
    allDeposits.forEach((d) => {
      if (d.memberId === formData.memberId && d.date.startsWith(targetMonth)) {
        if (d.type === 'final') finalDeposit += d.amount;
        else advanceDeposit += d.amount;
        monthDeposit += d.amount;
      }
    });

    let monthMeals = 0;
    let lunchCount = 0;
    let dinnerCount = 0;
    let guestLunchCount = 0;
    let guestDinnerCount = 0;
    allMeals.forEach((mDoc) => {
      if (mDoc.date.startsWith(targetMonth)) {
        const entry = mDoc.entries?.[formData.memberId];
        if (entry) {
          if (entry.lunch) {
            monthMeals++;
            lunchCount++;
          }
          if (entry.dinner) {
            monthMeals++;
            dinnerCount++;
          }
          const gL = Number(entry.guestLunch) || 0;
          const gD = Number(entry.guestDinner) || 0;
          monthMeals += gL;
          guestLunchCount += gL;
          monthMeals += gD;
          guestDinnerCount += gD;
        }
      }
    });

    const monthBill = calculateMealCost(monthMeals, price);
    const currentBalance = prevBalance + monthDeposit - monthBill;

    let formattedMonth = targetMonth;
    try {
      const [y, m] = targetMonth.split('-');
      formattedMonth = format(new Date(parseInt(y), parseInt(m) - 1, 1), 'MMMM yyyy');
    } catch {}

    return {
      targetMonth,
      formattedMonth,
      price,
      prevBalance,
      advanceDeposit,
      finalDeposit,
      monthDeposit,
      monthMeals,
      lunchCount,
      dinnerCount,
      guestMealCount: guestLunchCount + guestDinnerCount,
      monthBill,
      currentBalance,
    };
  }, [formData.memberId, formData.targetMonth, selectedMonth, allMeals, allDeposits, settings]);

  const deposits = useMemo(() => {
    return allDeposits
      .map((d) => {
        const member = members.find((m) => m.id === d.memberId);
        return { ...d, memberName: member ? member.fullName : 'Unknown', photoBase64: member?.photoBase64 };
      })
      .sort((a, b) => {
        const getStr = (v: any) =>
          typeof v === 'string' ? v : v?.seconds ? new Date(v.seconds * 1000).toISOString() : '';
        const dateA = getStr(a.createdAt) || a.date || '';
        const dateB = getStr(b.createdAt) || b.date || '';
        return dateB.localeCompare(dateA);
      });
  }, [allDeposits, members]);

  useEffect(() => {
    if (dataLoading) return;
    const stillExists = members.some((m) => m.id === formData.memberId);
    if (!formData.memberId || !stillExists) {
      const activeMembers = members.filter((m) => m.status === 'active');
      const nextId = activeMembers[0]?.id || members[0]?.id || '';
      if (nextId !== formData.memberId) {
        setFormData((prev) => ({ ...prev, memberId: nextId }));
      }
    }
  }, [dataLoading, members, formData.memberId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !formData.memberId || !formData.amount) return;

    const depositAmount = Number(formData.amount);
    if (isNaN(depositAmount) || depositAmount <= 0) {
      showToast('error', 'Please enter a valid positive deposit amount.');
      return;
    }
    const memberId = formData.memberId;
    const targetMonth = formData.targetMonth;
    const depositType = formData.type;
    const depositNote = formData.note || '';

    const member = members.find((m) => m.id === memberId);
    const memberName = member?.fullName || 'Unknown';
    const memberPhone = formatWhatsAppPhone(member?.phone);
    const updatedBalance = (selectedMemberStats?.currentBalance || 0) + depositAmount;

    try {
      await db.collection('deposits').add({
        memberId,
        amount: depositAmount,
        date: `${targetMonth}-01`,
        note: depositNote,
        type: depositType,
        createdAt: new Date().toISOString(),
      });

      setIsModalOpen(false);
      setFormData((prev) => ({ ...prev, amount: '', note: '', type: 'advance' }));
      showToast('success', `Deposit of ৳${depositAmount} for ${memberName} saved.`);

      if (memberPhone) {
        const apiBase = getWhatsAppApiUrl(settings);
        fetch(`${apiBase}/api/deposit-confirmation`, {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            memberName,
            phone: memberPhone,
            amount: depositAmount,
            currentBalance: updatedBalance,
            depositMonth: selectedMemberStats?.formattedMonth || targetMonth,
            totalDepositThisMonth: (selectedMemberStats?.monthDeposit || 0) + depositAmount,
            totalBillThisMonth: selectedMemberStats?.monthBill || 0,
          }),
        }).catch((err) => {
          console.log('[WhatsApp Bot] Offline or error:', err);
        });
      }
    } catch (error) {
      console.error('Error saving deposit:', error);
      showToast('error', 'Failed to save deposit. Please try again.');
    }
  };

  const initiateDelete = (deposit: Deposit & { memberName: string }) => {
    if (!user) return;
    setDeleteModal({ isOpen: true, deposit });
  };

  const confirmDelete = async () => {
    if (!deleteModal.deposit) return;
    const dep = deleteModal.deposit;
    try {
      await db.collection('deposits').doc(dep.id).delete();
      setDeleteModal({ isOpen: false, deposit: null });
      showToast('success', 'Deposit record deleted.');
    } catch (err) {
      console.error('Error deleting deposit:', err);
      showToast('error', 'Failed to delete deposit record.');
    }
  };

  const selectedMonthRate = getMealRateForMonth(settings, selectedMonth);
  const monthDeposits = useMemo(
    () => deposits.filter((deposit) => deposit.date.startsWith(selectedMonth)),
    [deposits, selectedMonth]
  );

  const filteredDeposits = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    if (!q) return monthDeposits;
    return monthDeposits.filter(
      (d) =>
        d.memberName.toLowerCase().includes(q) ||
        (d.note && d.note.toLowerCase().includes(q)) ||
        String(d.amount).includes(q)
    );
  }, [monthDeposits, deferredSearch]);

  const monthTotal = useMemo(
    () => monthDeposits.reduce((acc, curr) => acc + curr.amount, 0),
    [monthDeposits]
  );
  const uniqueMembersPaid = useMemo(
    () => new Set(monthDeposits.map((d) => d.memberId)).size,
    [monthDeposits]
  );

  const trueNetBalance = useMemo(() => {
    const [year, month] = selectedMonth.split('-');
    const nextMonthStr = format(new Date(parseInt(year), parseInt(month), 1), 'yyyy-MM-dd');

    let totalDeposit = 0;
    allDeposits.forEach((d) => {
      if (d.date < nextMonthStr) {
        totalDeposit += d.amount;
      }
    });

    let totalMealCost = 0;
    allMeals.forEach((mDoc) => {
      if (mDoc.date < nextMonthStr) {
        let docMeals = 0;
        Object.values(mDoc.entries || {}).forEach((entry) => {
          if (entry.lunch) docMeals++;
          if (entry.dinner) docMeals++;
          docMeals += Number(entry.guestLunch) || 0;
          docMeals += Number(entry.guestDinner) || 0;
        });
        const docRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
        totalMealCost += calculateMealCost(docMeals, docRate);
      }
    });

    return Math.round(totalDeposit - totalMealCost);
  }, [allMeals, allDeposits, selectedMonth, settings]);

  return (
    <div className="space-y-6 pb-20 md:pb-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-5 border-b border-slate-200/80 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-tight">
            Deposits
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage member advance &amp; final payments
          </p>
        </div>
        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          {user && (
            <Button
              onClick={() => {
                setFormData((prev) => ({ ...prev, targetMonth: selectedMonth }));
                setIsModalOpen(true);
              }}
              className="px-4 py-2.5"
            >
              <Plus className="h-4 w-4 stroke-[2.4px]" />
              <span>Add Deposit</span>
            </Button>
          )}
        </div>
      </div>

      {/* Flat Minimal 4-Col Treasury Strip */}
      <div className="surface-card rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-[#232a38] overflow-hidden">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Month Deposit</p>
          <h3 className="font-num text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            ৳{monthTotal.toLocaleString()}
          </h3>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Net Balance</p>
          <h3
            className={`font-num text-xl sm:text-2xl font-bold ${
              trueNetBalance >= 0
                ? 'text-slate-900 dark:text-white'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {trueNetBalance >= 0 ? '+' : '-'}৳{Math.abs(trueNetBalance).toLocaleString()}
          </h3>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Meal Rate</p>
          <h3 className="font-num text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            ৳{formatMealRate(selectedMonthRate)}
          </h3>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Members Paid</p>
          <h3 className="font-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {uniqueMembersPaid}
          </h3>
        </div>
      </div>

      {/* Transactions Card */}
      {dataLoading ? (
        <CardListSkeleton count={4} />
      ) : (
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#232a38] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                <Banknote className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Recent Transactions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-num">
                  {filteredDeposits.length} {filteredDeposits.length === 1 ? 'record' : 'records'}
                </p>
              </div>
            </div>

            {monthDeposits.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by member or note..."
                  className="w-full h-9 pl-8 pr-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <table className="hidden md:table w-full text-left">
            <thead className="bg-slate-50/80 dark:bg-[#0d1017]/60 border-b border-slate-200/80 dark:border-[#232a38]">
              <tr>
                <th className="px-5 py-3 font-semibold text-slate-500 dark:text-slate-400 text-xs">
                  Month / Paid On
                </th>
                <th className="px-5 py-3 font-semibold text-slate-500 dark:text-slate-400 text-xs">
                  Member
                </th>
                <th className="px-5 py-3 font-semibold text-slate-500 dark:text-slate-400 text-xs">
                  Amount
                </th>
                <th className="px-5 py-3 font-semibold text-slate-500 dark:text-slate-400 text-xs">
                  Note
                </th>
                <th className="px-5 py-3 text-right w-14"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-[#232a38]">
              {filteredDeposits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
                    <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                      <Banknote className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      No deposits found
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {searchQuery
                        ? 'Try a different search term.'
                        : 'Click Add Deposit to record a member payment.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredDeposits.map((deposit) => (
                  <tr
                    key={deposit.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-[#1a202c]/50 transition-colors"
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        {format(new Date(`${deposit.date}T00:00:00`), 'MMM yyyy')}
                      </div>
                      <div className="font-num text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        Paid {format(new Date(deposit.createdAt || deposit.date), 'dd MMM')}
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-400 overflow-hidden shrink-0">
                          {(deposit as any).photoBase64 ? (
                            <img
                              src={(deposit as any).photoBase64}
                              alt={deposit.memberName}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            deposit.memberName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                          {deposit.memberName}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                          +৳{deposit.amount.toLocaleString()}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide border ${
                            deposit.type === 'final'
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/25'
                              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                          }`}
                        >
                          {deposit.type === 'final' ? 'Final' : 'Advance'}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-500 dark:text-slate-400">
                      {deposit.note || <span className="text-slate-300 dark:text-slate-600">—</span>}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {user && (
                        <button
                          type="button"
                          aria-label={`Delete deposit for ${deposit.memberName}`}
                          onClick={() => initiateDelete(deposit)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Mobile List View */}
          <div className="md:hidden divide-y divide-slate-200/70 dark:divide-[#232a38]">
            {filteredDeposits.length === 0 ? (
              <div className="p-10 text-center">
                <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                  <Banknote className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                  No deposits found
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Tap Add Deposit above to record a payment.
                </p>
              </div>
            ) : (
              filteredDeposits.map((deposit) => (
                <div
                  key={deposit.id}
                  className="p-4 flex items-center justify-between gap-3 active:bg-slate-50 dark:active:bg-[#1a202c]/50 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="h-10 w-10 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm overflow-hidden shrink-0 border border-indigo-100 dark:border-indigo-500/20">
                      {(deposit as any).photoBase64 ? (
                        <img
                          src={(deposit as any).photoBase64}
                          alt={deposit.memberName}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        deposit.memberName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                          {deposit.memberName}
                        </h4>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wide shrink-0 ${
                            deposit.type === 'final'
                              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {deposit.type === 'final' ? 'Final' : 'Advance'}
                        </span>
                      </div>
                      <p className="font-num text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                        {format(new Date(`${deposit.date}T00:00:00`), 'MMM yyyy')} · Paid{' '}
                        {format(new Date(deposit.createdAt || deposit.date), 'dd MMM')}
                      </p>
                      {deposit.note && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {deposit.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-num font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                      +৳{deposit.amount.toLocaleString()}
                    </span>
                    {user && (
                      <button
                        type="button"
                        aria-label={`Delete deposit for ${deposit.memberName}`}
                        onClick={() => initiateDelete(deposit)}
                        className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 active:scale-95 transition-all"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Add Deposit Modal */}
      {isModalOpen && user && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setIsModalOpen(false)}
          />
          <form
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#151922] rounded-t-3xl sm:rounded-2xl w-full max-w-md relative z-10 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 border-t sm:border border-slate-200 dark:border-[#232a38] max-h-[92vh] flex flex-col overflow-hidden shadow-xl"
          >
            {/* Sticky Header */}
            <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-[#232a38] flex justify-between items-center">
              <div>
                <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white leading-tight">
                  Add Deposit
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Record a member payment
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsModalOpen(false)}
                className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#1e2433] rounded-lg transition-colors text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body (fits cleanly without scrollbar on desktop) */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 no-scrollbar">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Member
                </label>
                <div className="relative">
                  <select
                    value={formData.memberId}
                    onChange={(e) => setFormData({ ...formData, memberId: e.target.value })}
                    className="w-full h-10 pl-3.5 pr-9 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm font-semibold text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors appearance-none cursor-pointer"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-4 w-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {selectedMemberStats && (
                <div className="bg-slate-50 dark:bg-[#0d1017] p-3.5 rounded-xl border border-slate-200/80 dark:border-[#232a38] space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-[#232a38]">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {selectedMemberStats.formattedMonth}
                    </span>
                    <span className="font-num text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] text-indigo-600 dark:text-indigo-400">
                      ৳{formatMealRate(selectedMemberStats.price)}/meal
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">
                        Previous Balance ({selectedMemberStats.prevBalance < 0 ? 'Due' : 'Advance'})
                      </span>
                      <span
                        className={`font-num font-semibold ${
                          selectedMemberStats.prevBalance >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {selectedMemberStats.prevBalance >= 0 ? '+' : '-'}৳
                        {Math.abs(selectedMemberStats.prevBalance).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Month Deposits</span>
                      <span className="font-num font-semibold text-slate-800 dark:text-slate-200">
                        ৳{selectedMemberStats.monthDeposit.toLocaleString()}
                      </span>
                    </div>

                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">
                        Month Bill ({selectedMemberStats.monthMeals} meals)
                      </span>
                      <span className="font-num font-semibold text-slate-800 dark:text-slate-200">
                        ৳{selectedMemberStats.monthBill.toLocaleString()}
                      </span>
                    </div>

                    {selectedMemberStats.monthMeals > 0 && (
                      <div className="font-num text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-2 pt-0.5">
                        <span>L: {selectedMemberStats.lunchCount}</span>
                        <span>·</span>
                        <span>D: {selectedMemberStats.dinnerCount}</span>
                        {selectedMemberStats.guestMealCount > 0 && (
                          <>
                            <span>·</span>
                            <span>G: {selectedMemberStats.guestMealCount}</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex justify-between items-center border-t border-slate-200/80 dark:border-[#232a38] pt-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Current Balance
                      </span>
                      {selectedMemberStats.currentBalance < 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              amount: String(Math.abs(selectedMemberStats.currentBalance)),
                              type: 'final',
                            }))
                          }
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors"
                        >
                          Fill ৳{Math.abs(selectedMemberStats.currentBalance).toLocaleString()}
                        </button>
                      )}
                    </div>
                    <span
                      className={`font-num font-bold text-base ${
                        selectedMemberStats.currentBalance >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {selectedMemberStats.currentBalance >= 0 ? '+' : '-'}৳
                      {Math.abs(selectedMemberStats.currentBalance).toLocaleString()}
                    </span>
                  </div>
                </div>
              )}

              {/* Payment Type Segmented Control */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Payment Type
                </label>
                <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0d1017] border border-slate-200/80 dark:border-[#232a38]">
                  {(['advance', 'final'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setFormData({ ...formData, type: t })}
                      className={`py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                        formData.type === t
                          ? 'bg-white dark:bg-[#151922] text-indigo-600 dark:text-indigo-400 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Amount (BDT)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 2000"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl font-num text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Deposit Month
                  </label>
                  <input
                    type="month"
                    required
                    max={format(new Date(), 'yyyy-MM')}
                    value={formData.targetMonth}
                    onChange={(e) => {
                      const curMonth = format(new Date(), 'yyyy-MM');
                      setFormData({
                        ...formData,
                        targetMonth: e.target.value > curMonth ? curMonth : e.target.value,
                      });
                    }}
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. bKash, Cash..."
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none transition-colors"
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 px-5 py-3.5 border-t border-slate-100 dark:border-[#232a38] bg-white dark:bg-[#151922] flex gap-2.5 pb-safe">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsModalOpen(false)}
                className="flex-1 py-2.5"
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1 py-2.5">
                Save Deposit
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal.isOpen && deleteModal.deposit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setDeleteModal({ isOpen: false, deposit: null })}
          />
          <div className="bg-white dark:bg-[#151922] rounded-2xl shadow-xl w-full max-w-sm relative z-10 p-6 animate-in zoom-in-95 duration-200 border border-slate-200 dark:border-[#232a38]">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="h-11 w-11 rounded-full flex items-center justify-center bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/20">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Delete Transaction?
                </h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Permanently remove deposit of{' '}
                  <span className="font-num font-bold text-slate-900 dark:text-white">
                    ৳{deleteModal.deposit.amount.toLocaleString()}
                  </span>{' '}
                  from{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {deleteModal.deposit.memberName}
                  </span>
                  ?
                </p>
              </div>

              <div className="flex gap-2.5 w-full mt-1">
                <Button
                  variant="secondary"
                  onClick={() => setDeleteModal({ isOpen: false, deposit: null })}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white active:scale-[0.98] transition-all"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Toast
        show={toast.show}
        type={toast.type}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, show: false }))}
      />
    </div>
  );
};
