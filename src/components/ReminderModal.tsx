import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Bell, X, Calendar, Mail, BellRing, CheckCircle2, Smartphone } from 'lucide-react';
import { Holiday } from '../types';
import { setReminder, getUserReminders, deleteReminder, Reminder } from '../services/reminderService';
import { useAuth } from '../context/AuthContext';
import { addXP, XP_REWARDS } from '../services/xpService';
import { requestPushPermissionAndRegister, checkPushNotificationSupport } from '../services/pushNotificationService';

interface ReminderModalProps {
  holiday: Holiday;
  onClose: () => void;
}

export const ReminderModal: React.FC<ReminderModalProps> = ({ holiday, onClose }) => {
  const { user } = useAuth();
  const [daysBefore, setDaysBefore] = useState(0);
  const [selectedTypes, setSelectedTypes] = useState<Set<'email' | 'in-app' | 'push'>>(new Set());
  const [initialReminders, setInitialReminders] = useState<Reminder[]>([]);
  const [initialTypes, setInitialTypes] = useState<Map<'email' | 'in-app' | 'push', string>>(new Map());
  const [loading, setLoading] = useState(false);
  const [loadingReminders, setLoadingReminders] = useState(true);
  const [success, setSuccess] = useState(false);

  const isUpcoming = (() => {
    const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    return holiday.date >= todayEST;
  })();

  useEffect(() => {
    async function loadActiveReminders() {
      if (!user) {
        setLoadingReminders(false);
        return;
      }
      try {
        const active = await getUserReminders();
        const holidayActive = active.filter(r => r.holidayName === holiday.name && r.date === holiday.date && r.status === 'active');
        const typesMap = new Map<'email' | 'in-app' | 'push', string>();
        const sel = new Set<'email' | 'in-app' | 'push'>();
        
        holidayActive.forEach(r => {
          typesMap.set(r.type, r.id);
          sel.add(r.type);
          setDaysBefore(r.remindDaysBefore || 0);
        });

        setInitialReminders(holidayActive);
        setInitialTypes(typesMap);
        setSelectedTypes(sel);
      } catch (err) {
        console.error("Error loading active reminders:", err);
      } finally {
        setLoadingReminders(false);
      }
    }
    loadActiveReminders();
  }, [user, holiday.name, holiday.date]);

  const toggleType = (typeVal: 'email' | 'in-app' | 'push') => {
    const next = new Set(selectedTypes);
    if (next.has(typeVal)) {
      next.delete(typeVal);
    } else {
      next.add(typeVal);
    }
    setSelectedTypes(next);
  };

  const handleSetReminder = async () => {
    if (!user || !isUpcoming) return;
    setLoading(true);
    try {
      const typesToSet: ('email' | 'in-app' | 'push')[] = [];
      const typesToDelete: string[] = [];

      for (const [typeVal, id] of initialTypes.entries()) {
        if (!selectedTypes.has(typeVal)) {
          typesToDelete.push(id);
        } else {
          const existingRem = initialReminders.find(r => r.id === id);
          if (existingRem && existingRem.remindDaysBefore !== daysBefore) {
            typesToDelete.push(id);
            typesToSet.push(typeVal);
          }
        }
      }

      for (const typeVal of selectedTypes) {
        if (!initialTypes.has(typeVal)) {
          typesToSet.push(typeVal);
        }
      }

      for (const id of typesToDelete) {
        await deleteReminder(id);
      }

      for (const typeVal of typesToSet) {
        if (typeVal === 'push') {
          const support = await checkPushNotificationSupport();
          let token = support.token;
          if (support.permission !== 'granted') {
            token = await requestPushPermissionAndRegister(user?.uid || 'guest');
            if (!token) {
              throw new Error('Push permission is required to enable Push Alerts.');
            }
          }

          // If this is a same-day reminder for an event happening TODAY, and the user is a guest,
          // trigger the push immediately from the client.
          // Safari iOS does not properly format en-CA, so we parse en-US manually to get YYYY-MM-DD
          const nyDateStr = new Date().toLocaleDateString("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
          const [nyM, nyD, nyY] = nyDateStr.split("/");
          const isActuallyToday = holiday.date === `${nyY}-${nyM}-${nyD}`;
          if (daysBefore === 0 && token && isActuallyToday) {
            const isGuest = !user || user.isAnonymous;
            if (isGuest) {
              const slug = holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
              const clickUrl = `https://nationaldayquest.com/${holiday.date}/${slug}`;
              setTimeout(() => {
                fetch('https://sendtestpushnotification-xtoctcag7q-uc.a.run.app', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    token,
                    title: `🎉 Today is ${holiday.name}!`,
                    body: `It's ${holiday.name} — open the app to complete your quest and earn XP!`,
                    url: clickUrl
                  })
                }).catch(console.error);
              }, 5000);
            }
          }
        }

        await setReminder(holiday, daysBefore, typeVal);

        if (!initialTypes.has(typeVal)) {
          if (user?.uid && !holiday.isPersonal) {
            await addXP(user.uid, XP_REWARDS.PREPAREDNESS, 'reminders');
          }
        }
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 2000);
    } catch (error: any) {
      console.error("Error setting reminders:", error);
      alert(error.message || "Failed to save reminders");
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
    >
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: "spring", damping: 25, stiffness: 350 }}
        className="relative w-full max-w-md bg-white rounded-[2rem] shadow-2xl p-8 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {!isUpcoming ? (
          <div className="text-center py-12">
            <h3 className="text-xl font-black text-slate-900 mb-4 uppercase">Passed Event</h3>
            <p className="text-slate-500 font-bold mb-8">This celebration has already passed for this year. You can only set reminders for future dates!</p>
            <button
              onClick={onClose}
              className="px-8 py-4 bg-slate-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest"
            >
              Close
            </button>
          </div>
        ) : success ? (
          <div className="text-center py-12">
            <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-2">Reminders Updated!</h3>
            <p className="text-slate-500 font-bold">We'll alert you about {holiday.name} using your chosen methods.</p>
          </div>
        ) : loadingReminders ? (
          <div className="text-center py-12">
            <div className="w-10 h-10 border-4 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin mx-auto mb-4" />
            <p className="text-slate-500 font-bold">Loading reminder preferences...</p>
          </div>
        ) : (
          <>
            <div className="flex justify-between items-start mb-8">
              <div className="p-3 bg-indigo-50 rounded-2xl">
                <BellRing className="w-6 h-6 text-indigo-600" />
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-slate-100 rounded-xl transition-colors"
                aria-label="Close Reminder Modal"
              >
                <X className="w-6 h-6 text-slate-400" />
              </button>
            </div>

            <h3 className="text-2xl font-black text-slate-900 mb-2">Set Celebration Alert</h3>
            <p className="text-slate-500 font-bold mb-8">Choose when and how you want to be reminded about <span className="text-indigo-600">{holiday.name}</span>.</p>

            <div className="space-y-6">
              <div>
                <label className="text-xs font-black uppercase text-slate-400 tracking-widest mb-4 block">When to remind me?</label>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Morning of Holiday', val: 0 },
                    { label: '1 Day Before', val: 1 },
                    { label: '2 Days Before', val: 2 },
                    { label: '1 Week Before', val: 7 },
                    { label: '1 Day After', val: -1 },
                  ].map(opt => (
                    <button
                      key={opt.val}
                      onClick={() => setDaysBefore(opt.val)}
                      className={`py-3 px-4 rounded-xl border-2 font-black text-sm transition-all ${daysBefore === opt.val
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-600'
                          : 'border-slate-100 text-slate-500 hover:border-slate-200'
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-black uppercase text-slate-400 tracking-widest mb-4 block">Delivery Method</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => toggleType('in-app')}
                    className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 font-black text-xs transition-all ${selectedTypes.has('in-app')
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-600'
                        : 'border-slate-100 text-slate-500 hover:border-slate-200'
                      }`}
                  >
                    <Bell className="w-4 h-4" />
                    In-App Alert
                  </button>
                  <button
                    onClick={() => toggleType('email')}
                    className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 font-black text-xs transition-all ${selectedTypes.has('email')
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-600'
                        : 'border-slate-100 text-slate-500 hover:border-slate-200'
                      }`}
                  >
                    <Mail className="w-4 h-4" />
                    Email Alert
                  </button>
                  <button
                    onClick={() => toggleType('push')}
                    className={`flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 font-black text-xs transition-all ${selectedTypes.has('push')
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-600'
                        : 'border-slate-100 text-slate-500 hover:border-slate-200'
                      }`}
                  >
                    <Smartphone className="w-4 h-4" />
                    Push Alert
                  </button>
                </div>
              </div>

              <button
                disabled={loading}
                onClick={handleSetReminder}
                className="w-full py-5 bg-slate-900 text-white rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-indigo-600 transition-all shadow-xl flex items-center justify-center gap-3"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Calendar className="w-4 h-4" />
                    SAVE REMINDER
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
};
