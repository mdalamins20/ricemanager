import React, { useDeferredValue, useEffect, useState, useMemo } from 'react';
import { db } from '../firebase';
import { Button } from '../components/Button';
import { 
  UserPlus, UserCog, Trash2, Phone, MapPin, X, UsersRound, 
  Lock, Calendar, ChevronRight, AlertTriangle, CheckCircle2, 
  History, MoreVertical, Edit3, Camera, Search, MessageCircle
} from 'lucide-react';
import { Member } from '../types';
import { format } from 'date-fns';
import { useAuth, useMembers, useMeals, useDeposits, useSettings } from '../contexts';

import { MemberHistory } from '../components/Members/MemberHistory';
import { CardListSkeleton } from '../components/Skeletons';
import { getMealRateForMonth, calculateMealCost } from '../utils/pricing';
import { formatWhatsAppPhone } from '../utils/phone';

// --- Main Members Component ---
export const Members: React.FC = () => {
  const { members, loading: membersLoading } = useMembers();
  const { allMeals, loading: mealsLoading } = useMeals();
  const { allDeposits, loading: depositsLoading } = useDeposits();
  const { settings, loading: settingsLoading } = useSettings();
  const dataLoading = membersLoading || mealsLoading || depositsLoading || settingsLoading;
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [viewMember, setViewMember] = useState<Member | null>(null);
  const [formError, setFormError] = useState<string>('');
  
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    member: Member | null;
    error?: string;
    loading: boolean;
  }>({ isOpen: false, member: null, loading: false });

  const [formData, setFormData] = useState<Partial<Member>>({
    fullName: '', phone: '', address: '', status: 'active', photoBase64: ''
  });

  useEffect(() => {
    setLoading(dataLoading);
  }, [dataLoading]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 150;
        const MAX_HEIGHT = 150;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);
        
        // Use webp with 0.6 quality for extreme compression (fast loading)
        const dataUrl = canvas.toDataURL('image/webp', 0.6);
        setFormData(prev => ({ ...prev, photoBase64: dataUrl }));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!user) return;

    const inputPhone = formData.phone?.trim();
    if (!inputPhone) {
        setFormError("Phone number is required!");
        return;
    }
    const duplicateMember = members.find(m => m.phone === inputPhone && m.id !== selectedMemberId);
    if (duplicateMember) {
        setFormError(`This phone number (${inputPhone}) is already used by "${duplicateMember.fullName}".`);
        return;
    }

    try {
      const sanitizedData: Partial<Member> = {
        fullName: formData.fullName?.trim() || '',
        phone: inputPhone,
        address: formData.address?.trim() || '',
        status: formData.status || 'active',
        photoBase64: formData.photoBase64 || ''
      };

      if (selectedMemberId) {
        await db.collection('members').doc(selectedMemberId).update(sanitizedData);
      } else {
        await db.collection('members').add({ 
          ...sanitizedData, 
          joinDate: format(new Date(), 'yyyy-MM-dd'), 
          status: 'active',
          defaultMeals: { lunch: true, dinner: true }
        });
      }
      closeModal();
    } catch (error) { 
        console.error(error); 
        setFormError("Failed to save member. Please try again.");
    }
  };

  const initiateDelete = (member: Member, e: React.MouseEvent) => {
    e.stopPropagation();
    setDeleteModal({ isOpen: true, member, loading: false });
  };

  const proceedWithDelete = async () => {
    if (!deleteModal.member) return;
    setDeleteModal(prev => ({ ...prev, loading: true, error: undefined }));
    const member = deleteModal.member;

    try {
      const memberDeposits = allDeposits.filter(d => d.memberId === member.id);
      let totalDeposit = memberDeposits.reduce((sum, d) => sum + d.amount, 0);

      let totalMeals = 0;
      let totalCost = 0;
      allMeals.forEach(mDoc => {
        const entry = mDoc.entries?.[member.id];
        if (entry) {
          let docMeals = 0;
          if (entry.lunch) docMeals++;
          if (entry.dinner) docMeals++;
          docMeals += Number(entry.guestLunch) || 0;
          docMeals += Number(entry.guestDinner) || 0;
          totalMeals += docMeals;
          const docRate = getMealRateForMonth(settings, mDoc.date.slice(0, 7));
          totalCost += calculateMealCost(docMeals, docRate);
        }
      });
      const netBalance = Number.isNaN(totalDeposit - totalCost) ? 0 : totalDeposit - totalCost;

      if (Number.isNaN(netBalance) || netBalance < 0) {
        setDeleteModal(prev => ({ 
            ...prev, 
            loading: false, 
            error: `Cannot delete this member.\n\n${member.fullName} has an outstanding balance of ${Math.abs(netBalance)} TK (Due).\n\nPlease settle all dues before deleting.` 
        }));
        return;
      }

      await db.collection('members').doc(member.id).delete();
      setDeleteModal({ isOpen: false, member: null, loading: false });

    } catch (err) {
      console.error(err);
      setDeleteModal(prev => ({ ...prev, loading: false, error: "Error checking balance. Please try again." }));
    }
  };

  const openModal = (member?: Member, e?: React.MouseEvent) => {
    if(e) e.stopPropagation();
    if (!user) return;
    setFormError('');
    if (member) { setSelectedMemberId(member.id); setFormData(member); }
    else { setSelectedMemberId(null); setFormData({ fullName: '', phone: '', address: '', status: 'active', photoBase64: '' }); }
    setIsModalOpen(true);
  };

  const closeModal = () => { setIsModalOpen(false); setSelectedMemberId(null); setFormError(''); };

  const filteredMembers = useMemo(() => {
    const q = deferredSearchQuery.toLowerCase().trim();
    return members.filter(m => {
      const matchesSearch = !q || m.fullName.toLowerCase().includes(q) || (m.phone && m.phone.includes(q));
      const matchesStatus = filterStatus === 'all' || m.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [members, deferredSearchQuery, filterStatus]);

  return (
    <>
      <div className="w-full animate-in fade-in duration-300">
        {viewMember && <MemberHistory member={viewMember} onClose={() => setViewMember(null)} />}

        {/* Crisp Apple/Linear Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 mb-5 border-b border-slate-200 dark:border-[#232a38] md:sticky md:top-0 md:z-30 md:-mx-8 md:px-8 md:-mt-7 md:pt-7 md:bg-[#f7f8fa]/90 md:dark:bg-[#0d1017]/90 md:backdrop-blur-md">
            <div>
                 <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Mess Roster</h2>
                 <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-num font-semibold text-indigo-600 dark:text-indigo-400">{members.filter(m => m.status === 'active').length}</span> active · <span className="font-num">{members.length}</span> total members
                 </p>
            </div>
            
            {user && (
                <Button onClick={() => openModal()} className="w-full sm:w-auto px-4 py-2">
                    <UserPlus className="h-4 w-4 stroke-[2.2px]" />
                    Add Member
                </Button>
            )}
        </div>

        {/* Clean Search & Segmented Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5 mb-5 shrink-0">
            <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by name or phone..."
                  className="w-full pl-10 pr-9 py-2.5 bg-white dark:bg-[#151922] rounded-xl border border-slate-200 dark:border-[#232a38] text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-2 rounded-lg"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
            </div>
            <div className="flex bg-slate-100 dark:bg-[#151922] p-1 rounded-xl shrink-0 border border-slate-200/80 dark:border-[#232a38]">
                {(['all', 'active', 'inactive'] as const).map(status => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setFilterStatus(status)}
                    className={`flex-1 sm:flex-none px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                      filterStatus === status 
                        ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs' 
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {status}
                  </button>
                ))}
            </div>
        </div>

        {/* Content Area */}
        <div className="pb-6">
        {loading ? (
          <CardListSkeleton count={6} />
        ) : filteredMembers.length === 0 ? (
          <div className="surface-card rounded-2xl p-12 text-center space-y-2.5">
              <div className="mx-auto h-12 w-12 rounded-xl bg-slate-100 dark:bg-[#1c222e] flex items-center justify-center text-slate-400">
                <UsersRound className="h-6 w-6" />
              </div>
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                {members.length === 0 ? 'No members yet' : 'No matching members'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {members.length === 0 ? 'Click "Add Member" to add your first mess member.' : 'Try another search term or status filter.'}
              </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredMembers.map(member => (
              <div 
                key={member.id}
                onClick={() => setViewMember(member)}
                className="group surface-card rounded-2xl p-4 hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-all cursor-pointer flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                    {/* Crisp Avatar */}
                    <div className="relative shrink-0">
                        <div className={`h-12 w-12 rounded-xl flex items-center justify-center font-display font-bold text-lg border overflow-hidden ${
                          member.status === 'active'
                            ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-100 dark:border-indigo-900/60'
                            : 'bg-slate-100 dark:bg-[#1c222e] text-slate-400 border-slate-200 dark:border-[#232a38]'
                        }`}>
                            {member.photoBase64 ? (
                                <img src={member.photoBase64} alt={member.fullName} loading="lazy" className="h-full w-full object-cover" />
                            ) : (
                                member.fullName.charAt(0)
                            )}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white dark:border-[#151922] ${member.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                    </div>

                    {/* Member Info */}
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors truncate">
                                {member.fullName}
                            </h3>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize shrink-0 ${
                              member.status === 'active'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}>
                              {member.status}
                            </span>
                        </div>
                        <p className="font-num text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {member.phone}
                        </p>
                        {member.address && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                                <MapPin className="h-3 w-3 shrink-0" /> <span>{member.address}</span>
                            </p>
                        )}
                    </div>
                </div>

                {/* Clean Action Footer */}
                <div className="pt-3 border-t border-slate-100 dark:border-[#232a38] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                        {member.phone && (
                          <>
                            <a 
                              href={`tel:${member.phone}`} 
                              onClick={e => e.stopPropagation()} 
                              aria-label={`Call ${member.fullName}`}
                              className="h-8 px-2.5 rounded-lg bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] text-slate-600 dark:text-slate-300 hover:border-indigo-300 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                            >
                              <Phone className="h-3 w-3" /> Call
                            </a>
                            <a 
                              href={`https://wa.me/${formatWhatsAppPhone(member.phone)}`} 
                              target="_blank" 
                              rel="noreferrer"
                              onClick={e => e.stopPropagation()} 
                              aria-label={`WhatsApp ${member.fullName}`}
                              className="h-8 px-2.5 rounded-lg bg-[#f7f8fa] dark:bg-[#1c222e] border border-slate-200/70 dark:border-[#232a38] text-slate-600 dark:text-slate-300 hover:border-emerald-300 hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1 text-[11px] font-semibold transition-colors"
                            >
                              <MessageCircle className="h-3 w-3" /> Chat
                            </a>
                          </>
                        )}
                    </div>

                    {user && (
                        <div className="flex items-center gap-1">
                            <button 
                                type="button"
                                aria-label={`Edit ${member.fullName}`}
                                onClick={(e) => { e.stopPropagation(); openModal(member, e); }}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors"
                                title="Edit Profile"
                            >
                                <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button 
                                type="button"
                                aria-label={`Delete ${member.fullName}`}
                                onClick={(e) => { e.stopPropagation(); initiateDelete(member, e); }}
                                className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                                title="Delete Member"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    )}
                </div>
              </div>
            ))}
          </div>
        )}
        </div>

      {/* Add/Edit Modal — Flat Apple Minimal */}
      {isModalOpen && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={closeModal} />
          <div className="surface-card rounded-2xl w-full max-w-md relative z-10 overflow-hidden animate-in zoom-in-95 duration-200">
             <div className="px-6 py-4 border-b border-slate-100 dark:border-[#232a38] flex justify-between items-center">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">{selectedMemberId ? 'Edit Member' : 'Add New Member'}</h3>
                <button
                  type="button"
                  aria-label="Close modal"
                  onClick={closeModal}
                  className="h-8 w-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center transition-colors"
                >
                   <X className="h-4 w-4" />
                </button>
             </div>
            
             <div className="p-6 overflow-y-auto max-h-[75vh] no-scrollbar">
                {formError && (
                    <div role="alert" className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3.5 mb-5 flex gap-2.5 items-start">
                        <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <div className="text-xs text-rose-700 dark:text-rose-400 font-medium">{formError}</div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex flex-col items-center justify-center mb-4">
                        <div className="relative group cursor-pointer">
                            <div className="h-20 w-20 rounded-2xl border border-slate-200 dark:border-[#232a38] bg-[#f7f8fa] dark:bg-[#1c222e] flex items-center justify-center overflow-hidden">
                                {formData.photoBase64 ? (
                                    <img src={formData.photoBase64} alt="Avatar" className="h-full w-full object-cover" />
                                ) : (
                                    <Camera className="h-6 w-6 text-slate-400" />
                                )}
                            </div>
                            <div className="absolute inset-0 rounded-2xl bg-slate-900/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <Camera className="h-5 w-5 text-white" />
                            </div>
                            <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 opacity-0 cursor-pointer" title="Upload Photo" />
                        </div>
                        <span className="text-[11px] font-medium text-slate-400 mt-2">Tap to upload photo</span>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="fullName" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Full Name</label>
                        <input
                            type="text"
                            id="fullName"
                            required
                            value={formData.fullName}
                            onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                            className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white bg-white dark:bg-[#0d1017] rounded-xl border border-slate-200 dark:border-[#232a38] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="e.g. Muhammad Al-amin"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Phone Number</label>
                        <input
                            type="tel"
                            id="phone"
                            required
                            value={formData.phone}
                            onChange={(e) => setFormData({...formData, phone: e.target.value})}
                            className="font-num w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white bg-white dark:bg-[#0d1017] rounded-xl border border-slate-200 dark:border-[#232a38] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="017xxxxxxxx"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="address" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Address (Optional)</label>
                        <input
                            type="text"
                            id="address"
                            value={formData.address}
                            onChange={(e) => setFormData({...formData, address: e.target.value})}
                            className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white bg-white dark:bg-[#0d1017] rounded-xl border border-slate-200 dark:border-[#232a38] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                            placeholder="Room / Home Address"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="memberStatus" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Status</label>
                        <select 
                            id="memberStatus"
                            value={formData.status} 
                            onChange={(e) => setFormData({...formData, status: e.target.value as any})}
                            className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 dark:text-white bg-white dark:bg-[#0d1017] rounded-xl border border-slate-200 dark:border-[#232a38] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        >
                            <option value="active">Active Member</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </div>

                    <div className="pt-2 flex gap-2.5">
                        <Button type="button" variant="secondary" onClick={closeModal} className="flex-1">
                            Cancel
                        </Button>
                        <Button type="submit" className="flex-1">
                            <CheckCircle2 className="h-4 w-4" /> Save Member
                        </Button>
                    </div>
                </form>
             </div>
          </div>
        </div>
      )}

      {/* Flat Delete Confirmation Modal */}
      {deleteModal.isOpen && deleteModal.member && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={() => setDeleteModal({ isOpen: false, member: null, loading: false })} />
            <div className="surface-card rounded-2xl w-full max-w-sm relative z-10 p-6 animate-in zoom-in-95 duration-200">
                <div className="flex flex-col items-center text-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                        <AlertTriangle className="h-6 w-6" />
                    </div>
                    <div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                          {deleteModal.error ? 'Cannot Delete Member' : 'Delete Member?'}
                        </h3>
                        {deleteModal.error ? (
                            <div className="mt-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 p-3.5 rounded-xl text-left border border-rose-200 dark:border-rose-900/50 whitespace-pre-line">
                                {deleteModal.error}
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                                Permanently delete <strong className="text-slate-900 dark:text-white">{deleteModal.member?.fullName}</strong>? This cannot be undone.
                            </p>
                        )}
                    </div>
                    
                    <div className="flex gap-2.5 w-full mt-4">
                        {deleteModal.error ? (
                            <Button variant="secondary" onClick={() => setDeleteModal({ isOpen: false, member: null, loading: false })} className="flex-1">
                                Close
                            </Button>
                        ) : (
                            <>
                                <Button variant="secondary" onClick={() => setDeleteModal({ isOpen: false, member: null, loading: false })} className="flex-1" disabled={deleteModal.loading}>
                                    Cancel
                                </Button>
                                <Button variant="primary" onClick={proceedWithDelete} isLoading={deleteModal.loading} className="flex-1 bg-rose-600 hover:bg-rose-700">
                                    Delete
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
      )}
      </div>
    </>
  );
};
