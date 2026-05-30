import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { doc, getDoc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Post, Holiday } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, Share2, Calendar, ArrowLeft, Sparkles, Camera, Award, ExternalLink, ShieldAlert } from 'lucide-react';
import { getHolidays } from '../services/holidayService';
import { format } from 'date-fns';
import { ShareModal } from './ShareModal';
import { HolidayLogo } from './HolidayLogo';
import { Toast } from './Toast';

export const CelebrationPage: React.FC = () => {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  
  const [post, setPost] = useState<Post | null>(null);
  const [holiday, setHoliday] = useState<Holiday | null>(null);
  const [loading, setLoading] = useState(true);
  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [isLiking, setIsLiking] = useState(false);
  
  // Share Modal State
  const [isShareOpen, setIsShareOpen] = useState(false);
  
  // Toast State
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!postId) return;
    
    // Check local storage for liked status
    const hasLikedLocal = localStorage.getItem(`liked_post_${postId}`);
    if (hasLikedLocal) {
      setLiked(true);
    }

    const fetchPostAndHoliday = async () => {
      try {
        setLoading(true);
        const postRef = doc(db, 'posts', postId);
        const postSnap = await getDoc(postRef);
        
        if (postSnap.exists()) {
          const postData = { id: postSnap.id, ...postSnap.data() } as Post;
          setPost(postData);
          setLikesCount(postData.likes || 0);

          // Fetch holiday info based on post metadata
          if (postData.holidayName) {
            const postDate = postData.createdAt ? postData.createdAt.toDate() : new Date();
            const holidays = await getHolidays(postDate.getMonth(), postDate.getFullYear());
            const match = holidays.find(
              h => h.name.toLowerCase() === postData.holidayName?.toLowerCase() || h.id === postData.holidayId
            );
            if (match) {
              setHoliday(match);
            }
          }
        } else {
          setPost(null);
        }
      } catch (err) {
        console.error("Error fetching shared celebration:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPostAndHoliday();
  }, [postId]);

  const handleLike = async () => {
    if (!post || isLiking) return;
    
    // If not signed in, prompt them to sign in
    if (!user) {
      window.dispatchEvent(new CustomEvent('open_auth_modal'));
      setToast({ message: 'Please sign in to like this celebration!', type: 'error' });
      return;
    }

    // Toggle liked state locally
    if (liked) {
      // Unliking is not allowed under security rules (rules only allow likes = likes + 1)
      setToast({ message: 'You have already liked this celebration!', type: 'error' });
      return;
    }

    setIsLiking(true);
    try {
      const postRef = doc(db, 'posts', post.id);
      await updateDoc(postRef, {
        likes: increment(1)
      });

      // Save liked status to localStorage
      localStorage.setItem(`liked_post_${post.id}`, 'true');
      setLiked(true);
      setLikesCount(prev => prev + 1);
      setToast({ message: 'Moment liked!', type: 'success' });
    } catch (err) {
      console.error("Error liking post:", err);
      setToast({ message: 'Failed to like celebration.', type: 'error' });
    } finally {
      setIsLiking(false);
    }
  };

  const getSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin shadow-lg" />
          <span className="text-slate-400 dark:text-slate-500 font-black tracking-widest text-xs uppercase animate-pulse">
            Unveiling Celebration...
          </span>
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-md mx-auto py-24 px-6 text-center space-y-6">
        <div className="w-20 h-20 bg-rose-50 dark:bg-rose-950/30 rounded-[2rem] flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900/50 shadow-inner">
          <ShieldAlert className="w-10 h-10 text-rose-500" />
        </div>
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white uppercase tracking-tight">Celebration Not Found</h2>
          <p className="text-slate-500 dark:text-slate-400 mt-2 text-sm font-bold">
            This celebration may have been removed, flagged, or the link is incorrect.
          </p>
        </div>
        <button
          onClick={() => navigate('/')}
          className="w-full py-4.5 bg-slate-900 dark:bg-white text-white dark:text-slate-950 rounded-2xl font-black text-xs uppercase tracking-widest hover:scale-[1.02] transition-transform active:scale-[0.98]"
        >
          Return to Calendar
        </button>
      </div>
    );
  }

  const formattedDate = post.createdAt 
    ? format(post.createdAt.toDate(), 'MMMM d, yyyy') 
    : 'Recently';

  const shareText = `Check out ${post.userDisplayName}'s celebration of "${post.holidayName}" on National Day Quest!`;
  const shareUrl = window.location.href;

  return (
    <div className="max-w-5xl mx-auto py-12 px-4 space-y-12">
      <AnimatePresence>
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] pointer-events-none">
            <Toast
              message={toast.message}
              type={toast.type}
              onClose={() => setToast(null)}
            />
          </div>
        )}
      </AnimatePresence>

      {/* Back link */}
      <div className="flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)} 
          className="flex items-center gap-2 text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest hover:text-slate-900 dark:hover:text-white transition-colors group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Back
        </button>
        <span className="text-[10px] bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 px-3 py-1 rounded-full font-black uppercase tracking-widest">
          Shared celebration
        </span>
      </div>

      {/* Celebration Main Card */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="bento-card overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl rounded-[2.5rem] grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-0"
      >
        {/* Left Column: Details */}
        <div className="p-8 md:p-12 flex flex-col justify-between space-y-8">
          
          {/* User Info Header */}
          <div className="flex items-center gap-4">
            <img 
              src={post.userPhotoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(post.userDisplayName || 'Seeker')}&background=6366F1&color=fff`} 
              className="w-12 h-12 rounded-2xl border-2 border-indigo-100 dark:border-indigo-900/50 object-cover shadow-sm"
              alt={post.userDisplayName}
            />
            <div>
              <h4 className="font-black text-slate-900 dark:text-white text-base leading-tight">
                {post.userDisplayName}
              </h4>
              <p className="text-[10px] text-slate-400 font-extrabold uppercase tracking-widest flex items-center gap-1.5 mt-0.5">
                <Camera className="w-3.5 h-3.5 text-indigo-500" />
                Quest Participant
              </p>
            </div>
          </div>

          {/* Caption / Content */}
          <div className="space-y-4">
            <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded-md font-black uppercase tracking-widest">
              Journal Entry
            </span>
            <blockquote className="text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100 leading-relaxed italic border-l-4 border-indigo-600 pl-4">
              "{post.caption}"
            </blockquote>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
              Completed on {formattedDate}
            </p>
          </div>

          {/* Holiday Context Banner */}
          {post.holidayName && (
            <div className="bg-slate-50 dark:bg-slate-800/40 rounded-3xl p-5 border border-slate-100 dark:border-slate-800/60 relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 blur-xl rounded-full" />
              <div className="flex items-start gap-4 relative z-10">
                <div className="shrink-0 mt-0.5">
                  {holiday ? (
                    <HolidayLogo name={holiday.name} categories={holiday.categories} size="lg" />
                  ) : (
                    <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-950/50 rounded-xl flex items-center justify-center text-indigo-600">
                      <Sparkles className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest">
                    Observance Celebrated
                  </span>
                  <h5 className="font-black text-slate-900 dark:text-white text-sm uppercase mt-0.5 tracking-tight group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {post.holidayName}
                  </h5>
                  {holiday && (
                    <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-relaxed line-clamp-2">
                      {holiday.description.replace(/Tap details to learn more!/gi, '').trim()}
                    </p>
                  )}
                  {holiday && (
                    <Link
                      to={`/${holiday.date}/${getSlug(holiday.name)}`}
                      className="inline-flex items-center gap-1.5 mt-2.5 text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest hover:underline"
                    >
                      View Holiday Details
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Liking & Sharing Actions */}
          <div className="flex items-center gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/60">
            <button
              onClick={handleLike}
              className={`flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-black text-xs uppercase tracking-widest transition-all active:scale-[0.97] border ${
                liked
                  ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50 text-rose-500'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-rose-500 hover:border-rose-200 dark:hover:border-rose-900/50 hover:bg-rose-50/20 dark:hover:bg-rose-950/10'
              }`}
            >
              <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
              <span>{likesCount} Likes</span>
            </button>

            <button
              onClick={() => setIsShareOpen(true)}
              className="flex items-center justify-center p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 text-slate-400 hover:text-indigo-600 rounded-2xl transition-all hover:bg-indigo-50/20 dark:hover:bg-indigo-950/10"
              title="Share this moment"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </div>

        </div>

        {/* Right Column: Image */}
        <div className="relative aspect-square md:aspect-auto md:h-full min-h-[300px] overflow-hidden bg-slate-50 dark:bg-slate-950 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <img 
            src={post.imageUrl} 
            className="w-full h-full object-cover transition-transform duration-700 hover:scale-105"
            alt="Celebration moment"
          />
          {/* Subtle gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none md:hidden" />
          <div className="absolute bottom-5 left-5 text-white md:hidden">
            <p className="text-xs font-black uppercase tracking-wider">Celebration Moment</p>
            <h4 className="text-sm font-bold opacity-90">{post.holidayName}</h4>
          </div>
        </div>

      </motion.div>

      {/* Guest CTA */}
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.2 }}
        className="relative overflow-hidden rounded-[2.5rem] bg-[#0c111d] text-white border border-slate-800/40 p-8 md:p-12 shadow-[0_0_50px_rgba(79,70,229,0.15)] flex flex-col md:flex-row items-center justify-between gap-8"
      >
        <div className="space-y-3 max-w-xl text-center md:text-left">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-500/10 text-indigo-400 rounded-full text-[10px] font-black uppercase tracking-widest border border-indigo-500/20">
            <Sparkles className="w-3.5 h-3.5" />
            Adventure Awaits
          </span>
          <h3 className="text-2xl md:text-3xl font-black uppercase tracking-tight leading-tight">
            Discover What National Day is Today!
          </h3>
          <p className="text-slate-400 text-sm font-bold leading-relaxed">
            Join the league of Seekers on National Day Quest. Unlock daily trivia, form alliances with friends, set event alerts, and collect unique level badges as you celebrate the moments that matter!
          </p>
        </div>

        <button
          onClick={() => navigate('/')}
          className="w-full md:w-auto px-10 py-5 bg-white text-slate-950 rounded-[2rem] font-black text-xs uppercase tracking-widest shadow-xl shadow-white/5 hover:scale-[1.02] active:scale-[0.98] transition-all shrink-0 hover:bg-slate-100"
        >
          Explore Today's Days
        </button>

        {/* Glow Backgrounds */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-600/10 blur-[80px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-rose-500/10 blur-[80px] rounded-full pointer-events-none" />
      </motion.div>

      {/* Share Modal */}
      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        shareUrl={shareUrl}
        shareText={shareText}
      />
    </div>
  );
};
export default CelebrationPage;
