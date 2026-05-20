import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Camera, X, Wand2, CreditCard, Loader2, Download, Share2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { generateCelebrationCardImage } from '../services/geminiService';
import { db } from '../lib/firebase';
import { doc, updateDoc, increment } from 'firebase/firestore';

interface CelebrationCardGeneratorProps {
  onClose?: () => void;
}

export const CelebrationCardGenerator: React.FC<CelebrationCardGeneratorProps> = ({ onClose }) => {
  const { profile, user } = useAuth();
  const [celebrationType, setCelebrationType] = useState<string>('');
  const [recipient, setRecipient] = useState('');
  const [sender, setSender] = useState('');
  const [emotionalTone, setEmotionalTone] = useState('Joyful');
  const [customDetails, setCustomDetails] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!celebrationType || !user || !profile) return;
    if (profile.credits <= 0) {
      setError("You've run out of credits! Work on more quests to earn more.");
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const imageData = await generateCelebrationCardImage(celebrationType, customDetails, recipient, sender, emotionalTone);
      
      // Deduct credit
      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        credits: increment(-1)
      });

      setGeneratedImage(imageData);
    } catch (err: any) {
      console.error(err);
      setError("The AI is currently busy celebrating. Please try again in a moment.");
    } finally {
      setIsGenerating(false);
    }
  };

  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const shareCard = async () => {
    if (!generatedImage) return;
    setShareFeedback(null);
    try {
      const response = await fetch(generatedImage);
      const blob = await response.blob();
      const file = new File([blob], `celebration-${celebrationType.toLowerCase()}.png`, { type: 'image/png' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Celebration Card for ${recipient}`,
          text: `Check out this 3D Celebration Card generated for ${recipient}!`,
        });
      } else if (navigator.share) {
        await navigator.share({
          title: `Celebration Card for ${recipient}`,
          text: `Check out this 3D Celebration Card generated for ${recipient}!`,
          url: window.location.origin
        });
      } else {
        await navigator.clipboard.writeText(generatedImage);
        setShareFeedback("Copied to Clipboard!");
        setTimeout(() => setShareFeedback(null), 3000);
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error("Error sharing card:", err);
        try {
          await navigator.clipboard.writeText(generatedImage);
          setShareFeedback("Copied to Clipboard!");
          setTimeout(() => setShareFeedback(null), 3000);
        } catch (clipErr) {
          console.error("Clipboard copy failed:", clipErr);
        }
      }
    }
  };

  const downloadImage = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `celebration-${celebrationType.toLowerCase()}.png`;
    link.click();
  };

  return (
    <div className="bg-white rounded-[3rem] shadow-2xl overflow-hidden max-w-2xl w-full mx-auto border border-slate-100">
      <div className="p-8 md:p-12">
        <div className="flex justify-between items-start mb-8">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="bg-indigo-100 p-2 rounded-xl">
                <Wand2 className="w-5 h-5 text-indigo-600" />
              </div>
              <span className="text-[10px] font-black text-indigo-600 uppercase tracking-widest">Premium Feature</span>
            </div>
            <h2 className="text-3xl font-black text-slate-900 uppercase tracking-tight">3D Celebration Card</h2>
            <p className="text-slate-500 text-sm font-medium mt-1">Generate a high-detail AI masterpiece for your special event.</p>
          </div>
          <div className="flex flex-col items-end">
            <div className="flex items-center gap-2 bg-amber-50 px-4 py-2 rounded-2xl border border-amber-100">
              <CreditCard className="w-4 h-4 text-amber-600" />
              <span className="text-sm font-black text-amber-600">{profile?.credits || 0} Credits</span>
            </div>
            {onClose && (
              <button 
                onClick={onClose}
                className="mt-4 p-2 hover:bg-slate-100 rounded-full text-slate-400 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            )}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {!generatedImage ? (
            <motion.div 
              key="form"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-6"
            >
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Celebration Type</label>
                <div className="relative">
                  <Sparkles className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-indigo-500" />
                  <select
                    value={celebrationType}
                    onChange={(e) => setCelebrationType(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-indigo-600 focus:bg-white transition-all text-sm font-bold appearance-none cursor-pointer"
                  >
                    <option value="">Select Celebration Theme</option>
                    <option value="Birthday">🎂 Birthday</option>
                    <option value="Christmas">🎄 Christmas</option>
                    <option value="Mother's Day">🌸 Mother's Day</option>
                    <option value="Father's Day">⛰️ Father's Day</option>
                    <option value="Anniversary">💍 Anniversary</option>
                  </select>
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-40">
                    <motion.div 
                      animate={{ rotate: [0, 90, 0] }} 
                      transition={{ duration: 2, repeat: Infinity }}
                      className="w-2 h-2 bg-indigo-600 rounded-full"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">To: (Recipient)</label>
                  <input
                    type="text"
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="Mom"
                    className="w-full p-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-indigo-600 focus:bg-white transition-all text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">From: (Sender)</label>
                  <input
                    type="text"
                    value={sender}
                    onChange={(e) => setSender(e.target.value)}
                    placeholder="Mike"
                    className="w-full p-4 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-indigo-600 focus:bg-white transition-all text-sm font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Emotional Tone</label>
                <div className="flex flex-wrap gap-2">
                  {['Joyful', 'Romantic', 'Elegant', 'Sympathetic', 'Whimsical', 'Serious'].map((tone) => (
                    <button
                      key={tone}
                      onClick={() => setEmotionalTone(tone)}
                      className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                        emotionalTone === tone 
                          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-200 scale-105' 
                          : 'bg-slate-50 text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {tone.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-3">Additional Context (Optional)</label>
                <textarea
                  value={customDetails}
                  onChange={(e) => setCustomDetails(e.target.value)}
                  placeholder="e.g. Include a small robot, make it very colorful..."
                  rows={3}
                  className="w-full p-5 bg-slate-50 rounded-2xl border-2 border-transparent focus:border-indigo-600 focus:bg-white transition-all text-sm font-bold resize-none"
                />
              </div>

              {error && (
                <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600 text-xs font-bold">
                  {error}
                </div>
              )}

              <button
                onClick={handleGenerate}
                disabled={isGenerating || !celebrationType || (profile?.credits || 0) <= 0}
                className="w-full h-16 bg-slate-900 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl hover:-translate-y-1 hover:bg-slate-800 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:translate-y-0 disabled:bg-slate-200"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Rendering Diorama...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-5 h-5" />
                    <span>Generate Artwork (-1 Credit)</span>
                  </>
                )}
              </button>
            </motion.div>
          ) : (
            <motion.div 
              key="result"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-6"
            >
              <div className="aspect-[9/16] max-h-[60vh] mx-auto rounded-[2rem] overflow-hidden bg-slate-50 border border-slate-100 shadow-inner group relative">
                <img 
                  src={generatedImage} 
                  alt="Generated Celebration" 
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <div className="flex gap-2">
                    <button 
                      onClick={downloadImage}
                      className="p-3 bg-white text-slate-900 rounded-xl hover:scale-110 transition-transform"
                      title="Download Image"
                    >
                      <Download className="w-5 h-5" />
                    </button>
                    <button 
                      onClick={shareCard}
                      className="p-3 bg-white text-slate-900 rounded-xl hover:scale-110 transition-transform"
                      title="Share Card"
                    >
                      <Share2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {shareFeedback && (
                <div className="text-center text-xs font-black text-emerald-500 uppercase tracking-widest animate-pulse">
                  {shareFeedback}
                </div>
              )}

              <div className="flex gap-4">
                <button
                  onClick={() => setGeneratedImage(null)}
                  className="flex-grow h-14 bg-slate-100 text-slate-900 rounded-2xl font-black uppercase tracking-widest hover:bg-slate-200 transition-colors"
                >
                  Create Another
                </button>
                <button
                  onClick={shareCard}
                  className="flex-grow h-14 bg-indigo-650 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
                >
                  <Share2 className="w-5 h-5" />
                  <span>Share Card</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
