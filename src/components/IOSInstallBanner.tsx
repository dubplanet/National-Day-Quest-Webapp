import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Share, Smartphone } from 'lucide-react';

type BannerState = 'none' | 'use-safari' | 'add-to-homescreen';

function detectBannerState(): BannerState {
  if (typeof window === 'undefined') return 'none';

  const ua = navigator.userAgent;

  // Detect iOS (iPhone/iPad/iPod)
  const isIOS = /iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream;
  // iPad on iOS 13+ reports as MacIntel with touch support
  const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;

  if (!isIOS && !isIPadOS) return 'none';

  // Detect if already running as installed PWA (standalone mode)
  const isStandalone = (window.navigator as any).standalone === true
    || window.matchMedia('(display-mode: standalone)').matches;

  if (isStandalone) return 'none'; // Already installed — no banner needed

  // Detect if in Safari (no Chrome/Firefox/Edge wrapper)
  // Safari on iOS does NOT include "CriOS", "FxiOS", "EdgiOS", "OPiOS", or "GSA" in UA
  const isChromeiOS = /CriOS/.test(ua);
  const isFirefoxiOS = /FxiOS/.test(ua);
  const isEdgeiOS = /EdgiOS/.test(ua);
  const isOperaiOS = /OPiOS/.test(ua);
  const isGoogleApp = /GSA/.test(ua);

  const isNonSafariBrowser = isChromeiOS || isFirefoxiOS || isEdgeiOS || isOperaiOS || isGoogleApp;

  if (isNonSafariBrowser) return 'use-safari';

  return 'add-to-homescreen';
}

export const IOSInstallBanner: React.FC = () => {
  const [bannerState, setBannerState] = useState<BannerState>('none');
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if user already dismissed this session
    const sessionKey = 'ndq-ios-banner-dismissed';
    if (sessionStorage.getItem(sessionKey)) {
      setDismissed(true);
      return;
    }

    // Small delay so the page loads first
    const timer = setTimeout(() => {
      setBannerState(detectBannerState());
    }, 2500);

    return () => clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    sessionStorage.setItem('ndq-ios-banner-dismissed', '1');
  };

  const visible = !dismissed && bannerState !== 'none';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className="fixed bottom-0 left-0 right-0 z-[200] safe-area-bottom"
          role="banner"
          aria-live="polite"
        >
          <div className="mx-3 mb-3 rounded-2xl overflow-hidden shadow-2xl border border-white/10">
            {bannerState === 'use-safari' ? (
              // ── State 1: Non-Safari iOS browser ──
              <div className="bg-gradient-to-br from-orange-600 to-rose-600 p-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-white/20 rounded-xl shrink-0 mt-0.5">
                    <Smartphone className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-black text-sm uppercase tracking-wide leading-tight">
                      Open in Safari for Push Alerts
                    </p>
                    <p className="text-white/85 text-xs font-semibold mt-1 leading-snug">
                      Chrome & Firefox on iPhone don't support web push notifications.
                      Open <span className="font-black text-white">nationaldayquest.com</span> in <span className="font-black text-white">Safari</span> to receive daily holiday alerts.
                    </p>
                    <div className="flex items-center gap-1.5 mt-2.5">
                      <div className="px-3 py-1.5 bg-white/20 rounded-lg text-white text-[10px] font-black uppercase tracking-widest">
                        1. Copy link
                      </div>
                      <span className="text-white/60 text-xs">→</span>
                      <div className="px-3 py-1.5 bg-white/20 rounded-lg text-white text-[10px] font-black uppercase tracking-widest">
                        2. Open Safari
                      </div>
                      <span className="text-white/60 text-xs">→</span>
                      <div className="px-3 py-1.5 bg-white/20 rounded-lg text-white text-[10px] font-black uppercase tracking-widest">
                        3. Paste
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleDismiss}
                    className="p-1.5 hover:bg-white/20 rounded-lg transition-colors shrink-0"
                    aria-label="Dismiss banner"
                  >
                    <X className="w-4 h-4 text-white/80" />
                  </button>
                </div>
              </div>
            ) : (
              // ── State 2: Safari on iOS, not installed as PWA ──
              <div className="bg-gradient-to-br from-indigo-600 to-violet-700 p-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 bg-white/20 rounded-xl shrink-0 mt-0.5">
                    <img src="/notification-icon.png" alt="NDQ" className="w-5 h-5 rounded" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-black text-sm uppercase tracking-wide leading-tight">
                      Install for Push Alerts 🔔
                    </p>
                    <p className="text-white/85 text-xs font-semibold mt-1 leading-snug">
                      Add National Day Quest to your home screen to receive daily holiday push notifications.
                    </p>
                    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
                      <div className="flex items-center gap-1 px-2.5 py-1.5 bg-white/20 rounded-lg">
                        <Share className="w-3 h-3 text-white" />
                        <span className="text-white text-[10px] font-black uppercase tracking-widest">Tap Share</span>
                      </div>
                      <span className="text-white/60 text-xs">→</span>
                      <div className="px-2.5 py-1.5 bg-white/20 rounded-lg text-white text-[10px] font-black uppercase tracking-widest">
                        Add to Home Screen
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={handleDismiss}
                    className="p-1.5 hover:bg-white/20 rounded-lg transition-colors shrink-0"
                    aria-label="Dismiss banner"
                  >
                    <X className="w-4 h-4 text-white/80" />
                  </button>
                </div>

                {/* Arrow pointing to Safari share button */}
                <div className="flex justify-center mt-3">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-white/10 rounded-xl border border-white/20">
                    <Share className="w-3.5 h-3.5 text-white" />
                    <span className="text-white/90 text-[10px] font-bold">
                      Tap the <span className="font-black text-white">Share</span> button at the bottom of Safari ↓
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
