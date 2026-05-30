import React, { useState, useEffect } from 'react';
import { collection, query, orderBy, limit, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Post, Holiday } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, MessageSquare, Camera, Plus, Image as ImageIcon, X, Sparkles, Share2 } from 'lucide-react';
import { format } from 'date-fns';
import { getHolidays } from '../services/holidayService';
import { addXP, XP_REWARDS } from '../services/xpService';
import { MagneticButton } from './MagneticButton';
import { ShareModal } from './ShareModal';

export const CommunityHub: React.FC = () => {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [todayHolidays, setTodayHolidays] = useState<Holiday[]>([]);
  const { user, profile } = useAuth();
  
  // Create Post State
  const [caption, setCaption] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [selectedHolidayId, setSelectedHolidayId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sharePost, setSharePost] = useState<Post | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(20));
    const unsubscribe = onSnapshot(q, (snap) => {
      setPosts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Post)));
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'posts');
    });

    const fetchTodayHolidays = async () => {
      const today = new Date();
      const month = today.getMonth();
      const year = today.getFullYear();
      const allHolidays = await getHolidays(month, year);
      const todayStr = format(today, 'yyyy-MM-dd');
      setTodayHolidays(allHolidays.filter(h => h.date === todayStr));
    };

    fetchTodayHolidays();
    return () => unsubscribe();
  }, []);

  const handleCreatePost = async () => {
    if (!user || !caption || !imageUrl) return;
    setIsSubmitting(true);
    
    const holiday = todayHolidays.find(h => h.id === selectedHolidayId);
    
    try {
      await addDoc(collection(db, 'posts'), {
        userId: user.uid,
        userDisplayName: profile?.displayName || user.displayName,
        userPhotoURL: user.photoURL,
        caption,
        imageUrl,
        holidayId: selectedHolidayId || 'today-general',
        holidayName: holiday?.name || 'Daily Celebration',
        likes: 0,
        createdAt: serverTimestamp(),
        status: 'published'
      });

      if (user?.uid) {
        await addXP(user.uid, XP_REWARDS.SHARE, 'shares');
      }

      setIsModalOpen(false);
      setCaption('');
      setImageUrl('');
      setSelectedHolidayId('');
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-12 px-4 space-y-12">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h1 className="text-5xl font-black text-slate-900 tracking-tight">Community</h1>
          <p className="text-slate-500 mt-2 text-lg">Share your celebration journey with the National Day Quest family.</p>
        </div>
        {user && (
          <MagneticButton
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-3 bg-indigo-600 text-white px-8 py-4 rounded-2xl font-bold hover:shadow-xl hover:-translate-y-0.5 transition-all w-full md:w-auto justify-center"
          >
            <Plus className="w-5 h-5" />
            Post a Moment
          </MagneticButton>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bento-card p-4 animate-pulse">
              <div className="aspect-square bg-slate-100 rounded-3xl mb-4" />
              <div className="h-4 bg-slate-100 rounded w-3/4 mb-2" />
              <div className="h-4 bg-slate-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {posts.map((post) => (
            <motion.div
              layout
              key={post.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bento-card overflow-hidden group"
            >
              <div className="p-5 flex items-center gap-3">
                <img src={post.userPhotoURL} className="w-10 h-10 rounded-full border-2 border-slate-100" />
                <div>
                  <h4 className="font-bold text-sm text-slate-900">{post.userDisplayName}</h4>
                  <p className="text-[10px] text-slate-800 font-extrabold uppercase tracking-widest flex items-center gap-1">
                    <Camera className="w-3 h-3" />
                    Celebrating {post.holidayName || 'a special day'}
                  </p>
                </div>
              </div>
              
              <div className="aspect-square overflow-hidden bg-slate-50 px-5 pb-5">
                <img 
                  src={post.imageUrl} 
                  className="w-full h-full object-cover rounded-3xl group-hover:scale-105 transition-transform duration-700" 
                  alt="Celebration"
                />
              </div>

              <div className="p-6 pt-0">
                <div className="flex items-center gap-4 mb-4">
                  <button className="flex items-center gap-2 text-rose-500 hover:scale-110 transition-transform">
                    <Heart className="w-5 h-5 fill-current" />
                    <span className="text-sm font-black text-slate-900">{post.likes}</span>
                  </button>
                  <button className="text-slate-300 hover:text-slate-600 transition-colors">
                    <MessageSquare className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => setSharePost(post)}
                    className="text-slate-300 hover:text-indigo-600 hover:scale-110 transition-all ml-auto cursor-pointer"
                    title="Share Celebration"
                  >
                    <Share2 className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-sm text-slate-800 font-medium leading-relaxed line-clamp-3">
                  <span className="font-black text-slate-900 mr-2">{post.userDisplayName}</span>
                  {post.caption}
                </p>
                <div className="flex justify-between items-center mt-6 pt-6 border-t border-slate-50">
                   <p className="text-[10px] text-slate-900 font-black uppercase tracking-widest">
                     {post.createdAt ? format(post.createdAt.toDate(), 'MMM d, yyyy') : 'Recently'}
                   </p>
                   <span className="text-[10px] bg-slate-200 text-slate-900 px-2 py-1 rounded-lg font-black">Today</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create Post Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[100]"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-white rounded-[40px] shadow-2xl z-[101] overflow-hidden p-8"
            >
              <div className="flex justify-between items-center mb-8">
                <h2 className="text-2xl font-black text-gray-900 tracking-tight">Share Your Celebration</h2>
                <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                  <X />
                </button>
              </div>

              <div className="space-y-6">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Which holiday are you celebrating?</label>
                  <div className="relative">
                    <Sparkles className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-500" />
                    <select
                      value={selectedHolidayId}
                      onChange={(e) => setSelectedHolidayId(e.target.value)}
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-bold appearance-none cursor-pointer"
                    >
                      <option value="">Select Today's Holiday</option>
                      {todayHolidays.map(h => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                      <option value="other">Other Celebration</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Cool Image URL</label>
                  <div className="relative">
                    <ImageIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://images.unsplash.com/..."
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">What happened?</label>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    rows={3}
                    placeholder="Tell us about your celebration..."
                    className="w-full p-5 bg-slate-50 rounded-2xl border-none focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-bold resize-none"
                  />
                </div>

                <MagneticButton
                  onClick={handleCreatePost}
                  disabled={isSubmitting || !caption || !imageUrl}
                  className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black shadow-xl hover:-translate-y-1 transition-all disabled:opacity-50 disabled:translate-y-0"
                >
                  {isSubmitting ? 'Posting...' : 'Post Celebration'}
                </MagneticButton>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {/* Share Modal */}
      {sharePost && (
        <ShareModal
          isOpen={!!sharePost}
          onClose={() => setSharePost(null)}
          shareUrl={`${window.location.origin}/celebration/${sharePost.id}`}
          shareText={`Check out my celebration of "${sharePost.holidayName}" on National Day Quest!`}
          onShareSuccess={async () => {
            if (user?.uid) {
              try {
                await addXP(user.uid, XP_REWARDS.SHARE, 'shares');
              } catch (e) {
                console.error("Failed to reward sharing XP:", e);
              }
            }
          }}
        />
      )}
    </div>
  );
};
