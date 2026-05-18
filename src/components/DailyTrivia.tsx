import React, { useEffect, useState } from 'react';
import { getDailyTrivia, TriviaQuestion } from '../services/triviaService';
import { submitDailyTrivia, checkTriviaStatus } from '../services/xpService';
import { signInWithGoogle } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { Lock, Award, Brain, ShieldAlert, Mail } from 'lucide-react';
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
      } else if (result?.alreadyClaimed) {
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

  const handleEmailSignIn = () => {
    window.dispatchEvent(new CustomEvent('open_auth_modal', { detail: { showEmail: true, isSignUp: false } }));
  };

  if (loading) {
    return (
      <div className="w-full rounded-3xl bg-white border border-slate-200/80 p-6 flex flex-col items-center justify-center space-y-3 min-h-[160px] shadow-sm relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-indigo-50/40 to-transparent animate-[pulse_2s_infinite]" />
        <Brain className="w-8 h-8 text-indigo-600 animate-bounce" />
        <p className="text-slate-500 font-bold uppercase tracking-widest text-[9px]">Assembling Daily Trivia Quest...</p>
      </div>
    );
  }

  if (!trivia) return null;

  return (
    <div className="w-full rounded-3xl bg-white border border-slate-200 p-5 md:p-6 text-slate-800 relative overflow-hidden shadow-sm">
      
      {/* Access Control: Semi-blurred guest overlay */}
      {!user && (
        <div className="absolute inset-0 z-20 backdrop-blur-md bg-white/70 flex flex-col items-center justify-center text-center p-6 rounded-3xl">
          <div className="max-w-md space-y-5">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-sm">
              <Lock className="w-6 h-6 text-indigo-600 animate-[pulse_2s_infinite]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black uppercase tracking-tight text-slate-900">Unlock Daily Trivia Quest</h3>
              <p className="text-slate-600 font-bold text-xs leading-relaxed px-4">
                Sign in to test your knowledge, join the daily holiday quest, and earn up to <span className="text-indigo-600 font-extrabold">+30 XP</span> daily!
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full px-4">
              <button
                onClick={handleSignIn}
                className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-5 py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all duration-300 shadow-md hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                Sign In With Google
              </button>
              <button
                onClick={handleEmailSignIn}
                className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-5 py-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black text-xs uppercase tracking-widest transition-all duration-300 shadow-md hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
              >
                <Mail className="w-4.5 h-4.5 text-indigo-300" />
                Sign In With Email
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inner Layout Content (blurred if guest) */}
      <div className={`${!user ? 'blur-sm select-none pointer-events-none' : ''}`}>
        
        <AnimatePresence mode="wait">
          {answered ? (
            /* COMPLETED STATE: Show ONLY the sleek bottom message of the result and XP awarded */
            <motion.div
              key="completed-state"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.3 }}
              className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left ${
                isCorrect 
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800' 
                  : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-center gap-3.5">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-sm ${
                  isCorrect ? 'bg-emerald-100 text-emerald-600' : 'bg-indigo-100 text-indigo-600'
                }`}>
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-widest font-black text-slate-800">
                    {isCorrect ? 'Stellar Job! Perfect Answer!' : 'Good Try! Participation Claimed'}
                  </p>
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider font-bold mt-1">
                    You earned <span className="font-extrabold text-indigo-600">+{xpAwarded} XP</span> on today's Trivia Quest
                  </p>
                </div>
              </div>
              <span className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-100 text-[9px] uppercase font-black tracking-widest text-slate-500 shadow-inner">
                Completed Today
              </span>
            </motion.div>
          ) : (
            /* ACTIVE QUEST STATE */
            <motion.div
              key="active-state"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-5"
            >
              {/* Header Title */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shadow-sm">
                    <Brain className="w-5 h-5 text-indigo-600" />
                  </div>
                  <div>
                    <h3 className="text-sm md:text-base font-black uppercase tracking-tight flex items-center gap-2 text-slate-900">
                      Daily National Trivia
                      {trivia.isFallback && <span className="text-[8px] bg-slate-100 px-1.5 py-0.5 rounded text-slate-400 uppercase tracking-widest font-black">Offline</span>}
                    </h3>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                      Themed around: <span className="text-indigo-600 font-black">{trivia.holidayName}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-[8px] font-black uppercase bg-indigo-50 text-indigo-600 border border-indigo-100 px-2.5 py-1 rounded-full tracking-widest">
                    Attempt: +10 XP
                  </span>
                  <span className="text-[8px] font-black uppercase bg-emerald-50 text-emerald-600 border border-emerald-100 px-2.5 py-1 rounded-full tracking-widest">
                    Correct: +20 XP
                  </span>
                </div>
              </div>

              {/* Error Alert Banner */}
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl flex items-center gap-2.5 text-rose-800 text-[10px] font-bold leading-relaxed">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <div className="flex-grow">
                    <p className="uppercase tracking-wider font-black text-rose-700">Quest Submission Failed</p>
                    <p className="opacity-90 mt-0.5">{error}</p>
                  </div>
                  <button 
                    onClick={() => setError(null)}
                    className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-800 rounded text-[8px] uppercase tracking-widest font-black"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Question Panel */}
              <div className="space-y-4">
                <h4 className="text-xs md:text-sm font-bold leading-relaxed text-slate-700">
                  {trivia.question}
                </h4>

                {/* Options List */}
                <div className="grid grid-cols-1 gap-3">
                  {trivia.options.map((option, idx) => {
                    const isSelectedOption = selectedIdx === idx;
                    
                    let btnClass = "w-full text-left px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 font-bold text-xs flex items-center justify-between transition-all duration-300 group hover:border-indigo-500/40 hover:bg-indigo-50/10 hover:text-slate-900 cursor-pointer";
                    let icon = null;

                    if (isSelectedOption) {
                      // Indigo highlight for currently chosen option before submit
                      btnClass = "w-full text-left px-4 py-3 rounded-xl bg-indigo-50/50 border-2 border-indigo-600 text-indigo-900 font-black text-xs flex items-center justify-between shadow-sm cursor-pointer";
                      icon = <span className="w-5 h-5 rounded-full border-2 border-indigo-600 shrink-0 flex items-center justify-center text-[9px] text-indigo-600 font-black">{String.fromCharCode(65 + idx)}</span>;
                    }

                    return (
                      <button
                        key={idx}
                        disabled={submitting}
                        onClick={() => handleOptionSelect(idx)}
                        className={btnClass}
                      >
                        <span className="pr-3">{option}</span>
                        {icon ? icon : (
                          <span className="w-5 h-5 rounded-full border border-slate-300 group-hover:border-indigo-500/30 transition-colors shrink-0 flex items-center justify-center text-[9px] text-slate-400 font-black">
                            {String.fromCharCode(65 + idx)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Interactive Submit Button */}
                <button
                  disabled={selectedIdx === null || submitting}
                  onClick={handleSubmitAnswer}
                  className={`w-full py-3.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all duration-300 flex items-center justify-center gap-2 mt-4 cursor-pointer ${
                    selectedIdx === null
                      ? 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm hover:shadow active:scale-98'
                  }`}
                >
                  {submitting ? 'Locking Answer...' : 'Submit Answer'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
      
      {/* Subtle background glow accents */}
      <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/5 blur-[80px] pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-24 h-24 bg-emerald-500/5 blur-[80px] pointer-events-none" />
    </div>
  );
};
