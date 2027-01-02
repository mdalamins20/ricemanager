import React, { useState, useMemo, useEffect } from 'react';
import { db } from '../firebase';
import firebase from 'firebase/compat/app';
import { format } from 'date-fns';
import { ChefHat, Plus, Trash2, Banknote, X, Send, Phone, Edit3 } from 'lucide-react';
import { useAuth, useDeposits, useVendorPayments, useMeals, useSettings } from '../contexts';
import { MonthPicker } from '../components/MonthPicker';
import { ConfirmModal } from '../components/ConfirmModal';
import { Toast } from '../components/Toast';
import { Button } from '../components/Button';
import { ReportSkeleton } from '../components/Skeletons';
import { getMealRateForMonth, calculateMealCost, formatMealRate } from '../utils/pricing';
import { formatWhatsAppPhone } from '../utils/phone';
import { getWhatsAppApiUrl, getApiHeaders } from '../utils/apiConfig';

const formatSignedBDT = (amount: number) =>
  `${amount > 0 ? '+' : amount < 0 ? '-' : ''}৳${Math.abs(amount).toLocaleString()}`;

export const Accounting: React.FC = () => {
  const { user } = useAuth();
  const { allDeposits, loading: depositsLoading } = useDeposits();
  const { vendorPayments, loading: vendorPaymentsLoading } = useVendorPayments();
  const { allMeals, loading: mealsLoading } = useMeals();
  const { settings, loading: settingsLoading } = useSettings();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);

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

  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    id: string;
    payAmount: number;
  }>({
    isOpen: false,
    id: '',
    payAmount: 0,
  });

  const [sendStatementConfirm, setSendStatementConfirm] = useState(false);
  const [statementSending, setStatementSending] = useState(false);

  // Form State
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [paymentForMonth, setPaymentForMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));

  // Vendor Info State (from settings)
  const [vendorNameInput, setVendorNameInput] = useState(settings?.vendorName || '');
  const [vendorPhoneInput, setVendorPhoneInput] = useState(settings?.vendorPhone || '');
  const [savingVendor, setSavingVendor] = useState(false);

  useEffect(() => {
    if (settings) {
      setVendorNameInput(settings.vendorName || '');
      setVendorPhoneInput(settings.vendorPhone || '');
    }
  }, [settings]);

  const loading = depositsLoading || vendorPaymentsLoading || mealsLoading || settingsLoading;

  const { totalCollections, totalPaid, cashInHand } = useMemo(() => {
    const monthDeposits = allDeposits.filter((d) => d.date.startsWith(selectedMonth));
    const totalCollections = monthDeposits.reduce((acc, curr) => acc + curr.amount, 0);

    const monthPayments = vendorPayments.filter((vp) => {
      const vpMonth = vp.forMonth || vp.date.substring(0, 7);
      return vpMonth === selectedMonth;
    });
    const totalPaid = monthPayments.reduce((acc, curr) => acc + curr.amount, 0);
    const cashInHand = totalCollections - totalPaid;
    return { totalCollections, totalPaid, cashInHand };
  }, [allDeposits, vendorPayments, selectedMonth]);

  const vendorBilling = useMemo(() => {
    let totalMeals = 0;
    allMeals.forEach((mDoc) => {
      if (mDoc.date.startsWith(selectedMonth) && mDoc.entries) {
        Object.values(mDoc.entries).forEach((entry) => {
          if (entry.lunch) totalMeals++;
          if (entry.dinner) totalMeals++;
          totalMeals += Number(entry.guestLunch) || 0;
          totalMeals += Number(entry.guestDinner) || 0;
        });
      }
    });

    const mealRate = getMealRateForMonth(settings, selectedMonth);
    const totalFoodCost = calculateMealCost(totalMeals, mealRate);
    const remainingDue = totalFoodCost - totalPaid;

    const [y, m] = selectedMonth.split('-');
    const monthName = format(new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1), 'MMMM yyyy');

    return {
      totalMeals,
      mealRate,
      totalFoodCost,
      remainingDue,
      monthName,
    };
  }, [allMeals, selectedMonth, settings, totalPaid]);

  const modalMonthStats = useMemo(() => {
    const targetMonth = paymentForMonth || selectedMonth;
    let totalMeals = 0;
    allMeals.forEach((mDoc) => {
      if (mDoc.date.startsWith(targetMonth) && mDoc.entries) {
        Object.values(mDoc.entries).forEach((entry) => {
          if (entry.lunch) totalMeals++;
          if (entry.dinner) totalMeals++;
          totalMeals += Number(entry.guestLunch) || 0;
          totalMeals += Number(entry.guestDinner) || 0;
        });
      }
    });
    const mealRate = getMealRateForMonth(settings, targetMonth);
    const totalFoodCost = calculateMealCost(totalMeals, mealRate);
    const paidForMonth = vendorPayments
      .filter((vp) => (vp.forMonth || vp.date.substring(0, 7)) === targetMonth)
      .reduce((acc, curr) => acc + curr.amount, 0);
    const remainingDue = totalFoodCost - paidForMonth;
    const [y, m] = targetMonth.split('-');
    const monthName = format(new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1), 'MMMM yyyy');
    return { totalMeals, mealRate, totalFoodCost, paidForMonth, remainingDue, monthName };
  }, [allMeals, vendorPayments, paymentForMonth, selectedMonth, settings]);

  const sortedPayments = useMemo(() => {
    const filtered = vendorPayments.filter((vp) => {
      const vpMonth = vp.forMonth || vp.date.substring(0, 7);
      return vpMonth === selectedMonth;
    });
    const getTimestamp = (val: any): number => {
      if (!val) return 0;
      if (typeof val === 'string') return new Date(val).getTime() || 0;
      if (typeof val?.seconds === 'number') return val.seconds * 1000;
      if (typeof val?.toDate === 'function') return val.toDate().getTime();
      return 0;
    };
    return filtered.sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      return getTimestamp(b.createdAt) - getTimestamp(a.createdAt);
    });
  }, [vendorPayments, selectedMonth]);

  const handleSaveVendorInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingVendor(true);
    try {
      await db.collection('settings').doc('config').set(
        {
          vendorName: vendorNameInput.trim(),
          vendorPhone: vendorPhoneInput.trim(),
        },
        { merge: true }
      );

      setIsVendorModalOpen(false);
      showToast('success', 'Vendor information saved.');
    } catch (err) {
      console.error(err);
      showToast('error', 'Failed to save vendor information.');
    } finally {
      setSavingVendor(false);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      showToast('error', 'Please log in to add payment.');
      return;
    }
    const payNum = Number(amount);
    if (!payNum || isNaN(payNum) || payNum <= 0) return;

    setSubmitting(true);
    try {
      await db.collection('vendor_payments').add({
        amount: payNum,
        date: transactionDate,
        forMonth: paymentForMonth,
        note,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      });

      const [y, m] = paymentForMonth.split('-');
      const formattedMonthName = format(new Date(parseInt(y), parseInt(m) - 1, 1), 'MMMM yyyy');

      setIsAddModalOpen(false);
      setAmount('');
      setNote('');
      setTransactionDate(format(new Date(), 'yyyy-MM-dd'));
      setPaymentForMonth(selectedMonth);

      showToast('success', `Vendor payment of ৳${payNum.toLocaleString()} saved.`);

      const vPhone = formatWhatsAppPhone(settings?.vendorPhone);
      if (vPhone) {
        const newTotalPaid = modalMonthStats.paidForMonth + payNum;
        const newRemainingDue = modalMonthStats.totalFoodCost - newTotalPaid;
        const apiBase = getWhatsAppApiUrl(settings);

        fetch(`${apiBase}/api/vendor-payment-receipt`, {
          method: 'POST',
          headers: getApiHeaders(),
          body: JSON.stringify({
            vendorName: settings?.vendorName || 'Cook / Vendor',
            phone: vPhone,
            paymentDate: transactionDate,
            amount: payNum,
            paymentForMonth: formattedMonthName,
            totalPaidThisMonth: newTotalPaid,
            remainingDueThisMonth: newRemainingDue,
            note: note || '',
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res?.success) {
              showToast('info', `Payment receipt sent to vendor WhatsApp (${vPhone}).`);
            }
          })
          .catch((err) => {
            console.log('[Vendor Bot] Offline or error:', err);
          });
      }
    } catch (error) {
      console.error('Error adding vendor payment: ', error);
      showToast('error', 'Failed to save payment record.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendVendorStatement = async () => {
    setSendStatementConfirm(false);
    const vPhone = formatWhatsAppPhone(settings?.vendorPhone);
    if (!vPhone) {
      showToast('warning', 'No WhatsApp number found for vendor. Please add one.');
      setIsVendorModalOpen(true);
      return;
    }

    setStatementSending(true);
    const apiBase = getWhatsAppApiUrl(settings);
    try {
      const res = await fetch(`${apiBase}/api/vendor-monthly-statement`, {
        method: 'POST',
        headers: getApiHeaders(),
        body: JSON.stringify({
          vendorName: settings?.vendorName || 'Cook / Vendor',
          phone: vPhone,
          monthName: vendorBilling.monthName,
          totalMeals: vendorBilling.totalMeals,
          mealRate: formatMealRate(vendorBilling.mealRate),
          totalCost: vendorBilling.totalFoodCost,
          totalPaid,
          dueAmount: vendorBilling.remainingDue,
          force: true,
        }),
      });
      const data = await res.json();
      if (data && data.success) {
        showToast('success', `Monthly statement sent to vendor WhatsApp (${vPhone}).`);
      } else {
        showToast('error', `Failed to send: ${data?.error || 'Server error'}`);
      }
    } catch (err) {
      console.error(err);
      showToast('error', 'Could not connect to WhatsApp server.');
    } finally {
      setStatementSending(false);
    }
  };

  const handleDelete = (id: string, payAmount: number) => {
    if (!user) return;
    setDeleteConfirm({ isOpen: true, id, payAmount });
  };

  const confirmDeletePayment = async () => {
    if (!user) return;
    const { id, payAmount } = deleteConfirm;
    setDeleteConfirm({ isOpen: false, id: '', payAmount: 0 });
    try {
      await db.collection('vendor_payments').doc(id).delete();
      showToast('success', 'Payment record deleted.');
    } catch (error) {
      console.error('Error deleting payment: ', error);
      showToast('error', 'Failed to delete payment record.');
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pb-5 border-b border-slate-200/80 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-tight">
            Vendor Settlements
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Food provider ledger &amp; monthly payouts
          </p>
        </div>
        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2">
          <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
          {user && (
            <Button
              onClick={() => {
                setTransactionDate(format(new Date(), 'yyyy-MM-dd'));
                setPaymentForMonth(selectedMonth);
                setIsAddModalOpen(true);
              }}
              className="px-4 py-2.5 shrink-0"
            >
              <Plus className="h-4 w-4 stroke-[2.4px]" />
              <span>Pay Vendor</span>
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <ReportSkeleton />
      ) : (
        <>
          {/* Flat 3-Column Cashflow Strip */}
          <div className="surface-card rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#232a38] overflow-hidden">
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Member Deposits
              </p>
              <h3 className="font-num text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                ৳{totalCollections.toLocaleString()}
              </h3>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Paid to Vendor
              </p>
              <h3 className="font-num text-xl sm:text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                ৳{totalPaid.toLocaleString()}
              </h3>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Cash in Hand
              </p>
              <h3
                className={`font-num text-xl sm:text-2xl font-bold ${
                  cashInHand >= 0
                    ? 'text-slate-900 dark:text-white'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedBDT(cashInHand)}
              </h3>
            </div>
          </div>

          {/* Flat Vendor Overview Card */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-[#232a38]">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <ChefHat className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                      {settings?.vendorName || 'Cook / Vendor'}
                    </h3>
                    {user && (
                      <button
                        type="button"
                        aria-label="Edit vendor info"
                        onClick={() => setIsVendorModalOpen(true)}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                    <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                    {settings?.vendorPhone ? (
                      <span className="font-num">+{formatWhatsAppPhone(settings.vendorPhone)}</span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        No WhatsApp number added
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={() => setIsVendorModalOpen(true)}
                    className="h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-[#0d1017] hover:bg-slate-200/70 dark:hover:bg-[#1e2433] border border-slate-200 dark:border-[#232a38] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors inline-flex items-center gap-1.5"
                  >
                    <Phone className="h-3.5 w-3.5 text-slate-500" />
                    <span>{settings?.vendorPhone ? 'Edit Contact' : 'Add Contact'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={statementSending}
                  onClick={() => setSendStatementConfirm(true)}
                  className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{statementSending ? 'Sending...' : 'Send Statement'}</span>
                </button>
              </div>
            </div>

            {/* 4-Col Vendor Billing Breakdown */}
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-[#232a38] bg-slate-50/50 dark:bg-[#0d1017]/40">
              <div className="p-4">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                  Total Meals
                </span>
                <span className="font-num text-lg font-bold text-slate-900 dark:text-white mt-1 block">
                  {vendorBilling.totalMeals}
                </span>
                <span className="font-num text-[11px] text-slate-400 block mt-0.5">
                  ৳{formatMealRate(vendorBilling.mealRate)}/meal
                </span>
              </div>

              <div className="p-4">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                  Total Meal Bill
                </span>
                <span className="font-num text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-1 block">
                  ৳{vendorBilling.totalFoodCost.toLocaleString()}
                </span>
                <span className="text-[11px] text-slate-400 block mt-0.5">
                  {vendorBilling.monthName}
                </span>
              </div>

              <div className="p-4">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                  Total Paid
                </span>
                <span className="font-num text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
                  ৳{totalPaid.toLocaleString()}
                </span>
                <span className="font-num text-[11px] text-slate-400 block mt-0.5">
                  {sortedPayments.length} {sortedPayments.length === 1 ? 'payout' : 'payouts'}
                </span>
              </div>

              <div className="p-4">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                  {vendorBilling.remainingDue > 0 ? 'Remaining Due' : 'Standing'}
                </span>
                <span
                  className={`font-num text-lg font-bold mt-1 block ${
                    vendorBilling.remainingDue > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {vendorBilling.remainingDue > 0
                    ? `৳${vendorBilling.remainingDue.toLocaleString()}`
                    : `৳${Math.abs(vendorBilling.remainingDue).toLocaleString()}`}
                </span>
                <span
                  className={`text-[11px] font-medium block mt-0.5 ${
                    vendorBilling.remainingDue > 0
                      ? 'text-rose-500 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {vendorBilling.remainingDue > 0 ? 'Payable to vendor' : 'Settled / Advance'}
                </span>
              </div>
            </div>
          </div>

          {/* Payment History Card */}
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#232a38] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Banknote className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Vendor Payment History
                  </h3>
                  <p className="font-num text-xs text-slate-500 dark:text-slate-400">
                    {sortedPayments.length} {sortedPayments.length === 1 ? 'record' : 'records'}
                  </p>
                </div>
              </div>
            </div>

            {sortedPayments.length === 0 ? (
              <div className="p-12 text-center">
                <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                  <ChefHat className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-slate-700 dark:text-slate-300">
                  No payments yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Record a payment to the food provider to see it here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-[#232a38]">
                <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-[#0d1017]/60">
                  <div className="col-span-3">Date</div>
                  <div className="col-span-3">Amount</div>
                  <div className="col-span-5">Note / Bill Month</div>
                  <div className="col-span-1 text-right"></div>
                </div>

                {sortedPayments.map((payment) => (
                  <div
                    key={payment.id}
                    className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-[#1a202c]/50 transition-colors flex flex-col md:grid md:grid-cols-12 md:gap-4 md:items-center"
                  >
                    <div className="flex justify-between items-center md:contents">
                      <div className="md:col-span-3 flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25 flex flex-col items-center justify-center shrink-0">
                          <span className="text-[9px] font-bold uppercase leading-none">
                            {format(new Date(`${payment.date}T00:00:00`), 'MMM')}
                          </span>
                          <span className="font-num text-xs font-bold leading-none mt-1">
                            {format(new Date(`${payment.date}T00:00:00`), 'dd')}
                          </span>
                        </div>
                        <div className="hidden md:block">
                          <p className="font-num text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {format(new Date(`${payment.date}T00:00:00`), 'dd MMM yyyy')}
                          </p>
                        </div>
                        <div className="md:hidden min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-num font-bold text-slate-900 dark:text-white text-sm">
                              ৳{payment.amount.toLocaleString()}
                            </p>
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                              {format(
                                new Date(`${payment.forMonth || payment.date.substring(0, 7)}-01T00:00:00`),
                                'MMM yyyy'
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {payment.note || 'No note'}
                          </p>
                        </div>
                      </div>

                      {user && (
                        <button
                          type="button"
                          aria-label="Delete payment"
                          onClick={() => handleDelete(payment.id, payment.amount)}
                          className="md:hidden h-9 w-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 active:scale-95 transition-all shrink-0"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="hidden md:block md:col-span-3 font-num text-sm font-bold text-indigo-600 dark:text-indigo-400">
                      ৳{payment.amount.toLocaleString()}
                    </div>
                    <div className="hidden md:flex md:col-span-5 flex-col min-w-0">
                      <span className="text-sm text-slate-700 dark:text-slate-200 truncate">
                        {payment.note || <span className="text-slate-400 dark:text-slate-600">—</span>}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                        Bill for{' '}
                        {format(
                          new Date(`${payment.forMonth || payment.date.substring(0, 7)}-01T00:00:00`),
                          'MMMM yyyy'
                        )}
                      </span>
                    </div>
                    <div className="hidden md:flex md:col-span-1 justify-end">
                      {user && (
                        <button
                          type="button"
                          aria-label="Delete payment"
                          onClick={() => handleDelete(payment.id, payment.amount)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Payment Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setIsAddModalOpen(false)}
          />
          <form
            onSubmit={handleAddPayment}
            className="relative z-10 bg-white dark:bg-[#151922] rounded-t-3xl sm:rounded-2xl w-full max-w-md shadow-xl border-t sm:border border-slate-200 dark:border-[#232a38] max-h-[92vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200"
          >
            <div className="shrink-0 px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-[#232a38] flex justify-between items-center">
              <div>
                <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Record Vendor Payment
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Log payout to {settings?.vendorName || 'food provider'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAddModalOpen(false)}
                className="h-8 w-8 flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e2433] rounded-lg transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 no-scrollbar">
              {/* Live Month Billing Summary */}
              <div className="bg-slate-50 dark:bg-[#0d1017] p-3.5 rounded-xl border border-slate-200/80 dark:border-[#232a38] space-y-2">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200/80 dark:border-[#232a38]">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {modalMonthStats.monthName}
                  </span>
                  <span className="font-num text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] text-indigo-600 dark:text-indigo-400">
                    {modalMonthStats.totalMeals} meals · ৳{formatMealRate(modalMonthStats.mealRate)}
                  </span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Total Meal Bill</span>
                    <span className="font-num font-semibold text-slate-800 dark:text-slate-200">
                      ৳{modalMonthStats.totalFoodCost.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">Already Paid</span>
                    <span className="font-num font-semibold text-emerald-600 dark:text-emerald-400">
                      ৳{modalMonthStats.paidForMonth.toLocaleString()}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between items-center border-t border-slate-200/80 dark:border-[#232a38] pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {modalMonthStats.remainingDue > 0 ? 'Remaining Due' : 'Standing'}
                    </span>
                    {modalMonthStats.remainingDue > 0 && (
                      <button
                        type="button"
                        onClick={() => setAmount(String(modalMonthStats.remainingDue))}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors"
                      >
                        Fill ৳{modalMonthStats.remainingDue.toLocaleString()}
                      </button>
                    )}
                  </div>
                  <span
                    className={`font-num font-bold text-base ${
                      modalMonthStats.remainingDue > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {modalMonthStats.remainingDue > 0
                      ? `৳${modalMonthStats.remainingDue.toLocaleString()}`
                      : `৳${Math.abs(modalMonthStats.remainingDue).toLocaleString()} Paid`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    max={format(new Date(), 'yyyy-MM-dd')}
                    value={transactionDate}
                    onChange={(e) => {
                      const today = format(new Date(), 'yyyy-MM-dd');
                      setTransactionDate(e.target.value > today ? today : e.target.value);
                    }}
                    required
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    For Month
                  </label>
                  <input
                    type="month"
                    max={format(new Date(), 'yyyy-MM')}
                    value={paymentForMonth}
                    onChange={(e) => {
                      const curMonth = format(new Date(), 'yyyy-MM');
                      setPaymentForMonth(e.target.value > curMonth ? curMonth : e.target.value);
                    }}
                    required
                    className="w-full h-10 px-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm font-medium text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Amount (BDT)
                </label>
                <div className="relative">
                  <span className="font-num text-sm font-semibold text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    ৳
                  </span>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    required
                    min="1"
                    className="w-full h-10 pl-8 pr-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl font-num text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. 1st week settlement"
                  className="w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none transition-colors"
                />
              </div>
            </div>

            <div className="shrink-0 px-5 pt-3.5 pb-4 border-t border-slate-100 dark:border-[#232a38] bg-white dark:bg-[#151922] flex gap-2.5 pb-safe">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-2.5"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="flex-1 py-2.5">
                {submitting ? 'Saving...' : 'Record Payment'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Vendor Contact Modal */}
      {isVendorModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setIsVendorModalOpen(false)}
          />
          <form
            onSubmit={handleSaveVendorInfo}
            className="relative z-10 bg-white dark:bg-[#151922] rounded-2xl shadow-xl w-full max-w-md border border-slate-200 dark:border-[#232a38] overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-[#232a38] flex justify-between items-center">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Vendor Contact Details
              </h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsVendorModalOpen(false)}
                className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#1e2433] rounded-lg text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Vendor / Cook Name
                </label>
                <input
                  type="text"
                  value={vendorNameInput}
                  onChange={(e) => setVendorNameInput(e.target.value)}
                  placeholder="e.g. Cook / Vendor Name"
                  className="w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl text-sm text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  required
                  value={vendorPhoneInput}
                  onChange={(e) => setVendorPhoneInput(e.target.value)}
                  placeholder="e.g. 017xxxxxxxx"
                  className="w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl font-num text-sm text-slate-900 dark:text-white focus:border-indigo-500 outline-none transition-colors"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Used for monthly statements and payment receipts.
                </p>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100 dark:border-[#232a38] flex gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsVendorModalOpen(false)}
                className="flex-1 py-2.5"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingVendor} className="flex-1 py-2.5">
                {savingVendor ? 'Saving...' : 'Save Details'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Month-End Statement Confirmation Dialog */}
      <ConfirmModal
        isOpen={sendStatementConfirm}
        title="Send Monthly Statement to Vendor?"
        message={`Send ${vendorBilling.monthName} statement (Total meals: ${vendorBilling.totalMeals}, Total bill: ৳${vendorBilling.totalFoodCost.toLocaleString()}, Paid: ৳${totalPaid.toLocaleString()}) to ${settings?.vendorName || 'vendor'} via WhatsApp?`}
        confirmText="Yes, Send"
        cancelText="Cancel"
        variant="emerald"
        onConfirm={handleSendVendorStatement}
        onCancel={() => setSendStatementConfirm(false)}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmModal
        isOpen={deleteConfirm.isOpen}
        title="Delete Payment Record?"
        message={`Are you sure you want to permanently delete this payment record of ৳${deleteConfirm.payAmount.toLocaleString()}?`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="rose"
        onConfirm={confirmDeletePayment}
        onCancel={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
      />

      <Toast
        show={toast.show}
        type={toast.type}
        message={toast.message}
        onClose={() => setToast((prev) => ({ ...prev, show: false }))}
      />
    </div>
  );
};
