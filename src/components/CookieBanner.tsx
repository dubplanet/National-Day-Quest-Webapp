import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cookie, X, Check, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const CookieBanner: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('cookie-consent');
    if (consent) return;

    let timerId: NodeJS.Timeout;

    const showBannerDeferred = () => {
      timerId = setTimeout(() => {
        setIsVisible(true);
      }, 2500); // 2.5 seconds after window load
    };

    const handleLoad = () => {
      showBannerDeferred();
    };

    // Inject immediately on early user interaction
    const handleInteraction = () => {
      clearTimeout(timerId);
      setIsVisible(true);
      cleanupListeners();
    };

    const cleanupListeners = () => {
      window.removeEventListener('load', handleLoad);
      window.removeEventListener('scroll', handleInteraction);
      window.removeEventListener('click', handleInteraction);
    };

    if (document.readyState === 'complete') {
      showBannerDeferred();
    } else {
      window.addEventListener('load', handleLoad);
    }

    window.addEventListener('scroll', handleInteraction, { passive: true });
    window.addEventListener('click', handleInteraction);

    return () => {
      clearTimeout(timerId);
      cleanupListeners();
    };
  }, []);

  const handleAcceptAll = () => {
    localStorage.setItem('cookie-consent', 'all');
    setIsVisible(false);
  };

  const handleAcceptNecessary = () => {
    localStorage.setItem('cookie-consent', 'necessary');
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          className="fixed bottom-6 left-6 right-6 z-[200] max-w-4xl mx-auto"
        >
          <div className="bg-white border-2 border-slate-100 rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.15)] p-6 md:p-8 flex flex-col md:flex-row items-center gap-8 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-2 h-full bg-indigo-600" />
            
            <div className="hidden md:flex w-16 h-16 bg-indigo-50 rounded-2xl items-center justify-center shrink-0">
              <Cookie className="w-8 h-8 text-indigo-600" />
            </div>

            <div className="flex-grow text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Privacy Preference</span>
              </div>
              <h3 className="text-xl font-black text-slate-900 mb-2">We respect your privacy</h3>
              <p className="text-sm font-medium text-slate-500 leading-relaxed">
                We use cookies to enhance your journey. By clicking "Accept All", you consent to our use of cookies as described in our{' '}
                <Link to="/privacy" className="text-indigo-600 font-bold hover:underline">Privacy Policy</Link> and{' '}
                <Link to="/terms" className="text-indigo-600 font-bold hover:underline">Terms</Link>.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0 w-full md:w-auto">
              <button
                onClick={handleAcceptNecessary}
                className="w-full sm:w-auto px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest text-slate-500 hover:bg-slate-50 border border-slate-100 transition-all"
              >
                Necessary Only
              </button>
              <button
                onClick={handleAcceptAll}
                className="w-full sm:w-auto px-8 py-3 bg-slate-900 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-indigo-600 shadow-lg hover:shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                Accept All
              </button>
            </div>

            <button 
              onClick={() => setIsVisible(false)}
              className="absolute top-4 right-4 p-2 hover:bg-slate-50 rounded-full text-slate-400"
              aria-label="Close Cookie Consent Banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CookieBanner;
