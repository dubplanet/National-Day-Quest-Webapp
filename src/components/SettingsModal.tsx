import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { X, Sun, Moon, Bell, Smartphone, Send, ShieldAlert, Sparkles, CheckCircle2, Share, Coins } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { checkPushNotificationSupport, requestPushPermissionAndRegister, PushStatus } from '../services/pushNotificationService';
import { doc, updateDoc, arrayRemove } from 'firebase/firestore';
import { db } from '../lib/firebase';

// Detect iOS environment
function getIOSPushState(): 'ok' | 'needs-safari' | 'needs-install' | 'not-ios' {
  if (typeof window === 'undefined') return 'not-ios';
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (!isIOS && !isIPadOS) return 'not-ios';

  const isNonSafari = /CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(ua);
  if (isNonSafari) return 'needs-safari';

  const isStandalone = (window.navigator as any).standalone === true
    || window.matchMedia('(display-mode: standalone)').matches;
  if (!isStandalone) return 'needs-install';

  return 'ok';
}


interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCoinShop?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, onOpenCoinShop }) => {
  const { user } = useAuth();
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [pushStatus, setPushStatus] = useState<PushStatus>({ supported: false, permission: 'prompt', token: null });
  const [isNotificationsEnabled, setIsNotificationsEnabled] = useState(false);
  const [testPushLoading, setTestPushLoading] = useState(false);
  const [testPushResult, setTestPushResult] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [iosPushState] = useState(() => getIOSPushState());

  // Sync notifications toggle state with actual status
  useEffect(() => {
    setIsNotificationsEnabled(pushStatus.permission === 'granted' && !!pushStatus.token);
  }, [pushStatus]);

  // Sync initial theme
  useEffect(() => {
    const isDark = document.documentElement.classList.contains('theme-dark');
    setIsDarkMode(isDark);

    const handleThemeChangeEvt = (e: Event) => {
      const customEvent = e as CustomEvent<{ isDark: boolean }>;
      setIsDarkMode(customEvent.detail.isDark);
    };

    window.addEventListener('theme-changed', handleThemeChangeEvt);
    return () => {
      window.removeEventListener('theme-changed', handleThemeChangeEvt);
    };
  }, []);

  // Check Push Notification status on mount and when modal opens
  useEffect(() => {
    if (isOpen) {
      checkPushNotificationSupport().then(status => {
        setPushStatus(status);
      });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle Theme Toggle
  const handleThemeToggle = () => {
    const nextDark = !isDarkMode;
    setIsDarkMode(nextDark);
    
    if (nextDark) {
      document.body.classList.add('theme-dark');
      document.body.classList.remove('theme-light');
      document.documentElement.classList.add('theme-dark');
      document.documentElement.classList.remove('theme-light');
      localStorage.setItem('agps-theme', 'dark');
    } else {
      document.body.classList.add('theme-light');
      document.body.classList.remove('theme-dark');
      document.documentElement.classList.add('theme-light');
      document.documentElement.classList.remove('theme-dark');
      localStorage.setItem('agps-theme', 'light');
    }

    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { isDark: nextDark } }));
  };

  // Handle Push Notification switch
  const handlePushToggle = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user) return;
    const enable = e.target.checked;
    
    // Set optimistically so toggle switch shows checked state immediately
    setIsNotificationsEnabled(enable);

    if (enable) {
      try {
        const token = await requestPushPermissionAndRegister(user.uid);
        const status = await checkPushNotificationSupport();
        setPushStatus(status);
        if (token) {
          setTestPushResult({ message: 'Push notifications enabled successfully!', type: 'success' });
        } else {
          setIsNotificationsEnabled(false);
          const msg = Notification.permission === 'granted'
            ? 'Token registration failed. Please try again.'
            : 'Permission was not granted.';
          setTestPushResult({ message: msg, type: 'error' });
        }
      } catch (err: any) {
        console.error(err);
        setIsNotificationsEnabled(false);
        setTestPushResult({ message: `Error: ${err.message || err}`, type: 'error' });
      }
    } else {
      // Disable push notification logic
      try {
        const tokenWeb = localStorage.getItem('fcm_token_web');
        const tokenMobile = localStorage.getItem('fcm_token_mobile');
        
        if (user && !user.uid.startsWith('guest_')) {
          const userRef = doc(db, 'users', user.uid);
          if (tokenWeb) {
            await updateDoc(userRef, {
              pushTokens: arrayRemove(tokenWeb)
            });
          }
          if (tokenMobile) {
            await updateDoc(userRef, {
              pushTokens: arrayRemove(tokenMobile)
            });
          }
        }
        
        localStorage.removeItem('fcm_token_web');
        localStorage.removeItem('fcm_token_mobile');
        
        const status = await checkPushNotificationSupport();
        setPushStatus(status);
        setTestPushResult({ message: 'Push notifications disabled for this device.', type: 'success' });
      } catch (err) {
        console.error(err);
        setIsNotificationsEnabled(true); // Revert on failure
        setTestPushResult({ message: 'Error disabling push notifications.', type: 'error' });
      }
    }

    setTimeout(() => setTestPushResult(null), 4000);
  };

  // Send Test Push Alert
  const handleSendTestPush = async () => {
    if (!user || !pushStatus.token) return;
    setTestPushLoading(true);
    setTestPushResult(null);
    try {
      const response = await fetch('https://us-central1-my-project-1491456266657.cloudfunctions.net/sendTestPushNotification', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          token: pushStatus.token,
          title: '🔔 Test Notification 🔔',
          body: 'It works! You are ready to receive National Day alerts on this device.'
        })
      });
      if (response.ok) {
        setTestPushResult({ message: '✅ Sent! Check your Android status bar for the notification icon — it may take a few seconds to arrive.', type: 'success' });
      } else {
        const errorText = await response.text();
        setTestPushResult({ message: `Failed to send test push: ${errorText}`, type: 'error' });
      }
    } catch (err: any) {
      setTestPushResult({ message: `Error sending test push: ${err.message}`, type: 'error' });
    } finally {
      setTestPushLoading(false);
      setTimeout(() => setTestPushResult(null), 8000);
    }
  };


  const isRegistered = pushStatus.permission === 'granted' && !!pushStatus.token;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
      />

      {/* Modal Content */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: "spring", damping: 25, stiffness: 350 }}
        className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-[2.5rem] shadow-2xl p-8 overflow-hidden transition-colors duration-300"
        onClick={e => e.stopPropagation()}
      >
        {/* Glow Effects */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-indigo-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-pink-500/10 rounded-full blur-3xl" />

        <div className="flex justify-between items-start mb-6 relative z-10">
          <div className="p-3 bg-indigo-50 dark:bg-slate-800 rounded-2xl">
            <Sparkles className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <button
            onClick={onClose}
            className="p-2.5 hover:bg-slate-55 hover:dark:bg-slate-800 rounded-xl transition-colors text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <h3 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-tight mb-1 relative z-10">
          Preferences & Settings
        </h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mb-8 relative z-10">
          Tailor your questing experience
        </p>

        <div className="space-y-6 relative z-10">
          {/* Theme Switch Section */}
          <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-100/50 dark:border-slate-800/50 transition-all">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-xl">
                {isDarkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </div>
              <div className="text-left">
                <span className="block text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
                  Theme Appearance
                </span>
                <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">
                  {isDarkMode ? 'Dark Mode Active' : 'Light Mode Active'}
                </span>
              </div>
            </div>
            
            {/* Toggle Switch */}
            <button
              onClick={handleThemeToggle}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isDarkMode ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
              }`}
              role="switch"
              aria-checked={isDarkMode}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  isDarkMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Treasure Shop Section */}
          {onOpenCoinShop && (
            <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-100/50 dark:border-slate-800/50 transition-all">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-500/10 text-amber-500 rounded-xl">
                  <Coins className="w-5 h-5 animate-pulse" />
                </div>
                <div className="text-left">
                  <span className="block text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
                    Oasis Treasure Shop
                  </span>
                  <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">
                    Unleash custom styles & boosts
                  </span>
                </div>
              </div>
              
              <button
                onClick={() => {
                  onClose();
                  onOpenCoinShop();
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 cursor-pointer shadow-md shadow-amber-500/10"
              >
                Open Shop
              </button>
            </div>
          )}

          {/* Push Notification Section */}
          <div className="flex flex-col gap-4 p-4 bg-slate-50 dark:bg-slate-850 rounded-2xl border border-slate-100/50 dark:border-slate-800/50 transition-all">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-500/10 text-indigo-500 rounded-xl animate-pulse">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="text-left">
                  <span className="block text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
                    Push Notifications
                  </span>
                  <span className="block text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider mt-0.5">
                    {pushStatus.supported 
                      ? `Status: ${pushStatus.permission.toUpperCase()}`
                      : 'Not supported on device'}
                  </span>
                </div>
              </div>

              {pushStatus.supported && (
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isNotificationsEnabled}
                    onChange={handlePushToggle}
                    className="sr-only peer"
                    disabled={pushStatus.permission === 'denied' && !isNotificationsEnabled}
                  />
                  <div className={`w-12 h-7 rounded-full transition-colors duration-200 ${
                    isNotificationsEnabled ? 'bg-indigo-600' : 'bg-slate-200 dark:bg-slate-700'
                  } peer-focus:outline-none relative`}>
                    <div className={`absolute top-0.5 left-0.5 bg-white w-6 h-6 rounded-full transition-transform duration-200 shadow ${
                      isNotificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`} />
                  </div>
                </label>
              )}
            </div>

            {pushStatus.supported && pushStatus.permission === 'denied' && (
              <div className="flex gap-2 items-start bg-rose-500/15 border border-rose-500/20 p-3.5 rounded-xl">
                <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold uppercase leading-normal tracking-wide">
                  Notifications are blocked. Please reset site permissions in your browser or device settings to enable alerts.
                </p>
              </div>
            )}

            {/* iOS: Non-Safari browser warning */}
            {iosPushState === 'needs-safari' && (
              <div className="flex gap-2 items-start bg-orange-500/15 border border-orange-500/20 p-3.5 rounded-xl">
                <ShieldAlert className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-orange-600 dark:text-orange-400 font-black uppercase tracking-wide mb-1">
                    Safari Required on iPhone
                  </p>
                  <p className="text-[10px] text-orange-600/80 dark:text-orange-400/80 font-semibold leading-snug">
                    Chrome & Firefox on iPhone don't support web push. Open this site in <span className="font-black">Safari</span>, then add it to your Home Screen to enable alerts.
                  </p>
                </div>
              </div>
            )}

            {/* iOS: Safari but not installed as PWA */}
            {iosPushState === 'needs-install' && (
              <div className="flex gap-2 items-start bg-indigo-500/15 border border-indigo-500/20 p-3.5 rounded-xl">
                <Share className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] text-indigo-600 dark:text-indigo-400 font-black uppercase tracking-wide mb-1">
                    Install App to Enable Push
                  </p>
                  <p className="text-[10px] text-indigo-600/80 dark:text-indigo-400/80 font-semibold leading-snug">
                    To receive daily Quest alerts on iPhone, tap <span className="font-black text-indigo-600 dark:text-indigo-400">Share</span> → <span className="font-black text-indigo-600 dark:text-indigo-400">Add to Home Screen</span>, then launch the app.
                  </p>
                </div>
              </div>
            )}


            {pushStatus.supported && isRegistered && (
              <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[9px] text-slate-400 dark:text-slate-500 font-bold uppercase">
                  Verify alerts are delivering correctly to this device:
                </p>
                <button
                  onClick={handleSendTestPush}
                  disabled={testPushLoading}
                  className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {testPushLoading ? (
                    <div className="w-3.5 h-3.5 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Test Push Notification
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Action Results / Feedback Status */}
          {testPushResult && (
            <div className={`flex items-center gap-3 p-3.5 rounded-xl border text-[11px] font-bold uppercase tracking-wide transition-all ${
              testPushResult.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-400'
            }`}>
              {testPushResult.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-rose-500" />
              )}
              <span>{testPushResult.message}</span>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
