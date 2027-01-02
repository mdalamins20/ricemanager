import React, { useEffect, useState } from 'react';
import { db } from '../firebase';
import { Button } from '../components/Button';
import { 
  Save, Sliders, ShieldAlert, Activity,
  CheckCircle2, AlertTriangle, Download, Trash2, 
  Database
} from 'lucide-react';
import { AppSettings, Member } from '../types';
import { format } from 'date-fns';
import { MonthPicker } from '../components/MonthPicker';
import { getMealRateForMonth, getMonthRateConfig, formatMealRate, calculateMealCost } from '../utils/pricing';
import { Package, Utensils, RotateCcw, Info, Sparkles, ChefHat, Globe, Radio, Wifi, WifiOff, MessageSquare, SunMedium, MoonStar } from 'lucide-react';
import { testWhatsAppServerConnection, getWhatsAppApiUrl, DEFAULT_NGROK_URL } from '../utils/apiConfig';

type Tab = 'general' | 'security' | 'auto_meals';

export const Settings: React.FC = () => {
  const [rawSettings, setRawSettings] = useState<AppSettings | null>(null);
  const [price, setPrice] = useState<number>(65);
  const [messName, setMessName] = useState<string>('');
  const [youtubeVideoUrl, setYoutubeVideoUrl] = useState<string>('');
  const [vendorName, setVendorName] = useState<string>('');
  const [vendorPhone, setVendorPhone] = useState<string>('');
  const [whatsappServerUrl, setWhatsappServerUrl] = useState<string>('');
  const [testingServer, setTestingServer] = useState(false);
  const [serverTestResult, setServerTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>('general');
  const [notification, setNotification] = useState<{ type: 'success' | 'error', message: string } | null>(null);
  const notifyTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Smart Pricing State
  const [selectedMonth, setSelectedMonth] = useState<string>(format(new Date(), 'yyyy-MM'));
  const [isMonthSpecific, setIsMonthSpecific] = useState<boolean>(true);
  const [pricingMode, setPricingMode] = useState<'per_meal' | 'monthly_package'>('monthly_package');
  const [packageAmount, setPackageAmount] = useState<number>(4100);
  const [packageDays, setPackageDays] = useState<number>(30);
  const [packageMeals, setPackageMeals] = useState<number>(60);
  const [perMealRate, setPerMealRate] = useState<number>(65);

  useEffect(() => {
    return () => {
      if (notifyTimeoutRef.current) clearTimeout(notifyTimeoutRef.current);
    };
  }, []);

  const triggerNotification = (type: 'success' | 'error', message: string) => {
    if (notifyTimeoutRef.current) clearTimeout(notifyTimeoutRef.current);
    setNotification({ type, message });
    notifyTimeoutRef.current = setTimeout(() => setNotification(null), 3000);
  };
  
  // Danger Zone & Backup specific
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetting, setResetting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const syncStateWithSettings = (data: AppSettings, monthStr: string) => {
    setRawSettings(data);
    setPrice(data.mealPrice || 65);
    setMessName(data.messName || 'Khabarly');
    setYoutubeVideoUrl(data.youtubeVideoUrl || '');
    setVendorName(data.vendorName || '');
    setVendorPhone(data.vendorPhone || '');
    setWhatsappServerUrl(data.whatsappServerUrl || DEFAULT_NGROK_URL);

    const monthConfig = data.monthRates?.[monthStr];
    if (monthConfig) {
      setIsMonthSpecific(true);
      setPricingMode(monthConfig.pricingMode || 'per_meal');
      if (monthConfig.pricingMode === 'monthly_package') {
        setPackageAmount(monthConfig.packageAmount || 4100);
        setPackageDays(monthConfig.packageDays || 30);
        setPackageMeals(monthConfig.packageMeals || 60);
      } else {
        setPerMealRate(monthConfig.mealPrice || 65);
      }
    } else {
      // Default initial state when month not explicitly set
      setPricingMode('monthly_package');
      setPackageAmount(4100);
      setPackageDays(30);
      setPackageMeals(60);
      setPerMealRate(data.mealPrice || 65);
    }
  };

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const docRef = db.collection('settings').doc('config');
        const docSnap = await docRef.get();
        if (docSnap.exists) {
          const data = docSnap.data() as AppSettings;
          syncStateWithSettings(data, selectedMonth);
        }
      } catch (error) {
        console.error("Error fetching settings:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  // When selectedMonth changes, load that month's config
  const handleMonthChange = (newMonth: string) => {
    setSelectedMonth(newMonth);
    if (rawSettings) {
      syncStateWithSettings(rawSettings, newMonth);
    }
  };

  // Auto-update packageMeals when packageDays changes (if default 2 meals/day)
  const handleDaysChange = (days: number) => {
    setPackageDays(days);
    setPackageMeals(days * 2);
  };

  useEffect(() => {
    if (activeTab === 'auto_meals') {
      const fetchMembers = async () => {
        try {
          const snapshot = await db.collection('members').where('status', '==', 'active').get();
          let mems = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Member));
          mems.sort((a, b) => a.fullName.localeCompare(b.fullName));
          setMembers(mems);
        } catch (error) {
          console.error("Error fetching members:", error);
        }
      };
      fetchMembers();
    }
  }, [activeTab]);

  const calculatedPackageRate = packageMeals > 0 ? (packageAmount / packageMeals) : 0;
  const effectiveRate = pricingMode === 'monthly_package' ? calculatedPackageRate : Number(perMealRate);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotification(null);
    try {
      const updatedMonthRates = { ...(rawSettings?.monthRates || {}) };

      if (isMonthSpecific) {
        if (pricingMode === 'monthly_package') {
          updatedMonthRates[selectedMonth] = {
            pricingMode: 'monthly_package',
            mealPrice: calculatedPackageRate,
            packageAmount: Number(packageAmount),
            packageDays: Number(packageDays),
            packageMeals: Number(packageMeals)
          };
        } else {
          updatedMonthRates[selectedMonth] = {
            pricingMode: 'per_meal',
            mealPrice: Number(perMealRate)
          };
        }
      }

      const newSettingsData: AppSettings = {
        mealPrice: !isMonthSpecific ? effectiveRate : (rawSettings?.mealPrice || 65),
        monthRates: updatedMonthRates,
        messName: messName || 'Khabarly',
        youtubeVideoUrl: youtubeVideoUrl || '',
        vendorName: vendorName.trim(),
        vendorPhone: vendorPhone.trim(),
        whatsappServerUrl: whatsappServerUrl.trim()
      };

      await db.collection('settings').doc('config').set(newSettingsData, { merge: true });
      setRawSettings(newSettingsData);
      triggerNotification('success', 'Settings updated successfully!');
    } catch (error) {
      console.error(error);
      triggerNotification('error', 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestWhatsAppServer = async () => {
    setTestingServer(true);
    setServerTestResult(null);

    let rawUrl = (whatsappServerUrl.trim() || getWhatsAppApiUrl(rawSettings) || DEFAULT_NGROK_URL).trim();
    if (rawUrl && !rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      rawUrl = `https://${rawUrl}`;
    }
    // Auto-fix if someone truncated -free.dev
    if (rawUrl.includes('ngrok') && !rawUrl.includes('.dev') && !rawUrl.includes('.app') && !rawUrl.includes('.io')) {
      rawUrl = rawUrl.replace(/(\.ngrok)(\/|$)/, '$1-free.dev$2');
    }
    setWhatsappServerUrl(rawUrl);

    try {
      const result = await testWhatsAppServerConnection(rawUrl);
      if (result.success) {
        setServerTestResult({
          success: true,
          message: `✅ Connection established successfully! (Status: ${result.status === 'connected' ? 'Connected (+' + (result.phone || '') + ')' : result.status}, Latency: ${result.latencyMs}ms)`
        });
      } else {
        setServerTestResult({
          success: false,
          message: `❌ Connection failed: ${result.error || 'Server offline'}`
        });
      }
    } catch (e: any) {
      setServerTestResult({
        success: false,
        message: `❌ Connection failed: ${e.message}`
      });
    } finally {
      setTestingServer(false);
    }
  };

  const handleResetMonth = async (monthKey: string) => {
    if (!rawSettings?.monthRates?.[monthKey]) return;
    setSaving(true);
    try {
      const updatedMonthRates = { ...(rawSettings.monthRates) };
      delete updatedMonthRates[monthKey];

      const newSettingsData: AppSettings = {
        ...rawSettings,
        monthRates: updatedMonthRates
      };

      await db.collection('settings').doc('config').set(newSettingsData, { merge: true });
      setRawSettings(newSettingsData);
      syncStateWithSettings(newSettingsData, selectedMonth);

      triggerNotification('success', `Reset ${monthKey} rate to default!`);
    } catch (error) {
      console.error(error);
      triggerNotification('error', 'Failed to reset month rate.');
    } finally {
      setSaving(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const [membersSnap, mealsSnap, depositsSnap, vendorSnap, settingsSnap] = await Promise.all([
        db.collection('members').get(),
        db.collection('meals').get(),
        db.collection('deposits').get(),
        db.collection('vendor_payments').get(),
        db.collection('settings').get(),
      ]);

      const data = {
        exportTime: new Date().toISOString(),
        collections: {
          members: membersSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          meals: mealsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          deposits: depositsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          vendor_payments: vendorSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
          settings: settingsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        },
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `khabarly_full_backup_${format(new Date(), 'yyyy-MM-dd')}.json`;
      a.click();
      URL.revokeObjectURL(url);
      triggerNotification('success', 'Full database backup downloaded!');
    } catch (err) {
      console.error('Backup export failed:', err);
      triggerNotification('error', 'Failed to export database backup.');
    } finally {
      setExporting(false);
    }
  };

  const toggleAutoMeal = async (memberId: string, type: 'lunch' | 'dinner') => {
      const targetMember = members.find(m => m.id === memberId);
      if (!targetMember) return;
      const currentDefault = targetMember.defaultMeals || { lunch: true, dinner: true };
      const updatedDefault = { ...currentDefault, [type]: !currentDefault[type] };

      // Optimistic state update
      setMembers(prev => prev.map(m => m.id === memberId ? { ...m, defaultMeals: updatedDefault } : m));

      try {
          await db.collection('members').doc(memberId).update({ defaultMeals: updatedDefault });
          triggerNotification('success', `${targetMember.fullName}: Auto ${type === 'lunch' ? 'Lunch' : 'Dinner'} ${updatedDefault[type] ? 'enabled' : 'disabled'}`);
      } catch (err) {
          console.error("Auto meal toggle save error:", err);
          triggerNotification('error', 'Failed to update auto meal preference.');
          // Revert on error
          setMembers(prev => prev.map(m => m.id === memberId ? { ...m, defaultMeals: currentDefault } : m));
      }
  };

  const deleteCollectionInBatches = async (collectionName: string): Promise<number> => {
      let deletedCount = 0;
      const BATCH_LIMIT = 450;

      while (true) {
          const snapshot = await db.collection(collectionName).limit(BATCH_LIMIT).get();
          if (snapshot.empty) break;

          const batch = db.batch();
          snapshot.docs.forEach((doc) => batch.delete(doc.ref));
          await batch.commit();
          deletedCount += snapshot.size;

          if (snapshot.size < BATCH_LIMIT) break;
      }

      return deletedCount;
  };

  const handleReset = async () => {
      if (resetConfirm !== 'RESET') {
         setNotification({ type: 'error', message: 'Please type RESET to confirm.' });
         return;
      }

      const finalOk = window.confirm(
        'FINAL WARNING: This will permanently erase EVERY document in Firestore (members, meals, deposits, vendor payments, invoices, logs, and settings). This cannot be undone. Continue?'
      );
      if (!finalOk) return;

      setResetting(true);
      setNotification(null);
      try {
          const collectionsToWipe = [
              'members',
              'meals',
              'deposits',
              'vendor_payments',
              'shared_reports',
              'logs',
              'settings'
          ];

          let totalDeleted = 0;
          for (const col of collectionsToWipe) {
              totalDeleted += await deleteCollectionInBatches(col);
          }

          // Clear cached app flags while keeping light/dark theme preference
          Object.keys(localStorage).forEach((key) => {
              if (key !== 'theme') {
                  localStorage.removeItem(key);
              }
          });

          // Reset local UI states cleanly
          setMembers([]);
          setRawSettings(null);
          setPrice(65);
          setPerMealRate(65);
          setVendorName('');
          setVendorPhone('');
          setResetConfirm('');

          triggerNotification('success', `Full database reset complete! Permanently deleted ${totalDeleted} records.`);
      } catch (err: any) {
          console.error('Full database reset failed:', err);
          setNotification({ type: 'error', message: `Reset failed: ${err?.message || 'Permission or network error'}` });
      } finally {
          setResetting(false);
      }
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 border-[3px] border-indigo-500/20 border-t-indigo-600 rounded-full animate-spin" />
          <p className="text-slate-400 font-medium text-xs">Loading settings...</p>
        </div>
      </div>
    );
  }

  const tabs = [
      { id: 'general', label: 'General', icon: Sliders, desc: 'Core preferences' },
      { id: 'security', label: 'Security', icon: ShieldAlert, desc: 'Backup & Reset' },
      { id: 'auto_meals', label: 'Auto Meals', icon: Activity, desc: 'Default selections' }
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-300">
      {/* Global Notification Toast */}
      {notification && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-top-3 fade-in duration-200">
          <div
            role="status"
            className={`px-5 py-2.5 rounded-xl flex items-center gap-2.5 text-xs sm:text-sm font-semibold shadow-lg border ${
              notification?.type === 'success'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            {notification?.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            {notification?.message}
          </div>
        </div>
      )}

      {/* Top Crisp Header + Horizontal Segmented Tab Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Settings</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Meal pricing, vendor contact, backups, and default schedules
          </p>
        </div>

        {/* Clean Horizontal Segmented Tabs */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#151922] p-1 rounded-xl border border-slate-200/80 dark:border-[#232a38] overflow-x-auto no-scrollbar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id as Tab);
                  setNotification(null);
                }}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all shrink-0 ${
                  isActive
                    ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <tab.icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Settings Body */}
      <div className="pb-6">
        {/* --- GENERAL TAB --- */}
        {activeTab === 'general' && (
          <form onSubmit={handleSave} className="max-w-4xl space-y-5 animate-in fade-in duration-200">
            {/* Section 1: Monthly Pricing & Rates */}
            <div className="surface-card rounded-2xl overflow-hidden">
              {/* Card Header */}
              <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-[#232a38] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Meal Pricing &amp; Monthly Rate
                    </h3>
                    {rawSettings?.monthRates?.[selectedMonth] ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/25">
                        Custom Rate
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-[#1e2433] text-slate-600 dark:text-slate-400">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure monthly package budget or fixed per-meal pricing
                  </p>
                </div>
                <MonthPicker value={selectedMonth} onChange={handleMonthChange} className="w-full sm:w-auto" />
              </div>

              {/* Effective Rate + Pricing Mode Switcher Bar */}
              <div className="px-5 sm:px-6 py-4 bg-slate-50/70 dark:bg-[#0d1017]/50 border-b border-slate-200/80 dark:border-[#232a38] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    Effective Rate ({format(new Date(`${selectedMonth}-01T00:00:00`), 'MMMM yyyy')})
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="font-num text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                      ৳{formatMealRate(effectiveRate)}
                    </span>
                    <span className="text-xs text-slate-400">/ meal</span>
                    {pricingMode === 'monthly_package' && (
                      <span className="font-num text-[11px] text-slate-400 hidden sm:inline">
                        (৳{packageAmount.toLocaleString()} ÷ {packageMeals})
                      </span>
                    )}
                  </div>
                </div>

                {/* Segmented Mode Control */}
                <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-[#151922] border border-slate-200/80 dark:border-[#232a38] self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setPricingMode('monthly_package')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pricingMode === 'monthly_package'
                        ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Package className="h-3.5 w-3.5" />
                    Monthly Package
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingMode('per_meal')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pricingMode === 'per_meal'
                        ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Utensils className="h-3.5 w-3.5" />
                    Fixed Per Meal
                  </button>
                </div>
              </div>

              {/* Inputs Body */}
              <div className="p-5 sm:p-6 space-y-4">
                {pricingMode === 'monthly_package' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Package Budget (BDT)
                      </label>
                      <div className="relative">
                        <span className="font-num absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 text-sm font-semibold pointer-events-none">
                          ৳
                        </span>
                        <input
                          type="number"
                          min="1"
                          required
                          value={packageAmount}
                          onChange={(e) => setPackageAmount(Number(e.target.value))}
                          className="font-num w-full h-10 pl-8 pr-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:border-indigo-500 outline-none font-semibold text-sm text-slate-900 dark:text-white transition-colors"
                          placeholder="4100"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                          Month Days
                        </label>
                        <div className="flex items-center gap-1">
                          {[28, 30, 31].map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => handleDaysChange(d)}
                              className={`font-num px-1.5 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                                packageDays === d
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#1e2433] text-slate-500 dark:text-slate-400 hover:text-indigo-600'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        required
                        value={packageDays}
                        onChange={(e) => handleDaysChange(Number(e.target.value))}
                        className="font-num w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:border-indigo-500 outline-none font-semibold text-sm text-slate-900 dark:text-white transition-colors"
                        placeholder="30"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                        Standard Meals
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={packageMeals}
                        onChange={(e) => setPackageMeals(Number(e.target.value))}
                        className="font-num w-full h-10 px-3.5 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:border-indigo-500 outline-none font-semibold text-sm text-slate-900 dark:text-white transition-colors"
                        placeholder="60"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="max-w-xs">
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Rate Per Meal (BDT)
                    </label>
                    <div className="relative">
                      <span className="font-num absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 text-sm font-semibold pointer-events-none">
                        ৳
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={perMealRate}
                        onChange={(e) => setPerMealRate(Number(e.target.value))}
                        className="font-num w-full h-10 pl-8 pr-3 bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:border-indigo-500 outline-none font-semibold text-sm text-slate-900 dark:text-white transition-colors"
                        placeholder="65"
                      />
                    </div>
                  </div>
                )}

                {/* Scope & Action Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <label
                    htmlFor="monthScopeCheck"
                    className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      id="monthScopeCheck"
                      checked={isMonthSpecific}
                      onChange={(e) => setIsMonthSpecific(e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo-600 cursor-pointer"
                    />
                    <span>
                      Apply from <strong className="font-num">{selectedMonth}</strong> onward (past months unchanged)
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    {rawSettings?.monthRates?.[selectedMonth] && (
                      <button
                        type="button"
                        onClick={() => handleResetMonth(selectedMonth)}
                        className="h-9 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors active:scale-95 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? 'Saving...' : 'Save Rate'}
                    </button>
                  </div>
                </div>

                {/* Saved Monthly Rates */}
                {rawSettings?.monthRates && Object.keys(rawSettings.monthRates).length > 0 && (
                  <div className="pt-3.5 border-t border-slate-200/70 dark:border-[#232a38]">
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                      Saved Monthly Rates
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(rawSettings.monthRates)
                        .sort(([a], [b]) => b.localeCompare(a))
                        .map(([monthKey, config]) => (
                          <button
                            type="button"
                            key={monthKey}
                            onClick={() => handleMonthChange(monthKey)}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                              selectedMonth === monthKey
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-slate-50 dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                            }`}
                          >
                            <span>{format(new Date(`${monthKey}-01T00:00:00`), 'MMM yyyy')}</span>
                            <span className="font-num">৳{formatMealRate(config.mealPrice)}</span>
                            {config.pricingMode === 'monthly_package' && (
                              <span
                                className={`font-num text-[10px] px-1.5 py-0.5 rounded-md ${
                                  selectedMonth === monthKey
                                    ? 'bg-indigo-700 text-indigo-100'
                                    : 'bg-white dark:bg-[#151922] text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-[#232a38]'
                                }`}
                              >
                                ৳{config.packageAmount}
                              </span>
                            )}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section 2: Food Vendor Contact */}
            <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ChefHat className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Food Provider / Vendor Contact
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Payment receipts and month-end vendor statements are linked to this contact.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Vendor / Cook Name
                  </label>
                  <input
                    type="text"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="e.g. Cook / Vendor Name"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    WhatsApp Mobile Number
                  </label>
                  <input
                    type="text"
                    value={vendorPhone}
                    onChange={(e) => setVendorPhone(e.target.value)}
                    placeholder="e.g. 017xxxxxxxx"
                    className="font-num w-full px-3.5 py-2.5 bg-white dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-sm font-medium text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: WhatsApp Server URL */}
            <div className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    WhatsApp Server URL
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Optional backend URL for automated WhatsApp dispatch.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestWhatsAppServer}
                  disabled={testingServer}
                  className="px-3.5 py-2 bg-slate-100 dark:bg-[#1c222e] hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#232a38] transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Radio className="h-3.5 w-3.5" />
                  {testingServer ? 'Testing...' : 'Test Connection'}
                </button>
              </div>

              <div className="relative">
                <input
                  type="url"
                  value={whatsappServerUrl}
                  onChange={(e) => {
                    setWhatsappServerUrl(e.target.value);
                    setServerTestResult(null);
                  }}
                  placeholder={DEFAULT_NGROK_URL}
                  className="w-full pl-3.5 pr-28 py-2.5 bg-white dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none text-xs sm:text-sm font-medium text-slate-900 dark:text-white"
                />
                {whatsappServerUrl !== DEFAULT_NGROK_URL ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWhatsappServerUrl(DEFAULT_NGROK_URL);
                      setServerTestResult(null);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 transition-colors"
                  >
                    Use Default
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setWhatsappServerUrl('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 bg-slate-100 dark:bg-slate-800 rounded-lg"
                  >
                    Clear
                  </button>
                )}
              </div>

              {serverTestResult && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                    serverTestResult.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {serverTestResult.success ? <Wifi className="h-4 w-4 shrink-0" /> : <WifiOff className="h-4 w-4 shrink-0" />}
                  <span>{serverTestResult.message}</span>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm transition-colors inline-flex items-center gap-2 active:scale-[0.98] disabled:opacity-60"
              >
                {saving ? (
                  <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Save className="h-4 w-4" /> Save Preferences & Rates
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* --- SECURITY TAB --- */}
        {activeTab === 'security' && (
          <div className="max-w-4xl space-y-5 animate-in fade-in duration-200">
            {/* Full Database Backup Card */}
            <div className="surface-card rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                    <Database className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Full Database Backup
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Export a complete JSON snapshot of all mess records before making major changes.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={exportData}
                  className="h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 shrink-0 active:scale-95 disabled:opacity-60"
                >
                  {exporting ? (
                    <>
                      <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" /> Export Full JSON
                    </>
                  )}
                </button>
              </div>

              <div className="px-5 sm:px-6 py-3 bg-slate-50/70 dark:bg-[#0d1017]/50 border-t border-slate-200/80 dark:border-[#232a38] flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-slate-400 mr-1">Includes:</span>
                {['Members', 'Daily Meals', 'Deposits', 'Vendor Payments', 'Settings & Rates'].map((item) => (
                  <span
                    key={item}
                    className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-white dark:bg-[#151922] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-[#232a38]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Danger Zone */}
            <div className="surface-card rounded-2xl overflow-hidden border-rose-200/90 dark:border-rose-500/25">
              <div className="p-5 sm:p-6 flex items-start gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-base font-bold text-rose-600 dark:text-rose-400">
                      Danger Zone — Full Database Wipe
                    </h3>
                    <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200/70 dark:border-rose-500/25">
                      Irreversible
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Permanently erases every single record across all 7 collections (members, meals, deposits, vendor payments, shared invoices, activity logs, and settings).
                  </p>
                </div>
              </div>

              <div className="px-5 sm:px-6 py-4 bg-rose-50/40 dark:bg-rose-950/15 border-t border-rose-200/70 dark:border-rose-500/20">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Type <span className="font-num font-bold text-rose-600 dark:text-rose-400">RESET</span> to confirm full wipe
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={resetConfirm}
                    disabled={resetting}
                    onChange={(e) => setResetConfirm(e.target.value)}
                    placeholder="Type RESET"
                    className="flex-1 h-10 px-3.5 bg-white dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl focus:border-rose-500 outline-none text-sm font-num uppercase tracking-widest text-slate-900 dark:text-white placeholder:text-slate-400 placeholder:tracking-normal placeholder:normal-case disabled:opacity-50 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={resetConfirm !== 'RESET' || resetting}
                    className="h-10 px-5 bg-rose-600 disabled:bg-slate-200 dark:disabled:bg-[#1e2433] disabled:text-slate-400 dark:disabled:text-slate-500 hover:bg-rose-700 text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 shrink-0 active:scale-95 disabled:active:scale-100"
                  >
                    {resetting ? (
                      <>
                        <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Wiping Database...
                      </>
                    ) : (
                      <>
                        <Trash2 className="h-4 w-4" /> Wipe All Data
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* --- AUTO MEALS TAB --- */}
        {activeTab === 'auto_meals' && (() => {
          const lunchEnabledCount = members.filter((m) => m.defaultMeals?.lunch ?? true).length;
          const dinnerEnabledCount = members.filter((m) => m.defaultMeals?.dinner ?? true).length;

          return (
            <div className="max-w-4xl surface-card rounded-2xl overflow-hidden animate-in fade-in duration-200">
              {/* Card Header */}
              <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-[#232a38] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Default Daily Meals
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Auto-selected lunch &amp; dinner applied for each new day
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20 self-start sm:self-auto">
                  <CheckCircle2 className="h-3 w-3" />
                  Auto-saved
                </span>
              </div>

              {/* Summary Strip */}
              <div className="px-5 sm:px-6 py-3 bg-slate-50/70 dark:bg-[#0d1017]/50 border-b border-slate-200/80 dark:border-[#232a38] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <SunMedium className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                    Lunch: <strong className="font-num text-slate-900 dark:text-white">{lunchEnabledCount}/{members.length}</strong>
                  </span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <MoonStar className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
                    Dinner: <strong className="font-num text-slate-900 dark:text-white">{dinnerEnabledCount}/{members.length}</strong>
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  Tap Lunch or Dinner to toggle
                </span>
              </div>

              {/* Member List */}
              {members.length === 0 ? (
                <div className="p-12 text-center">
                  <div className="h-11 w-11 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center mx-auto mb-2.5 text-slate-400">
                    <Utensils className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No active members
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Add active members in Mess Roster to configure default meals.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-[#232a38]">
                  {members.map((member) => {
                    const defaultMeals = member.defaultMeals || { lunch: true, dinner: true };
                    const activeCount = (defaultMeals.lunch ? 1 : 0) + (defaultMeals.dinner ? 1 : 0);

                    return (
                      <div
                        key={member.id}
                        className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-[#1a202c]/50 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-9 w-9 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold overflow-hidden shrink-0">
                            {member.photoBase64 ? (
                              <img
                                src={member.photoBase64}
                                alt={member.fullName}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              member.fullName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {member.fullName}
                            </p>
                            <p className="text-[11px] text-slate-400 dark:text-slate-500">
                              {activeCount === 2
                                ? '2 meals / day'
                                : activeCount === 1
                                ? '1 meal / day'
                                : 'Auto meals off'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            aria-pressed={defaultMeals.lunch}
                            aria-label={`Toggle default lunch for ${member.fullName}`}
                            onClick={() => toggleAutoMeal(member.id, 'lunch')}
                            className={`flex-1 sm:flex-initial h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                              defaultMeals.lunch
                                ? 'bg-indigo-600 dark:bg-indigo-500 border-indigo-600 dark:border-indigo-500 text-white'
                                : 'bg-slate-50 dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <SunMedium className="h-3.5 w-3.5" />
                            <span>Lunch</span>
                          </button>

                          <button
                            type="button"
                            aria-pressed={defaultMeals.dinner}
                            aria-label={`Toggle default dinner for ${member.fullName}`}
                            onClick={() => toggleAutoMeal(member.id, 'dinner')}
                            className={`flex-1 sm:flex-initial h-9 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
                              defaultMeals.dinner
                                ? 'bg-slate-900 dark:bg-slate-100 border-slate-900 dark:border-slate-100 text-white dark:text-slate-900'
                                : 'bg-slate-50 dark:bg-[#0d1017] border-slate-200 dark:border-[#232a38] text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <MoonStar className="h-3.5 w-3.5" />
                            <span>Dinner</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
};
