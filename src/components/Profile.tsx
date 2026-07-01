import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, updateDoc, collection, query, where, getDocs, orderBy, arrayUnion, arrayRemove, increment, serverTimestamp, deleteDoc } from 'firebase/firestore';
import { Post, PersonalEvent } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { User, MapPin, Heart, Share2, Save, Tag, Plus, X, Flame, Calendar, Gift, Cake, Bell, Trash2, Mail, BellRing, PartyPopper, MessageCircle, LinkIcon, Trophy, Sparkles, Shield, Camera, Edit, Star, Settings, ShoppingBag } from 'lucide-react';
import { AdminDashboard } from './AdminDashboard';
import { CelebrationItinerary } from './CelebrationItinerary';
import { Toast } from './Toast';
import { ReminderModal } from './ReminderModal';
import { getUserReminders, deleteReminder, Reminder, subscribeToUserReminders } from '../services/reminderService';
import { addXP, XP_REWARDS, getXPForLevel, getProfileTitle } from '../services/xpService';
import { AchievementGallery } from './AchievementGallery';
import { SettingsModal } from './SettingsModal';
import { CoinShop } from './CoinShop';

import { formatToMMDDYYYY, triggerConfetti } from '../lib/utils';
import { MiniCalendar } from './MiniCalendar';
import { format } from 'date-fns';
import { AdminSection } from './AdminSection';
import { HolidayLogo } from './HolidayLogo';
import { ShareModal } from './ShareModal';
import { BannerMaker } from './BannerMaker';
import { PhotoBooth } from './PhotoBooth';
import { checkPushNotificationSupport, requestPushPermissionAndRegister } from '../services/pushNotificationService';

const POPULAR_CITIES = [
  'Tampa, FL',
  'Miami, FL',
  'Orlando, FL',
  'Jacksonville, FL',
  'St. Petersburg, FL',
  'Tallahassee, FL',
  'Fort Lauderdale, FL',
  'Gainesville, FL',
  'New York, NY',
  'Los Angeles, CA',
  'Chicago, IL',
  'Houston, TX',
  'Phoenix, AZ',
  'Philadelphia, PA',
  'San Antonio, TX',
  'San Diego, CA',
  'Dallas, TX',
  'San Jose, CA',
  'Austin, TX',
  'Fort Worth, TX',
  'Columbus, OH',
  'San Francisco, CA',
  'Charlotte, NC',
  'Indianapolis, IN',
  'Seattle, WA',
  'Denver, CO',
  'Boston, MA',
  'El Paso, TX',
  'Nashville, TN',
  'Detroit, MI',
  'Oklahoma City, OK',
  'Atlanta, GA',
  'Las Vegas, NV',
  'Portland, OR',
  'Memphis, TN',
  'Louisville, KY',
  'Baltimore, MD',
  'Milwaukee, WI',
  'Albuquerque, NM',
  'Tucson, AZ',
  'Fresno, CA',
  'Sacramento, CA',
  'Kansas City, MO',
  'Mesa, AZ',
  'Virginia Beach, VA',
  'Colorado Springs, CO',
  'Raleigh, NC',
  'Omaha, NE'
];

