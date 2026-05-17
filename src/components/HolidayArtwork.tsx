import React from 'react';
import { motion } from 'motion/react';
import { getHolidayArtwork } from '../lib/artwork';

interface HolidayArtworkProps {
  name: string;
  categories?: string[];
  apiEmoji?: string;
  apiThemeGradient?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const HolidayArtwork: React.FC<HolidayArtworkProps> = ({
  name,
  categories = [],
  apiEmoji,
  apiThemeGradient,
  size = 'lg',
}) => {
  const { emoji, gradientClass } = getHolidayArtwork(name, categories, apiEmoji, apiThemeGradient);

  // Size styling classes
  const sizeClasses = {
    sm: 'w-10 h-10 rounded-xl text-lg shadow-sm',
    md: 'w-12 h-12 rounded-2xl text-xl shadow-md border',
    lg: 'w-16 h-16 rounded-[24px] text-3xl shadow-lg border-2',
  };

  return (
    <motion.div
      whileHover={{ 
        scale: 1.08, 
        rotate: 3,
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1)"
      }}
      whileTap={{ scale: 0.95 }}
      className={`relative flex items-center justify-center font-black overflow-hidden select-none shrink-0 border-white/20 transition-colors ${sizeClasses[size]} ${gradientClass}`}
    >
      {/* Dynamic Glassmorphism Overlay */}
      <div className="absolute inset-0 bg-white/10 opacity-30 pointer-events-none" />
      
      {/* Decorative inner glow ring */}
      <div className="absolute inset-[1px] rounded-[inherit] border border-white/10 pointer-events-none" />

      {/* Render the Emojis */}
      <span className="relative z-10 filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.15)] select-none">
        {emoji}
      </span>
    </motion.div>
  );
};
