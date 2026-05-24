import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Calendar, Shield, PartyPopper, LogIn, LogOut, Search, X, Flame, User, BellRing, Sparkles, Mail, UserPlus, Info, FileText, Sun, Moon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { signInWithGoogle, auth } from '../lib/firebase';
import { motion, AnimatePresence } from 'motion/react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { checkTodayReminders, markAsSent } from '../services/reminderService';
import { Toast } from './Toast';
import { getDailyThemeColor, triggerConfetti } from '../lib/utils';
import { getProfileTitle } from '../services/xpService';
import { THEMES } from '../services/coinService';
import { MagneticButton } from './MagneticButton';
import { SettingsDropdown } from './SettingsDropdown';

const CookieBanner = React.lazy(() => import('./CookieBanner'));
const CoinShop = React.lazy(() => import('./CoinShop').then(module => ({ default: module.CoinShop })));

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, isAdmin, logout } = useAuth();
  const { searchQuery, setSearchQuery } = useSearch();
  const location = useLocation();
  const [showSignInOptions, setShowSignInOptions] = React.useState(false);
  const [showEmailModal, setShowEmailModal] = React.useState(false);
  const [isSignUp, setIsSignUp] = React.useState(false);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [authLoading, setAuthLoading] = React.useState(false);
  const [activeToast, setActiveToast] = React.useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [themeColor, setThemeColor] = React.useState(getDailyThemeColor());
  const [xpAnimation, setXpAnimation] = React.useState<{ amount: number; id: number } | null>(null);
  const [showCoinShop, setShowCoinShop] = React.useState(false);
  const [isDarkMode, setIsDarkMode] = React.useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = React.useState(false);

  React.useEffect(() => {
    const checkTheme = () => {
      const isDark = document.documentElement.classList.contains('theme-dark');
      setIsDarkMode(isDark);
    };
    checkTheme();

    const handleThemeChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ isDark: boolean }>;
      setIsDarkMode(customEvent.detail.isDark);
    };

    window.addEventListener('theme-changed', handleThemeChange);
    window.addEventListener('storage', checkTheme);
    
    return () => {
      window.removeEventListener('theme-changed', handleThemeChange);
      window.removeEventListener('storage', checkTheme);
    };
  }, []);

  const toggleTheme = () => {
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

  React.useLayoutEffect(() => {
    // Set initial theme variable instantly on load
    document.documentElement.style.setProperty('--primary-theme', themeColor);
  }, [themeColor]);

  // Midnight flip & active theme listener logic
  React.useEffect(() => {
    if (profile?.activeTheme && profile.activeTheme !== 'default') {
      const selected = THEMES.find(t => t.id === profile.activeTheme);
      if (selected) {
        setThemeColor(selected.primaryColor);
        return;
      }
    }

    const updateTheme = () => {
      const newColor = getDailyThemeColor();
      if (newColor !== themeColor) {
        setThemeColor(newColor);
      }
    };

    const interval = setInterval(updateTheme, 1000); // Check every second for precision
    updateTheme();
    return () => clearInterval(interval);
  }, [profile?.activeTheme, themeColor]);

  React.useEffect(() => {
    // Remove static H1 once React hydration is complete to prevent multiple H1 issues
    const staticH1 = document.getElementById('static-seo-h1');
    if (staticH1) {
      staticH1.remove();
    }

    // Initial sync of theme - title is managed by Calendar component for SEO
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', 'National Day Quest');
    
    // Immediate check for midnight theme flip
    const initialColor = getDailyThemeColor();
    if (initialColor !== themeColor) {
      setThemeColor(initialColor);
      document.documentElement.style.setProperty('--primary-theme', initialColor);
    }
  }, []);

  React.useEffect(() => {
    if (!user) return;
    
    // Check reminders for notifications
    const checkReminders = async () => {
      try {
        const todayReminders = await checkTodayReminders();
        if (todayReminders.length > 0) {
          const names = todayReminders.map(r => r.holidayName).join(', ');
          setActiveToast({ 
            message: `Reminder: ${names} is coming up!`, 
            type: 'success' 
          });
          
          for (const r of todayReminders) {
            await markAsSent(r.id);
          }
        }
      } catch (error) {
        console.error("Reminder check failed:", error);
      }
    };

    checkReminders();
  }, [user]);

  React.useEffect(() => {
    const handleXPRewarded = (e: Event) => {
      const customEvent = e as CustomEvent<{ amount: number }>;
      const amount = customEvent.detail?.amount;
      if (typeof amount === 'number') {
        setXpAnimation({ amount, id: Math.random() });
        triggerConfetti();
      }
    };

    const handleOpenAuthModal = (e: Event) => {
      const customEvent = e as CustomEvent<{ showEmail?: boolean; isSignUp?: boolean }>;
      const showEmail = customEvent.detail?.showEmail ?? false;
      const isSignUpVal = customEvent.detail?.isSignUp ?? false;
      
      if (showEmail) {
        setShowEmailModal(true);
        setIsSignUp(isSignUpVal);
        setShowSignInOptions(false);
      } else {
        setShowSignInOptions(true);
      }
    };

    window.addEventListener('xp_rewarded', handleXPRewarded);
    window.addEventListener('open_auth_modal', handleOpenAuthModal);
    return () => {
      window.removeEventListener('xp_rewarded', handleXPRewarded);
      window.removeEventListener('open_auth_modal', handleOpenAuthModal);
    };
  }, []);

  React.useEffect(() => {
    if (xpAnimation) {
      const timer = setTimeout(() => {
        setXpAnimation(null);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [xpAnimation]);
  
  // Human Verification State
  const [verificationChallenge, setVerificationChallenge] = React.useState({ a: 0, b: 0, answer: '' });
  const [userAnswer, setUserAnswer] = React.useState('');

  const generateChallenge = () => {
    const a = Math.floor(Math.random() * 10) + 1;
    const b = Math.floor(Math.random() * 10) + 1;
    setVerificationChallenge({ a, b, answer: (a + b).toString() });
    setUserAnswer('');
  };

  React.useEffect(() => {
    if (showEmailModal && isSignUp) {
      generateChallenge();
    }
  }, [showEmailModal, isSignUp]);

  const handleGoogleSignIn = async () => {
    if (authLoading) return;
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithGoogle();
      setShowSignInOptions(false);
    } catch (err: any) {
      if (err.code !== 'auth/popup-closed-by-user') {
        setAuthError(err.message || 'Google authentication failed');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    
    if (isSignUp && userAnswer !== verificationChallenge.answer) {
      setAuthError('Human verification failed. Please try again.');
      generateChallenge();
      return;
    }

    setAuthLoading(true);
    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCredential.user, { displayName });
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
      setShowEmailModal(false);
      setShowSignInOptions(false);
      setEmail('');
      setPassword('');
      setDisplayName('');
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const navItems = [
    { name: 'Quests', path: '/', icon: Calendar },
    { name: 'About Us', path: '/about', icon: Info },
    { name: 'Contact Us', path: '/contact', icon: Mail },
    { name: 'Privacy Policy', path: '/privacy', icon: Shield },
    { name: 'Terms of Service', path: '/terms', icon: FileText },
    ...(isAdmin ? [{ name: 'Admin', path: '/admin', icon: Shield }] : []),
    ...(user ? [{ name: 'My Quests', path: '/profile', icon: User }] : []),
  ];

  const currentTheme = THEMES.find(t => t.id === (profile?.activeTheme || 'default')) || THEMES[0];

  return (
    <div className={`min-h-screen flex flex-col font-sans relative overflow-hidden transition-colors duration-500 ${currentTheme.bgClass} ${currentTheme.textClass}`}>
      {/* Ambient 3D Background Elements */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden flex justify-between">
        {/* Left Floating Element */}
        <motion.div 
          className="absolute top-[15%] -left-[10%] w-[35vw] h-[35vw] rounded-full bg-violet-500/10 blur-[120px]"
          animate={{ 
            y: [0, 80, 0],
            x: [0, 30, 0],
            scale: [1, 1.1, 1]
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
        />
        {/* Right Floating Element */}
        <motion.div 
          className="absolute top-[40%] -right-[10%] w-[30vw] h-[30vw] rounded-full bg-emerald-500/10 blur-[100px]"
          animate={{ 
            y: [0, -60, 0],
            x: [0, -40, 0],
            scale: [1, 1.2, 1]
          }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        />
        {/* Top Center Glow */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[50vw] h-[20vw] bg-indigo-500/5 blur-[150px]" />
      </div>

      <div className="relative z-10 flex flex-col min-h-screen">
        <AnimatePresence>
          {activeToast && (
            <Toast 
              message={activeToast.message} 
              type={activeToast.type} 
              onClose={() => setActiveToast(null)} 
            />
          )}
        </AnimatePresence>

        {/* Universal Floating XP Celebration Bubble */}
        <AnimatePresence>
          {xpAnimation && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none">
              <motion.div
                key={xpAnimation.id}
                initial={{ opacity: 0, y: 50, scale: 0.8 }}
                animate={{ opacity: 1, y: -120, scale: 1.25 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1] }}
                className="text-lg sm:text-2xl md:text-3xl font-black text-emerald-400 drop-shadow-[0_0_20px_rgba(52,211,153,0.85)] flex items-center gap-2 sm:gap-3 px-4.5 py-2.5 sm:px-6 sm:py-3.5 bg-slate-950/95 backdrop-blur-md rounded-full border border-emerald-500/30 whitespace-nowrap shadow-[0_0_50px_rgba(16,185,129,0.3)] uppercase tracking-tight"
              >
                <Sparkles className="w-5 h-5 sm:w-7 sm:h-7 text-emerald-400 animate-spin shrink-0" />
                <span>+{xpAnimation.amount} XP</span>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <React.Suspense fallback={null}>
          <CookieBanner />
        </React.Suspense>
      <nav className={`sticky top-0 z-50 backdrop-blur-md pt-4 ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'bg-slate-950/40 border-b border-slate-800/40' : 'bg-[#f0f2f5]/80'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-20 items-center">
            <div className="flex items-center gap-3 font-sans shrink-0">
              <Link 
                to="/" 
                className="flex items-center gap-3 group"
                aria-label="National Day Quest Home"
              >
                  <picture className="w-12 h-12 object-contain">
                    <source type="image/avif" media="(max-width: 480px)" srcSet="/logo_transparent_mobile.avif" />
                    <source type="image/avif" srcSet="/logo_transparent.avif" />
                    <source type="image/webp" media="(max-width: 480px)" srcSet="/logo_transparent_mobile.webp" />
                    <source type="image/webp" srcSet="/logo_transparent.webp" />
                    <img 
                      src="/logo_transparent_mobile.webp" 
                      alt="National Day Quest Logo" 
                      className="w-12 h-12 object-contain"
                      width="48"
                      height="48"
                      fetchPriority="high"
                    />
                  </picture>
                <div className="flex flex-col justify-center leading-tight font-black uppercase tracking-tighter">
                  <span className={`text-[12px] sm:text-[13px] ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-white' : 'text-slate-900'}`}>National</span>
                  <span className={`text-[12px] sm:text-[13px] ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-white' : 'text-slate-900'}`}>Day</span>
                  <span className={`text-[12px] sm:text-[13px] ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-white' : 'text-slate-900'}`}>Quest</span>
                </div>
              </Link>
            </div>

            <div className="hidden xl:flex items-center gap-2 bg-white rounded-full p-1 border border-slate-200 shadow-sm mx-8">
              {navItems.map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`px-6 py-1.5 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                    location.pathname === item.path 
                      ? 'text-white shadow-md' 
                      : (profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-slate-300 hover:bg-white/5 hover:text-white' : 'text-slate-900 hover:bg-white hover:shadow-sm')
                  }`}
                  style={location.pathname === item.path ? { backgroundColor: 'var(--primary-theme)' } : {}}
                >
                  <item.icon className="w-4 h-4" />
                  {item.name}
                </Link>
              ))}
            </div>

            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              {/* Keep the coin/shop balance button logic hidden from users as requested */}
              {/*
              {user && (
                <MagneticButton
                  onClick={() => setShowCoinShop(true)}
                  className="bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-amber-500 rounded-full px-4 py-2 flex items-center gap-1.5 transition-all font-black font-mono text-xs active:scale-95 shadow-sm shrink-0"
                  title="Open Oasis Shop"
                >
                  <span>🪙</span>
                  <span>{getCoins(profile)}</span>
                </MagneticButton>
              )}
              */}
              <button
                onClick={toggleTheme}
                className={`agps-theme-toggle p-2.5 rounded-full border transition-all shrink-0 flex items-center justify-center ${
                  isDarkMode 
                    ? 'bg-slate-900 border-slate-800 text-yellow-400 hover:bg-slate-800 hover:text-yellow-350' 
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                } shadow-sm`}
                aria-label="Toggle theme"
                title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              >
                {isDarkMode ? <Sun className="w-5 h-5 animate-fade-in" /> : <Moon className="w-5 h-5 animate-fade-in" />}
              </button>
              <SettingsDropdown isOpen={isSettingsOpen} setIsOpen={setIsSettingsOpen} />
              {user ? (
                <div className={`flex items-center rounded-full border shadow-sm transition-all divide-x overflow-hidden min-w-0 sm:min-w-[240px] shrink-0 ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'bg-slate-950/60 border-slate-800 divide-slate-855 hover:bg-slate-950/80' : 'bg-white border-slate-200 divide-slate-100 hover:bg-slate-50'}`}>
                  <Link 
                    to="/profile" 
                    className="flex-grow flex items-center gap-4 pl-4 pr-6 py-2 transition-colors group animate-fade-in"
                    aria-label="View Profile"
                  >
                    <div className="relative">
                      <img
                        src={user.photoURL || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile?.displayName || user.displayName || user.email || 'Guest')}&background=FFB800&color=fff`}
                        alt="Profile"
                        className="w-10 h-10 rounded-full border border-slate-100 shadow-sm object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute -bottom-1 -right-1 bg-slate-900 border border-white rounded-full w-[20px] h-[20px] flex items-center justify-center shadow-md">
                        <span className="text-[10px] font-black text-white leading-none mt-0.5">
                          {profile?.level || 1}
                        </span>
                      </div>
                    </div>
                    <div className="hidden sm:flex flex-col items-start leading-none gap-1.5">
                      <span className={`text-[11px] font-black uppercase tracking-tight ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-white' : 'text-slate-900'}`}>{user.isAnonymous ? 'Guest' : (profile?.displayName?.split(' ')[0] || 'Adventurer')}</span>
                      <div className="flex items-center gap-1 bg-gradient-to-r from-amber-400/20 to-amber-500/10 px-2 py-0.5 rounded border border-amber-200/50">
                        <Flame className="w-3 h-3 text-amber-500" />
                        <span className={`text-[9px] font-black uppercase tracking-[0.1em] ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-amber-450' : 'text-amber-700'}`}>{getProfileTitle(profile?.level || 1)}</span>
                      </div>
                    </div>
                  </Link>
                  <MagneticButton
                    onClick={logout}
                    className="px-5 py-1 self-stretch flex items-center justify-center text-slate-350 hover:text-rose-500 hover:bg-rose-50 transition-all"
                    title="Logout"
                  >
                    <LogOut className="w-4 h-4" />
                  </MagneticButton>
                </div>
              ) : (
                <div className="relative">
                  <MagneticButton
                    onClick={() => setShowSignInOptions(!showSignInOptions)}
                    className="bg-slate-900 text-white px-10 py-3 rounded-full text-sm font-black uppercase tracking-widest hover:bg-[var(--primary-theme)] transition-all shadow-lg hover:shadow-[var(--primary-theme)]/20 flex items-center gap-3 min-w-[160px] justify-center"
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In
                  </MagneticButton>

                  <AnimatePresence>
                    {showSignInOptions && (
                      <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute right-0 mt-3 w-56 bg-white rounded-3xl shadow-2xl border border-slate-100 p-2 z-[60]"
                      >
                        <MagneticButton
                          onClick={handleGoogleSignIn}
                          disabled={authLoading}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 rounded-2xl transition-colors text-sm font-bold text-slate-700 disabled:opacity-50"
                        >
                          <div className="w-8 h-8 bg-white border border-slate-100 rounded-lg flex items-center justify-center shadow-sm">
                            <span className="text-lg font-black text-blue-500">G</span>
                          </div>
                          Google Login
                        </MagneticButton>
                        <MagneticButton
                          onClick={() => { setShowEmailModal(true); setShowSignInOptions(false); setIsSignUp(false); }}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 rounded-2xl transition-colors text-sm font-bold text-slate-700 mt-1"
                        >
                          <div className="w-8 h-8 bg-slate-900 rounded-lg flex items-center justify-center shadow-sm">
                            <Mail className="w-4 h-4 text-white" />
                          </div>
                          Email Login
                        </MagneticButton>
                        <MagneticButton
                          onClick={() => { setShowEmailModal(true); setShowSignInOptions(false); setIsSignUp(true); }}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 rounded-2xl transition-colors text-sm font-bold text-slate-700 mt-1"
                        >
                          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center shadow-sm">
                            <UserPlus className="w-4 h-4 text-white" />
                          </div>
                          Create Account
                        </MagneticButton>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Email Auth Modal */}
      <AnimatePresence>
        {showEmailModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white w-full max-w-md rounded-[2.5rem] p-10 shadow-2xl relative overflow-hidden"
            >
              <button 
                onClick={() => setShowEmailModal(false)}
                className="absolute top-6 right-6 p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>

              <div className="text-center mb-8">
                <div className="w-16 h-16 bg-indigo-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
                  {isSignUp ? <UserPlus className="w-8 h-8 text-indigo-600" /> : <Mail className="w-8 h-8 text-indigo-600" />}
                </div>
                <h2 className="text-3xl font-black text-slate-900">{isSignUp ? 'Join National Day Quest' : 'Welcome Back'}</h2>
                <p className="text-slate-900 mt-2 font-bold opacity-80">Celebrate every single day with us.</p>
              </div>

              <form onSubmit={handleEmailAuth} className="space-y-4">
                {isSignUp && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black uppercase text-slate-900 ml-1">Full Name</label>
                    <input
                      required
                      type="text"
                      placeholder="John Doe"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold"
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-900 ml-1">Email Address</label>
                  <input
                    required
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase text-slate-900 ml-1">Password</label>
                  <input
                    required
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-6 py-4 bg-slate-50 rounded-2xl border-none ring-2 ring-slate-100 focus:ring-indigo-600 transition-all font-bold"
                  />
                </div>

                {isSignUp && (
                  <div className="p-6 bg-amber-50 rounded-2xl border border-amber-100 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-black uppercase text-amber-600">Bot Protection Check</label>
                      <button type="button" onClick={generateChallenge} className="text-[10px] font-black text-amber-400 hover:text-amber-600 transition-colors uppercase tracking-widest">Refresh</button>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex-grow bg-white px-4 py-3 rounded-xl border border-amber-200 text-center font-black text-slate-700">
                        {verificationChallenge.a} + {verificationChallenge.b} = ?
                      </div>
                      <input
                        required
                        type="number"
                        placeholder="Answer"
                        value={userAnswer}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        className="w-24 px-4 py-3 bg-white rounded-xl border-none ring-2 ring-amber-200 focus:ring-amber-500 transition-all font-black text-center"
                      />
                    </div>
                  </div>
                )}

                {authError && (
                  <p className="text-xs font-bold text-rose-500 bg-rose-50 p-3 rounded-xl border border-rose-100">
                    {authError}
                  </p>
                )}

                <MagneticButton
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-slate-900 text-white py-4 rounded-2xl font-black shadow-xl hover:-translate-y-1 transition-all disabled:opacity-50"
                >
                  {authLoading ? 'Please wait...' : (isSignUp ? 'Create Account' : 'Sign In')}
                </MagneticButton>
              </form>

              <p className="mt-8 text-center text-sm font-black text-slate-900">
                {isSignUp ? 'Already have an account?' : "Don't have an account?"}
                <button 
                  onClick={() => setIsSignUp(!isSignUp)}
                  className="ml-2 text-indigo-600 hover:underline"
                >
                  {isSignUp ? 'Login instead' : 'Sign up now'}
                </button>
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="flex-grow flex layout-container max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 relative items-start">
        <main className="main-content-card flex-grow min-w-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname.startsWith('/admin') || location.pathname.startsWith('/profile') || location.pathname.startsWith('/privacy') || location.pathname.startsWith('/terms') ? location.pathname : 'calendar-view'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>

        <aside className={`settings-panel ${isSettingsOpen ? 'open' : 'hidden'}`} role="menu">
          <div className="agps-dropdown-header">
            <h3 className="agps-dropdown-title">Display Settings</h3>
          </div>
          
          <div className="agps-dropdown-content">
            <div className="agps-pref-row" role="menuitem">
              <label htmlFor="theme_night_mode_panel" className="agps-pref-label">Dark Mode</label>
              <label className="agps-switch">
                <input 
                  type="checkbox" 
                  id="theme_night_mode_panel" 
                  checked={isDarkMode}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    if (checked) {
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
                    window.dispatchEvent(new CustomEvent('theme-changed', { detail: { isDark: checked } }));
                  }}
                />
                <span className="agps-slider"></span>
              </label>
            </div>
          </div>

          <div className="agps-dropdown-header border-t border-slate-100">
            <h3 className="agps-dropdown-title">Explore & Legal</h3>
          </div>
          <div className="agps-links-content">
            <ul className="agps-nav-links-list">
              <li>
                <Link to="/about" className="agps-nav-link" onClick={() => setIsSettingsOpen(false)}>
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="agps-nav-link" onClick={() => setIsSettingsOpen(false)}>
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="agps-nav-link" onClick={() => setIsSettingsOpen(false)}>
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="agps-nav-link" onClick={() => setIsSettingsOpen(false)}>
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </aside>
      </div>

      <footer className={`py-16 mt-20 transition-colors duration-500 ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'bg-slate-950/60 border-t border-slate-900 text-slate-300' : 'bg-[#f0f2f5] text-slate-900'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="flex justify-center items-center gap-3 mb-6">
            <picture className="w-8 h-8 object-contain">
              <source type="image/avif" srcSet="/logo_transparent_mobile.avif" />
              <source type="image/webp" srcSet="/logo_transparent_mobile.webp" />
              <img 
                src="/logo_transparent_mobile.webp" 
                alt="National Day Quest Logo" 
                className="w-8 h-8 object-contain"
                width="32"
                height="32"
                loading="lazy"
              />
            </picture>
            <span className={`text-2xl font-black ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-white' : 'text-slate-900'}`}>National Day Quest</span>
          </div>
          <p className="text-slate-500 text-sm mb-8 leading-relaxed max-w-sm mx-auto">Connecting people through daily quests and shared moments.</p>
          <div className="flex justify-center gap-12 text-sm font-semibold uppercase tracking-widest">
            <Link to="/privacy" className={`transition-colors ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-900'}`}>Privacy Policy</Link>
            <Link to="/terms" className={`transition-colors ${profile?.activeTheme && profile.activeTheme !== 'default' ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-900'}`}>Terms of Service</Link>
          </div>
          <div className="mt-12 pt-8 border-t border-slate-200">
            <p className="text-xs text-slate-400 mb-2">© 2026 National Day Quest Platform. Designed for Quests.</p>
            <div className="flex justify-center items-center gap-2 text-[9px] font-black uppercase tracking-[0.2em] text-slate-400 opacity-60">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              Syncing with Local Timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone})
            </div>
          </div>
        </div>
      </footer>

      {/* Coin Shop Modal Overlay */}
      <AnimatePresence>
        {showCoinShop && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-slate-900 border border-slate-800 rounded-[2.5rem] w-full max-w-4xl h-[85vh] shadow-2xl overflow-hidden relative"
            >
              <button
                onClick={() => setShowCoinShop(false)}
                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-white bg-slate-950 rounded-full border border-slate-800/80 z-[120] transition-colors"
                aria-label="Close Shop"
              >
                <X className="w-4 h-4" />
              </button>
              <React.Suspense fallback={null}>
                <CoinShop onClose={() => setShowCoinShop(false)} />
              </React.Suspense>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


      </div>
    </div>
  );
};
