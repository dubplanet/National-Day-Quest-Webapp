import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Coins, Lock, Check, Sparkles, Zap, Paintbrush, CreditCard, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { 
  AVATARS, 
  THEMES, 
  COIN_PACKAGES, 
  getCoins, 
  getUnlockedAvatars, 
  getUnlockedThemes, 
  buyCoins, 
  unlockAvatar, 
  equipAvatar, 
  unlockTheme, 
  equipTheme, 
  buyXPBooster,
  PurchasePackage
} from '../services/coinService';
import { triggerConfetti } from '../lib/utils';
import { isBoosterActive } from '../services/xpService';
import { GlareCard } from './GlareCard';
import { MagneticButton } from './MagneticButton';

interface CoinShopProps {
  onClose: () => void;
}

export const CoinShop: React.FC<CoinShopProps> = ({ onClose }) => {
  const { user, profile } = useAuth();
  
  // Tab state
  const [activeTab, setActiveTab] = useState<'packages' | 'avatars' | 'themes' | 'boosters'>('packages');
  
  // Checkout Modal State
  const [selectedPackage, setSelectedPackage] = useState<PurchasePackage | null>(null);
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [cardName, setCardName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  // General loading & error states
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // holds item ID currently loading

  // Helper values
  const coinsBalance = getCoins(profile);
  const unlockedAvatars = getUnlockedAvatars(profile);
  const unlockedThemes = getUnlockedThemes(profile);
  const activeAvatarId = profile?.activeAvatar || 'explorer_scout';
  const activeThemeId = profile?.activeTheme || 'default';
  
  // Booster calculations
  const boosterExpiry = profile?.xpBoostExpiresAt;
  const boosterIsActive = isBoosterActive(boosterExpiry);
  const [timeRemaining, setTimeRemaining] = useState<string>('');

  useEffect(() => {
    if (!boosterExpiry || !boosterIsActive) return;

    const updateTimer = () => {
      const diff = new Date(boosterExpiry).getTime() - new Date().getTime();
      if (diff <= 0) {
        setTimeRemaining('');
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [boosterExpiry, boosterIsActive]);

  if (!user) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-500 font-bold">Please sign in to access the Coin Shop.</p>
      </div>
    );
  }

  // Handle simulated purchase of coins
  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage) return;
    
    setIsProcessing(true);
    setErrorMsg(null);
    
    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 2000));
    
    const success = await buyCoins(user.uid, selectedPackage.coins);
    setIsProcessing(false);
    
    if (success) {
      setPaymentSuccess(true);
      triggerConfetti();
      setTimeout(() => {
        setPaymentSuccess(false);
        setSelectedPackage(null);
        setCardNumber('');
        setExpiry('');
        setCvc('');
        setCardName('');
      }, 2500);
    } else {
      setErrorMsg("Transaction failed. Please try again.");
    }
  };

  // Unlock Avatar
  const handleUnlockAvatar = async (id: string, cost: number) => {
    setActionLoading(id);
    setErrorMsg(null);
    const success = await unlockAvatar(user.uid, id, cost);
    setActionLoading(null);
    if (success) {
      triggerConfetti();
    } else {
      setErrorMsg("Insufficient coins to unlock this avatar.");
    }
  };

  // Equip Avatar
  const handleEquipAvatar = async (id: string) => {
    setActionLoading(id);
    await equipAvatar(user.uid, id);
    setActionLoading(null);
  };

  // Unlock Theme
  const handleUnlockTheme = async (id: string, cost: number) => {
    setActionLoading(id);
    setErrorMsg(null);
    const success = await unlockTheme(user.uid, id, cost);
    setActionLoading(null);
    if (success) {
      triggerConfetti();
    } else {
      setErrorMsg("Insufficient coins to unlock this theme.");
    }
  };

  // Equip Theme
  const handleEquipTheme = async (id: string) => {
    setActionLoading(id);
    await equipTheme(user.uid, id);
    setActionLoading(null);
  };

  // Buy Booster
  const handleBuyBooster = async () => {
    const cost = 150;
    setActionLoading('booster');
    setErrorMsg(null);
    const success = await buyXPBooster(user.uid, cost);
    setActionLoading(null);
    if (success) {
      triggerConfetti();
    } else {
      setErrorMsg("Insufficient coins to buy the Double XP booster.");
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 font-sans">
      
      {/* Upper Status & Balance Header */}
      <div className="p-6 md:p-8 bg-slate-950 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 flex-shrink-0">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-amber-500/20 text-amber-400 rounded-2xl flex items-center justify-center border border-amber-500/30">
            <Coins className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white uppercase">Oasis Treasure Shop</h2>
            <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Unleash custom styles & boosts</p>
          </div>
        </div>

        {/* Big Balance Box */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl px-6 py-3 flex items-center justify-between sm:justify-start gap-4">
          <div>
            <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Your Balance</div>
            <div className="text-2xl font-black text-amber-400 flex items-center gap-1.5">
              <span>🪙</span>
              <span className="font-mono">{coinsBalance}</span>
            </div>
          </div>
          <MagneticButton 
            onClick={() => setActiveTab('packages')} 
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-lg shadow-amber-500/20 active:scale-95"
          >
            + Add Coins
          </MagneticButton>
        </div>
      </div>

      {/* Tabs Row */}
      <div className="flex bg-slate-950/80 px-6 border-b border-slate-800 overflow-x-auto flex-shrink-0">
        {[
          { id: 'packages', label: 'Coin Packages', icon: Coins },
          { id: 'avatars', label: 'Avatars', icon: Sparkles },
          { id: 'themes', label: 'Custom Themes', icon: Paintbrush },
          { id: 'boosters', label: 'Power-ups', icon: Zap }
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2.5 px-6 py-4 border-b-2 font-black text-xs uppercase tracking-wider transition-all whitespace-nowrap ${
                isSelected 
                  ? 'border-amber-500 text-amber-400 bg-slate-900/50' 
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
        
        {errorMsg && (
          <div className="p-4 bg-rose-950/60 border border-rose-800 text-rose-300 rounded-2xl text-xs font-bold uppercase tracking-wider flex items-center justify-between">
            <span>⚠️ {errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="text-rose-400 hover:text-rose-200"><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Tab content switcher */}
        {activeTab === 'packages' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto py-4">
            {COIN_PACKAGES.map((pkg) => (
              <GlareCard 
                key={pkg.id} 
                className={`relative rounded-3xl p-8 bg-slate-950 border transition-all flex flex-col justify-between ${
                  pkg.popular 
                    ? 'border-amber-500/50 shadow-2xl shadow-amber-500/5 ring-1 ring-amber-500/20' 
                    : 'border-slate-800'
                }`}
              >
                {pkg.popular && (
                  <div className="absolute top-4 right-4 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-[8px] uppercase tracking-widest px-3 py-1 rounded-full shadow-md z-20">
                    Most Popular
                  </div>
                )}
                
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-white uppercase tracking-tight">{pkg.title}</h3>
                    <span className="text-2xl font-black text-amber-400">🪙 {pkg.coins}</span>
                  </div>
                  
                  <p className="text-slate-400 text-xs font-semibold leading-relaxed">{pkg.description}</p>
                </div>

                <div className="mt-8 flex items-center justify-between gap-4 pt-6 border-t border-slate-900">
                  <span className="text-2xl font-mono font-black text-white">{pkg.price}</span>
                  <MagneticButton 
                    onClick={() => {
                      setSelectedPackage(pkg);
                      setErrorMsg(null);
                    }}
                    className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center gap-2 active:scale-95"
                  >
                    <CreditCard className="w-4 h-4 text-amber-400" />
                    Buy Now
                  </MagneticButton>
                </div>
              </GlareCard>
            ))}
          </div>
        )}

        {activeTab === 'avatars' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {AVATARS.map((avatar) => {
              const isUnlocked = unlockedAvatars.includes(avatar.id);
              const isActive = activeAvatarId === avatar.id;
              const isLoading = actionLoading === avatar.id;
              
              return (
                <GlareCard 
                  key={avatar.id}
                  className={`rounded-3xl p-6 bg-slate-950 border flex flex-col justify-between transition-all group ${
                    isActive 
                      ? 'border-amber-500/40 shadow-lg shadow-amber-500/5' 
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Avatar Emoji & Visual container */}
                    <div className="w-20 h-20 rounded-2xl bg-slate-900 border border-slate-800/80 flex items-center justify-center text-4xl shadow-inner relative overflow-hidden group-hover:scale-105 transition-transform duration-300">
                      <span className={avatar.badgeStyle}>{avatar.emoji}</span>
                    </div>

                    <div>
                      <h4 className="text-base font-black text-white flex items-center gap-2">
                        {avatar.name}
                        {isUnlocked && <Check className="w-4 h-4 text-emerald-400" />}
                      </h4>
                      <p className="text-slate-400 text-xs mt-1.5 leading-relaxed min-h-[36px]">{avatar.description}</p>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between gap-4">
                    {!isUnlocked ? (
                      <>
                        <span className="text-xs font-black text-amber-400 flex items-center gap-1 font-mono">🪙 {avatar.cost}</span>
                        <MagneticButton
                          onClick={() => handleUnlockAvatar(avatar.id, avatar.cost)}
                          disabled={isLoading || coinsBalance < avatar.cost}
                          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all disabled:opacity-30 disabled:pointer-events-none active:scale-95 flex items-center gap-1.5"
                        >
                          {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                          Unlock
                        </MagneticButton>
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider">Unlocked</span>
                        <MagneticButton
                          onClick={() => handleEquipAvatar(avatar.id)}
                          disabled={isActive || isLoading}
                          className={`px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 ${
                            isActive 
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/30 pointer-events-none' 
                              : 'bg-slate-800 hover:bg-slate-700 text-white'
                          }`}
                        >
                          {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isActive ? 'Active' : 'Equip'}
                        </MagneticButton>
                      </>
                    )}
                  </div>
                </GlareCard>
              );
            })}
          </div>
        )}

        {activeTab === 'themes' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {THEMES.map((theme) => {
              const isUnlocked = unlockedThemes.includes(theme.id);
              const isActive = activeThemeId === theme.id;
              const isLoading = actionLoading === theme.id;
              
              return (
                <GlareCard 
                  key={theme.id}
                  className={`rounded-3xl p-6 bg-slate-950 border flex flex-col justify-between transition-all ${
                    isActive 
                      ? 'border-amber-500/40 shadow-lg shadow-amber-500/5' 
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Gradient Preview Card */}
                    <div className={`h-24 rounded-2xl bg-gradient-to-br ${theme.previewGradient} flex items-end p-4 shadow-inner border border-white/5`}>
                      <span className="bg-slate-950/80 text-white font-mono text-[9px] uppercase tracking-widest px-2.5 py-1 rounded-md">
                        {theme.name}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-black text-white flex items-center gap-2">
                        {theme.name}
                        {isUnlocked && <Check className="w-4 h-4 text-emerald-400" />}
                      </h4>
                      <p className="text-slate-400 text-xs mt-1.5 leading-relaxed">{theme.description}</p>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-900 flex items-center justify-between gap-4">
                    {!isUnlocked ? (
                      <>
                        <span className="text-xs font-black text-amber-400 flex items-center gap-1 font-mono">🪙 {theme.cost}</span>
                        <MagneticButton
                          onClick={() => handleUnlockTheme(theme.id, theme.cost)}
                          disabled={isLoading || coinsBalance < theme.cost}
                          className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all disabled:opacity-30 disabled:pointer-events-none active:scale-95 flex items-center gap-1.5"
                        >
                          {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                          Unlock
                        </MagneticButton>
                      </>
                    ) : (
                      <>
                        <span className="text-[10px] font-black text-emerald-400 uppercase tracking-wider">Unlocked</span>
                        <MagneticButton
                          onClick={() => handleEquipTheme(theme.id)}
                          disabled={isActive || isLoading}
                          className={`px-5 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 ${
                            isActive 
                              ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/30 pointer-events-none' 
                              : 'bg-slate-800 hover:bg-slate-700 text-white'
                          }`}
                        >
                          {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isActive ? 'Active' : 'Equip'}
                        </MagneticButton>
                      </>
                    )}
                  </div>
                </GlareCard>
              );
            })}
          </div>
        )}

        {activeTab === 'boosters' && (
          <div className="max-w-xl mx-auto py-8">
            <GlareCard className="rounded-3xl p-8 bg-slate-950 border border-slate-800/80 flex flex-col items-center text-center space-y-6">
              
              <div className="w-20 h-20 bg-indigo-500/20 text-indigo-400 rounded-3xl flex items-center justify-center border border-indigo-500/30 relative">
                <Zap className="w-10 h-10 animate-bounce" />
                {boosterIsActive && (
                  <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-emerald-500 rounded-full animate-ping" />
                )}
              </div>

              <div>
                <h3 className="text-2xl font-black text-white uppercase tracking-tight">Double XP Booster</h3>
                <p className="text-slate-400 text-xs font-semibold max-w-sm mt-2 leading-relaxed">
                  Unlock double XP on all daily actions, alliances, and quests for the next 24 hours. Level up twice as fast!
                </p>
              </div>

              {boosterIsActive ? (
                <div className="w-full bg-slate-900 border border-emerald-800/30 rounded-2xl p-4 mt-4">
                  <div className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">Active Booster Running</div>
                  <div className="text-xl font-black text-white font-mono mt-1.5">{timeRemaining || 'Active!'}</div>
                </div>
              ) : (
                <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-4">
                  <div className="text-left">
                    <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Price</div>
                    <div className="text-lg font-black text-amber-400 font-mono">🪙 150</div>
                  </div>
                  
                  <MagneticButton 
                    onClick={handleBuyBooster}
                    disabled={actionLoading === 'booster' || coinsBalance < 150}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-[10px] uppercase tracking-widest transition-all disabled:opacity-30 disabled:pointer-events-none active:scale-95 flex items-center gap-1.5"
                  >
                    {actionLoading === 'booster' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                    Buy Booster
                  </MagneticButton>
                </div>
              )}

            </GlareCard>
          </div>
        )}

      </div>

      {/* simulated checkout Modal */}
      <AnimatePresence>
        {selectedPackage && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 w-full max-w-md relative shadow-2xl overflow-hidden"
            >
              {/* Confetti / Success State Overlay */}
              <AnimatePresence>
                {paymentSuccess && (
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center z-20 text-center p-6"
                  >
                    <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 rounded-2xl flex items-center justify-center mb-4 border border-emerald-500/30">
                      <Check className="w-8 h-8 animate-pulse" />
                    </div>
                    <h3 className="text-xl font-black text-white uppercase tracking-tight">Coins Credited!</h3>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-1.5">🪙 {selectedPackage.coins} added to your profile.</p>
                  </motion.div>
                )}
              </AnimatePresence>

              <button 
                onClick={() => setSelectedPackage(null)} 
                className="absolute top-6 right-6 p-2 text-slate-400 hover:text-white bg-slate-950 rounded-full border border-slate-800/80 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <h3 className="text-xl font-black text-white uppercase tracking-tight mb-1">Oasis Pay Checkout</h3>
              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-6">Simulated secure checkout</p>

              <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 mb-6 flex justify-between items-center">
                <div>
                  <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{selectedPackage.title}</div>
                  <div className="text-lg font-black text-white font-mono mt-0.5">🪙 {selectedPackage.coins}</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Due</div>
                  <div className="text-lg font-black text-amber-400 font-mono mt-0.5">{selectedPackage.price}</div>
                </div>
              </div>

              <form onSubmit={handleCheckoutSubmit} className="space-y-4 text-left">
                <div>
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">Cardholder Name</label>
                  <input 
                    type="text" 
                    required 
                    value={cardName} 
                    onChange={e => setCardName(e.target.value)}
                    placeholder="Jane Doe"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 font-bold"
                  />
                </div>

                <div>
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">Card Number</label>
                  <input 
                    type="text" 
                    required 
                    maxLength={19}
                    value={cardNumber} 
                    onChange={e => {
                      // format card number with spaces
                      const val = e.target.value.replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim();
                      setCardNumber(val);
                    }}
                    placeholder="4111 2222 3333 4444"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 font-mono font-bold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">Expiry Date</label>
                    <input 
                      type="text" 
                      required 
                      maxLength={5}
                      value={expiry} 
                      onChange={e => {
                        const val = e.target.value.replace(/\D/g, '');
                        if (val.length <= 2) {
                          setExpiry(val);
                        } else {
                          setExpiry(val.slice(0, 2) + '/' + val.slice(2, 4));
                        }
                      }}
                      placeholder="MM/YY"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">CVC</label>
                    <input 
                      type="password" 
                      required 
                      maxLength={3}
                      value={cvc} 
                      onChange={e => setCvc(e.target.value.replace(/\D/g, ''))}
                      placeholder="***"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 font-mono font-bold"
                    />
                  </div>
                </div>

                <MagneticButton 
                  type="submit" 
                  disabled={isProcessing}
                  className="w-full py-4 mt-6 bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest rounded-xl transition-all shadow-xl shadow-amber-500/10 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                      Processing Checkout...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4 text-slate-950" />
                      Authorize & Pay {selectedPackage.price}
                    </>
                  )}
                </MagneticButton>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};
