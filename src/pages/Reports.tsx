import React, { useState, useMemo, useDeferredValue } from 'react';
import firebase from 'firebase/compat/app';
import { db } from '../firebase';
import { format } from 'date-fns';
import { Calendar, ChevronDown, ChevronRight, Download, MessageCircle, Search, FileSpreadsheet } from 'lucide-react';
import { Member } from '../types';
import { useAuth, useMembers, useMeals, useDeposits, useSettings } from '../contexts';
import type { MemberReport, DailyLog } from '../utils/pdfGenerator';
import { MemberHistory } from '../components/Members/MemberHistory';
import { MonthPicker } from '../components/MonthPicker';
import { ReportSkeleton } from '../components/Skeletons';
import { getMealRateForMonth, calculateMealCost, formatMealRate } from '../utils/pricing';
import { formatWhatsAppPhone } from '../utils/phone';
import { Toast } from '../components/Toast';
import { getWhatsAppApiUrl, getApiHeaders } from '../utils/apiConfig';

const formatSignedBDT = (amount: number) =>
  `${amount > 0 ? '+' : amount < 0 ? '-' : ''}৳${Math.abs(amount).toLocaleString()}`;

export const Reports: React.FC = () => {
  const { user } = useAuth();

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [viewMember, setViewMember] = useState<Member | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'due' | 'surplus'>('all');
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

  const { members, loading: membersLoading } = useMembers();
  const { allMeals, loading: mealsLoading } = useMeals();
  const { allDeposits, loading: depositsLoading } = useDeposits();
  const { settings, loading: settingsLoading } = useSettings();
  const loading = membersLoading || mealsLoading || depositsLoading || settingsLoading;
  const currentMonthRate = getMealRateForMonth(settings, selectedMonth);

  const reportData = useMemo(() => {
    if (loading) return [];

    const currentPrice = getMealRateForMonth(settings, selectedMonth);
    const membersList = members
      .filter((m) => m.status === 'active')
      .sort((a, b) => a.fullName.localeCompare(b.fullName));

    const [yStr, mStr] = selectedMonth.split('-');
    const startStr = format(new Date(parseInt(yStr), parseInt(mStr) - 1, 1), 'yyyy-MM-dd');
    const sortedMeals = [...allMeals].sort((a, b) => a.date.localeCompare(b.date));

    return membersList.map((member) => {
      let prevTotalDeposit = 0;
      let prevTotalMealCost = 0;
      allDeposits.forEach((d) => {
        if (d.memberId === member.id && d.date < startStr) prevTotalDeposit += d.amount;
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
            const pastMonthRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
            prevTotalMealCost += calculateMealCost(meals, pastMonthRate);
          }
        }
      });
      const prevBalance = Math.round(prevTotalDeposit - prevTotalMealCost);

      let advanceDeposit = 0;
      let finalDeposit = 0;
      let currentMonthMeals = 0;
      const dailyLogs: DailyLog[] = [];

      allDeposits.forEach((d) => {
        if (d.memberId === member.id && d.date.startsWith(selectedMonth)) {
          if (d.type === 'final') finalDeposit += d.amount;
          else advanceDeposit += d.amount;
        }
      });

      sortedMeals.forEach((mDoc) => {
        if (mDoc.date.startsWith(selectedMonth)) {
          const entry = mDoc.entries?.[member.id];
          if (entry) {
            const mealsInDoc =
              (entry.lunch ? 1 : 0) +
              (entry.dinner ? 1 : 0) +
              (Number(entry.guestLunch) || 0) +
              (Number(entry.guestDinner) || 0);
            currentMonthMeals += mealsInDoc;

            dailyLogs.push({
              date: mDoc.date,
              lunch: entry.lunch,
              dinner: entry.dinner,
              guestLunch: Number(entry.guestLunch) || 0,
              guestDinner: Number(entry.guestDinner) || 0,
            });
          }
        }
      });

      const remainingDeposit = prevBalance + advanceDeposit + finalDeposit;
      const totalCost = calculateMealCost(currentMonthMeals, currentPrice);
      const currentBalance = remainingDeposit - totalCost;

      return {
        memberId: member.id,
        memberName: member.fullName,
        phone: member.phone || '',
        prevBalance,
        advanceDeposit,
        finalDeposit,
        remainingDeposit,
        totalMeals: currentMonthMeals,
        totalCost,
        currentBalance,
        dailyLogs,
        photoBase64: member.photoBase64,
      };
    });
  }, [selectedMonth, members, allMeals, allDeposits, settings, loading]);

  const filteredReport = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return reportData.filter((item) => {
      if (balanceFilter === 'due' && item.currentBalance >= 0) return false;
      if (balanceFilter === 'surplus' && item.currentBalance < 0) return false;
      if (q && !item.memberName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [reportData, deferredSearch, balanceFilter]);

  const dueCount = useMemo(() => reportData.filter((r) => r.currentBalance < 0).length, [reportData]);
  const surplusCount = reportData.length - dueCount;

  const downloadReceipt = async (item: MemberReport) => {
    if (!user) return;
    const { generatePDF } = await import('../utils/pdfGenerator');
    const doc = await generatePDF(item, selectedMonth, currentMonthRate);
    doc.save(`Report_${item.memberName}_${selectedMonth}.pdf`);
  };

  const sendWhatsApp = async (item: MemberReport) => {
    if (!user) return;
    setSendingId(item.memberId);
    try {
      const { generatePDF } = await import('../utils/pdfGenerator');
      const doc = await generatePDF(item, selectedMonth, currentMonthRate);
      const pdfBase64 = doc.output('datauristring').split(',')[1];

      const [yStr, mStr] = selectedMonth.split('-');
      const monthDate = new Date(parseInt(yStr, 10), parseInt(mStr, 10) - 1, 1);
      const monthName = format(monthDate, 'MMMM');

      const reportRef = await db.collection('shared_reports').add({
        memberName: item.memberName,
        month: monthName,
        pdfBase64,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });

      const cleanPath = window.location.pathname.replace(/\/index\.html$/, '').replace(/\/$/, '');
      const reportLink = `${window.location.origin}${cleanPath}/#/view-report?id=${reportRef.id}`;

      const isDue = item.currentBalance < 0;
      const standingText = isDue
        ? `🚨 বকেয়া পাওনা: ৳${Math.abs(item.currentBalance)}`
        : `✅ উদ্বৃত্ত জমা: ৳${Math.abs(item.currentBalance)}`;

      const currentDeposit = item.advanceDeposit + item.finalDeposit;
      const prevBalanceSign = item.prevBalance >= 0 ? '+' : '-';

      const message =
        `📋 *মাসিক মিল হিসাব বিবরণী | ${monthName.toUpperCase()}*\n\n` +
        `আসসালামু আলাইকুম ${item.memberName}, আপনার ${monthName} মাসের সার্বিক মিল ও ব্যয়ের চূড়ান্ত হিসাব বিবরণী নিচে উপস্থাপন করা হলো:\n\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `📊 *হিসাবের সারসংক্ষেপ:*\n` +
        `• 🍽️ *মোট মিল সংখ্যা:* ${item.totalMeals} টি\n` +
        `• 🏷️ *গড় মিল রেট:* ৳${formatMealRate(currentMonthRate)} / মিল\n` +
        `• 💸 *মোট মিল ব্যয়:* ৳${item.totalCost}\n` +
        `• 💳 *পূর্ববর্তী জের:* ${prevBalanceSign}৳${Math.abs(item.prevBalance)}\n` +
        `• 📥 *চলতি মাসে পরিশোধ:* ৳${currentDeposit}\n` +
        `━━━━━━━━━━━━━━━━━━━\n` +
        `📌 *বর্তমান হিসাব স্থিতি:* ${standingText}\n` +
        `━━━━━━━━━━━━━━━━━━━\n\n` +
        `📄 *অফিসিয়াল ডিজিটাল ভাউচার / ইনভয়েস:*\n${reportLink}\n\n` +
        `_বিনীত,_\n` +
        `*Khabarly*`;

      const encodedMsg = encodeURIComponent(message);
      const phone = formatWhatsAppPhone(item.phone);

      if (!phone) {
        showToast('warning', `No valid mobile number found for "${item.memberName}".`);
        setSendingId(null);
        return;
      }

      let sentDirectly = false;
      const apiBase = getWhatsAppApiUrl(settings);
      try {
        const res = await fetch(`${apiBase}/api/monthly-statement`, {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            memberName: item.memberName,
            phone,
            monthName,
            totalMeals: item.totalMeals,
            mealRate: formatMealRate(currentMonthRate),
            totalCost: item.totalCost,
            prevBalance: item.prevBalance,
            totalDeposit: currentDeposit,
            totalAvailable: item.remainingDeposit,
            currentBalance: item.currentBalance,
            invoiceUrl: reportLink,
            pdfBase64,
            force: true,
          }),
        });
        const data = await res.json();
        if (data && data.success) {
          sentDirectly = true;
          showToast('success', `PDF invoice sent directly to ${item.memberName} via WhatsApp.`);
        }
      } catch {
        // Local bot offline, proceed to web fallback
      }

      if (!sentDirectly) {
        window.open(`https://wa.me/${phone}?text=${encodedMsg}`, '_blank');
      }
    } catch (error) {
      console.error('WhatsApp Link Sharing failed:', error);
      showToast('error', 'Failed to create invoice link. Check internet connection.');
    } finally {
      setSendingId(null);
    }
  };

  const exportCSV = () => {
    if (!user) return;
    const headers = [
      'Member Name',
      'Prev. Balance',
      'Deposit',
      'Total Available',
      'Total Meals',
      'Total Cost',
      'Current Balance',
    ];
    const rows = reportData.map((item) => [
      `"${String(item.memberName || '').replace(/"/g, '""')}"`,
      item.prevBalance,
      item.advanceDeposit + item.finalDeposit,
      item.remainingDeposit,
      item.totalMeals,
      item.totalCost,
      item.currentBalance,
    ]);
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `Monthly_Report_${selectedMonth}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 100);
  };

  const grandTotalBalance = reportData.reduce((acc, curr) => acc + curr.currentBalance, 0);
  const grandTotalMeals = reportData.reduce((acc, curr) => acc + curr.totalMeals, 0);
  const grandTotalCollected = reportData.reduce(
    (acc, curr) => acc + curr.advanceDeposit + curr.finalDeposit,
    0
  );
  const grandTotalCost = reportData.reduce((acc, curr) => acc + curr.totalCost, 0);

  return (
    <div className="space-y-6 pb-20 md:pb-8 animate-in fade-in duration-300">
      {viewMember && (
        <MemberHistory
          member={viewMember}
          initialMonth={selectedMonth}
          onClose={() => setViewMember(null)}
        />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-5 border-b border-slate-200/80 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-tight">
            Monthly Report
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Meal consumption &amp; billing statement
          </p>
        </div>
        <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          {user && (
            <button
              type="button"
              onClick={exportCSV}
              className="inline-flex items-center gap-1.5 h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors active:scale-95"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <ReportSkeleton />
      ) : reportData.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center space-y-2.5">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center text-slate-400">
            <Calendar className="h-5 w-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No Report Data Yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            No active members or meal records found for this month.
          </p>
        </div>
      ) : (
        <>
          {/* Flat Minimal 5-Column Summary Strip */}
          <div className="surface-card rounded-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-[#232a38] overflow-hidden">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Total Meals
              </p>
              <div className="font-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {grandTotalMeals}
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Total Bill
              </p>
              <div className="font-num text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                ৳{grandTotalCost.toLocaleString()}
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Collected
              </p>
              <div className="font-num text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                ৳{grandTotalCollected.toLocaleString()}
              </div>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Meal Rate
              </p>
              <div className="font-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                ৳{formatMealRate(currentMonthRate)}
                <span className="font-sans text-xs font-normal text-slate-400 ml-1">/meal</span>
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Net Balance
              </p>
              <div
                className={`font-num text-xl sm:text-2xl font-bold ${
                  grandTotalBalance >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedBDT(grandTotalBalance)}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search member..."
                className="w-full h-10 pl-10 pr-3.5 bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232a38] self-start sm:self-auto">
              {[
                { key: 'all' as const, label: `All (${reportData.length})` },
                { key: 'due' as const, label: `Due (${dueCount})` },
                { key: 'surplus' as const, label: `Settled (${surplusCount})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setBalanceFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    balanceFilter === tab.key
                      ? 'bg-white dark:bg-[#1e2433] text-indigo-600 dark:text-indigo-400 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block surface-card rounded-2xl overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-slate-50/80 dark:bg-[#0d1017]/60 border-b border-slate-200/80 dark:border-[#232a38]">
                <tr>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Member
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right">
                    Prev. Bal
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right">
                    Deposit
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right">
                    Available
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-center">
                    Meals
                  </th>
                  <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right">
                    Cost
                  </th>
                  <th className="px-5 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-right">
                    Balance
                  </th>
                  {user && (
                    <th className="px-4 py-3.5 text-xs font-semibold text-slate-500 dark:text-slate-400 text-center w-24">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-[#232a38]">
                {filteredReport.length === 0 ? (
                  <tr>
                    <td colSpan={user ? 8 : 7} className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      No matching members found.
                    </td>
                  </tr>
                ) : (
                  filteredReport.map((item) => {
                    const isDue = item.currentBalance < 0;
                    return (
                      <tr
                        key={item.memberId}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#1a202c]/50 text-sm transition-colors"
                      >
                        <td
                          onClick={() => {
                            const mem = members.find((m) => m.id === item.memberId);
                            if (mem) setViewMember(mem);
                          }}
                          className="px-5 py-3.5 cursor-pointer group/name"
                          title="View daily breakdown"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-xs font-bold text-indigo-600 dark:text-indigo-400 overflow-hidden shrink-0">
                              {item.photoBase64 ? (
                                <img
                                  src={item.photoBase64}
                                  alt={item.memberName}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                item.memberName.charAt(0).toUpperCase()
                              )}
                            </div>
                            <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover/name:text-indigo-600 dark:group-hover/name:text-indigo-400 transition-colors inline-flex items-center gap-1">
                              {item.memberName}
                              <ChevronRight className="h-3.5 w-3.5 opacity-0 group-hover/name:opacity-100 text-indigo-500 transition-opacity" />
                            </span>
                          </div>
                        </td>
                        <td
                          className={`font-num px-4 py-3.5 text-right text-xs font-semibold ${
                            item.prevBalance >= 0
                              ? 'text-slate-600 dark:text-slate-300'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatSignedBDT(item.prevBalance)}
                        </td>
                        <td className="font-num px-4 py-3.5 text-right text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          ৳{(item.advanceDeposit + item.finalDeposit).toLocaleString()}
                        </td>
                        <td className="font-num px-4 py-3.5 text-right text-xs font-medium text-slate-600 dark:text-slate-300">
                          {formatSignedBDT(item.remainingDeposit)}
                        </td>
                        <td className="font-num px-4 py-3.5 text-center">
                          <span className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-[#0d1017] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-[#232a38]">
                            {item.totalMeals}
                          </span>
                        </td>
                        <td className="font-num px-4 py-3.5 text-right text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          ৳{item.totalCost.toLocaleString()}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <span
                            className={`font-num inline-block px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              !isDue
                                ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                                : 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/20'
                            }`}
                          >
                            {formatSignedBDT(item.currentBalance)}
                          </span>
                        </td>
                        {user && (
                          <td className="px-4 py-3 text-center">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => downloadReceipt(item)}
                                aria-label={`Download PDF statement for ${item.memberName}`}
                                title="Download PDF Statement"
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                disabled={sendingId !== null}
                                onClick={() => sendWhatsApp(item)}
                                aria-label={`Send WhatsApp statement to ${item.memberName}`}
                                title="Send on WhatsApp"
                                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors disabled:opacity-45"
                              >
                                {sendingId === item.memberId ? (
                                  <div className="h-4 w-4 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                                ) : (
                                  <MessageCircle className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile Statement Cards */}
          <div className="md:hidden space-y-3">
            {filteredReport.length === 0 ? (
              <div className="surface-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching members found.
              </div>
            ) : (
              filteredReport.map((item) => {
                const isExpanded = expandedCard === item.memberId;
                const isDue = item.currentBalance < 0;
                return (
                  <div key={item.memberId} className="surface-card rounded-2xl p-4 transition-all">
                    <div
                      className="flex justify-between items-center gap-3 cursor-pointer group"
                      onClick={() => {
                        const mem = members.find((m) => m.id === item.memberId);
                        if (mem) setViewMember(mem);
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center font-bold text-sm text-indigo-600 dark:text-indigo-400 overflow-hidden shrink-0">
                          {item.photoBase64 ? (
                            <img
                              src={item.photoBase64}
                              alt={item.memberName}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            item.memberName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-slate-900 dark:text-white text-sm truncate flex items-center gap-1 group-hover:text-indigo-600 transition-colors">
                            {item.memberName}
                            <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Tap for daily log
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-num px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 ${
                          !isDue
                            ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200/70 dark:border-emerald-500/20'
                            : 'bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-200/70 dark:border-rose-500/20'
                        }`}
                      >
                        {formatSignedBDT(item.currentBalance)}
                      </span>
                    </div>

                    <div
                      className="grid grid-cols-2 gap-2 pt-3 mt-3 border-t border-slate-200/70 dark:border-[#232a38] mb-3 cursor-pointer"
                      onClick={() => setExpandedCard(isExpanded ? null : item.memberId)}
                    >
                      <div>
                        <span className="text-[11px] font-medium text-slate-400 block">
                          Total Meals
                        </span>
                        <span className="font-num text-base font-bold text-slate-900 dark:text-white">
                          {item.totalMeals}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] font-medium text-slate-400 block">
                          Total Bill
                        </span>
                        <span className="font-num text-base font-bold text-indigo-600 dark:text-indigo-400">
                          ৳{item.totalCost.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {user && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadReceipt(item);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 h-10 bg-slate-100 dark:bg-[#0d1017] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-[#232a38] rounded-xl font-semibold text-xs active:scale-95 transition-all"
                        >
                          <Download className="h-3.5 w-3.5" /> Receipt PDF
                        </button>
                        <button
                          type="button"
                          disabled={sendingId !== null}
                          onClick={(e) => {
                            e.stopPropagation();
                            sendWhatsApp(item);
                          }}
                          className="flex-1 flex items-center justify-center gap-1.5 h-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-xs active:scale-95 transition-all disabled:opacity-50"
                        >
                          {sendingId === item.memberId ? (
                            <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <>
                              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-[#232a38] grid grid-cols-2 gap-y-2.5 text-xs animate-in slide-in-from-top-1 fade-in">
                        <div>
                          <span className="text-[11px] text-slate-400 block">Prev. Balance</span>
                          <span
                            className={`font-num font-semibold ${
                              item.prevBalance >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatSignedBDT(item.prevBalance)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-400 block">Month Deposit</span>
                          <span className="font-num font-semibold text-emerald-600 dark:text-emerald-400">
                            ৳{(item.advanceDeposit + item.finalDeposit).toLocaleString()}
                          </span>
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 block">Total Available</span>
                          <span className="font-num font-semibold text-slate-800 dark:text-slate-200">
                            {formatSignedBDT(item.remainingDeposit)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] text-slate-400 block">Meal Rate</span>
                          <span className="font-num font-semibold text-indigo-600 dark:text-indigo-400">
                            ৳{formatMealRate(currentMonthRate)}/meal
                          </span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                      onClick={() => setExpandedCard(isExpanded ? null : item.memberId)}
                      className="w-full flex justify-center pt-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </>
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
