import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass, ArrowLeft, AlertCircle, LifeBuoy, Copy, Check } from 'lucide-react';
import { motion } from 'motion/react';

export default function NotFound() {
  const location = useLocation();
  const [copied, setCopied] = React.useState(false);
  const brokenPath = location.pathname;

  const handleCopyPath = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReportBug = () => {
    const subject = encodeURIComponent('Broken Link Report - National Day Quest');
    const body = encodeURIComponent(
      `Hello,\n\nI found a broken link on National Day Quest:\nURL: ${window.location.href}\nReferrer: ${document.referrer || 'Direct'}\n\nPlease help fix this!`
    );
    window.location.href = `mailto:support@nationaldayquest.com?subject=${subject}&body=${body}`;
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12">
      <div className="relative w-full max-w-2xl bg-white/65 backdrop-blur-xl border border-slate-200/50 rounded-[2.5rem] p-8 sm:p-12 md:p-16 shadow-2xl overflow-hidden text-center">
        {/* Decorative Grid Pattern */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px] pointer-events-none opacity-50" />
        
        {/* Floating Ambient Glow */}
        <div className="absolute -top-24 -left-24 w-48 h-48 rounded-full bg-indigo-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-8 flex flex-col items-center">
          {/* Compass Icon Animation */}
          <motion.div
            animate={{ 
              rotate: [0, 10, -10, 0],
              y: [0, -8, 0]
            }}
            transition={{ 
              duration: 6,
              repeat: Infinity,
              ease: "easeInOut"
            }}
            className="w-24 h-24 sm:w-28 sm:h-28 bg-gradient-to-tr from-slate-900 to-slate-800 rounded-3xl flex items-center justify-center shadow-xl shadow-slate-950/20 border border-slate-700/30 text-emerald-400"
          >
            <Compass className="w-12 h-12 sm:w-14 sm:h-14 animate-[spin_12s_linear_infinite]" />
          </motion.div>

          <div className="space-y-3 max-w-md mx-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.1 }}
              className="inline-flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/20 px-3.5 py-1.5 rounded-full text-[10px] font-black text-rose-500 uppercase tracking-[0.1em]"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              <span>404 Quest Unsolved</span>
            </motion.div>
            <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight leading-none uppercase pt-2">
              You've Wandered <br className="sm:hidden" /> Off Course!
            </h1>
            <p className="text-slate-500 font-bold text-sm sm:text-base leading-relaxed opacity-90">
              The quest or page you're searching for doesn't exist. Let's get you back on track for today's celebration!
            </p>
          </div>

          {/* Path Details and Actions */}
          <div className="w-full max-w-md bg-slate-50/80 border border-slate-100 rounded-2xl p-4.5 text-left space-y-3">
            <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest pl-1">Lost Location</span>
            <div className="flex items-center justify-between gap-3 bg-white px-4 py-3.5 rounded-xl border border-slate-100/80 shadow-sm">
              <span className="text-slate-700 font-mono font-bold text-xs truncate select-all">{brokenPath}</span>
              <button 
                onClick={handleCopyPath}
                className="p-1.5 hover:bg-slate-50 rounded-lg text-slate-400 hover:text-slate-700 transition-colors shrink-0"
                title="Copy Link"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 w-full max-w-md pt-2">
            <Link
              to="/"
              className="bg-slate-900 text-white px-8 py-4.5 rounded-2xl text-xs font-black uppercase tracking-[0.15em] hover:bg-[var(--primary-theme)] hover:shadow-lg hover:shadow-[var(--primary-theme)]/20 transition-all flex items-center justify-center gap-2 group text-center"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
              <span>Back to Today's Quest</span>
            </Link>
            
            <button
              onClick={handleReportBug}
              className="bg-white text-slate-700 px-8 py-4.5 rounded-2xl text-xs font-black uppercase tracking-[0.15em] border border-slate-200 hover:bg-slate-50 hover:text-slate-900 transition-all flex items-center justify-center gap-2"
            >
              <LifeBuoy className="w-4 h-4 text-slate-400" />
              <span>Report Broken Link</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
