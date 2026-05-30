import React, { useState, useEffect } from 'react';
import { Sun, Moon } from 'lucide-react';
import { motion } from 'motion/react';

export const ThemeToggle: React.FC = () => {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const isDarkTheme = document.documentElement.classList.contains('theme-dark');
    setIsDark(isDarkTheme);

    const handleThemeChangeEvt = (e: Event) => {
      const customEvent = e as CustomEvent<{ isDark: boolean }>;
      setIsDark(customEvent.detail.isDark);
    };

    window.addEventListener('theme-changed', handleThemeChangeEvt);
    return () => {
      window.removeEventListener('theme-changed', handleThemeChangeEvt);
    };
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    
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

  return (
    <motion.button
      whileHover={{ scale: 1.1, rotate: 15 }}
      whileTap={{ scale: 0.9, rotate: -15 }}
      onClick={toggleTheme}
      className={`fixed bottom-6 left-6 z-[60] w-14 h-14 rounded-2xl shadow-xl flex items-center justify-center transition-all cursor-pointer border ring-4 ${
        isDark 
          ? 'bg-slate-900 border-slate-800 text-amber-400 ring-slate-950/40 hover:bg-slate-800 shadow-[0_0_20px_rgba(251,191,36,0.15)]' 
          : 'bg-white border-slate-200 text-slate-700 ring-slate-100/40 hover:bg-slate-50'
      }`}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light Mode" : "Dark Mode"}
    >
      {isDark ? (
        <Sun className="w-7 h-7 fill-amber-400/10 text-amber-400" />
      ) : (
        <Moon className="w-7 h-7 fill-slate-700/10 text-slate-700" />
      )}
    </motion.button>
  );
};
