import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Share2, X, Pizza, MapPin, Tag, Zap, Link as LinkIcon, MessageCircle, Camera, Calendar, BellRing, BellCheck, Handshake, Copy, Check } from 'lucide-react';
import { isToday, differenceInHours, startOfDay } from 'date-fns';
import { Holiday } from '../types';
import { useAuth } from '../context/AuthContext';
import { getHolidayFacts, fetchRealTimeDeals, getHolidayHistory } from '../services/geminiService';
import { CelebrationItinerary } from './CelebrationItinerary';
import { ReminderModal } from './ReminderModal';
import { Toast } from './Toast';
import { formatToMMDDYYYY, getTimeRemaining, triggerConfetti } from '../lib/utils';
import { getUserReminders } from '../services/reminderService';
import { addXP, XP_REWARDS, claimHolidayReward, checkRewardStatus } from '../services/xpService';
import Markdown from 'react-markdown';
import { GlareCard } from './GlareCard';
import { MagneticButton } from './MagneticButton';

interface HolidayDetailProps {
  holiday: Holiday;
  onClose: () => void;
}

export const HolidayDetail: React.FC<HolidayDetailProps> = ({ holiday, onClose }) => {
  const { user, profile } = useAuth();
  const [holidayFacts, setHolidayFacts] = useState<string>('');
  const [holidayHistory, setHolidayHistory] = useState<string>('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [realTimeDeals, setRealTimeDeals] = useState<any[]>([]);
  const [fetchingDeals, setFetchingDeals] = useState(false);
  const [dealsFetched, setDealsFetched] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showItinerary, setShowItinerary] = useState(false);
  const [showReminder, setShowReminder] = useState(false);
  const [hasReminder, setHasReminder] = useState(false);
  const [timeLeft, setTimeLeft] = useState(getTimeRemaining(holiday.date));
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; duration?: number } | null>(null);
  const [allianceClaimed, setAllianceClaimed] = useState(false);
  const [shareXClaimed, setShareXClaimed] = useState(false);
  const [shareFbClaimed, setShareFbClaimed] = useState(false);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [copiedEntire, setCopiedEntire] = useState(false);
  const [copiedDescription, setCopiedDescription] = useState(false);
  const [copiedHistory, setCopiedHistory] = useState(false);
  const [isMobile, setIsMobile] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth < 768 : false;
  });
  const [animationComplete, setAnimationComplete] = useState(false);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    let active = true;
    const isFutureHoliday = getTimeRemaining(holiday.date).total > 0;

    const loadAndFetchDeals = async () => {
      // 1. Check cached deals in localStorage first to keep load times instant
      const cachedDealsStr = localStorage.getItem(`ndq_deals_${holiday.id}`);
      if (cachedDealsStr) {
        try {
          const parsed = JSON.parse(cachedDealsStr);
          let deals: any[] = [];
          let isFresh = false;

          if (Array.isArray(parsed)) {
            // Old format doesn't have metadata, force eviction so fresh Kimi deals are fetched
            localStorage.removeItem(`ndq_deals_${holiday.id}`);
          } else if (parsed && parsed.deals && parsed.date === holiday.date) {
            // New format - check if it was cached today AND has real (non-placeholder) deals
            const cachedDate = new Date(parsed.timestamp).toDateString();
            const todayDate = new Date().toDateString();
            const hasRealDeals = Array.isArray(parsed.deals) && parsed.deals.length > 0 && !parsed.deals[0].isPlaceholder;
            if (cachedDate === todayDate && hasRealDeals) {
              deals = parsed.deals;
              isFresh = true;
            } else if (!hasRealDeals) {
              // Evict stale placeholder cache so we can retry Firestore
              localStorage.removeItem(`ndq_deals_${holiday.id}`);
            }
          }

          if (isFresh && deals.length > 0) {
            if (active) {
              setRealTimeDeals(deals);
              setDealsFetched(true);
            }
            return;
          }
        } catch (e) {
          console.error("Error parsing cached deals", e);
        }
      }

      // 2. Load holiday.deals as immediate fallback if present!
      if (holiday.deals && holiday.deals.length > 0) {
        if (active) {
          setRealTimeDeals(holiday.deals);
        }
      } else {
        if (active) {
          setRealTimeDeals([]);
        }
      }

      // 3. If not cached in localStorage, automatically load from Firestore or retrieve from Gemini
      if (!isFutureHoliday) {
        if (active) {
          setFetchingDeals(true);
        }
        try {
          const deals = await fetchRealTimeDeals(holiday.name, holiday.date, holiday.categories, holiday.isFoodDeal, holiday.isRetailDeal);
          if (active) {
            setRealTimeDeals(deals);
            setDealsFetched(true);
            // Only cache real (non-placeholder) deals in localStorage
            const hasRealDeals = deals.length > 0 && !deals[0].isPlaceholder;
            if (hasRealDeals) {
              localStorage.setItem(`ndq_deals_${holiday.id}`, JSON.stringify({
                deals,
                date: holiday.date,
                timestamp: Date.now()
              }));
            }
          }
        } catch (err) {
          console.error("Error fetching deals automatically:", err);
          if (active) {
            setDealsFetched(true);
          }
        } finally {
          if (active) {
            setFetchingDeals(false);
          }
        }
      } else {
        if (active) {
          setDealsFetched(false);
        }
      }
    };

    loadAndFetchDeals();

    return () => {
      active = false;
    };
  }, [holiday.id, holiday.name, holiday.date, holiday.deals]);


  useEffect(() => {
    const isFutureHoliday = getTimeRemaining(holiday.date).total > 0;
    if (!isFutureHoliday) return;

    const timer = setInterval(() => {
      setTimeLeft(getTimeRemaining(holiday.date));
    }, 1000);
    return () => clearInterval(timer);
  }, [holiday.date]);

  const isFuture = timeLeft.total > 0;
  const [y, m, d] = holiday.date.split('-').map(Number);
  const questDate = new Date(y, m - 1, d, 0, 0, 0, 0);
  const activeToday = isToday(questDate);
  const isPast = !activeToday && !isFuture;

  const getFutureWaitMessage = () => {
    const now = new Date();
    const hours = differenceInHours(startOfDay(questDate), now);
    return `This Quest begins in ${hours > 0 ? hours : 'a few'} hours. Check back then to earn XP!`;
  };

  useEffect(() => {
    // Prevent body scroll when detail is open
    const originalStyle = window.getComputedStyle(document.body).overflow;
    const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollBarWidth > 0) {
      document.body.style.paddingRight = `${scrollBarWidth}px`;
    }

    return () => {
      document.body.style.overflow = originalStyle;
      document.body.style.paddingRight = '';
    };
  }, []);

  useEffect(() => {
    const fetchFacts = async () => {
      setLoadingAi(true);
      try {
        const facts = await getHolidayFacts(holiday.name);
        setHolidayFacts(facts || '');
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingAi(false);
      }
    };
    fetchFacts();
  }, [holiday.name]);

  useEffect(() => {
    const fetchHistory = async () => {
      setLoadingHistory(true);
      try {
        const history = await getHolidayHistory(holiday.name, holiday.date, holiday.description);
        setHolidayHistory(history);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingHistory(false);
      }
    };
    fetchHistory();
  }, [holiday.name, holiday.date, holiday.description]);

  useEffect(() => {
    const checkReminder = async () => {
      if (!user) return;
      try {
        const reminders = await getUserReminders();
        const exists = reminders.some(r => r.holidayId === holiday.id);
        setHasReminder(exists);
      } catch (err) {
        console.error("Error fetching reminders", err);
      }
    };
    checkReminder();
  }, [holiday.id, user, showReminder]);

  useEffect(() => {
    const fetchRewardStatus = async () => {
      if (!user?.uid || !holiday.id) return;
      try {
        const status = await checkRewardStatus(user.uid, holiday.id);
        if (status) {
          setAllianceClaimed(status.allianceClaimed);
          setShareXClaimed(status.shareXClaimed);
          setShareFbClaimed(status.shareFbClaimed);
        }
      } catch (err) {
        console.error("Error checking reward status:", err);
      }
    };
    fetchRewardStatus();
  }, [holiday.id, user?.uid]);

  const handleShare = async (platform: string) => {
    if (platform === 'copy') {
      const baseUrl = window.location.origin;
      const dateStr = holiday.date;
      const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const url = `${baseUrl}/${dateStr}/${slug}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch (clipErr) {
        console.warn('Clipboard write blocked or failed:', clipErr);
      }
      setToast({ message: 'Link copied to clipboard!', type: 'success', duration: 1500 });
      return;
    }

    if (!user) {
      window.dispatchEvent(new CustomEvent('open_auth_modal'));
      setToast({ message: 'Please sign in to earn XP rewards!', type: 'error', duration: 3000 });
      return;
    }

    const text = `Celebrating ${holiday.name} today! check it out on National Day Quest.`;
    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;

    let shareUrl = '';
    let actionType: 'share_x' | 'share_facebook' | null = null;
    let isClaimed = false;

    switch (platform) {
      case 'twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        actionType = 'share_x';
        isClaimed = shareXClaimed;
        break;
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        actionType = 'share_facebook';
        isClaimed = shareFbClaimed;
        break;
      case 'whatsapp':
        shareUrl = `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`;
        break;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank');
      if (user.uid && actionType && !isClaimed) {
        if (!activeToday) {
          if (isFuture) {
            setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
          } else {
            setToast({ message: 'This Quest has concluded. XP rewards are no longer active.', type: 'error', duration: 1500 });
          }
          return;
        }

        const result = await claimHolidayReward(user.uid, holiday.id, holiday.date, actionType);
        if ('status' in result && result.status === 'NOT_ACTIVE') {
          setToast({ message: 'Quest not active yet!', type: 'error', duration: 1500 });
          return;
        }
        if (result.alreadyClaimed) {
          setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
        } else {
          setToast({ message: 'Reward claimed! +25 XP gained.', type: 'success', duration: 1500 });
        }
        if (actionType === 'share_x') setShareXClaimed(true);
        if (actionType === 'share_facebook') setShareFbClaimed(true);
      } else if (isClaimed) {
        setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
      }
    }
  };

  const handleAllianceClick = async () => {
    if (!user) {
      window.dispatchEvent(new CustomEvent('open_auth_modal'));
      setToast({ message: 'Please sign in to join the alliance!', type: 'error', duration: 3000 });
      return;
    }

    if (allianceClaimed) {
      setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
      return;
    }

    const baseUrl = window.location.origin;
    const dateStr = holiday.date;
    const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = `${baseUrl}/${dateStr}/${slug}`;

    const handleSuccess = async () => {
      if (user.uid) {
        if (!activeToday) {
          if (isFuture) {
            setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
          } else {
            setToast({ message: 'Alliance formed! (Archived Quest - No XP)', type: 'success', duration: 1500 });
          }
          setAllianceClaimed(true);
          return;
        }

        const result = await claimHolidayReward(user.uid, holiday.id, holiday.date, 'alliance');
        if ('status' in result && result.status === 'NOT_ACTIVE') {
          setToast({ message: 'Quest not active yet!', type: 'error', duration: 1500 });
          return;
        }
        if (result.alreadyClaimed) {
          setToast({ message: 'Action synced to your Quest history.', type: 'success', duration: 1500 });
        } else {
          setToast({ message: 'Alliance formed! +50 XP gained.', type: 'success', duration: 1500 });
        }
        setAllianceClaimed(true);
      }
    };

    if (navigator.share) {
      try {
        await navigator.share({
          title: holiday.name,
          text: `Join my alliance for ${holiday.name}!`,
          url: url,
        });
        await handleSuccess();
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Error sharing:', err);
          try {
            await navigator.clipboard.writeText(url);
          } catch (clipErr) {
            console.warn('Clipboard write failed:', clipErr);
          }
          await handleSuccess();
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(url);
      } catch (clipErr) {
        console.warn('Clipboard write failed:', clipErr);
      }
      await handleSuccess();
    }
  };

  const handleCopyEntireDetails = async () => {
    const cleanDescription = holiday.description.replace(/Tap details to learn more!/gi, '').trim();
    let textToCopy = `🎉 ${holiday.name} (${formatToMMDDYYYY(holiday.date)})\n`;
    textToCopy += `Category: ${holiday.category}\n\n`;
    textToCopy += `Description:\n${cleanDescription}\n\n`;
    
    if (holidayHistory) {
      // Clean HTML tags and parse markdown formatting if any
      textToCopy += `Statistical & Historical Archive:\n${holidayHistory.replace(/<[^>]*>/g, '')}\n\n`;
    }
    
    if (realTimeDeals && realTimeDeals.length > 0) {
      textToCopy += `Active Deals:\n`;
      realTimeDeals.forEach((deal) => {
        textToCopy += `- [${deal.store}] ${deal.offer}${deal.code && deal.code !== 'No code needed' ? ` (Code: ${deal.code})` : ''}\n`;
      });
    }
    
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedEntire(true);
      setToast({ message: 'Entire details copied to clipboard!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedEntire(false), 2000);
    } catch (err) {
      console.error('Failed to copy text:', err);
      setToast({ message: 'Failed to copy text', type: 'error', duration: 1500 });
    }
  };

  const handleCopyDescription = async () => {
    const cleanDescription = holiday.description.replace(/Tap details to learn more!/gi, '').trim();
    try {
      await navigator.clipboard.writeText(cleanDescription);
      setCopiedDescription(true);
      setToast({ message: 'Description copied!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedDescription(false), 2000);
    } catch (err) {
      console.error('Failed to copy description:', err);
    }
  };

  const handleCopyHistory = async () => {
    if (!holidayHistory) return;
    try {
      await navigator.clipboard.writeText(holidayHistory);
      setCopiedHistory(true);
      setToast({ message: 'History copied!', type: 'success', duration: 1500 });
      setTimeout(() => setCopiedHistory(false), 2000);
    } catch (err) {
      console.error('Failed to copy history:', err);
    }
  };

  const renderPlaceholder = () => (
    <div className="flex-grow overflow-y-auto pt-4 px-6 md:px-10 pb-10 space-y-6 animate-pulse w-full flex flex-col">
      {/* Title & Description Skeleton */}
      <div className="space-y-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="h-5 bg-slate-200 rounded-full w-24" />
          <div className="h-4 bg-slate-200 rounded-full w-16" />
        </div>
        <div className="h-8 bg-slate-200 rounded-xl w-2/3" />
        <div className="space-y-2">
          <div className="h-4 bg-slate-200 rounded-lg w-full" />
          <div className="h-4 bg-slate-200 rounded-lg w-5/6" />
        </div>
      </div>

      {/* Historical Archive Skeleton */}
      <div className="bg-slate-50 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 h-[150px] flex flex-col justify-between shrink-0">
        <div className="h-4 bg-slate-200 rounded w-1/3" />
        <div className="space-y-2">
          <div className="h-3 bg-slate-200 rounded w-full" />
          <div className="h-3 bg-slate-200 rounded w-5/6" />
          <div className="h-3 bg-slate-200 rounded w-4/5" />
        </div>
      </div>

      {/* Buttons Row Skeleton */}
      <div className="flex flex-wrap gap-3 py-2 shrink-0">
        <div className="h-12 w-32 bg-slate-100 rounded-2xl" />
        <div className="h-12 w-36 bg-slate-100 rounded-2xl" />
        <div className="h-12 w-40 bg-slate-100 rounded-2xl" />
      </div>

      {/* Deals Skeleton */}
      <div className="space-y-4 shrink-0">
        <div className="h-5 bg-slate-200 rounded w-1/4" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="h-36 bg-slate-100/50 rounded-2xl border border-slate-100/50" />
          <div className="h-36 bg-slate-100/50 rounded-2xl border border-slate-100/50" />
        </div>
      </div>
    </div>
  );

  const modalVariants = {
    hidden: isMobile
      ? { y: "100%", opacity: 1, scale: 1 }
      : { y: 30, opacity: 0, scale: 0.95 },
    visible: {
      y: 0,
      opacity: 1,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 30,
        stiffness: 300,
        mass: 0.8
      }
    },
    exit: isMobile
      ? { 
          y: "100%", 
          opacity: 1, 
          scale: 1, 
          transition: { duration: 0.25, ease: [0.32, 0.94, 0.6, 1] as const } 
        }
      : { 
          y: 30, 
          opacity: 0, 
          scale: 0.95, 
          transition: { duration: 0.2, ease: "easeIn" as const } 
        }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
      className="fixed inset-0 z-[100] flex items-end justify-center md:items-center p-0 md:p-4 lg:p-8 bg-slate-950/75 md:backdrop-blur-sm"
    >
      <AnimatePresence mode="wait">
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
            duration={toast.duration}
          />
        )}
      </AnimatePresence>
      <motion.div
        variants={modalVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onAnimationComplete={() => {
          setAnimationComplete(true);
        }}
        drag={isMobile ? "y" : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.85 }}
        onDragEnd={(event, info) => {
          if (info.offset.y > 140) {
            onClose();
          }
        }}
        style={{
          transform: isMobile ? "translateY(100%)" : "translateY(30px) scale(0.95)",
          opacity: isMobile ? 1 : 0
        }}
        className="bg-white w-full max-w-5xl h-[92vh] md:h-[85vh] rounded-t-[2.5rem] md:rounded-[3rem] shadow-2xl relative overflow-hidden flex flex-col"
      >
        {/* Close Button - Inset by 20px (top-5 right-5) relative to the modal container, fully clickable, circle styling */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2.5 bg-black/20 hover:bg-black/35 text-white rounded-full transition-all backdrop-blur-md z-50 group flex items-center justify-center w-10 h-10 cursor-pointer shadow-md hover:scale-105 active:scale-95"
          aria-label="Close Holiday Details Modal"
        >
          <X className="w-5 h-5 transition-transform group-hover:rotate-90 duration-200" />
        </button>

        {/* Minimalist Compact Header - Safe Area Height (h-16 md:h-20) */}
        <div className="h-16 md:h-20 relative shrink-0 overflow-hidden bg-[var(--primary-theme)] flex flex-col justify-center">
          {isMobile && (
            <div className="w-12 h-1 bg-white/40 rounded-full mx-auto mt-2 relative z-50 pointer-events-none" />
          )}
          {/* Subtle Grid Pattern */}
          <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '24px 24px' }} />
        </div>

        {!animationComplete ? (
          renderPlaceholder()
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
            className="flex-grow overflow-y-auto pt-4 px-6 md:px-10 pb-10 flex flex-col"
          >
            <div className="flex flex-col lg:flex-row gap-6 lg:gap-10">
              {/* Content Column */}
              <div className="flex-grow space-y-6">
              <div className="mb-2">
                <div className="flex items-center gap-3 mb-1.5">
                  <span className="px-2.5 py-0.5 bg-indigo-50 text-indigo-600 rounded-full text-[9px] font-black uppercase tracking-widest leading-none border border-indigo-100">
                    {holiday.category}
                  </span>
                  <span className="text-[9px] text-slate-400 font-extrabold uppercase tracking-widest">{formatToMMDDYYYY(holiday.date)}</span>
                </div>
                <h1 className="text-2xl md:text-3xl font-black text-slate-900 leading-tight uppercase tracking-tight">{holiday.name}</h1>
                <div className="flex items-start justify-between gap-4 mt-3">
                  <p className="text-slate-700 leading-relaxed font-bold text-base md:text-lg flex-grow">
                    {holiday.description.replace(/Tap details to learn more!/gi, '').trim()}
                  </p>
                  <button
                    onClick={handleCopyDescription}
                    className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 hover:text-slate-600 transition-all shrink-0 mt-1 cursor-pointer animate-none hover:scale-105 active:scale-95"
                    title="Copy description text"
                  >
                    {copiedDescription ? (
                      <Check className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>


                  {/* Scholarly Historical Archive Section (Lore) */}
                  <div className="bg-slate-50 rounded-[2.5rem] p-6 md:p-8 border border-slate-100 shadow-sm relative overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-1 h-5 bg-slate-900 rounded-full" />
                    <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight">Statistical & Historical Archive</h2>
                  </div>
                  {holidayHistory && !loadingHistory && (
                    <button
                      onClick={handleCopyHistory}
                      className="p-2 hover:bg-slate-200 rounded-xl text-slate-500 hover:text-slate-700 transition-all cursor-pointer animate-none hover:scale-105 active:scale-95"
                      title="Copy historical archive text"
                    >
                      {copiedHistory ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </div>

                <div className={`prose prose-slate max-w-none transition-all duration-500 overflow-hidden relative ${!isHistoryExpanded ? 'max-h-[120px]' : 'max-h-[2000px]'}`}>
                  {loadingHistory ? (
                    <div className="space-y-4 animate-pulse">
                      <div className="h-4 bg-slate-200 rounded w-full" />
                      <div className="h-4 bg-slate-200 rounded w-5/6" />
                      <div className="h-4 bg-slate-200 rounded w-full" />
                    </div>
                  ) : holidayHistory ? (
                    <div className="text-slate-800 font-medium text-sm md:text-base leading-relaxed">
                      <Markdown components={{
                        h2: ({ node, ...props }) => <h2 className="text-base font-black text-slate-900 uppercase tracking-tight mt-6 mb-3 pb-1 border-b border-slate-200" {...props} />,
                        p: ({ node, ...props }) => <p className="mb-4 last:mb-0" {...props} />
                      }}>
                        {holidayHistory}
                      </Markdown>
                    </div>
                  ) : (
                    <p className="text-slate-400 italic text-sm">Archival data is being compiled for this day...</p>
                  )}

                  {!isHistoryExpanded && holidayHistory && (
                    <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-t from-slate-50 to-transparent pointer-events-none" />
                  )}
                </div>

                {holidayHistory && !loadingHistory && (
                  <button
                    onClick={() => setIsHistoryExpanded(!isHistoryExpanded)}
                    className="mt-2 text-[10px] font-black text-indigo-600 uppercase tracking-widest hover:text-indigo-700 flex items-center gap-1.5 transition-colors"
                  >
                    {isHistoryExpanded ? 'Collapse History ▴' : 'Read Full History ⌵'}
                  </button>
                )}
              </div>

              {/* Action Button Row */}
              <div className="flex flex-wrap items-center gap-3 py-2">
                {user ? (
                  <MagneticButton
                    onClick={() => setShowReminder(true)}
                    disabled={hasReminder}
                    className={`h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] relative group overflow-hidden ${hasReminder
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                      : 'bg-slate-900 text-white hover:bg-slate-800 shadow-lg shadow-slate-900/10'
                      }`}
                  >
                    {hasReminder ? <BellCheck className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
                    <span>{hasReminder ? 'Alert Active' : 'Set Reminder'}</span>
                    {!hasReminder && (
                      <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                        +10
                      </div>
                    )}
                  </MagneticButton>
                ) : (
                  <MagneticButton
                    onClick={() => setShowReminder(true)}
                    className="h-12 px-6 flex items-center justify-center gap-2.5 rounded-2xl bg-slate-900 text-white text-[10px] font-black uppercase tracking-widest relative group overflow-hidden"
                  >
                    <BellRing className="w-4 h-4" />
                    <span>Set Reminder</span>
                    <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +10
                    </div>
                  </MagneticButton>
                )}

                <MagneticButton
                  onClick={() => {
                    if (isFuture) {
                      setToast({ message: getFutureWaitMessage(), type: 'error', duration: 1500 });
                    } else if (isPast) {
                      setToast({ message: 'This Quest has concluded. XP rewards are no longer active.', type: 'error', duration: 1500 });
                    } else {
                      setShowShareModal(true);
                    }
                  }}
                  disabled={isPast || isFuture}
                  className={`h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center gap-2.5 transition-all active:scale-95 relative group overflow-hidden ${(shareXClaimed && shareFbClaimed)
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : (isPast || isFuture)
                      ? 'bg-slate-100 text-slate-400 border-2 border-transparent cursor-not-allowed'
                      : 'bg-white border-2 border-slate-100 text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  <Share2 className="w-4 h-4" />
                  <span>
                    {(shareXClaimed && shareFbClaimed)
                      ? 'Reward Claimed'
                      : isFuture
                        ? 'Upcoming Quest'
                        : isPast
                          ? 'Quest Archived'
                          : 'Social Share'}
                  </span>
                  {!(shareXClaimed && shareFbClaimed) && activeToday && (
                    <div className="absolute -top-1 -left-1 bg-white text-slate-900 px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +25
                    </div>
                  )}
                </MagneticButton>

                <MagneticButton
                  onClick={handleAllianceClick}
                  disabled={allianceClaimed || isPast || isFuture}
                  className={`h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] relative group overflow-hidden ${allianceClaimed
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : (isPast || isFuture)
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                      : 'bg-[var(--primary-theme)] text-white hover:brightness-110 shadow-lg shadow-[var(--primary-theme)]/20'
                    }`}
                >
                  <Handshake className="w-5 h-5 flex-shrink-0" />
                  <span>
                    {allianceClaimed
                      ? 'Alliance Active'
                      : isFuture
                        ? 'Upcoming Quest'
                        : isPast
                          ? 'Archived Quest'
                          : 'Form an Alliance'}
                  </span>
                  {!allianceClaimed && activeToday && (
                    <div className="absolute -top-1 -left-1 bg-white text-[var(--primary-theme)] px-1.5 py-0.5 rounded-full text-[8px] font-black shadow-sm border border-rose-100 transform -rotate-12">
                      +50
                    </div>
                  )}
                </MagneticButton>

                <MagneticButton
                  onClick={handleCopyEntireDetails}
                  className={`h-12 px-6 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] relative group overflow-hidden ${copiedEntire
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : 'bg-white border-2 border-slate-100 text-slate-900 hover:bg-slate-50'
                    }`}
                >
                  {copiedEntire ? (
                    <Check className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4 text-slate-500 group-hover:text-slate-900 transition-colors" />
                  )}
                  <span>{copiedEntire ? 'Details Copied' : 'Copy Details'}</span>
                </MagneticButton>
              </div>

              {/* Real-time Deals Container */}
              <div className="pt-2">
                {isFuture ? (
                  <div className="bg-slate-900 rounded-[2.5rem] p-8 md:p-10 text-center relative overflow-hidden group">
                    <div className="absolute inset-0 opacity-[0.02] font-mono text-[8rem] font-black pointer-events-none select-none whitespace-nowrap overflow-hidden flex items-center">
                      {Array(10).fill('UNLOCKING ').join('')}
                    </div>

                    <div className="relative z-10 space-y-4">
                      <div className="space-y-1">
                        <h3 className="text-indigo-400 font-black text-[10px] uppercase tracking-[0.4em]">Upcoming Quest</h3>
                        <h4 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">{holiday.name}</h4>
                      </div>

                      <div className="py-6 border-y border-white/10">
                        <p className="text-white/40 font-black text-[8px] uppercase tracking-[0.3em] mb-2">Deals Unlock In</p>
                        <motion.div
                          className="font-mono text-4xl md:text-6xl font-black text-white tabular-nums tracking-tighter flex items-center justify-center"
                        >
                          <span>{timeLeft.hh}</span>
                          <span className="mx-1 text-indigo-500/50">:</span>
                          <span>{timeLeft.mm}</span>
                          <span className="mx-1 text-indigo-500/50">:</span>
                          <span>{timeLeft.ss}</span>
                        </motion.div>
                      </div>

                      {!hasReminder && user && (
                        <button
                          onClick={() => setShowReminder(true)}
                          className="px-8 h-12 bg-[var(--primary-theme)] text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all hover:brightness-110 active:scale-[0.98] flex items-center justify-center gap-2 mx-auto"
                        >
                          <BellRing className="w-4 h-4" />
                          <span>Set Launch Reminder</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-amber-500" />
                        <h3 className="font-black text-lg text-slate-900 tracking-tight uppercase">Real-time Quest Deals</h3>
                      </div>
                    </div>

                    <p className="text-[9px] md:text-[10px] text-slate-400 font-bold mb-4 italic leading-relaxed">
                      Disclaimer: Deals and promo codes are AI-generated from public sources and are not manually verified.
                      National Day Quest is not responsible for expired offers, incorrect promo codes, or pricing errors.
                      Availability and terms vary by location. Please verify all offers directly with the merchant before use.
                    </p>                    {fetchingDeals ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {[1, 2, 3, 4].map(i => (
                          <div key={i} className="p-6 rounded-[2rem] bg-slate-50 border-2 border-slate-100/50 animate-pulse flex flex-col justify-between h-36">
                            <div>
                              <div className="flex justify-between items-start mb-3">
                                <div className="h-3 bg-slate-200 rounded-full w-24" />
                                <div className="h-4 bg-slate-200 rounded-full w-16" />
                              </div>
                              <div className="space-y-2">
                                <div className="h-3 bg-slate-200 rounded-full w-full" />
                                <div className="h-3 bg-slate-200 rounded-full w-5/6" />
                              </div>
                            </div>
                            <div className="h-9 bg-slate-200 rounded-xl w-full mt-4" />
                          </div>
                        ))}
                      </div>
                    ) : realTimeDeals.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {realTimeDeals.map((deal, idx) => {
                          const link = deal.link || `https://www.google.com/search?q=${encodeURIComponent(deal.store + ' ' + (deal.offer || '') + ' deals')}`;
                          return (
                            <motion.div
                              key={idx}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              whileHover={!deal.isPlaceholder ? { y: -5, scale: 1.02 } : undefined}
                              onMouseMove={(e) => {
                                if (deal.isPlaceholder) return;
                                const rect = e.currentTarget.getBoundingClientRect();
                                const x = e.clientX - rect.left;
                                const y = e.clientY - rect.top;
                                e.currentTarget.style.setProperty('--mouse-x', `${x}px`);
                                e.currentTarget.style.setProperty('--mouse-y', `${y}px`);
                              }}
                              className={`p-5 rounded-2xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                                deal.isPlaceholder
                                  ? 'bg-slate-950/40 border-slate-800/80 shadow-none col-span-full'
                                  : 'bg-gradient-to-br from-slate-900 to-slate-800 border-amber-500/30 shadow-[0_0_15px_rgba(245,158,11,0.1)] hover:shadow-[0_0_25px_rgba(245,158,11,0.3)] group'
                              }`}
                            >
                              {/* Card Glare Effect */}
                              {!deal.isPlaceholder && (
                                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none z-0"
                                     style={{
                                       background: 'radial-gradient(600px circle at var(--mouse-x) var(--mouse-y), rgba(255,255,255,0.06), transparent 40%)'
                                     }} />
                              )}

                              <div className="relative z-10">
                                <div className="flex justify-between items-start mb-2">
                                  <span className={`font-black uppercase text-[10px] tracking-widest drop-shadow-md ${deal.isPlaceholder ? 'text-slate-400' : 'text-white'}`}>{deal.store}</span>
                                  {deal.expiration && (
                                    <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase shadow-sm ${deal.isPlaceholder ? 'text-slate-300 bg-slate-800' : 'text-amber-900 bg-gradient-to-r from-amber-400 to-amber-500'}`}>
                                      {deal.expiration}
                                    </span>
                                  )}
                                </div>
                                <p className={`font-bold text-xs sm:text-sm leading-snug ${deal.isPlaceholder ? 'text-slate-400 mb-0' : 'text-slate-300 group-hover:text-white transition-colors mb-5'}`}>
                                  {deal.offer}
                                </p>
                              </div>
                              {!deal.isPlaceholder && (
                                <div className="flex items-center gap-2 mt-auto relative z-10">
                                  <MagneticButton
                                    onClick={() => {
                                      triggerConfetti();
                                      setToast({ message: 'Loot claimed successfully!', type: 'success', duration: 1500 });
                                      window.open(link, '_blank', 'noopener,noreferrer');
                                    }}
                                    className="flex-grow py-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white rounded-xl text-[10px] font-black uppercase text-center tracking-widest shadow-[0_0_15px_rgba(124,58,237,0.4)] hover:shadow-[0_0_20px_rgba(124,58,237,0.6)] transition-all cursor-pointer"
                                  >
                                    Claim Loot
                                  </MagneticButton>
                                  {deal.code && deal.code !== "No code needed" && (
                                    <MagneticButton
                                      onClick={() => {
                                        navigator.clipboard.writeText(deal.code);
                                        setToast({ message: `Code "${deal.code}" copied!`, type: 'success', duration: 1500 });
                                      }}
                                      className="px-4 py-3 bg-slate-950/80 border border-slate-700 hover:border-amber-400 text-amber-400 rounded-xl text-[10px] font-mono font-black transition-all flex items-center gap-1.5 active:scale-95 shadow-inner group"
                                      title="Click to copy code"
                                    >
                                      {deal.code}
                                      <Zap className="w-3 h-3 text-slate-400 group-hover:text-amber-500 transition-colors" />
                                    </MagneticButton>
                                  )}
                                </div>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-100 shadow-inner">
                        <p className="text-slate-700 font-black text-xs uppercase mb-1">Quest Specials Staged</p>
                        <p className="text-slate-400 font-bold text-[9px]">No specific deals active for this celebration right now. Check back shortly!</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
      </motion.div>

      {/* Itinerary Integration */}
      <AnimatePresence>
        {showItinerary && (
          <CelebrationItinerary
            eventName={holiday.name}
            onClose={() => setShowItinerary(false)}
          />
        )}
      </AnimatePresence>

      {/* Share Modal Integration */}
      <AnimatePresence>
        {showReminder && (
          <ReminderModal
            holiday={holiday}
            onClose={() => setShowReminder(false)}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{ transform: "scale(0.95)", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="bg-white p-10 lg:p-12 rounded-[3.5rem] shadow-2xl w-full max-w-sm relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-[var(--primary-theme)]" />
              <button
                onClick={() => setShowShareModal(false)}
                className="absolute top-8 right-8 p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
                aria-label="Close Share Modal"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-yellow-400/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Share2 className="w-8 h-8 text-yellow-500" />
                </div>
                <h3 className="text-2xl font-black text-slate-900 uppercase">Spread the Joy</h3>
                <p className="text-xs text-slate-400 font-bold uppercase mt-1 tracking-widest">
                  {!activeToday
                    ? 'Archived Quest'
                    : (shareXClaimed && shareFbClaimed)
                      ? 'Rewards Processed'
                      : 'Gain +25 XP per platform'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => handleShare('twitter')}
                  disabled={shareXClaimed}
                  className={`flex flex-col items-center gap-3 p-5 rounded-[2rem] border-2 transition-all group ${shareXClaimed ? 'bg-emerald-50 border-emerald-100 opacity-60' : 'bg-slate-50 border-transparent hover:border-slate-900'
                    }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-lg transition-transform ${shareXClaimed ? 'bg-emerald-500' : 'bg-slate-900 group-hover:scale-110'}`}>
                    {shareXClaimed ? '✓' : 'X'}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Twitter (X)</span>
                  {shareXClaimed && <span className="text-[8px] font-black text-emerald-600 uppercase">Claimed</span>}
                </button>
                <button
                  onClick={() => handleShare('facebook')}
                  disabled={shareFbClaimed}
                  className={`flex flex-col items-center gap-3 p-5 rounded-[2rem] border-2 transition-all group ${shareFbClaimed ? 'bg-emerald-50 border-emerald-100 opacity-60' : 'bg-slate-50 border-transparent hover:border-[#1877F2]'
                    }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-lg transition-transform ${shareFbClaimed ? 'bg-emerald-500' : 'bg-[#1877F2] group-hover:scale-110'}`}>
                    {shareFbClaimed ? '✓' : 'f'}
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Facebook</span>
                  {shareFbClaimed && <span className="text-[8px] font-black text-emerald-600 uppercase">Claimed</span>}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
