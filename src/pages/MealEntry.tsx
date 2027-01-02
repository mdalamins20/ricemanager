import React, { useEffect, useState, useMemo, useRef } from 'react';
import { db } from '../firebase';
import { format, subDays, addDays } from 'date-fns';
import {
  CalendarDays,
  MoonStar,
  SunMedium,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  UsersRound,
  StickyNote,
  Plus,
  Trash2,
  Minus,
  UtensilsCrossed,
} from 'lucide-react';
import { Member, DailyMealDoc } from '../types';
import { useAuth, useMembers, useSettings } from '../contexts';
import { getMealRateForMonth, calculateMealCost } from '../utils/pricing';
import { CardListSkeleton } from '../components/Skeletons';

interface MemberMealEntry {
  lunch: boolean;
  dinner: boolean;
  guestLunch?: number;
  guestDinner?: number;
}

const GuestStepper: React.FC<{
  count: number;
  onChange: (count: number) => void;
  disabled: boolean;
  label: string;
}> = ({ count, onChange, disabled, label }) => (
  <div className="flex items-center justify-between mt-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0d1017] border border-slate-200/80 dark:border-[#232a38]">
    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Guest</span>
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={`Decrease ${label} guest`}
        disabled={disabled || count <= 0}
        onClick={() => onChange(Math.max(0, count - 1))}
        className="h-6 w-6 rounded-lg flex items-center justify-center bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-35 disabled:pointer-events-none transition-colors active:scale-95"
      >
        <Minus className="h-3 w-3" />
      </button>
      <span className={`font-num text-xs font-semibold w-4 text-center ${count > 0 ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'}`}>
        {count}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label} guest`}
        disabled={disabled || count >= 10}
        onClick={() => onChange(Math.min(10, count + 1))}
        className="h-6 w-6 rounded-lg flex items-center justify-center bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-35 disabled:pointer-events-none transition-colors active:scale-95"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  </div>
);

const MealToggle: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  activeClass: string;
  label: string;
  disabled: boolean;
  guestCount: number;
  onGuestChange: (count: number) => void;
}> = ({ active, onClick, icon: Icon, activeClass, label, disabled, guestCount, onGuestChange }) => (
  <div className="flex-1 flex flex-col min-w-0">
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={`w-full flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl border transition-all duration-150 ${
        active
          ? activeClass
          : 'bg-white dark:bg-[#151922] border-slate-200 dark:border-[#232a38] text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-800 dark:hover:text-slate-200'
      } ${disabled ? 'opacity-65 cursor-default' : 'active:scale-[0.97] cursor-pointer'}`}
    >
      <Icon className={`h-4 w-4 ${active ? 'stroke-[2.2]' : 'stroke-[1.75]'}`} />
      <span className="text-[11px] font-semibold tracking-wide">{label}</span>
    </button>
    <GuestStepper count={guestCount} onChange={onGuestChange} disabled={disabled} label={label} />
  </div>
);

export const MealEntry: React.FC = () => {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [entries, setEntries] = useState<Record<string, MemberMealEntry>>({});
  const [notes, setNotes] = useState<{ id: string; text: string; timestamp: string }[]>([]);
  const [newNote, setNewNote] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [loading, setLoading] = useState(true);

  const [toast, setToast] = useState<{ show: boolean; type: 'success' | 'error'; message: string }>({
    show: false,
    type: 'success',
    message: '',
  });
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { user } = useAuth();
  const { members: allMembers, loading: membersLoading } = useMembers();
  const { settings, loading: settingsLoading } = useSettings();
  const dataLoading = membersLoading || settingsLoading;

  const activeMembers = useMemo(
    () => allMembers.filter((m) => m.status === 'active'),
    [allMembers]
  );

  const price = useMemo(
    () => getMealRateForMonth(settings, selectedDate.slice(0, 7)),
    [settings, selectedDate]
  );

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const currentToday = format(new Date(), 'yyyy-MM-dd');
    if (selectedDate > currentToday) {
      setSelectedDate(currentToday);
    }
  }, [selectedDate]);

  useEffect(() => {
    if (dataLoading) return;
    setLoading(true);

    const docRef = db.collection('meals').doc(selectedDate);
    const unsubscribe = docRef.onSnapshot(
      (docSnap) => {
        const currentEntries: Record<string, MemberMealEntry> = {};

        if (docSnap.exists) {
          const mealDoc = { id: docSnap.id, ...docSnap.data() } as DailyMealDoc;
          setNotes(mealDoc.notes || []);
          activeMembers.forEach((m) => {
            const entry = mealDoc.entries?.[m.id];
            currentEntries[m.id] = {
              lunch: entry?.lunch ?? false,
              dinner: entry?.dinner ?? false,
              guestLunch: Number(entry?.guestLunch) || 0,
              guestDinner: Number(entry?.guestDinner) || 0,
            };
          });
        } else {
          const currentToday = format(new Date(), 'yyyy-MM-dd');
          setNotes([]);
          if (selectedDate >= currentToday) {
            activeMembers.forEach((m) => {
              currentEntries[m.id] = {
                lunch: m.defaultMeals?.lunch ?? true,
                dinner: m.defaultMeals?.dinner ?? true,
                guestLunch: 0,
                guestDinner: 0,
              };
            });
          } else {
            activeMembers.forEach((m) => {
              currentEntries[m.id] = { lunch: false, dinner: false, guestLunch: 0, guestDinner: 0 };
            });
          }
        }
        setEntries(currentEntries);
        setLoading(false);
      },
      (err) => {
        console.error('Meal document listener error:', err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [selectedDate, dataLoading, activeMembers]);

  const showToast = (type: 'success' | 'error', message: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ show: true, type, message });
    toastTimeoutRef.current = setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 3000);
  };

  const saveMemberEntry = async (
    memberId: string,
    updatedMemberEntry: MemberMealEntry,
    allNewEntries: Record<string, MemberMealEntry>
  ) => {
    const docRef = db.collection('meals').doc(selectedDate);
    try {
      await docRef.update({
        [`entries.${memberId}`]: updatedMemberEntry,
      });
    } catch (err: any) {
      if (err.code === 'not-found' || err.message?.includes('No document to update')) {
        await docRef.set(
          {
            date: selectedDate,
            entries: allNewEntries,
          },
          { merge: true }
        );
      } else {
        throw err;
      }
    }
  };

  const updateGuest = async (memberId: string, type: 'guestLunch' | 'guestDinner', count: number) => {
    if (!user) return;
    const prevEntries = entries;
    const currentMemberEntry = entries[memberId] || { lunch: false, dinner: false, guestLunch: 0, guestDinner: 0 };
    const updatedMemberEntry = { ...currentMemberEntry, [type]: count };
    const newEntries = { ...entries, [memberId]: updatedMemberEntry };
    setEntries(newEntries);

    try {
      await saveMemberEntry(memberId, updatedMemberEntry, newEntries);
    } catch (err) {
      console.error('Auto-save error:', err);
      showToast('error', 'Guest update failed.');
      setEntries(prevEntries);
    }
  };

  const toggleMeal = async (memberId: string, type: 'lunch' | 'dinner') => {
    if (!user) return;
    const prevEntries = entries;
    const currentMemberEntry = entries[memberId] || { lunch: false, dinner: false, guestLunch: 0, guestDinner: 0 };
    const updatedMemberEntry = { ...currentMemberEntry, [type]: !currentMemberEntry[type] };
    const newEntries = { ...entries, [memberId]: updatedMemberEntry };
    setEntries(newEntries);

    try {
      await saveMemberEntry(memberId, updatedMemberEntry, newEntries);
    } catch (err) {
      console.error('Auto-save error:', err);
      showToast('error', 'Auto-save failed.');
      setEntries(prevEntries);
    }
  };

  const handleAddNote = async () => {
    if (!user || !newNote.trim()) return;
    const noteObj = {
      id: Date.now().toString(),
      text: newNote.trim(),
      timestamp: new Date().toISOString(),
    };
    const updatedNotes = [...notes, noteObj];
    setNotes(updatedNotes);
    setNewNote('');
    setShowNoteInput(false);

    try {
      await db.collection('meals').doc(selectedDate).set(
        { date: selectedDate, notes: updatedNotes },
        { merge: true }
      );
      showToast('success', 'Note added.');
    } catch (err) {
      console.error('Save note error:', err);
      showToast('error', 'Failed to add note.');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!user) return;
    const updatedNotes = notes.filter((n) => n.id !== noteId);
    setNotes(updatedNotes);
    try {
      await db.collection('meals').doc(selectedDate).set(
        { date: selectedDate, notes: updatedNotes },
        { merge: true }
      );
    } catch (err) {
      console.error('Delete note error:', err);
      showToast('error', 'Failed to delete note.');
    }
  };

  const handlePrevDay = () => {
    const prev = subDays(new Date(`${selectedDate}T00:00:00`), 1);
    setSelectedDate(format(prev, 'yyyy-MM-dd'));
  };

  const handleNextDay = () => {
    const currentToday = format(new Date(), 'yyyy-MM-dd');
    const next = addDays(new Date(`${selectedDate}T00:00:00`), 1);
    const nextStr = format(next, 'yyyy-MM-dd');
    if (nextStr <= currentToday) {
      setSelectedDate(nextStr);
    }
  };

  const isToday = selectedDate >= todayStr;

  const totalLunch = Object.values(entries).reduce(
    (acc, curr) => acc + (curr.lunch ? 1 : 0) + (curr.guestLunch || 0),
    0
  );
  const totalDinner = Object.values(entries).reduce(
    (acc, curr) => acc + (curr.dinner ? 1 : 0) + (curr.guestDinner || 0),
    0
  );
  const totalGuests = Object.values(entries).reduce(
    (acc, curr) => acc + (curr.guestLunch || 0) + (curr.guestDinner || 0),
    0
  );
  const totalMeals = totalLunch + totalDinner;
  const totalCost = calculateMealCost(totalMeals, price);

  return (
    <div className="space-y-6 pb-20 md:pb-8 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="font-display text-2xl sm:text-[26px] font-bold text-slate-900 dark:text-white tracking-tight">
              Daily Meal Board
            </h2>
            {!user ? (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#1e2433] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#232a38]">
                Read Only
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-500/20">
                <CheckCircle2 className="h-3 w-3" />
                Auto-saved
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {format(new Date(`${selectedDate}T00:00:00`), 'EEEE, MMMM do, yyyy')} ·{' '}
            <span className="font-num font-medium text-slate-700 dark:text-slate-300">
              {activeMembers.length}
            </span>{' '}
            active members
          </p>
        </div>

        {/* Date Stepper */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto">
          {!isToday && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="h-10 px-3 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors shrink-0"
            >
              Today
            </button>
          )}
          <button
            type="button"
            aria-label="Previous Day"
            onClick={handlePrevDay}
            className="h-10 w-10 flex items-center justify-center bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] rounded-xl text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 active:scale-95 transition-all shrink-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center justify-center gap-2 bg-white dark:bg-[#151922] h-10 px-3.5 rounded-xl border border-slate-200 dark:border-[#232a38] flex-1 sm:flex-initial">
            <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <input
              type="date"
              aria-label="Select Date"
              max={todayStr}
              value={selectedDate}
              onChange={(e) => {
                const currentToday = format(new Date(), 'yyyy-MM-dd');
                const val = e.target.value;
                if (!val) return;
                if (val > currentToday) {
                  setSelectedDate(currentToday);
                  showToast('error', 'Future dates are not allowed.');
                } else {
                  setSelectedDate(val);
                }
              }}
              className="outline-none text-slate-900 dark:text-slate-100 font-num font-semibold bg-transparent text-xs sm:text-sm cursor-pointer text-center w-full"
            />
          </div>
          <button
            type="button"
            aria-label="Next Day"
            onClick={handleNextDay}
            disabled={isToday}
            title={isToday ? 'Cannot navigate to future date' : 'Next Day'}
            className="h-10 w-10 flex items-center justify-center bg-white dark:bg-[#151922] border border-slate-200 dark:border-[#232a38] rounded-xl text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition-all shrink-0"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Flat 4-Column Kitchen Tally Strip */}
      <div className="surface-card rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-0 sm:divide-x divide-slate-200/80 dark:divide-[#232a38]">
        <div className="sm:px-4 first:sm:pl-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <SunMedium className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Lunch
          </span>
          <p className="font-num text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalLunch}</p>
        </div>
        <div className="sm:px-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <MoonStar className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
            Dinner
          </span>
          <p className="font-num text-2xl font-bold text-slate-900 dark:text-white mt-1">{totalDinner}</p>
        </div>
        <div className="sm:px-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <UsersRound className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            Total Meals
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="font-num text-2xl font-bold text-indigo-600 dark:text-indigo-400">{totalMeals}</p>
            {totalGuests > 0 && (
              <span className="font-num text-xs font-medium text-slate-500 dark:text-slate-400">
                ({totalGuests} guest)
              </span>
            )}
          </div>
        </div>
        <div className="sm:px-4 last:sm:pr-1">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
            Est. Day Bill
          </span>
          <div className="flex items-baseline gap-1.5 mt-1">
            <p className="font-num text-2xl font-bold text-emerald-600 dark:text-emerald-400">৳{totalCost}</p>
            <span className="font-num text-[11px] text-slate-400 dark:text-slate-500">
              @৳{price}
            </span>
          </div>
        </div>
      </div>

      {/* Member Meal Cards Grid */}
      {loading || dataLoading ? (
        <CardListSkeleton count={6} />
      ) : activeMembers.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 dark:bg-[#1e2433] flex items-center justify-center mx-auto mb-3 text-slate-400">
            <UtensilsCrossed className="h-5 w-5" />
          </div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No active members
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Add active members in Mess Roster to record daily meals.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {activeMembers.map((member: Member) => {
            const entry = entries[member.id] || {
              lunch: false,
              dinner: false,
              guestLunch: 0,
              guestDinner: 0,
            };
            const memberTotal =
              (entry.lunch ? 1 : 0) +
              (entry.dinner ? 1 : 0) +
              (entry.guestLunch || 0) +
              (entry.guestDinner || 0);

            return (
              <div
                key={member.id}
                className="surface-card p-4 rounded-2xl flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center font-display font-bold text-sm text-indigo-600 dark:text-indigo-400 shrink-0 overflow-hidden">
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
                      <h3 className="font-semibold text-slate-900 dark:text-white text-sm truncate">
                        {member.fullName}
                      </h3>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400 dark:text-slate-500" title="Default Auto Meals">
                        <span>Auto:</span>
                        {(member.defaultMeals?.lunch ?? true) && (
                          <SunMedium className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
                        )}
                        {(member.defaultMeals?.dinner ?? true) && (
                          <MoonStar className="h-3 w-3 text-slate-500 dark:text-slate-400" />
                        )}
                        {!(member.defaultMeals?.lunch ?? true) && !(member.defaultMeals?.dinner ?? true) && (
                          <span>Off</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-num text-xs font-semibold px-2.5 py-1 rounded-lg border shrink-0 ${
                      memberTotal > 0
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/70 dark:border-indigo-500/25'
                        : 'bg-slate-50 dark:bg-[#0d1017] text-slate-400 dark:text-slate-500 border-slate-200/80 dark:border-[#232a38]'
                    }`}
                  >
                    {memberTotal} {memberTotal === 1 ? 'meal' : 'meals'}
                  </span>
                </div>

                <div className="flex gap-2.5">
                  <MealToggle
                    active={entry.lunch}
                    onClick={() => toggleMeal(member.id, 'lunch')}
                    icon={SunMedium}
                    label="Lunch"
                    disabled={!user}
                    activeClass="bg-indigo-600 dark:bg-indigo-500 text-white border-indigo-600 dark:border-indigo-500"
                    guestCount={entry.guestLunch || 0}
                    onGuestChange={(count: number) => updateGuest(member.id, 'guestLunch', count)}
                  />
                  <MealToggle
                    active={entry.dinner}
                    onClick={() => toggleMeal(member.id, 'dinner')}
                    icon={MoonStar}
                    label="Dinner"
                    disabled={!user}
                    activeClass="bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                    guestCount={entry.guestDinner || 0}
                    onGuestChange={(count: number) => updateGuest(member.id, 'guestDinner', count)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Daily Notes Section */}
      <div className="surface-card p-5 rounded-2xl">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-100 dark:border-indigo-500/20 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <StickyNote className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Daily Notes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kitchen remarks for {format(new Date(`${selectedDate}T00:00:00`), 'MMM do')}
              </p>
            </div>
          </div>
          {user && (
            <button
              type="button"
              onClick={() => setShowNoteInput((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/25 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 active:scale-95 transition-all"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Note
            </button>
          )}
        </div>

        {showNoteInput && (
          <div className="mb-4 space-y-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
            <textarea
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              disabled={!user}
              placeholder="Write a kitchen or guest note for this date..."
              className="w-full bg-slate-50 dark:bg-[#0d1017] border border-slate-200 dark:border-[#232a38] rounded-xl p-3.5 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-indigo-500 transition-colors resize-y min-h-[88px]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowNoteInput(false);
                  setNewNote('');
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e2433] rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNote}
                disabled={!newNote.trim()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 rounded-xl transition-colors"
              >
                Save Note
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {notes.length === 0 ? (
            <div className="text-center py-6 text-xs font-medium text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-[#232a38] rounded-xl">
              No notes for this date.
            </div>
          ) : (
            notes.map((note) => (
              <div
                key={note.id}
                className="group relative bg-slate-50 dark:bg-[#0d1017] px-4 py-3.5 rounded-xl border border-slate-200/80 dark:border-[#232a38] flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {note.text}
                  </p>
                  <span className="font-num text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 block">
                    {format(new Date(note.timestamp), 'hh:mm a')}
                  </span>
                </div>
                {user && (
                  <button
                    type="button"
                    aria-label="Delete note"
                    onClick={() => handleDeleteNote(note.id)}
                    className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast.show && (
        <div
          role="status"
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2.5 px-4 py-3 rounded-xl border bg-white dark:bg-[#151922] shadow-lg animate-in slide-in-from-top-3 fade-in duration-200 ${
            toast.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
              : 'border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-400'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{toast.message}</span>
        </div>
      )}
    </div>
  );
};
