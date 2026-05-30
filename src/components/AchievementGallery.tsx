import React from 'react';
import { motion } from 'motion/react';
import { checkAchievements } from '../services/badgeService';
import { UserProfile } from '../types';
import { Trophy, Lock } from 'lucide-react';

interface AchievementGalleryProps {
  stats: UserProfile['stats'];
}

export const AchievementGallery: React.FC<AchievementGalleryProps> = ({ stats }) => {
  const badges = checkAchievements(stats);

  const categories = [
    { id: 'shares', label: 'Shares', icon: '📢' },
    { id: 'streaks', label: 'Streaks', icon: '🔥' },
    { id: 'allies', label: 'Allies', icon: '🤝' },
    { id: 'reminders', label: 'Reminders', icon: '🔔' },
    { id: 'special', label: 'Special Events', icon: '🎉' },
  ];

  return (
    <div className="space-y-12">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3 uppercase">
            <Trophy className="w-8 h-8 text-yellow-500" />
            Hall of Trophies
          </h2>
          <p className="text-xs text-slate-400 font-bold uppercase tracking-widest mt-1">Unlock badges through your quest activity</p>
        </div>
        <div className="bg-slate-100 px-6 py-3 rounded-2xl flex items-center gap-3 shadow-inner">
           <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Unlocked</span>
           <span className="text-xl font-black text-slate-900">{badges.filter(b => b.isUnlocked).length}/{badges.length}</span>
        </div>
      </div>

      <div className="space-y-12">
        {categories.map(cat => (
          <div key={cat.id} className="space-y-6">
            <div className="flex items-center gap-4">
               <div className="w-12 h-12 bg-slate-900 rounded-[1.5rem] flex items-center justify-center text-xl shadow-xl">
                 {cat.icon}
               </div>
               <div>
                  <h3 className="font-black text-slate-900 uppercase tracking-widest text-xs">{cat.label} Achievements</h3>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Progress your {cat.label.toLowerCase()} to level up</p>
               </div>
            </div>
            
            <div className="flex flex-nowrap overflow-x-auto pb-6 gap-6 scrollbar-hide -mx-4 px-4 md:mx-0 md:px-0 scroll-smooth">
              {badges.filter(b => b.category === cat.id).map((badge) => (
                <motion.div
                  key={badge.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  animate={{
                    scale: badge.isUnlocked ? 1.05 : 1,
                  }}
                  className={`
                    relative flex-shrink-0 w-36 p-6 rounded-[2.5rem] border-2 transition-all duration-500 flex flex-col items-center text-center gap-4
                    ${badge.isUnlocked 
                      ? 'bg-white border-yellow-400/40 shadow-[0_15px_35px_rgba(255,184,0,0.12)]' 
                      : 'bg-slate-100/50 border-slate-100'}
                  `}
                >
                  <motion.div 
                    animate={{
                      filter: badge.isUnlocked ? 'grayscale(0) opacity(1)' : 'grayscale(1) opacity(0.2)',
                      scale: badge.isUnlocked ? 1.1 : 1,
                      boxShadow: badge.isUnlocked ? '0 0 25px rgba(255,184,0,0.4)' : 'none'
                    }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                    className={`
                      w-16 h-16 rounded-[1.5rem] flex items-center justify-center text-3xl transition-all duration-700
                      ${badge.isUnlocked 
                        ? 'bg-yellow-400 text-white' 
                        : 'bg-slate-200 text-slate-400'}
                    `}
                  >
                    {badge.isUnlocked ? badge.icon : <Lock className="w-6 h-6 border-none" />}
                  </motion.div>
                  
                  <div className="space-y-1">
                    <h4 className={`text-[10px] font-black uppercase tracking-tight leading-tight transition-colors duration-500 ${badge.isUnlocked ? 'text-slate-900' : 'text-slate-400'}`}>
                      {badge.name}
                    </h4>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      {badge.category === 'special' ? (badge.description || 'Special Event') : `${badge.level} ${cat.label}`}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
