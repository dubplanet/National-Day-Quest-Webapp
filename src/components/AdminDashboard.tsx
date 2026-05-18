import React, { useState, useEffect } from 'react';
import { collection, query, limit, onSnapshot, doc, updateDoc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Post, UserProfile, Holiday } from '../types';
import { Shield, Trash2, CheckCircle, Flag, Users, Image as ImageIcon, Plus, Calendar as CalendarIcon, Save, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { format } from 'date-fns';

export const AdminDashboard: React.FC = () => {
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [manualHolidays, setManualHolidays] = useState<Holiday[]>([]);
  const { isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<'content' | 'users' | 'holidays' | 'moderation'>('moderation');

  // Holiday Override State
  const [showOverride, setShowOverride] = useState(false);
  const [newHoliday, setNewHoliday] = useState<Partial<Holiday>>({
    name: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    description: '',
    categories: ['General'],
    isFoodDeal: false,
    isRetailDeal: false
  });

  useEffect(() => {
    if (!isAdmin) return;

    const qPosts = query(collection(db, 'posts'), limit(100));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setAllPosts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Post)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'posts'));

    const qUsers = query(collection(db, 'users'), limit(100));
    const unsubUsers = onSnapshot(qUsers, (snap) => {
      setUsers(snap.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'users'));

    const qHolidays = query(collection(db, 'holidays'), limit(100));
    const unsubHolidays = onSnapshot(qHolidays, (snap) => {
      setManualHolidays(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Holiday)));
    }, (err) => handleFirestoreError(err, OperationType.LIST, 'holidays'));

    return () => {
      unsubPosts();
      unsubUsers();
      unsubHolidays();
    };
  }, [isAdmin]);

  const handleDeletePost = async (postId: string) => {
    if (!confirm('Are you sure you want to delete this post?')) return;
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!confirm('Are you sure you want to delete this user\'s profile? This action cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'users', userId));
    } catch (err) {
      console.error("Error deleting user profile:", err);
    }
  };

  const handleUpdateRole = async (userId: string, newRole: 'user' | 'admin') => {
    try {
      await updateDoc(doc(db, 'users', userId), { role: newRole });
    } catch (err) {
      console.error(err);
    }
  };

  const handleStatusUpdate = async (postId: string, status: 'published' | 'flagged') => {
    try {
      await updateDoc(doc(db, 'posts', postId), { status });
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteOverride = async (holidayId: string) => {
    if (!confirm('Are you sure you want to delete this manual holiday override?')) return;
    try {
      await deleteDoc(doc(db, 'holidays', holidayId));
    } catch (err) {
      console.error("Error deleting holiday override:", err);
    }
  };

  const handleSaveHoliday = async () => {
    if (!newHoliday.name || !newHoliday.date) return;
    try {
      const id = `${newHoliday.date}-${newHoliday.name?.toLowerCase().replace(/\s+/g, '-')}`;
      await setDoc(doc(db, 'holidays', id), {
        ...newHoliday,
        id,
        createdAt: serverTimestamp()
      });
      setShowOverride(false);
      setNewHoliday({
        name: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        description: '',
        categories: ['General'],
        isFoodDeal: false,
        isRetailDeal: false
      });
    } catch (err) {
      console.error(err);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-4">
        <div className="bg-rose-50 p-6 rounded-full mb-6">
          <Shield className="w-12 h-12 text-rose-500" />
        </div>
        <h1 className="text-3xl font-black mb-2">Access Restricted</h1>
        <p className="text-slate-500 max-w-md">The National Day Quest internal control system is only available to verified administrators.</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 space-y-12">
      {/* Admin Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="bg-indigo-600 p-4 rounded-3xl shadow-xl shadow-indigo-100 italic font-black text-white text-2xl">
            DQ
          </div>
          <div>
            <h1 className="text-5xl font-black text-slate-900 tracking-tight">System Control</h1>
            <p className="text-slate-900 mt-1 text-lg font-medium">Central hub for platform integrity and data overrides.</p>
          </div>
        </div>
        <div className="flex bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm overflow-x-auto">
           {(['moderation', 'content', 'users', 'holidays'] as const).map(tab => (
             <button
               key={tab}
               onClick={() => setActiveTab(tab)}
               className={`px-6 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all flex items-center gap-2 whitespace-nowrap ${
                 activeTab === tab ? 'bg-slate-900 text-white' : 'text-slate-400 hover:text-slate-900'
               }`}
             >
               {tab}
               {tab === 'moderation' && allPosts.filter(p => p.status === 'flagged').length > 0 && (
                 <span className="bg-rose-500 text-white text-[8px] px-1.5 py-0.5 rounded-full">{allPosts.filter(p => p.status === 'flagged').length}</span>
               )}
             </button>
           ))}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-indigo-600 uppercase tracking-widest mb-2">Celebrators</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{users.length}</span>
            <Users className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-rose-600 uppercase tracking-widest mb-2">Shared Moments</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{allPosts.length}</span>
            <ImageIcon className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bento-card p-8 bg-white">
          <p className="text-xs font-black text-emerald-600 uppercase tracking-widest mb-2">Flagged Content</p>
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black text-slate-900">{allPosts.filter(p => p.status === 'flagged').length}</span>
            <Flag className="w-6 h-6 text-slate-200 mb-2" />
          </div>
        </div>
        <div className="bg-indigo-900 rounded-4xl p-8 text-white flex flex-col justify-center shadow-xl shadow-indigo-100">
          <p className="text-xs font-black opacity-90 uppercase tracking-widest mb-1">Status</p>
          <p className="text-2xl font-black">All Systems <br/>Optimal</p>
        </div>
      </div>

      {/* Main Action Area */}
      <div className="bento-card overflow-hidden">
        {activeTab === 'moderation' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-rose-50/20">
              <div>
                <h2 className="text-2xl font-black text-slate-900">Moderation Queue</h2>
                <p className="text-xs font-bold text-rose-500 uppercase tracking-widest mt-1">Action Required</p>
              </div>
              <div className="text-[10px] font-black text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-100 uppercase tracking-widest">
                {allPosts.filter(p => p.status === 'flagged').length} Items Flagged
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Author</th>
                    <th className="px-10 py-6">Evidence</th>
                    <th className="px-10 py-6 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {allPosts.filter(p => p.status === 'flagged').map((post) => (
                    <tr key={post.id} className="hover:bg-rose-50/30 transition-colors">
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-3">
                          <img src={post.userPhotoURL} className="w-10 h-10 rounded-full border border-slate-100" />
                          <div className="flex flex-col">
                            <span className="text-sm font-black text-slate-900">{post.userDisplayName}</span>
                            <span className="text-[10px] font-bold text-slate-400">ID: {post.userId.slice(0, 8)}</span>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-4 group/item cursor-zoom-in">
                          <div className="relative">
                            <img src={post.imageUrl} className="w-20 h-20 rounded-2xl object-cover shadow-sm group-hover/item:scale-110 transition-transform" />
                            <div className="absolute inset-0 bg-rose-500/10 rounded-2xl" />
                          </div>
                          <div className="max-w-[300px]">
                            <p className="text-xs text-slate-600 font-bold leading-relaxed italic">"{post.caption}"</p>
                            <p className="text-[10px] text-slate-400 mt-1 uppercase font-black tracking-tighter">Event: {post.holidayName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end gap-3">
                           <button 
                            onClick={() => handleStatusUpdate(post.id, 'published')} 
                            className="flex items-center gap-2 bg-emerald-500 text-white px-5 py-2.5 rounded-xl text-xs font-black hover:bg-emerald-600 transition-all shadow-lg shadow-emerald-500/20"
                           >
                             <CheckCircle className="w-4 h-4" />
                             Approve
                           </button>
                           <button 
                            onClick={() => handleDeletePost(post.id)} 
                            className="flex items-center gap-2 bg-rose-50 border-2 border-rose-100 text-rose-600 px-5 py-2.5 rounded-xl text-xs font-black hover:bg-rose-600 hover:text-white transition-all"
                           >
                             <Trash2 className="w-4 h-4" />
                             Delete
                           </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {allPosts.filter(p => p.status === 'flagged').length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-10 py-20 text-center">
                        <div className="bg-emerald-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                          <CheckCircle className="w-8 h-8 text-emerald-500" />
                        </div>
                        <h3 className="text-lg font-black text-slate-900">Queue Clear</h3>
                        <p className="text-sm font-medium text-slate-400 mt-1">All content currently meets community guidelines.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'content' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-slate-50/20">
              <h2 className="text-2xl font-black text-slate-900">Feed Moderation</h2>
              <div className="text-[10px] font-black text-slate-400 bg-white px-3 py-1 rounded-full border border-slate-100 uppercase tracking-widest">
                Latest 100 Moments
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Author</th>
                    <th className="px-10 py-6">Content</th>
                    <th className="px-10 py-6">Status</th>
                    <th className="px-10 py-6 text-right">Sanitize</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {allPosts.map((post) => (
                    <tr key={post.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-3">
                          <img src={post.userPhotoURL} className="w-10 h-10 rounded-full border border-slate-100" />
                          <span className="text-sm font-black text-slate-900">{post.userDisplayName}</span>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <div className="flex items-center gap-4 group/item cursor-zoom-in">
                          <img src={post.imageUrl} className="w-16 h-16 rounded-2xl object-cover shadow-sm group-hover/item:scale-110 transition-transform" />
                          <p className="text-xs text-slate-500 italic max-w-[200px] line-clamp-2">"{post.caption}"</p>
                        </div>
                      </td>
                      <td className="px-10 py-6">
                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                          post.status === 'published' ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'
                        }`}>
                          {post.status}
                        </span>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end gap-2">
                           <button onClick={() => handleStatusUpdate(post.id, post.status === 'published' ? 'flagged' : 'published')} className="p-3 hover:bg-slate-100 rounded-2xl transition-colors">
                             {post.status === 'published' ? <Flag className="w-5 h-5 text-rose-400" /> : <CheckCircle className="w-5 h-5 text-emerald-500" />}
                           </button>
                           <button onClick={() => handleDeletePost(post.id)} className="p-3 hover:bg-rose-50 text-rose-500 rounded-2xl transition-colors">
                             <Trash2 className="w-5 h-5" />
                           </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="p-8 border-b border-slate-50 bg-slate-50/20">
              <h2 className="text-2xl font-black text-slate-900">User Management</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-black text-slate-900 uppercase tracking-widest">
                    <th className="px-10 py-6">Celebrator</th>
                    <th className="px-10 py-6">Email</th>
                    <th className="px-10 py-6">Access Level</th>
                    <th className="px-10 py-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {users.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-10 py-6 font-bold text-slate-900">{u.displayName}</td>
                      <td className="px-10 py-6 text-sm text-slate-500">{u.email}</td>
                      <td className="px-10 py-6">
                        <span className={`px-4 py-1.5 rounded-full text-[10px] font-black border ${
                          u.role === 'admin' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}>
                          {u.role.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-10 py-6 text-right">
                        <div className="flex justify-end items-center gap-3">
                          <button 
                            onClick={() => handleUpdateRole(u.uid, u.role === 'admin' ? 'user' : 'admin')}
                            className="px-4 py-2 border-2 border-slate-200 rounded-xl text-xs font-black hover:bg-slate-900 hover:text-white transition-all whitespace-nowrap"
                          >
                            Toggle Admin
                          </button>
                          <button 
                            onClick={() => handleDeleteUser(u.uid)}
                            className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm flex items-center justify-center shrink-0"
                            title="Delete User Profile"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'holidays' && (
          <div className="p-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
             <div className="flex justify-between items-center mb-10">
               <h2 className="text-3xl font-black text-slate-900">Holiday Overrides</h2>
               <button 
                onClick={() => setShowOverride(!showOverride)}
                className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl font-black shadow-lg shadow-indigo-100"
               >
                 <Plus className="w-5 h-5" />
                 Manually Add Day
               </button>
             </div>

             {showOverride && (
               <div className="mb-12 bg-slate-50 rounded-4xl p-8 border border-slate-200 space-y-6">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Day Name</label>
                       <input 
                        value={newHoliday.name}
                        onChange={e => setNewHoliday({...newHoliday, name: e.target.value})}
                        placeholder="National Cheeseburger Day"
                        className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                       />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Date (YYYY-MM-DD)</label>
                       <input 
                        type="date"
                        value={newHoliday.date}
                        onChange={e => setNewHoliday({...newHoliday, date: e.target.value})}
                        className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                       />
                    </div>
                 </div>
                 <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Description</label>
                    <textarea 
                      value={newHoliday.description}
                      onChange={e => setNewHoliday({...newHoliday, description: e.target.value})}
                      rows={3}
                      placeholder="Explain why this day matters..."
                      className="w-full px-5 py-3 rounded-2xl border-none ring-2 ring-slate-200 focus:ring-indigo-600 transition-all font-bold"
                    />
                 </div>
                 <div className="flex flex-wrap gap-6 pt-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={newHoliday.isFoodDeal} onChange={e => setNewHoliday({...newHoliday, isFoodDeal: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-600 focus:ring-indigo-600" />
                      <span className="text-sm font-bold">Food deal active</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={newHoliday.isRetailDeal} onChange={e => setNewHoliday({...newHoliday, isRetailDeal: e.target.checked})} className="w-5 h-5 rounded-lg border-2 border-slate-200 text-indigo-600 focus:ring-indigo-600" />
                      <span className="text-sm font-bold">Retail sale active</span>
                    </label>
                 </div>
                 <div className="flex gap-4 pt-6">
                    <button onClick={handleSaveHoliday} className="bg-slate-900 text-white px-8 py-3 rounded-2xl font-black flex items-center gap-2 hover:shadow-lg transition-all">
                      <Save className="w-5 h-5" />
                      Save Override
                    </button>
                    <button onClick={() => setShowOverride(false)} className="bg-white border-2 border-slate-200 text-slate-600 px-8 py-3 rounded-2xl font-black">
                      Cancel
                    </button>
                 </div>
               </div>
             )}
             {manualHolidays.length > 0 ? (
                <div className="mt-8 overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm text-left">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/50 text-[10px] font-black text-slate-400 uppercase tracking-widest">
                          <th className="px-8 py-5">Day Name</th>
                          <th className="px-8 py-5">Date Override</th>
                          <th className="px-8 py-5">Features</th>
                          <th className="px-8 py-5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {manualHolidays.map((h) => (
                          <tr key={h.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="px-8 py-5">
                              <div className="font-black text-slate-900 text-sm">{h.name}</div>
                              {h.description && (
                                <div className="text-xs text-slate-400 font-medium max-w-md line-clamp-1 mt-0.5">{h.description}</div>
                              )}
                            </td>
                            <td className="px-8 py-5 text-xs font-bold text-indigo-600">{h.date}</td>
                            <td className="px-8 py-5">
                              <div className="flex gap-2">
                                {h.isFoodDeal && (
                                  <span className="bg-amber-50 text-amber-700 px-2.5 py-1 border border-amber-100 rounded-full text-[9px] font-black uppercase tracking-wider">
                                    Food Deal
                                  </span>
                                )}
                                {h.isRetailDeal && (
                                  <span className="bg-emerald-50 text-emerald-700 px-2.5 py-1 border border-emerald-100 rounded-full text-[9px] font-black uppercase tracking-wider">
                                    Retail Deal
                                  </span>
                                )}
                                {!h.isFoodDeal && !h.isRetailDeal && (
                                  <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest bg-slate-50 px-2.5 py-1 rounded-full border border-slate-100">Standard</span>
                                )}
                              </div>
                            </td>
                            <td className="px-8 py-5 text-right">
                              <button
                                onClick={() => handleDeleteOverride(h.id)}
                                className="p-2.5 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl hover:bg-rose-600 hover:text-white transition-all shadow-sm"
                                title="Delete Override"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="bg-indigo-50/50 p-12 rounded-4xl border-2 border-dashed border-indigo-200 text-center">
                   <div className="bg-white w-16 h-16 rounded-3xl shadow-md flex items-center justify-center mx-auto mb-6">
                     <CalendarIcon className="text-indigo-600 w-8 h-8" />
                   </div>
                   <h3 className="text-xl font-black text-slate-900">Database Overrides Active</h3>
                   <p className="text-slate-500 mt-2 max-w-sm mx-auto tracking-tight leading-relaxed">
                     Manual holidays added here will take precedence over generated data and show up globally for all users.
                   </p>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
};

