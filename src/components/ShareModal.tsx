import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Share2, MessageCircle, Link as LinkIcon, Check } from 'lucide-react';
import { Toast } from './Toast';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  shareUrl: string;
  shareText: string;
  onShareSuccess?: (platform: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  shareUrl,
  shareText,
  onShareSuccess
}) => {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleShare = async (platform: string) => {
    let targetUrl = '';
    const encodedText = encodeURIComponent(shareText);
    const encodedUrl = encodeURIComponent(shareUrl);

    switch (platform) {
      case 'twitter':
        targetUrl = `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`;
        break;
      case 'facebook':
        targetUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
        break;
      case 'whatsapp':
        targetUrl = `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`;
        break;
      case 'copy':
        try {
          await navigator.clipboard.writeText(shareUrl);
          setCopied(true);
          setToast({ message: 'Celebration link copied!', type: 'success' });
          setTimeout(() => setCopied(false), 2000);
          if (onShareSuccess) onShareSuccess('copy');
        } catch (err) {
          console.error('Failed to copy link:', err);
          setToast({ message: 'Failed to copy link', type: 'error' });
        }
        return;
      case 'native':
        if (navigator.share) {
          try {
            await navigator.share({
              title: 'National Day Quest',
              text: shareText,
              url: shareUrl,
            });
            if (onShareSuccess) onShareSuccess('native');
            onClose();
          } catch (err: any) {
            if (err.name !== 'AbortError') {
              console.error('Error sharing:', err);
            }
          }
        }
        return;
    }

    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
      if (onShareSuccess) onShareSuccess(platform);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[150] bg-slate-900/60 backdrop-blur-sm"
          />

          {/* Toast Notification Container */}
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] pointer-events-none">
            {toast && (
              <Toast
                message={toast.message}
                type={toast.type}
                onClose={() => setToast(null)}
              />
            )}
          </div>

          {/* Modal Content */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-white rounded-[3.5rem] shadow-2xl z-[151] overflow-hidden p-10 lg:p-12 border border-slate-100"
          >
            {/* Header Gradient Accent */}
            <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-indigo-500 to-rose-500" />
            
            <button
              onClick={onClose}
              className="absolute top-8 right-8 p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
              title="Close Share Dialog"
            >
              <X className="w-6 h-6" />
            </button>

            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-indigo-50 rounded-3xl flex items-center justify-center mx-auto mb-4 border border-indigo-100/50 shadow-inner">
                <Share2 className="w-8 h-8 text-indigo-600 animate-pulse" />
              </div>
              <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Spread the Joy</h3>
              <p className="text-[10px] text-slate-400 font-black uppercase mt-1 tracking-widest">Share this quest moment</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Twitter (X) */}
              <button
                onClick={() => handleShare('twitter')}
                className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-slate-900 hover:bg-white transition-all group shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 bg-slate-900 rounded-xl flex items-center justify-center text-white font-black text-lg group-hover:scale-110 transition-transform">X</div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 group-hover:text-slate-900">Twitter</span>
              </button>

              {/* Facebook */}
              <button
                onClick={() => handleShare('facebook')}
                className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-[#1877F2] hover:bg-white transition-all group shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 bg-[#1877F2] rounded-xl flex items-center justify-center text-white font-black text-lg group-hover:scale-110 transition-transform">f</div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 group-hover:text-slate-[#1877F2]">Facebook</span>
              </button>

              {/* WhatsApp */}
              <button
                onClick={() => handleShare('whatsapp')}
                className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-[#25D366] hover:bg-white transition-all group shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 bg-[#25D366] rounded-xl flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                  <MessageCircle className="w-7 h-7 fill-current" />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 group-hover:text-[#25D366]">WhatsApp</span>
              </button>

              {/* Copy Link */}
              <button
                onClick={() => handleShare('copy')}
                className="flex flex-col items-center gap-3 p-5 bg-slate-50 rounded-[2rem] border-2 border-transparent hover:border-indigo-500 hover:bg-white transition-all group shadow-sm hover:shadow-md"
              >
                <div className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                  {copied ? <Check className="w-6 h-6" /> : <LinkIcon className="w-6 h-6" />}
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 group-hover:text-indigo-600">
                  {copied ? 'Copied!' : 'Copy Link'}
                </span>
              </button>
            </div>

            {/* Native Web Share Option (Visible only if supported) */}
            {navigator.share && (
              <button
                onClick={() => handleShare('native')}
                className="w-full mt-5 py-4 border-2 border-dashed border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/50 rounded-2xl font-black text-[10px] uppercase tracking-widest text-slate-500 hover:text-indigo-600 transition-all flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4" />
                More Sharing Options
              </button>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