export const ProfileDashboard: React.FC = () => {
  const { user, profile, loading } = useAuth();
  const isAdmin = profile?.role === 'admin' || user?.email?.toLowerCase() === 'hparsonsmoney@gmail.com';
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [newHobby, setNewHobby] = useState('');
  const [city, setCity] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [birthday, setBirthday] = useState('');
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [showAppSettingsModal, setShowAppSettingsModal] = useState(false);
  const [showCoinShop, setShowCoinShop] = useState(false);
  const [showTrophyModal, setShowTrophyModal] = useState(false);
  const [showLevelUpCelebration, setShowLevelUpCelebration] = useState(false);
  const celebratedLevelRef = useRef<number>(0);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [sharePersonalEvent, setSharePersonalEvent] = useState<PersonalEvent | null>(null);
  const [showBonusCelebration, setShowBonusCelebration] = useState(false);
  const [awardedBonusAmount, setAwardedBonusAmount] = useState(0);
  const initialBonusPointsRef = useRef<number | null>(null);

  // Personal Events state
  const [showEventModal, setShowEventModal] = useState(false);
  const [newEvent, setNewEvent] = useState({ name: '', type: 'birthday' as any, date: '', isRecurring: true });
  const [editingEvent, setEditingEvent] = useState<PersonalEvent | null>(null);
  const [selectedEventForReminder, setSelectedEventForReminder] = useState<PersonalEvent | null>(null);

  // Push Notifications state
  const [pushStatus, setPushStatus] = useState<{ supported: boolean; permission: 'granted' | 'denied' | 'prompt' | 'default'; token: string | null }>({ supported: false, permission: 'prompt', token: null });
  const [testPushLoading, setTestPushLoading] = useState(false);

  useEffect(() => {
    checkPushNotificationSupport().then(status => {
      setPushStatus(status);
    });
  }, []);

  const handleEnablePush = async () => {
    if (!user) return;
    try {
      const token = await requestPushPermissionAndRegister(user.uid);
      const status = await checkPushNotificationSupport();
      setPushStatus(status);
      if (token) {
        setToast({ message: 'Push notifications enabled successfully!', type: 'success' });
      } else {
        setToast({ message: 'Push notification permission was not granted.', type: 'error' });
      }
    } catch (err) {
      console.error(err);
      setToast({ message: 'Error enabling push notifications.', type: 'error' });
    }
  };

  const handleSendTestPush = async () => {
    if (!user || !pushStatus.token) return;
    setTestPushLoading(true);
    try {
      const response = await fetch('https://us-central1-my-project-1491456266657.cloudfunctions.net/sendTestPushNotification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token: pushStatus.token,
          title: 'Test Notification 🔔',
          body: 'It works! You are ready to receive National Day alerts on your device.'
        })
      });
      if (response.ok) {
        setToast({ message: 'Test push notification sent successfully!', type: 'success' });
      } else {
        const errorText = await response.text();
        setToast({ message: `Failed to send test push: ${errorText}`, type: 'error' });
      }
    } catch (err: any) {
      setToast({ message: `Error sending test push: ${err.message}`, type: 'error' });
    } finally {
      setTestPushLoading(false);
    }
  };

  useEffect(() => {
    if (!profile) return;
    setHobbies(profile.hobbies || []);
    setCity(profile.originCity || profile.location?.city || '');
    setDisplayName(profile.displayName || '');
    setBirthday(profile.birthday || '');

    // Subscribe to reminders
    const unsubscribeReminders = subscribeToUserReminders((data) => {
      setReminders(data);
    });

    return () => {
      unsubscribeReminders();
    };
  }, [profile]);

  // Birthday Modal Trigger removed by request

  // Level up celebration logic
  useEffect(() => {
    if (!profile || !user) return;

    const currentLevel = profile.level || 1;
    const lastCelebrated = profile.lastCelebratedLevel;

    // If lastCelebrated is undefined/null, initialize it to currentLevel so we don't celebrate retroactively
    if (lastCelebrated === undefined || lastCelebrated === null) {
      const initializeCelebrationState = async () => {
        try {
          if (user.uid.startsWith('guest_')) {
            const key = `local_guest_profile_${user.uid}`;
            const saved = localStorage.getItem(key);
            if (saved) {
              const data = JSON.parse(saved);
              data.lastCelebratedLevel = currentLevel;
              localStorage.setItem(key, JSON.stringify(data));
              window.dispatchEvent(new Event('local_profile_updated'));
            }
          } else {
            await updateDoc(doc(db, 'users', user.uid), {
              lastCelebratedLevel: currentLevel
            });
          }
        } catch (err) {
          console.error("Failed to initialize celebration state:", err);
        }
      };
      initializeCelebrationState();
      return;
    }

    const storageKey = `celebrated_level_${user.uid}_${currentLevel}`;
    const hasCelebratedLocally = sessionStorage.getItem(storageKey) === 'true';

    if (currentLevel > lastCelebrated && currentLevel > 1 && celebratedLevelRef.current !== currentLevel && !hasCelebratedLocally) {
      celebratedLevelRef.current = currentLevel;
      sessionStorage.setItem(storageKey, 'true');

      const celebrate = async () => {
        // Trigger confetti
        triggerConfetti();
        setShowLevelUpCelebration(true);

        // Update last celebrated level in Firestore / LocalStorage
        try {
          if (user.uid.startsWith('guest_')) {
            const key = `local_guest_profile_${user.uid}`;
            const saved = localStorage.getItem(key);
            if (saved) {
              const data = JSON.parse(saved);
              data.lastCelebratedLevel = currentLevel;
              localStorage.setItem(key, JSON.stringify(data));
              window.dispatchEvent(new Event('local_profile_updated'));
            }
          } else {
            await updateDoc(doc(db, 'users', user.uid), {
              lastCelebratedLevel: currentLevel
            });
          }
        } catch (err) {
          console.error("Failed to update celebration state:", err);
        }

        // Hide celebration overlay after 5 seconds
        setTimeout(() => setShowLevelUpCelebration(false), 5000);
      };

      celebrate();
    }
  }, [profile?.level, profile?.lastCelebratedLevel, user?.uid]);

  // Bonus points celebration logic
  useEffect(() => {
    if (profile) {
      const currentBonus = profile.bonusPoints || 0;
      if (initialBonusPointsRef.current === null) {
        initialBonusPointsRef.current = currentBonus;
      } else if (currentBonus > initialBonusPointsRef.current) {
        const diff = currentBonus - initialBonusPointsRef.current;
        setAwardedBonusAmount(diff);
        setShowBonusCelebration(true);
        triggerConfetti();
        initialBonusPointsRef.current = currentBonus;
      }
    }
  }, [profile?.bonusPoints]);
  const handleSaveProfile = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName,
        hobbies,
        originCity: city,
        birthday,
        updatedAt: new Date().toISOString(),
      });
      setToast({ message: 'Profile updated successfully!', type: 'success' });
      setShowEditProfileModal(false);
    } catch (err) {
      setToast({ message: 'Failed to update preferences.', type: 'error' });
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsSaving(false);
    }
  };

  const addHobby = () => {
    if (newHobby && !hobbies.includes(newHobby)) {
      setHobbies([...hobbies, newHobby]);
      setNewHobby('');
    }
  };

  const removeHobby = (h: string) => {
    setHobbies(hobbies.filter(hobby => hobby !== h));
  };

  const handleAddEvent = async () => {
    if (!user || !newEvent.name || !newEvent.date) return;
    setIsSaving(true);
    try {
      const eventsToAdd: PersonalEvent[] = [];
      const baseDate = new Date(newEvent.date + 'T00:00:00');
      const startYear = baseDate.getFullYear();

      if (newEvent.isRecurring) {
        // Add for each year up to 2030
        for (let year = startYear; year <= 2030; year++) {
          const dateForYear = new Date(baseDate);
          dateForYear.setFullYear(year);
          eventsToAdd.push({
            id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            name: newEvent.name,
            type: newEvent.type,
            date: format(dateForYear, 'yyyy-MM-dd'),
            isRecurring: true
          });
        }
      } else {
        eventsToAdd.push({
          id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          name: newEvent.name,
          type: newEvent.type,
          date: newEvent.date,
          isRecurring: false
        });
      }

      await updateDoc(doc(db, 'users', user.uid), {
        personalEvents: arrayUnion(...eventsToAdd)
      });
      setShowEventModal(false);
      setNewEvent({ name: '', type: 'birthday', date: '', isRecurring: false });
      setToast({ message: 'Celebration added to your calendar!', type: 'success' });
    } catch (err) {
      setToast({ message: 'Failed to add event.', type: 'error' });
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEvent = async (event: PersonalEvent) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        personalEvents: arrayRemove(event)
      });
      setToast({ message: 'Event removed.', type: 'success' });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleUpdateEvent = async () => {
    if (!user || !editingEvent || !editingEvent.name || !editingEvent.date) return;
    setIsSaving(true);
    try {
      const oldEvent = profile?.personalEvents?.find(e => e.id === editingEvent.id);
      if (oldEvent) {
        await updateDoc(doc(db, 'users', user.uid), {
          personalEvents: arrayRemove(oldEvent)
        });
        await updateDoc(doc(db, 'users', user.uid), {
          personalEvents: arrayUnion(editingEvent)
        });
        setEditingEvent(null);
        setToast({ message: 'Event updated successfully!', type: 'success' });
      }
    } catch (err) {
      setToast({ message: 'Failed to update event.', type: 'error' });
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    try {
      await deleteReminder(id);
      setToast({ message: 'Reminder removed.', type: 'success' });
    } catch (err) {
      setToast({ message: 'Failed to remove reminder.', type: 'error' });
    }
  };

  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(null);

  const handleDayClick = (date: Date) => {
    setSelectedCalendarDate(date);
    const dateStr = format(date, 'yyyy-MM-dd');
    const hasPersonalEvent = profile?.personalEvents?.some(e => e.date === dateStr);
    if (hasPersonalEvent) {
      triggerConfetti();
    }
  };

  const selectedDateEvents = profile?.personalEvents?.filter(e => e.date === (selectedCalendarDate ? format(selectedCalendarDate, 'yyyy-MM-dd') : '')) || [];

  const handleShare = async (platform: string) => {
    const text = `I'm on a mission with National Day Quest! Join me and track every celebration.`;
    const url = window.location.origin;

    let shareUrl = '';
    switch (platform) {
      case 'twitter':
        shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
        break;
      case 'facebook':
        shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
        break;
      case 'whatsapp':
        shareUrl = `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`;
        break;
      case 'copy':
        navigator.clipboard.writeText(url);
        setToast({ message: 'Quest link copied!', type: 'success' });
        if (user) {
          await addXP(user.uid, XP_REWARDS.SHARE, 'shares');
        }
        setTimeout(() => setShowShareModal(false), 500);
        return;
    }

    if (shareUrl) {
      window.open(shareUrl, '_blank');
      if (user) {
        await addXP(user.uid, XP_REWARDS.SHARE, 'shares');
      }
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="w-10 h-10 border-4 border-[#FFB800] border-t-transparent rounded-full animate-spin" />
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Loading Quest Profile...</p>
      </div>
    );
  }

  if (!user) return <div className="text-center py-20">Please sign in to view your dashboard.</div>;

  const currentXPInLevel = profile ? profile.xp % 1000 : 0;
  const xpProgress = (currentXPInLevel / 1000) * 100;
  const xpToNextLevel = 1000 - currentXPInLevel;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <AnimatePresence>
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showLevelUpCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm cursor-pointer"
            onClick={() => setShowLevelUpCelebration(false)}
          >
            <motion.div
              initial={{ scale: 0, rotate: -20, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0, rotate: 20, opacity: 0 }}
              transition={{ type: "spring", damping: 15 }}
              className="bg-gradient-to-br from-yellow-400 to-orange-600 p-12 rounded-[4rem] shadow-[0_0_100px_rgba(255,184,0,0.5)] border-8 border-white text-white text-center cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center mb-6">
                <Sparkles className="w-20 h-20 animate-pulse" />
              </div>
              <h2 className="text-6xl font-black uppercase tracking-tighter mb-2">Level Up!</h2>
              <div className="text-2xl font-bold uppercase tracking-[0.3em] opacity-80 mb-6">You reached Level {profile?.level}</div>
              <div className="flex justify-center gap-4">
                <PartyPopper className="w-8 h-8" />
                <PartyPopper className="w-8 h-8 flip-x" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bonus Points Award Celebration */}
      <AnimatePresence>
        {showBonusCelebration && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm cursor-pointer"
            onClick={() => setShowBonusCelebration(false)}
          >
            <motion.div
              initial={{ scale: 0, rotate: -20, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0, rotate: 20, opacity: 0 }}
              transition={{ type: "spring", damping: 15 }}
              className="bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 p-12 rounded-[4rem] shadow-[0_0_100px_rgba(139,92,246,0.5)] border-8 border-white text-white text-center cursor-default max-w-lg"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center mb-6">
                <div className="relative">
                  <Star className="w-20 h-20 text-yellow-300 fill-current animate-bounce" />
                  <Sparkles className="w-8 h-8 text-white absolute -top-2 -right-2 animate-pulse" />
                </div>
              </div>
              <h2 className="text-5xl font-black uppercase tracking-tighter mb-4">Bonus Awarded!</h2>
              <div className="text-xl font-bold leading-relaxed mb-6 font-sans">
                Congrats! You have been awarded <span className="text-yellow-300 font-black text-2xl drop-shadow-md">{awardedBonusAmount}</span> bonus points!
              </div>
              <div className="flex justify-center gap-4">
                <PartyPopper className="w-8 h-8" />
                <button
                  onClick={() => setShowBonusCelebration(false)}
                  className="px-6 py-2.5 bg-white text-indigo-600 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                >
                  Awesome!
                </button>
                <PartyPopper className="w-8 h-8 flip-x" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Top Profile Section */}
      <div className="overflow-hidden bg-[#0A192F] rounded-[2rem] shadow-[0_10px_30px_rgba(10,25,47,0.3)] border border-white/5 mb-4">
        <div className="p-4 md:p-8">
          <div className="flex items-center gap-4 md:gap-8">
            {/* Avatar Section */}
            <div className="relative flex-shrink-0 group">
              <img 
                src={user?.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.displayName || 'C')}&background=FFB800&color=fff&size=150`} 
                className="w-14 h-14 md:w-20 md:h-20 rounded-2xl border-2 border-[#FFB800] object-cover bg-slate-800 shadow-[0_0_20px_rgba(255,184,0,0.25)] transition-transform group-hover:scale-105" 
                alt="Profile"
                referrerPolicy="no-referrer"
              />
              <div className="absolute -bottom-1.5 -right-1.5 bg-[#FFB800] text-[#0A192F] w-6 h-6 rounded-lg flex items-center justify-center font-black text-xs border-2 border-[#0A192F] overflow-hidden shadow-lg">
                <AnimatePresence mode="wait">
                  <motion.span
                    key={profile?.level || 1}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -20, opacity: 0 }}
                    transition={{ duration: 0.5, ease: "backOut" }}
                    className="absolute"
                  >
                    {profile?.level || 1}
                  </motion.span>
                </AnimatePresence>
              </div>
            </div>

            {/* XP & Status Section */}
            <div className="flex-grow min-w-0">
              <div className="flex items-center gap-3 mb-2">
                <span className="text-[#FFB800] font-black text-sm md:text-base uppercase tracking-[0.2em] whitespace-nowrap">
                  {getProfileTitle(profile?.level || 1)}
                </span>
                <div className="h-1 w-1 rounded-full bg-white/20" />
                <div className="text-[#FFB800] font-black text-[10px] md:text-xs uppercase tracking-widest flex items-center overflow-hidden h-5">
                  LVL&nbsp;
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={profile?.level || 1}
                      initial={{ y: 15, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -15, opacity: 0 }}
                      className="inline-block text-[#FFB800]"
                    >
                      {profile?.level || 1}
                    </motion.span>
                  </AnimatePresence>
                </div>
              </div>

              {/* Progress Bar Container */}
              <div className="w-full">
                <div className="relative w-full h-2 bg-white/5 rounded-full overflow-hidden mb-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${xpProgress}%` }}
                    transition={{ duration: 1.5, ease: "circOut" }}
                    className="absolute inset-y-0 left-0 bg-[#FFB800] shadow-[0_0_12px_#FFB800]"
                  >
                    <div className="absolute inset-0 bg-[linear-gradient(45deg,rgba(255,255,255,0.2)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.2)_50%,rgba(255,255,255,0.2)_75%,transparent_75%,transparent)] bg-[length:15px_15px] animate-[progress-shine_2s_linear_infinite]" />
                  </motion.div>
                </div>
                <div className="flex justify-between items-center px-0.5 font-mono">
                  <span className="text-[10px] md:text-xs font-bold text-white/40 uppercase tracking-widest">{currentXPInLevel} / 1000 XP</span>
                  <span className="text-[10px] md:text-xs font-bold text-[#FFB800] uppercase tracking-widest">NEXT: {xpToNextLevel} XP</span>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Row - Enhanced Legibility */}
          <div className="mt-6 pt-5 border-t border-white/5 flex items-center justify-between px-1 md:px-2 gap-2 md:gap-4">
            {[
              { icon: '🔥', val: profile?.stats?.streak || 0, label: 'STREAK' },
              { icon: '🤝', val: profile?.stats?.alliances || 0, label: 'ALLIES' },
              { icon: '📢', val: profile?.stats?.shares || 0, label: 'SHARES' },
              { icon: '🔔', val: profile?.stats?.reminders || 0, label: 'REMINDERS' },
              { icon: '🪙', val: profile?.coins !== undefined ? profile.coins : 100, label: 'COINS', onClick: () => setShowCoinShop(true) }
            ].map((stat, i) => (
              <div 
                key={`stat-${i}`} 
                className={`flex items-center gap-1.5 md:gap-3 ${stat.onClick ? 'cursor-pointer hover:opacity-80 active:scale-95 transition-all' : ''}`}
                onClick={stat.onClick}
              >
                <span className="text-sm md:text-lg">{stat.icon}</span>
                <div className="leading-tight">
                  <div className="text-white font-black text-xs md:text-base tabular-nums">{stat.val}</div>
                  <div className="text-[7px] md:text-[9px] font-black text-[#FFB800] uppercase tracking-widest">{stat.label}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-center items-center gap-4 mb-8 w-full max-w-2xl mx-auto px-4">
        <button
          onClick={() => setShowEditProfileModal(true)}
          className={`w-full ${isAdmin ? 'sm:w-1/4' : 'sm:w-1/3'} h-16 bg-white border-2 border-slate-900/5 rounded-[2rem] flex items-center justify-center gap-4 text-slate-900 font-black text-sm uppercase tracking-[0.2em] hover:bg-slate-50 transition-all shadow-sm group`}
        >
          <User className="w-5 h-5 text-indigo-500 group-hover:scale-110 transition-transform" />
          Edit Profile
        </button>

        <button
          onClick={() => setShowCoinShop(true)}
          className={`w-full ${isAdmin ? 'sm:w-1/4' : 'sm:w-1/3'} h-16 bg-white border-2 border-slate-900/5 rounded-[2rem] flex items-center justify-center gap-4 text-slate-900 font-black text-sm uppercase tracking-[0.2em] hover:bg-slate-50 transition-all shadow-sm group`}
        >
          <ShoppingBag className="w-5 h-5 text-amber-500 group-hover:scale-110 transition-transform animate-pulse" />
          Shop
        </button>

        <button
          onClick={() => setShowAppSettingsModal(true)}
          className={`w-full ${isAdmin ? 'sm:w-1/4' : 'sm:w-1/3'} h-16 bg-white border-2 border-slate-900/5 rounded-[2rem] flex items-center justify-center gap-4 text-slate-900 font-black text-sm uppercase tracking-[0.2em] hover:bg-slate-50 transition-all shadow-sm group`}
        >
          <Settings className="w-5 h-5 text-slate-500 group-hover:rotate-45 transition-transform" />
          Settings
        </button>

        {isAdmin && (
          <button
            onClick={() => setShowAdminModal(true)}
            className="w-full sm:w-1/4 h-16 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-[2rem] flex items-center justify-center gap-4 font-black text-sm uppercase tracking-[0.2em] hover:shadow-lg hover:shadow-emerald-500/20 transition-all border-none group"
          >
            <Shield className="w-5 h-5 text-emerald-200 group-hover:scale-110 group-hover:rotate-12 transition-transform" />
            Admin
          </button>
        )}
      </div>

      <AdminSection />

      <div className="space-y-12 mt-12">
        {/* 2. Add Event Container - Directly below with shared rounded corners approach if possible or just flush */}
        <div className="bento-card p-8 bg-white border-2 border-slate-900/5 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden group rounded-t-none">
          <div className="absolute top-0 right-0 w-32 h-32 bg-red-400/5 blur-3xl rounded-full translate-x-16 -translate-y-16" />
          <div className="flex items-center gap-5 relative z-10">
            <div className="w-16 h-16 bg-red-500 rounded-3xl flex items-center justify-center text-white shadow-lg shadow-red-500/20">
              <Calendar className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-2xl font-black text-slate-900 leading-tight uppercase tracking-tight font-sans">Add a Celebration</h3>
              <p className="text-sm text-slate-500 font-bold uppercase tracking-wide">Birthdays, anniversaries, or unique quests.</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto relative z-10">
            <button
              onClick={() => setShowEventModal(true)}
              className="h-[56px] px-10 bg-red-500 text-white rounded-full font-black text-xs uppercase tracking-widest shadow-lg shadow-red-500/20 hover:-translate-y-1 hover:brightness-110 transition-all flex items-center justify-center gap-3 active:scale-95"
            >
              <Plus className="w-5 h-5" />
              <span>Add Event</span>
            </button>
          </div>
        </div>

        {/* 3. Personal Calendar */}
        <div className="space-y-8 mt-16">
          <div className="text-center space-y-2 mb-12">
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-light text-[#001f3f] tracking-tight">
              My Personal Quest Calendar
            </h2>
            <p className="text-xs font-black text-rose-400 uppercase tracking-[0.3em] opacity-60">
              Your Exclusive Celebration Timeline
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Calendar Column (Left - 4/12) */}
            <div className="lg:col-span-4 space-y-6">
              <MiniCalendar
                personalEvents={profile?.personalEvents || []}
                onDayClick={handleDayClick}
                selectedDate={selectedCalendarDate}
              />

            </div>

            {/* List Column (Right - 8/12) */}
            <div className="lg:col-span-8 space-y-8">
              <div className="space-y-2 border-l-4 border-rose-500 pl-6">
                <h3 className="text-4xl md:text-5xl font-black text-[#001f3f] tracking-tighter">
                  {selectedCalendarDate ? format(selectedCalendarDate, 'MM/dd/yyyy') : format(new Date(), 'MM/dd/yyyy')}
                </h3>
                <p className="text-xs font-black text-rose-400 uppercase tracking-[0.3em] opacity-60">
                  Daily Personal Quest
                </p>
              </div>

              <div className="space-y-4">
                <AnimatePresence mode="wait">
                  {selectedDateEvents.length > 0 ? (
                    selectedDateEvents.map((event) => (
                      <motion.div
                        key={event.id}
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="p-6 rounded-[32px] bg-white border-2 border-slate-100 hover:border-rose-500 transition-all group flex items-center gap-6 shadow-sm"
                      >
                        <HolidayLogo name={event.name} categories={[event.type === 'birthday' ? 'Birthday' : 'Quest']} size="sm" />

                        <div className="flex-grow flex items-center justify-between gap-4">
                          <div>
                            <h4 className="text-sm font-black text-slate-900 group-hover:text-rose-500 transition-colors uppercase tracking-tight leading-tight">{event.name}</h4>
                            <p className="text-rose-500 font-bold text-[10px] uppercase tracking-wider mt-1 flex items-center gap-2">
                              Personal Celebration • {event.type}
                            </p>
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              onClick={() => setSelectedEventForReminder(event)}
                              className="px-5 py-2.5 bg-rose-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shrink-0 shadow-lg shadow-rose-500/20 hover:brightness-110 active:scale-95"
                            >
                              Set Reminder
                            </button>
                            <button
                              onClick={() => setSharePersonalEvent(event)}
                              className="p-2 text-slate-300 hover:text-indigo-600 hover:scale-110 transition-all cursor-pointer"
                              title="Share Celebration"
                            >
                              <Share2 className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => setEditingEvent(event)}
                              className="p-2 text-slate-300 hover:text-slate-900 hover:scale-110 transition-all cursor-pointer"
                              title="Edit Celebration"
                            >
                              <Edit className="w-5 h-5" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="py-20 text-center bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200"
                    >
                      <div className="flex justify-center mb-4">
                        <HolidayLogo name="Calendar" categories={['Social']} size="lg" />
                      </div>
                      <h3 className="text-xl font-black text-slate-900">
                        {selectedCalendarDate ? "No personal quests today" : "Select a date"}
                      </h3>
                      <p className="text-slate-500 font-bold text-sm max-w-xs mx-auto mt-2">
                        {selectedCalendarDate ? "Click 'Add Event' above to schedule a new celebration!" : "Explore your history and future quests."}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Separated Containers: Celebrations & Reminders */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Celebrations Container */}
          <div className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 uppercase">
                <PartyPopper className="w-5 h-5 text-rose-500" />
                Celebrations
              </h2>
            </div>

            <div className="bento-card pt-4 px-4 pb-2 md:pt-6 md:px-6 md:pb-3 bg-white border-2 border-slate-900/5 min-h-[300px]">
              <div className="space-y-2">
                {(() => {
                  const currentYear = new Date().getFullYear().toString();
                  const todayStr = format(new Date(), 'yyyy-MM-dd');
                  const seenNames = new Set<string>();

                  const celebrations = (profile?.personalEvents || [])
                    .filter(e => {
                      if (!e.date.startsWith(currentYear) || e.date < todayStr) return false;
                      if (seenNames.has(e.name.toLowerCase())) return false;
                      seenNames.add(e.name.toLowerCase());
                      return true;
                    })
                    .sort((a, b) => a.date.localeCompare(b.date));

                  if (celebrations.length === 0) {
                    return (
                      <div className="py-12 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="flex justify-center mb-3">
                          <HolidayLogo name="Upcoming" categories={['Social']} size="sm" />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-4">No upcoming personal celebrations scheduled.</p>
                      </div>
                    );
                  }

                  return celebrations.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 rounded-2xl transition-all border border-transparent hover:bg-slate-50 hover:border-slate-100 group"
                    >
                      <div className="flex items-center gap-3">
                        <HolidayLogo name={item.name} categories={[item.type]} size="sm" />
                        <div>
                          <h4 className="font-black text-slate-900 text-[11px] leading-tight uppercase tracking-tight truncate max-w-[120px] md:max-w-xs">
                            {item.name}
                          </h4>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                            {formatToMMDDYYYY(item.date)} • Celebration
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setSharePersonalEvent(item)}
                          className="p-2 text-slate-300 hover:text-indigo-600 hover:scale-110 transition-all cursor-pointer"
                          title="Share Celebration"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setEditingEvent(item)}
                          className="p-2 text-slate-300 hover:text-slate-900 hover:scale-110 transition-all cursor-pointer"
                          title="Edit Celebration"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteEvent(item)}
                          className="p-2 text-slate-300 hover:text-rose-500 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>

          {/* Reminders Container */}
          <div className="space-y-6">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2 uppercase">
                <BellRing className="w-5 h-5 text-yellow-500" />
                Active Reminders
              </h2>
            </div>

            <div className="bento-card p-4 md:p-6 bg-white border-2 border-slate-900/5 min-h-[300px]">
              <div className="space-y-2">
                {(() => {
                  const currentYear = new Date().getFullYear().toString();
                  const seenActive = new Set<string>();
                  const sortedReminders = [...reminders]
                    .filter(r => {
                      if (!r.date.startsWith(currentYear)) return false;
                      const key = `${r.holidayName.toLowerCase()}-${r.date}`;
                      if (seenActive.has(key)) return false;
                      seenActive.add(key);
                      return true;
                    })
                    .sort((a, b) => a.date.localeCompare(b.date));

                  if (sortedReminders.length === 0) {
                    return (
                      <div className="py-12 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <Bell className="w-8 h-8 text-slate-200 mx-auto mb-3" />
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-4">You haven't set any holiday reminders yet.</p>
                      </div>
                    );
                  }

                  return sortedReminders.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 rounded-2xl transition-all border border-transparent hover:bg-slate-50 hover:border-slate-100 group"
                    >
                      <div className="flex items-center gap-3">
                        <HolidayLogo name={item.holidayName} size="sm" />
                        <div>
                          <h4 className="font-black text-slate-900 text-[11px] leading-tight uppercase tracking-tight truncate max-w-[120px] md:max-w-xs">
                            {item.holidayName}
                          </h4>
                          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                            {formatToMMDDYYYY(item.date)} • Reminder
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleDeleteReminder(item.id)}
                          className="p-2 text-slate-300 hover:text-rose-500 transition-colors"
                          title="Delete Reminder"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>
        </div>

        {/* 5. Quest Roadmap (Moved to bottom) */}

        <div className="bento-card p-4 sm:p-5 md:p-6 bg-white border-2 border-slate-900/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-[var(--primary-theme)]/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-5 relative z-10">
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5 uppercase">
                <Sparkles className="w-7 h-7 text-[var(--primary-theme)]" />
                Quest Roadmap
              </h2>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">From Rookie to Master status</p>
            </div>
            <div className="flex flex-col md:flex-row items-center gap-3">
              <button
                onClick={() => setShowTrophyModal(true)}
                className="bg-yellow-400 text-white px-5 py-2.5 rounded-[1.25rem] flex items-center gap-2 shadow-xl shadow-yellow-400/20 hover:brightness-110 active:scale-95 transition-all font-black text-[9px] uppercase tracking-widest"
              >
                <Trophy className="w-3.5 h-3.5" />
                Hall of Trophies
              </button>
            </div>
          </div>

          {/* Roadmap Timeline */}
          <div className="relative mb-6 px-4">
            <div className="absolute top-1/2 left-0 w-full h-1 bg-slate-100 -translate-y-1/2" />
            <div
              className="absolute top-1/2 left-0 h-1 bg-[var(--primary-theme)] -translate-y-1/2 transition-all duration-1000 shadow-[0_0_15px_rgba(255,184,0,0.5)]"
              style={{ width: `${Math.min(100, ((profile?.level || 1) / 50) * 100)}%` }}
            />

            <div className="flex justify-between items-center relative z-10">
              {[
                { lvl: 1, label: 'ROOKIE', icon: '🔥' },
                { lvl: 5, label: 'SCOUT', icon: '📍' },
                { lvl: 10, label: 'VETERAN', icon: '🎖️' },
                { lvl: 25, label: 'ELITE', icon: '⚡' },
                { lvl: 50, label: 'MASTER', icon: '👑' }
              ].map((milestone) => (
                <div key={milestone.lvl} className="flex flex-col items-center">
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center text-sm sm:text-lg shadow-lg transition-all duration-500 ${(profile?.level || 1) >= milestone.lvl
                      ? 'bg-[var(--primary-theme)] text-white scale-110'
                      : 'bg-white border-2 border-slate-100 text-slate-300'
                    }`}>
                    {milestone.icon}
                  </div>
                  <div className="mt-1.5 text-center">
                    <p className={`font-mono text-[7px] sm:text-[9px] font-black tracking-widest ${(profile?.level || 1) >= milestone.lvl ? 'text-slate-900' : 'text-slate-300'}`}>
                      LVL {milestone.lvl}
                    </p>
                    <p className={`text-[6px] sm:text-[7px] font-black uppercase tracking-tighter mt-0.5 ${(profile?.level || 1) >= milestone.lvl ? 'text-[var(--primary-theme)]' : 'text-slate-300'}`}>
                      {milestone.label}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* XP Rewards Guide */}
          <div className="mt-6 pt-6 border-t border-slate-100 relative z-10">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">How to Earn XP & Level Up</h3>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2 md:gap-2.5 w-full">
              {[
                {
                  title: 'Join Alliance',
                  xp: '+50 XP',
                  desc: "Share & celebrate today's holiday directly with your friends.",
                  icon: '🤝',
                  color: 'from-emerald-500/10 to-teal-500/10 text-teal-600 border-teal-500/10'
                },
                {
                  title: 'Daily Trivia',
                  xp: '+10 to +30 XP',
                  desc: "Answer today's trivia (+10 base, +20 for correct).",
                  icon: '🧠',
                  color: 'from-indigo-500/10 to-purple-500/10 text-indigo-600 border-indigo-500/10'
                },
                {
                  title: 'Social Sharing',
                  xp: '+25 XP',
                  desc: 'Share a holiday, custom card, or a community moment.',
                  icon: '📣',
                  color: 'from-sky-500/10 to-blue-500/10 text-sky-600 border-sky-500/10'
                },
                {
                  title: 'Set Reminder',
                  xp: '+10 XP',
                  desc: 'Create email or in-app reminders for upcoming holidays.',
                  icon: '🔔',
                  color: 'from-amber-500/10 to-orange-500/10 text-amber-600 border-amber-500/10'
                },
                {
                  title: 'Daily Streak',
                  xp: '+10 XP',
                  desc: 'Keep a daily login streak to gain recurring rewards.',
                  icon: '🔥',
                  color: 'from-rose-500/10 to-red-500/10 text-rose-600 border-rose-500/10'
                }
              ].map((item, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-2xl bg-gradient-to-br ${item.color} border flex flex-col justify-between hover:scale-[1.02] hover:shadow-lg transition-all duration-300 group ${idx === 4 ? 'col-span-2 md:col-span-1' : ''
                    }`}
                >
                  <div className="flex flex-col h-full justify-between">
                    <div>
                      <div className="flex justify-between items-start mb-1.5">
                        <span className="text-lg">{item.icon}</span>
                        <span className="text-[8px] font-black tracking-wider uppercase px-1.5 py-0.5 bg-white/80 rounded-md shadow-sm border border-black/5 font-mono">
                          {item.xp}
                        </span>
                      </div>
                      <h4 className="font-black text-slate-900 text-[10px] mb-0.5 uppercase tracking-tight">{item.title}</h4>
                      <p className="text-[9px] text-slate-500 font-bold leading-normal">{item.desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* National Day Banner Pro Maker */}
        <BannerMaker />

        {/* National Day Photo Booth */}
        <PhotoBooth />

      </div>

      {/* Hall of Trophies Modal */}
      <AnimatePresence>
        {showTrophyModal && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 40 }}
              className="bg-white rounded-[4rem] shadow-2xl w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col relative"
            >
              <div className="absolute top-0 left-0 w-full h-3 bg-gradient-to-r from-yellow-400 via-orange-500 to-yellow-600" />
              <button
                onClick={() => setShowTrophyModal(false)}
                className="absolute top-8 right-8 z-50 p-3 bg-white/80 backdrop-blur shadow-sm hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
                title="Close Gallery"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="p-8 md:p-12 overflow-y-auto custom-scrollbar">
                <AchievementGallery stats={profile?.stats || { streak: 0, alliances: 0, shares: 0, reminders: 0 }} />
              </div>

              <div className="p-8 bg-slate-50 border-t border-slate-100 flex justify-center">
                <button
                  onClick={() => setShowTrophyModal(false)}
                  className="px-12 py-5 bg-slate-900 text-white rounded-[2rem] font-black text-xs uppercase tracking-widest hover:brightness-110 active:scale-95 transition-all shadow-xl"
                >
                  Return to Quest
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Modal Integration */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white p-10 lg:p-12 rounded-[3.5rem] shadow-2xl w-full max-w-sm relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-[var(--primary-theme)]" />
              <button
                onClick={() => setShowShareModal(false)}
                className="absolute top-8 right-8 p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-yellow-400/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Share2 className="w-8 h-8 text-yellow-500" />
                </div>
                <h3 className="text-2xl font-black text-slate-900 uppercase">Spread the Joy</h3>
                <p className="text-xs text-slate-400 font-bold uppercase mt-1 tracking-widest">Gain +25 XP per share</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => handleShare('twitter')}
                  className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-slate-900 transition-all group"
                >
                  <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white font-black text-lg group-hover:scale-110 transition-transform">X</div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Twitter</span>
                </button>
                <button
                  onClick={() => handleShare('facebook')}
                  className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-[#1877F2] transition-all group"
                >
                  <div className="w-10 h-10 bg-[#1877F2] rounded-xl flex items-center justify-center text-white font-black text-lg group-hover:scale-110 transition-transform">f</div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Facebook</span>
                </button>
                <button
                  onClick={() => handleShare('whatsapp')}
                  className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-[#25D366] transition-all group"
                >
                  <div className="w-10 h-10 bg-[#25D366] rounded-xl flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                    <MessageCircle className="w-7 h-7 fill-current" />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">WhatsApp</span>
                </button>
                <button
                  onClick={() => handleShare('copy')}
                  className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-indigo-500 transition-all group"
                >
                  <div className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                    <LinkIcon className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-black uppercase tracking-widest">Copy Link</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* User Settings Modal */}
      <AnimatePresence>
        {showEditProfileModal && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white p-6 sm:p-10 md:p-12 rounded-[2rem] sm:rounded-[3.5rem] shadow-2xl w-full max-w-2xl relative overflow-y-auto overflow-x-hidden max-h-[92vh] sm:max-h-[90vh] my-auto scrollbar-none"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-indigo-600" />
              <button
                onClick={() => setShowEditProfileModal(false)}
                className="absolute top-4 right-4 sm:top-6 sm:right-6 md:top-8 md:right-8 p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
              >
                <X className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>

              <div className="mb-6 sm:mb-8">
                <h3 className="text-xl sm:text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tight flex items-center gap-3">
                  <User className="w-6 h-6 sm:w-8 sm:h-8 text-indigo-600" />
                  User Profile
                </h3>
                <p className="text-[10px] sm:text-xs text-slate-400 font-bold uppercase mt-1 tracking-widest">Personalize your quest identity</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                <div className="space-y-4 sm:space-y-5">
                  <div>
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2 block">Display Name</label>
                    <input
                      value={displayName}
                      onChange={e => setDisplayName(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-4 py-3 sm:px-6 sm:py-4 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Quest Name"
                    />
                  </div>

                  <div className="relative">
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2 block">City / Origin</label>
                    <input
                      value={city}
                      onChange={e => {
                        const val = e.target.value;
                        setCity(val);
                        if (val.trim().length >= 2) {
                          const filtered = POPULAR_CITIES.filter(c =>
                            c.toLowerCase().includes(val.toLowerCase())
                          ).slice(0, 5);
                          setCitySuggestions(filtered);
                          setShowCitySuggestions(true);
                        } else {
                          setCitySuggestions([]);
                          setShowCitySuggestions(false);
                        }
                      }}
                      onFocus={() => {
                        if (city.trim().length >= 2) {
                          const filtered = POPULAR_CITIES.filter(c =>
                            c.toLowerCase().includes(city.toLowerCase())
                          ).slice(0, 5);
                          setCitySuggestions(filtered);
                          setShowCitySuggestions(true);
                        }
                      }}
                      onBlur={() => {
                        // Delay slightly so that clicking a suggestion works before blur fires
                        setTimeout(() => setShowCitySuggestions(false), 200);
                      }}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-4 py-3 sm:px-6 sm:py-4 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                      placeholder="Your City"
                    />
                    <AnimatePresence>
                      {showCitySuggestions && citySuggestions.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -10 }}
                          className="absolute left-0 right-0 mt-1 bg-white border border-slate-200/80 rounded-2xl shadow-xl z-50 overflow-hidden max-h-48 overflow-y-auto"
                        >
                          {citySuggestions.map((suggestion, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setCity(suggestion);
                                setCitySuggestions([]);
                                setShowCitySuggestions(false);
                              }}
                              className="w-full text-left px-4 py-2.5 hover:bg-slate-50 text-[11px] font-bold text-slate-800 border-b border-slate-50 last:border-none transition-colors flex items-center gap-1.5"
                            >
                              <span className="text-slate-400">📍</span> {suggestion}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <div>
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2 block">Birthday</label>
                    <input
                      type="date"
                      value={birthday}
                      onChange={e => setBirthday(e.target.value)}
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-4 py-3 sm:px-6 sm:py-4 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-4 sm:space-y-5">
                  <div>
                    <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2 block">Hobbies</label>
                    <div className="flex flex-wrap gap-1.5 mb-3 min-h-[60px] max-h-[120px] overflow-y-auto p-3 bg-slate-50 rounded-2xl border-2 border-slate-100">
                      {hobbies.length > 0 ? hobbies.map((h, i) => (
                        <span key={`hobby-${h}-${i}`} className="bg-white text-slate-900 px-2.5 py-1 rounded-xl text-[10px] font-black flex items-center gap-1.5 shadow-sm border border-slate-100">
                          {h}
                          <button onClick={() => removeHobby(h)} className="text-slate-300 hover:text-rose-500 transition-colors">
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      )) : (
                        <span className="text-[10px] font-bold text-slate-300 italic">No hobbies added yet...</span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={newHobby}
                        onChange={e => setNewHobby(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && addHobby()}
                        className="flex-grow min-w-0 bg-slate-50 border-2 border-slate-100 rounded-2xl px-4 py-3 sm:px-6 sm:py-4 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                        placeholder="Add hobby..."
                      />
                      <button
                        onClick={addHobby}
                        className="bg-indigo-600 text-white p-3 sm:p-4 rounded-2xl hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-600/20 flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {pushStatus.supported && (
                <div className="mt-6 pt-6 border-t border-slate-100">
                  <label className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1.5 sm:mb-2 block">Push Alerts (Web & Mobile)</label>
                  <div className="bg-slate-50 border-2 border-slate-100 rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-black text-slate-900 uppercase">Status: <span className={pushStatus.permission === 'granted' ? 'text-emerald-500' : 'text-amber-500'}>{pushStatus.permission.toUpperCase()}</span></p>
                        <p className="text-[10px] text-slate-400 font-bold leading-tight mt-0.5">Receive reminders directly on this device.</p>
                      </div>
                      {pushStatus.permission !== 'granted' && (
                        <button
                          type="button"
                          onClick={handleEnablePush}
                          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-md shadow-indigo-600/10 cursor-pointer"
                        >
                          Enable
                        </button>
                      )}
                    </div>
                    {pushStatus.permission === 'granted' && pushStatus.token && (
                      <button
                        type="button"
                        onClick={handleSendTestPush}
                        disabled={testPushLoading}
                        className="w-full py-2.5 bg-slate-900 hover:bg-indigo-650 text-white rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        {testPushLoading ? 'Sending...' : 'Send Test Push Notification'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-6 sm:mt-8 md:mt-10 flex gap-3 sm:gap-4">
                <button
                  onClick={() => setShowEditProfileModal(false)}
                  className="flex-1 py-3.5 sm:py-4.5 bg-slate-100 text-slate-500 rounded-2xl sm:rounded-3xl font-black text-[10px] sm:text-[11px] uppercase tracking-widest hover:bg-slate-200 transition-all active:scale-95"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveProfile}
                  disabled={isSaving}
                  className="flex-[2] py-3.5 sm:py-4.5 bg-indigo-600 text-white rounded-2xl sm:rounded-3xl font-black text-[10px] sm:text-[11px] uppercase tracking-widest shadow-xl shadow-indigo-600/20 hover:brightness-110 transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSaving ? 'Synchronizing...' : 'Save Profile'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* App Settings Modal */}
      <SettingsModal 
        isOpen={showAppSettingsModal} 
        onClose={() => setShowAppSettingsModal(false)} 
        onOpenCoinShop={() => setShowCoinShop(true)}
      />

      <AnimatePresence>
        {showEventModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white p-10 rounded-[3rem] shadow-2xl w-full max-w-md relative"
            >
              <button onClick={() => setShowEventModal(false)} className="absolute top-8 right-8 text-slate-400 hover:text-slate-900"><X /></button>
              <h3 className="text-2xl font-black text-slate-900 mb-8">Add Celebration</h3>

              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Event Name</label>
                  <input
                    value={newEvent.name}
                    onChange={e => setNewEvent({ ...newEvent, name: e.target.value })}
                    placeholder="E.g. Mom's 60th Birthday"
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-rose-500 transition-all font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Date</label>
                  <input
                    type="date"
                    value={newEvent.date}
                    onChange={e => setNewEvent({ ...newEvent, date: e.target.value })}
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-rose-500 transition-all font-bold"
                  />
                </div>

                <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-2xl">
                  <input
                    type="checkbox"
                    id="isRecurring"
                    checked={newEvent.isRecurring}
                    onChange={e => setNewEvent({ ...newEvent, isRecurring: e.target.checked })}
                    className="w-5 h-5 rounded border-slate-300 text-rose-500 focus:ring-rose-500"
                  />
                  <label htmlFor="isRecurring" className="text-xs font-black text-slate-700 uppercase tracking-wider cursor-pointer">
                    Yearly Event (Add up to 2030)
                  </label>
                </div>

                <button
                  onClick={handleAddEvent}
                  disabled={isSaving}
                  className="w-full py-5 bg-rose-500 text-white rounded-2xl font-black shadow-xl shadow-rose-500/20 hover:-translate-y-1 transition-all disabled:opacity-50"
                >
                  {isSaving ? 'Creating...' : 'Create Celebration'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Reminder Modal for Personal Events */}
      <AnimatePresence>
        {selectedEventForReminder && (
          <ReminderModal
            holiday={{
              id: selectedEventForReminder.id,
              name: selectedEventForReminder.name,
              date: selectedEventForReminder.date,
              description: `Your personal ${selectedEventForReminder.type} celebration!`,
              categories: [selectedEventForReminder.type],
              isPersonal: true
            }}
            onClose={() => setSelectedEventForReminder(null)}
          />
        )}
      </AnimatePresence>

      {/* Edit Event Modal */}
      <AnimatePresence>
        {editingEvent && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white p-10 rounded-[3rem] shadow-2xl w-full max-w-md relative"
            >
              <button onClick={() => setEditingEvent(null)} className="absolute top-8 right-8 text-slate-400 hover:text-slate-900"><X /></button>
              <h3 className="text-2xl font-black text-slate-900 mb-8">Edit Celebration</h3>

              <div className="space-y-6">
                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Event Name</label>
                  <input
                    value={editingEvent.name}
                    onChange={e => setEditingEvent({ ...editingEvent, name: e.target.value })}
                    placeholder="E.g. Mom's 60th Birthday"
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-rose-500 transition-all font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 block">Date</label>
                  <input
                    type="date"
                    value={editingEvent.date}
                    onChange={e => setEditingEvent({ ...editingEvent, date: e.target.value })}
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-rose-500 transition-all font-bold"
                  />
                </div>

                <button
                  onClick={handleUpdateEvent}
                  disabled={isSaving}
                  className="w-full py-5 bg-indigo-600 text-white rounded-2xl font-black shadow-xl shadow-indigo-600/20 hover:-translate-y-1 transition-all disabled:opacity-50"
                >
                  {isSaving ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Admin Portal Modal */}
      <AnimatePresence>
        {showAdminModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAdminModal(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="relative bg-slate-50 w-full max-w-6xl h-[90vh] overflow-hidden rounded-[2.5rem] border-4 border-white shadow-2xl flex flex-col z-10"
            >
              {/* Modal Header */}
              <div className="flex justify-between items-center px-8 py-5 bg-white border-b border-slate-100 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-500 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-500/20">
                    <Shield className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-slate-900 tracking-tight uppercase">Platform Administration</h2>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Master Control Interface</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAdminModal(false)}
                  className="p-3 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded-2xl transition-all"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body / Scrollable Content */}
              <div className="flex-1 overflow-y-auto p-8">
                <AdminDashboard />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Coin Shop Modal */}
      <AnimatePresence>
        {showCoinShop && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 w-full max-w-4xl h-[80vh] relative shadow-2xl overflow-hidden">
              <button
                onClick={() => setShowCoinShop(false)}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-white bg-slate-950 rounded-full border border-slate-800/80 transition-colors z-[130]"
              >
                <X className="w-4 h-4" />
              </button>
              <CoinShop onClose={() => setShowCoinShop(false)} />
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Personal Event Share Modal */}
      {sharePersonalEvent && (
        <ShareModal
          isOpen={!!sharePersonalEvent}
          onClose={() => setSharePersonalEvent(null)}
          shareUrl={`${window.location.origin}/?sharedEvent=${encodeURIComponent(sharePersonalEvent.name)}&date=${sharePersonalEvent.date}&type=${sharePersonalEvent.type}`}
          shareText={`Join me in celebrating "${sharePersonalEvent.name}" on ${formatToMMDDYYYY(sharePersonalEvent.date)}! Track it on National Day Quest.`}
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
