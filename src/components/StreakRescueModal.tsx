import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Flame, Coins, Loader2, X, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { repairStreak, dismissStreakRescue } from '../services/coinService';
import { triggerConfetti } from '../lib/utils';
import { MagneticButton } from './MagneticButton';

interface StreakRescueModalProps {
  brokenStreakCount: number;
  onClose: () => void;
  onOpenCoinShop: () => void;
}

export const StreakRescueModal: React.FC<StreakRescueModalProps> = ({
  brokenStreakCount,
  onClose,
  onOpenCoinShop
}) => {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const coinsBalance = profile?.coins !== undefined ? profile?.coins : 100;
  const cost = 50;
  const hasEnoughCoins = coinsBalance >= cost;

  const handleRescue = async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const ok = await repairStreak(user.uid, cost, brokenStreakCount);
      if (ok) {
        setSuccess(true);
        triggerConfetti();
        setTimeout(() => {
          onClose();
        }, 2200);
      } else {
        setErrorMsg("Failed to rescue streak. Please try again.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = async () => {
    if (!user) return;
    setLoading(true);
    try {
      await dismissStreakRescue(user.uid);
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg("Failed to dismiss. Please try again.");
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
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        onClick={handleDismiss}
        className="absolute inset-0 bg-slate-950/85 backdrop-blur-md"
      />

      {/* Modal Container */}
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 30 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 30 }}
        transition={{ type: "spring", damping: 25, stiffness: 350 }}
        className="relative w-full max-w-md bg-slate-900 border border-slate-800 text-slate-100 rounded-[2.5rem] shadow-2xl p-8 overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {success ? (
          <div className="text-center py-8 space-y-6">
            <div className="w-24 h-24 bg-gradient-to-r from-amber-500 to-yellow-400 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/20 relative">
              <Flame className="w-12 h-12 text-slate-950 animate-pulse" />
              <span className="absolute -top-2 -right-2 bg-emerald-500 text-slate-950 font-black text-xs px-2 py-0.5 rounded-full border-2 border-slate-900">
                RESCUED
              </span>
            </div>
            <div>
              <h3 className="text-2xl font-black text-white uppercase tracking-tight">Streak Rescued!</h3>
              <p className="text-slate-400 font-bold uppercase text-[10px] tracking-wider mt-2">
                Your 🔥 {brokenStreakCount}-Day streak has been restored!
              </p>
            </div>
            <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-4 text-xs font-semibold text-slate-300">
              Keep checking in every day to claim rewards and grow your alliance!
            </div>
          </div>
        ) : (
          <>
            {/* Header / Icons */}
            <div className="flex justify-between items-start mb-6">
              <div className="w-12 h-12 bg-rose-500/10 border border-rose-500/25 rounded-2xl flex items-center justify-center text-rose-400">
                <AlertTriangle className="w-6 h-6 animate-bounce" />
              </div>
              <button
                onClick={handleDismiss}
                className="p-2 bg-slate-950/80 border border-slate-800 text-slate-400 hover:text-white rounded-xl transition-colors"
                aria-label="Dismiss Rescue prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Warning Message */}
            <div className="space-y-3">
              <span className="px-3.5 py-1 bg-rose-950/60 border border-rose-800/40 text-rose-400 text-[9px] font-black uppercase tracking-widest rounded-full inline-block">
                Streak Lost!
              </span>
              <h3 className="text-2xl font-black text-white uppercase tracking-tight leading-tight">
                Rescue Your Streak
              </h3>
              <p className="text-slate-400 text-xs font-semibold leading-relaxed">
                You missed a check-in day! Your active <span className="text-amber-400 font-bold">🔥 {brokenStreakCount}-Day Streak</span> is about to cool down to 1.
              </p>
            </div>

            {/* Coin Details Card */}
            <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-5 my-6 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-400 uppercase tracking-wider">Rescue Cost:</span>
                <span className="font-mono font-black text-amber-400 flex items-center gap-1">
                  🪙 {cost}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs pt-3 border-t border-slate-900">
                <span className="font-bold text-slate-400 uppercase tracking-wider">Your Balance:</span>
                <span className="font-mono font-black text-white flex items-center gap-1">
                  🪙 {coinsBalance}
                </span>
              </div>
            </div>

            {errorMsg && (
              <p className="text-rose-400 text-[10px] font-bold uppercase tracking-wider mb-4 text-center">
                ⚠️ {errorMsg}
              </p>
            )}

            {/* Action buttons */}
            <div className="space-y-3">
              {hasEnoughCoins ? (
                <MagneticButton
                  disabled={loading}
                  onClick={handleRescue}
                  className="w-full py-4.5 bg-gradient-to-r from-amber-500 to-yellow-400 hover:brightness-110 text-slate-950 rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-xl shadow-amber-500/10 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                  ) : (
                    <>
                      <Flame className="w-4 h-4 text-slate-950 fill-current" />
                      RESCUE STREAK ({cost} COINS)
                    </>
                  )}
                </MagneticButton>
              ) : (
                <MagneticButton
                  onClick={() => {
                    onOpenCoinShop();
                    onClose();
                  }}
                  className="w-full py-4.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all shadow-xl active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <Coins className="w-4 h-4" />
                  GET COINS (GO TO SHOP)
                </MagneticButton>
              )}

              <MagneticButton
                disabled={loading}
                onClick={handleDismiss}
                className="w-full py-3.5 bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-slate-200 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-[0.98]"
              >
                No Thanks, Reset to 1
              </MagneticButton>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
};
