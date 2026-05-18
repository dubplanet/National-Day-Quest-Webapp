import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, AlertCircle } from 'lucide-react';

interface ToastProps {
  message: string;
  type: 'success' | 'error';
  onClose: () => void;
  duration?: number;
}

export const Toast: React.FC<ToastProps> = ({ message, type, onClose, duration = 3000 }) => {
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const timer = setTimeout(() => {
      onCloseRef.current();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 30, scale: 0.95, transition: { duration: 0.35, ease: 'easeIn' } }}
      className={`fixed bottom-10 left-1/2 -translate-x-1/2 z-[1000] rounded-2xl shadow-2xl overflow-hidden min-w-[300px] max-w-[90vw] border ${
        type === 'success' ? 'bg-slate-900 border-indigo-500/30' : 'bg-rose-600 border-rose-400/30'
      }`}
    >
      {/* Content row */}
      <div className="flex items-center gap-3 px-6 py-4">
        <div className={type === 'success' ? 'text-indigo-400' : 'text-white'}>
          {type === 'success'
            ? <CheckCircle2 className="w-6 h-6 shrink-0" />
            : <AlertCircle className="w-6 h-6 shrink-0" />}
        </div>
        <p className="text-white font-black text-sm">{message}</p>
      </div>

      {/* Draining progress bar */}
      <motion.div
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: duration / 1000, ease: 'linear' }}
        style={{ originX: 0 }}
        className={`h-[3px] w-full ${
          type === 'success' ? 'bg-indigo-400' : 'bg-white/60'
        }`}
      />
    </motion.div>
  );
};
