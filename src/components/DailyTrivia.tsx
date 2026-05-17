import React, { useEffect, useState } from 'react';
import { getDailyTrivia, TriviaQuestion } from '../services/triviaService';
import { submitDailyTrivia, checkTriviaStatus } from '../services/xpService';
import { triggerConfetti } from '../lib/utils';
import { signInWithGoogle } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Award, CheckCircle2, XCircle, Brain, Sparkles, ShieldAlert } from 'lucide-react';
import { format } from 'date-fns';

export const DailyTrivia: React.FC = () => {
  const { user } = useAuth();
  const [trivia, setTrivia] = useState<TriviaQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [answered, setAnswered] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [isCorrect, setIsCorrect] = useState(false);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showXPBubble, setShowXPBubble] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    async function loadTriviaAndStatus() {
      setLoading(true);
      try {
        const questionData = await getDailyTrivia(todayStr);
        setTrivia(questionData);

        if (user) {
          const status = await checkTriviaStatus(user.uid, todayStr);
          if (status.answered) {
            setAnswered(true);
            setIsCorrect(status.isCorrect);
            setXpAwarded(status.xpAwarded);
          }
        }
      } catch (err) {
        console.error("Error loading trivia:", err);
      } finally {
        setLoading(false);
      }
    }
    loadTriviaAndStatus();
  }, [user, todayStr]);

  const handleOptionSelect = (idx: number) => {
    if (!user || answered || submitting) return;
    setSelectedIdx(idx);
    setError(null);
  };

  const handleSubmitAnswer = async () => {
    if (!user || !trivia || selectedIdx === null || answered || submitting) return;
    setSubmitting(true);
    setError(null);
    
    const correct = selectedIdx === trivia.correctIndex;
    setIsCorrect(correct);

    try {
      const result = (await submitDailyTrivia(user.uid, todayStr, correct)) as any;
      if (result && !result.alreadyClaimed) {
        setAnswered(true);
        setXpAwarded(result.xpAwarded);
        setShowXPBubble(result.xpAwarded);
        
        if (correct) {
          triggerConfetti();
        }
        
        // Hide the floating bubble after 1.5s
        setTimeout(() => {
          setShowXPBubble(null);
        }, 1500);
      } else if (result?.alreadyClaimed) {
        // Fallback safety
        setAnswered(true);
      }
    } catch (err: any) {
      console.error("Failed to submit trivia answer:", err);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error("Sign in failed:", error);
    }
  };

  if (loading) {
    return (
      <div className="w-full rounded-[2.5rem] bg-[#0c111d] border border-slate-800/40 p-8 flex flex-col items-center justify-center space-y-4 min-h-[300px] shadow-2xl relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-500/5 to-transparent animate-[pulse_2s_infinite]" />
        <Brain className="w-12 h-12 text-indigo-500 animate-bounce" />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Assembling Daily Trivia Quest...</p>
      </div>
    );
  }

  if (!trivia) return null;

  return (
    <div className="w-full rounded-[2.5rem] bg-[#0c111d] border border-slate-800/40 p-6 md:p-10 text-white relative overflow-hidden shadow-[0_0_50px_rgba(79,70,229,0.1)]">
      
      {/* Dynamic Floating XP Bubble */}
      <AnimatePresence>
        {showXPBubble && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.8 }}
            animate={{ opacity: 1, y: -100, scale: 1.3 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-5xl font-black text-emerald-400 drop-shadow-[0_0_25px_rgba(52,211,153,0.9)] z-50 pointer-events-none flex items-center gap-2"
          >
            <Sparkles className="w-8 h-8 text-emerald-400 animate-spin" />
            +{showXPBubble} XP
          </motion.div>
        )}
      </AnimatePresence>

      {/* Access Control: Semi-blurred guest overlay */}
      {!user && (
        <div className="absolute inset-0 z-20 backdrop-blur-md bg-black/60 flex flex-col items-center justify-center text-center p-6 rounded-[2.5rem]">
          <div className="max-w-md space-y-6">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center shadow-[0_0_30px_rgba(99,102,241,0.2)]">
              <Lock className="w-8 h-8 text-indigo-400" />
            </div>
            <div className="space-y-2">
              <h3 className="text-xl md:text-2xl font-black uppercase tracking-tight">Unlock Daily Trivia Quest</h3>
              <p className="text-slate-400 font-bold text-xs md:text-sm leading-relaxed">
                Sign in with Google to test your knowledge, join the daily holiday quest, and earn up to <span className="text-indigo-400">+30 XP</span> daily!
              </p>
            </div>
            <button
              onClick={handleSignIn}
              className="mx-auto flex items-center gap-3 px-8 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl font-black text-xs uppercase tracking-widest transition-all duration-300 shadow-[0_4px_20px_rgba(99,102,241,0.4)] hover:shadow-[0_8px_30px_rgba(99,102,241,0.6)]"
            >
              Sign In With Google
            </button>
          </div>
        </div>
      )}

      {/* Inner Layout Content (blurred if guest) */}
      <div className={`space-y-6 md:space-y-8 ${!user ? 'blur-sm select-none pointer-events-none' : ''}`}>
        
        {/* Header Title */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800/60 pb-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.15)]">
              <Brain className="w-6 h-6 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-lg md:text-xl font-black uppercase tracking-tight flex items-center gap-2">
                Daily National Trivia
                {trivia.isFallback && <span className="text-[9px] bg-slate-800 px-2 py-0.5 rounded text-slate-500 uppercase tracking-widest font-black">Offline</span>}
              </h3>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-1">
                Themed around: <span className="text-indigo-400 font-black">{trivia.holidayName}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 self-start md:self-auto">
            <span className="text-[10px] font-black uppercase bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-3.5 py-1.5 rounded-full tracking-widest">
              Attempt: +10 XP
            </span>
            <span className="text-[10px] font-black uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3.5 py-1.5 rounded-full tracking-widest">
              Correct: +20 XP
            </span>
          </div>
        </div>

        {/* Error Alert Banner */}
        {error && (
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-center gap-3 text-rose-400 text-xs font-bold leading-relaxed">
            <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0" />
            <div className="flex-grow">
              <p className="uppercase tracking-wider font-black text-rose-400">Quest Submission Failed</p>
              <p className="opacity-80 mt-0.5">{error}</p>
            </div>
            <button 
              onClick={() => setError(null)}
              className="px-3 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-lg text-[9px] uppercase tracking-widest font-black"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Question Panel */}
        <div className="space-y-6">
          <h4 className="text-base md:text-xl font-bold leading-relaxed text-slate-100">
            {trivia.question}
          </h4>

          {/* Options List */}
          <div className="grid grid-cols-1 gap-4">
            {trivia.options.map((option, idx) => {
              const isCorrectOption = idx === trivia.correctIndex;
              const isSelectedOption = selectedIdx === idx;
              
              let btnClass = "w-full text-left px-6 py-4.5 rounded-2xl bg-[#090d16] border border-slate-800/80 text-slate-300 font-bold text-sm flex items-center justify-between transition-all duration-300 group hover:border-indigo-500/40 hover:text-white";
              let icon = null;

              if (answered) {
                if (isCorrectOption) {
                  // Correct option is always highlighted green
                  btnClass = "w-full text-left px-6 py-4.5 rounded-2xl bg-emerald-950/20 border-2 border-emerald-500 text-emerald-300 font-black text-sm flex items-center justify-between shadow-[0_0_15px_rgba(16,185,129,0.15)]";
                  icon = <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />;
                } else if (isSelectedOption && !isCorrectOption) {
                  // User selected incorrect option is highlighted red
                  btnClass = "w-full text-left px-6 py-4.5 rounded-2xl bg-rose-950/20 border-2 border-rose-500 text-rose-300 font-black text-sm flex items-center justify-between shadow-[0_0_15px_rgba(244,63,94,0.15)]";
                  icon = <XCircle className="w-5 h-5 text-rose-400 shrink-0" />;
                } else {
                  // All other options disabled
                  btnClass = "w-full text-left px-6 py-4.5 rounded-2xl bg-[#090d16]/30 border border-slate-900 text-slate-600 font-medium text-sm flex items-center justify-between cursor-not-allowed";
                }
              } else if (isSelectedOption) {
                // Indigo highlight for currently chosen option before submit
                btnClass = "w-full text-left px-6 py-4.5 rounded-2xl bg-indigo-950/20 border-2 border-indigo-500 text-white font-black text-sm flex items-center justify-between shadow-[0_0_15px_rgba(99,102,241,0.2)]";
                icon = <span className="w-6 h-6 rounded-full border-2 border-indigo-400 shrink-0 flex items-center justify-center text-[10px] text-indigo-400 font-black">{String.fromCharCode(65 + idx)}</span>;
              }

              return (
                <button
                  key={idx}
                  disabled={answered || submitting}
                  onClick={() => handleOptionSelect(idx)}
                  className={btnClass}
                >
                  <span className="pr-4">{option}</span>
                  {icon ? icon : (
                    <span className="w-6 h-6 rounded-full border border-slate-700 group-hover:border-indigo-500/40 transition-colors shrink-0 flex items-center justify-center text-[10px] text-slate-500 font-black">
                      {String.fromCharCode(65 + idx)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* New Interactive Submit Button */}
          {!answered && (
            <button
              disabled={selectedIdx === null || submitting}
              onClick={handleSubmitAnswer}
              className={`w-full py-4.5 rounded-2xl font-black text-xs uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-2 mt-6 ${
                selectedIdx === null
                  ? 'bg-slate-900 border border-slate-800 text-slate-600 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-[0_4px_25px_rgba(99,102,241,0.35)] hover:shadow-[0_8px_35px_rgba(99,102,241,0.55)] cursor-pointer active:scale-98'
              }`}
            >
              {submitting ? 'Locking Answer...' : 'Submit Answer'}
            </button>
          )}
        </div>


        {/* Lockscreen / Footer Status bar */}
        {answered && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left ${
              isCorrect 
                ? 'bg-emerald-950/15 border-emerald-500/25 text-emerald-400' 
                : 'bg-indigo-950/15 border-indigo-500/25 text-indigo-400'
            }`}
          >
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <Award className={`w-8 h-8 ${isCorrect ? 'text-emerald-400' : 'text-indigo-400'}`} />
              <div>
                <p className="text-xs uppercase tracking-wider font-black">
                  {isCorrect ? 'Stellar Job! Perfect Answer!' : 'Good Try! Participation Claimed'}
                </p>
                <p className="text-[10px] text-slate-500 uppercase tracking-widest font-black mt-0.5">
                  You earned <span className="font-extrabold">{xpAwarded} XP</span> on today's Trivia Quest
                </p>
              </div>
            </div>
            <span className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[10px] uppercase font-black tracking-widest text-slate-400 shadow-inner">
              Completed Today
            </span>
          </motion.div>
        )}

      </div>
      
      {/* Subtle background glow accents */}
      <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-600/10 blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-32 h-32 bg-emerald-600/5 blur-[100px] pointer-events-none" />
    </div>
  );
};
