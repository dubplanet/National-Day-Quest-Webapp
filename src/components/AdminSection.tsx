import React, { useState, useEffect } from 'react';
import { db } from '../lib/firebase';
import { collection, getDocs, doc, updateDoc, increment, setDoc, getDoc } from 'firebase/firestore';
import { UserProfile } from '../types';
import { Shield, Users, Megaphone, ArrowUpRight, Search, Activity, Heart, Star, Sparkles } from 'lucide-react';
import { calculateLevel } from '../services/xpService';

import { useAuth } from '../context/AuthContext';

export const AdminSection: React.FC = () => {
  const { user, profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [bonusAmounts, setBonusAmounts] = useState<{ [key: string]: number }>({});
  const [creditAmounts, setCreditAmounts] = useState<{ [key: string]: number }>({});
  const [newAd, setNewAd] = useState({ id: 'primary-banner', title: '', imageUrl: '', link: '' });
  const [searchTerm, setSearchTerm] = useState('');

  const isAdmin = profile?.role === 'admin' || user?.email?.toLowerCase() === 'hparsonsmoney@gmail.com';
  const [showDashboard, setShowDashboard] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    // ... rest of effect

    const fetchData = async () => {
      try {
        console.log("Admin: Attempting to fetch users...");
        const usersSnap = await getDocs(collection(db, 'users'));
        setUsers(usersSnap.docs.map(d => ({ ...d.data(), uid: d.id } as UserProfile)));
        console.log(`Admin: Fetched ${usersSnap.docs.length} users.`);

        console.log("Admin: Attempting to fetch ads...");
        const adsSnap = await getDocs(collection(db, 'ads'));
        const existingAd = adsSnap.docs.find(d => d.id === 'primary-banner');
        if (existingAd) {
          setNewAd({ id: 'primary-banner', ...existingAd.data() } as any);
        }
        console.log("Admin: Fetched ads.");
      } catch (err) {
        console.error("Admin fetch error details:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [isAdmin]);

  const handleAwardBonus = async (uid: string) => {
    const amount = bonusAmounts[uid] || 0;
    if (amount <= 0) return;

    try {
      const uRef = doc(db, 'users', uid);
      const uSnap = await getDoc(uRef);
      if (!uSnap.exists()) return;
      
      const newXP = (uSnap.data().xp || 0) + amount;
      const newLevel = calculateLevel(newXP);

      await updateDoc(uRef, {
        bonusPoints: increment(amount),
        xp: increment(amount),
        level: newLevel
      });
      alert(`Successfully awarded ${amount} XP bonus!`);
      setUsers(users.map(u => u.uid === uid ? { ...u, bonusPoints: (u.bonusPoints || 0) + amount, xp: u.xp + amount, level: newLevel } : u));
    } catch (err) {
      console.error("Error awarding bonus:", err);
    }
  };

  const handleAwardCredits = async (uid: string) => {
    const amount = creditAmounts[uid] || 0;
    if (amount <= 0) return;

    try {
      const uRef = doc(db, 'users', uid);
      await updateDoc(uRef, {
        credits: increment(amount)
      });
      alert(`Successfully awarded ${amount} Credits!`);
      setUsers(users.map(u => u.uid === uid ? { ...u, credits: (u.credits || 0) + amount } : u));
    } catch (err) {
       console.error("Error awarding credits:", err);
    }
  };

  const handleUpdateAd = async () => {
    try {
      await setDoc(doc(db, 'ads', newAd.id), {
        ...newAd,
        updatedAt: new Date().toISOString()
      });
      alert('Ad banner updated successfully!');
    } catch (err) {
      console.error("Error updating ad:", err);
    }
  };

  if (!isAdmin) return null;

  const filteredUsers = users.filter(u => 
    u.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) || 
    u.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="mb-12">
      <button 
        onClick={() => setShowDashboard(!showDashboard)}
        className="w-full h-12 bg-emerald-600/10 border-2 border-emerald-500/20 rounded-2xl flex items-center justify-center gap-3 text-emerald-600 font-black text-[10px] uppercase tracking-[0.2em] hover:bg-emerald-600/20 transition-all group"
      >
        <Shield className="w-4 h-4 group-hover:rotate-12 transition-transform" />
        {showDashboard ? 'Close Secure Terminal' : 'Access Admin Infrastructure'}
      </button>

      {showDashboard && (
        <div className="mt-8 space-y-8 animate-in fade-in slide-in-from-top-4 duration-500">
          {/* Admin Branding Strip - More compact */}
          <div className="relative overflow-hidden bg-emerald-600 rounded-[2rem] p-6 text-white shadow-xl shadow-emerald-600/10">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 blur-[80px] rounded-full translate-x-1/2 -translate-y-1/2" />
            <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="flex items-center -space-x-3">
                  <div className="bg-white p-2.5 rounded-2xl shadow-lg italic font-black text-emerald-600 text-lg rotate-3 relative z-10 border-2 border-emerald-500">
                    DQ
                  </div>
                  <img 
                    src={profile?.photoURL || 'https://ui-avatars.com/api/?name=Admin&background=059669&color=fff'} 
                    className="w-12 h-12 rounded-2xl border-2 border-emerald-500 shadow-xl object-cover"
                    alt="Admin"
                  />
                </div>
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tight leading-none mb-1">Master Ops</h2>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 bg-white/20 rounded-full text-[8px] font-black uppercase tracking-widest">Platform Architect</span>
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-emerald-900/30 rounded-full">
                      <div className="w-1 h-1 bg-emerald-400 rounded-full animate-pulse" />
                      <span className="text-[8px] font-black uppercase tracking-widest">Active</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="flex gap-2">
                 <div className="bg-emerald-900/40 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/5 text-center min-w-[100px]">
                    <div className="text-[8px] font-black text-emerald-200 uppercase tracking-widest mb-0.5">Citizens</div>
                    <div className="text-xl font-black">{users.length}</div>
                 </div>
                 <div className="bg-emerald-900/40 backdrop-blur-md px-4 py-2 rounded-2xl border border-white/5 text-center min-w-[100px]">
                    <div className="text-[8px] font-black text-emerald-200 uppercase tracking-widest mb-0.5">Campaigns</div>
                    <div className="text-xl font-black">01</div>
                 </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* User Management Section */}
            <div className="xl:col-span-8 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 px-1">
                <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-600" />
                  Community
                </h3>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                  <input 
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                    placeholder="Filter..."
                    className="pl-9 pr-4 py-2.5 bg-white border-2 border-slate-100 rounded-xl text-[10px] font-bold w-full md:w-64 focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="bento-card bg-white border-2 border-emerald-100 overflow-hidden rounded-[1.5rem]">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/50 border-b border-emerald-50">
                        <th className="px-6 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest">Citizen</th>
                        <th className="px-4 py-4 text-[9px] font-black text-slate-400 uppercase tracking-widest text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {filteredUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-emerald-50/30 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <img src={u.photoURL} className="w-10 h-10 rounded-xl object-cover border-2 border-white shadow-md" alt="" />
                              <div>
                                <div className="text-[11px] font-black text-slate-900 leading-none mb-1">{u.displayName}</div>
                                <div className="text-[9px] font-bold text-slate-400">XP: {u.xp} • LVL {u.level}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center justify-end gap-3 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <input 
                                  type="number" 
                                  placeholder="XP"
                                  className="w-16 h-10 bg-slate-50 border-2 border-slate-100 rounded-lg text-[10px] font-black px-2 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                                  onChange={(e) => setBonusAmounts({...bonusAmounts, [u.uid]: Number(e.target.value) || 0})}
                                />
                                <button 
                                  onClick={() => handleAwardBonus(u.uid)}
                                  className="h-10 px-3 bg-slate-900 text-white rounded-lg font-black text-[9px] uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-lg"
                                >
                                  XP+
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <input 
                                  type="number" 
                                  placeholder="CR"
                                  className="w-16 h-10 bg-slate-50 border-2 border-slate-100 rounded-lg text-[10px] font-black px-2 focus:bg-white focus:ring-2 focus:ring-emerald-500 outline-none transition-all"
                                  onChange={(e) => setCreditAmounts({...creditAmounts, [u.uid]: Number(e.target.value) || 0})}
                                />
                                <button 
                                  onClick={() => handleAwardCredits(u.uid)}
                                  className="h-10 px-3 bg-amber-500 text-white rounded-lg font-black text-[9px] uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-lg"
                                >
                                  CR+
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Ad Management Section */}
            <div className="xl:col-span-4 space-y-4">
              <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-emerald-600" />
                Ads
              </h3>
              
              <div className="bento-card bg-slate-900 border-2 border-emerald-900/20 p-6 text-white rounded-[1.5rem]">
                 <div className="space-y-4">
                    <div>
                      <label className="text-[8px] font-black text-emerald-400 uppercase tracking-widest mb-2 block">Campaign</label>
                      <input 
                        value={newAd.title}
                        onChange={e => setNewAd({...newAd, title: e.target.value})}
                        className="w-full bg-white/5 border-2 border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-white placeholder:text-slate-600"
                        placeholder="Title..."
                      />
                    </div>
                    <div>
                      <input 
                        value={newAd.imageUrl}
                        onChange={e => setNewAd({...newAd, imageUrl: e.target.value})}
                        className="w-full bg-white/5 border-2 border-white/10 rounded-xl px-4 py-3 text-[10px] font-bold focus:ring-2 focus:ring-emerald-500 outline-none text-white placeholder:text-slate-600"
                        placeholder="Image URL..."
                      />
                    </div>

                    <div className="pt-2">
                      <div className="relative aspect-[16/7] bg-black/40 rounded-xl border-2 border-white/5 overflow-hidden group">
                         {newAd.imageUrl ? (
                           <img src={newAd.imageUrl} className="w-full h-full object-cover opacity-80" alt="" />
                         ) : (
                           <div className="absolute inset-0 flex items-center justify-center text-[8px] font-black text-slate-700 uppercase">Preview</div>
                         )}
                         <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/80 to-transparent flex items-end p-3">
                            <span className="text-[9px] font-black text-white uppercase">{newAd.title || 'Draft'}</span>
                         </div>
                      </div>
                    </div>

                    <button 
                      onClick={handleUpdateAd}
                      className="w-full py-4 bg-emerald-600 text-white rounded-xl font-black text-[10px] uppercase tracking-[0.2em] shadow-xl shadow-emerald-900/40 hover:-translate-y-0.5 active:scale-95 transition-all flex items-center justify-center gap-2"
                    >
                      Update Banner
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                 </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
