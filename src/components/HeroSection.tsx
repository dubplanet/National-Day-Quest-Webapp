import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { format } from 'date-fns';
import { Sparkles, ChevronDown, CalendarDays, Star } from 'lucide-react';
import { Holiday } from '../types';
import holidayContent from '../data/holidayContent.json';

interface HeroSectionProps {
  todayEvents: Holiday[];
  isDark: boolean;
  onScrollToCalendar: () => void;
}

// Category → emoji mapping
const CATEGORY_EMOJI: Record<string, string> = {
  Food: '🍕', Animal: '🐾', Animals: '🐾', Health: '💪', Music: '🎵',
  Art: '🎨', History: '📜', Science: '🔬', Sports: '⚽', Nature: '🌿',
  Space: '🚀', Technology: '💻', Environment: '🌍', Social: '🤝',
  Cultural: '🌎', Birthday: '🎂', Quest: '🎯', National: '🇺🇸',
  'National Day': '🎉',
};

function getEmoji(categories?: string[]): string {
  if (!categories?.length) return '🎉';
  for (const cat of categories) {
    if (CATEGORY_EMOJI[cat]) return CATEGORY_EMOJI[cat];
  }
  return '🎉';
}

function getHolidayImagePath(name: string): string | null {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const data = (holidayContent as any)[slug];
  if (!data?.hasImage) return null;
  const base = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
  const fmt  = data.imageFormat === 'webp' ? 'webp' : 'jpg';
  return `/holiday-images/${base}.${fmt}`;
}

// Animated action words — inclusive of celebrations, causes, and awareness
const WORDS = ['Discover', 'Honor', 'Support', 'Explore'];

export const HeroSection: React.FC<HeroSectionProps> = ({
  todayEvents,
  isDark,
  onScrollToCalendar,
}) => {
  const [wordIdx, setWordIdx] = React.useState(0);
  const [visible, setVisible] = React.useState(true);

  const todayStr = format(new Date(), 'MMMM d, yyyy');
  const count = todayEvents.length;
  const featured = todayEvents[0];

  // Cycle through action words every 2.5s with fade transition
  React.useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setWordIdx(i => (i + 1) % WORDS.length);
        setVisible(true);
      }, 280);
    }, 2500);
    return () => clearInterval(interval);
  }, []);

  return (
    <section className="relative w-full overflow-hidden pt-6 pb-2 md:pt-10 md:pb-4">

      {/* Ambient glow orbs — both themes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-[80vw] h-[50vh] rounded-full blur-[130px] ${isDark ? 'bg-indigo-600/20' : 'bg-indigo-300/18'}`} />
        <div className={`absolute top-[20%] left-[5%] w-[35vw] h-[35vw] rounded-full blur-[100px] ${isDark ? 'bg-violet-600/15' : 'bg-violet-200/20'}`} />
        <div className={`absolute top-[10%] right-[5%] w-[28vw] h-[28vw] rounded-full blur-[90px] ${isDark ? 'bg-rose-500/12' : 'bg-rose-200/15'}`} />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 text-center space-y-7 md:space-y-9">

        {/* Live date badge */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
          className="flex justify-center"
        >
          <div className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-[0.2em] border
            ${isDark
              ? 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300'
              : 'bg-indigo-50 border-indigo-100 text-indigo-600'}`}
          >
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            {todayStr}
          </div>
        </motion.div>

        {/* Main headline */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-3"
        >
          <h1 className={`text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black tracking-tight leading-[1.05]
            ${isDark ? 'text-white' : 'text-slate-900'}`}
          >
            <span
              className="inline-block"
              style={{
                opacity: visible ? 1 : 0,
                transform: visible ? 'translateY(0px)' : 'translateY(-10px)',
                transition: 'opacity 0.28s ease, transform 0.28s ease',
                background: 'linear-gradient(135deg, #6366f1, #8b5cf6, #ec4899)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
            >
              {WORDS[wordIdx]}
            </span>{' '}
            Every National Day
          </h1>
          <p className={`text-base sm:text-lg font-medium max-w-2xl mx-auto leading-relaxed
            ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
          >
            Your daily quest hub for national days — from fun celebrations and food days
            to awareness campaigns, causes, and historic observances.
          </p>
        </motion.div>

        {/* Stats row: count badge + featured event card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col sm:flex-row items-center justify-center gap-4 flex-wrap"
        >
          {/* Daily count pill */}
          <div className={`flex items-center gap-3 px-5 py-3 rounded-2xl border font-black
            ${isDark
              ? 'bg-slate-800/60 border-slate-700/50 text-white'
              : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
          >
            <CalendarDays className="w-5 h-5 text-indigo-500 shrink-0" />
            <span className="text-2xl font-black text-indigo-500 tabular-nums">
              {count > 0 ? count : '…'}
            </span>
            <span className={`text-xs uppercase tracking-widest font-black ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {count === 1 ? 'Quest Today' : 'Quests Today'}
            </span>
          </div>

          {/* Featured event mini-card */}
          {featured && (() => {
            const imgPath = getHolidayImagePath(featured.name);
            const slug = featured.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            return (
              <Link
                to={`/${featured.date}/${slug}`}
                className={`flex items-center gap-3 px-5 py-3 rounded-2xl border transition-all duration-300 hover:scale-[1.03] active:scale-[0.97] hover:shadow-md cursor-pointer
                  ${isDark
                    ? 'bg-gradient-to-r from-indigo-900/40 to-violet-900/30 border-indigo-700/30 hover:border-indigo-500/50'
                    : 'bg-gradient-to-r from-indigo-50 to-violet-50 border-indigo-100 hover:border-indigo-300'}`}
              >
                {imgPath ? (
                  <img
                    src={imgPath}
                    alt={featured.name}
                    className="w-8 h-8 rounded-full object-cover border border-indigo-500/20 shadow-sm shrink-0"
                    loading="lazy"
                  />
                ) : (
                  <span className="text-2xl leading-none shrink-0">{getEmoji(featured.categories)}</span>
                )}
                <div className="text-left">
                  <p className={`text-[10px] uppercase tracking-widest font-black ${isDark ? 'text-indigo-300' : 'text-indigo-500'}`}>
                    Featured Today
                  </p>
                  <p className={`text-sm font-black leading-tight max-w-[200px] truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {featured.name}
                  </p>
                </div>
                <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
              </Link>
            );
          })()}
        </motion.div>

        {/* CTA button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-center"
        >
          <button
            onClick={onScrollToCalendar}
            className="group inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl font-black text-sm uppercase tracking-widest text-white transition-all shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/45 hover:scale-[1.03] active:scale-[0.97]"
            style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}
          >
            <Sparkles className="w-4 h-4 group-hover:rotate-12 transition-transform" />
            Explore Today's Quests
          </button>
        </motion.div>

        {/* Animated scroll indicator */}
        <motion.button
          onClick={onScrollToCalendar}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.65 }}
          className={`mx-auto flex flex-col items-center gap-1 text-[10px] uppercase tracking-[0.2em] font-black cursor-pointer hover:opacity-50 transition-opacity
            ${isDark ? 'text-slate-600' : 'text-slate-400'}`}
          aria-label="Scroll to calendar"
        >
          <span>Explore</span>
          <motion.div
            animate={{ y: [0, 5, 0] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ChevronDown className="w-4 h-4" />
          </motion.div>
        </motion.button>

      </div>
    </section>
  );
};
