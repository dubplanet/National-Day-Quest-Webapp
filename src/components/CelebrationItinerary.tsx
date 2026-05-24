import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { X, Sparkles, Coffee, Utensils, Moon, Sun, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { generateCelebrationItinerary } from '../services/geminiService';

interface ItineraryItem {
  time: string;
  activity: string;
  details: string;
  mood: string;
}

interface CelebrationItineraryProps {
  eventName: string;
  onClose: () => void;
}

export const CelebrationItinerary: React.FC<CelebrationItineraryProps> = ({ eventName, onClose }) => {
  const { profile } = useAuth();
  const [itinerary, setItinerary] = useState<ItineraryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchItinerary = async () => {
      setLoading(true);
      try {
        const hobbies = profile?.hobbies || ['exploring', 'food', 'community'];
        const location = profile?.location?.city || 'your area';
        const data = await generateCelebrationItinerary(eventName, hobbies, location);
        setItinerary(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchItinerary();
  }, [eventName, profile]);

  const getIcon = (time: string) => {
    const t = time.toLowerCase();
    if (t.includes('morning') || t.includes('am')) return <Sun className="w-5 h-5 text-amber-500" />;
    if (t.includes('lunch') || t.includes('noon')) return <Utensils className="w-5 h-5 text-orange-500" />;
    if (t.includes('afternoon')) return <Coffee className="w-5 h-5 text-indigo-500" />;
    if (t.includes('evening') || t.includes('dinner')) return <Star className="w-5 h-5 text-violet-500" />;
    return <Moon className="w-5 h-5 text-slate-400" />;
  };

  const downloadICS = () => {
    if (itinerary.length === 0) return;
    
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}${mm}${dd}`;

    const nextDay = new Date(today);
    nextDay.setDate(today.getDate() + 1);
    const nextYyyy = nextDay.getFullYear();
    const nextMm = String(nextDay.getMonth() + 1).padStart(2, '0');
    const nextDd = String(nextDay.getDate()).padStart(2, '0');
    const nextDateStr = `${nextYyyy}${nextMm}${nextDd}`;

    const descriptionLines = itinerary.map(item => `[${item.time}] ${item.activity} - ${item.details} (${item.mood})`).join('\\n');

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//National Day Quest//Calendar//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${Date.now()}@nationaldayquest.com`,
      `DTSTART;VALUE=DATE:${dateStr}`,
      `DTEND;VALUE=DATE:${nextDateStr}`,
      `SUMMARY:Celebrate ${eventName}!`,
      `DESCRIPTION:${descriptionLines}`,
      'STATUS:CONFIRMED',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${eventName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-itinerary.ics`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, y: 50, scale: 0.9 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 50, scale: 0.9 }}
        transition={{ type: "spring", damping: 25, stiffness: 350 }}
        className="bg-white w-full max-w-2xl max-h-[85vh] rounded-[3rem] shadow-2xl relative overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="p-10 bg-slate-900 text-white shrink-0">
          <button 
            onClick={onClose}
            className="absolute top-8 right-8 p-2 hover:bg-white/10 rounded-full transition-colors"
            aria-label="Close Itinerary Modal"
          >
            <X className="w-6 h-6" />
          </button>
          
          <div className="flex items-center gap-4 mb-2">
            <div className="p-3 bg-indigo-500 rounded-2xl">
              <Sparkles className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-black">{eventName} Plan</h2>
          </div>
          <p className="text-slate-400 text-sm font-medium">Your AI-curated 24-hour celebration guide.</p>
        </div>

        {/* Content */}
        <div className="flex-grow overflow-y-auto p-10 space-y-8 bg-slate-50">
          {loading ? (
            <div className="space-y-6">
              {[1, 2, 3, 4].map(i => (
                <div key={i} className="flex gap-6 animate-pulse">
                  <div className="w-12 h-12 bg-slate-200 rounded-2xl shrink-0" />
                  <div className="space-y-3 flex-grow">
                    <div className="h-4 bg-slate-200 rounded w-1/4" />
                    <div className="h-4 bg-slate-200 rounded w-full" />
                  </div>
                </div>
              ))}
              <p className="text-center text-slate-400 font-bold text-xs uppercase animate-bounce">Consulting the Celebration Oracles...</p>
            </div>
          ) : (
            <div className="space-y-6 relative">
              {/* Timeline Line */}
              <div className="absolute left-6 top-4 bottom-4 w-0.5 bg-slate-200" />
              
              {itinerary.map((item, idx) => (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.1 }}
                  className="flex gap-6 relative z-10"
                >
                  <div className="w-12 h-12 bg-white rounded-2xl border border-slate-200 flex items-center justify-center shrink-0 shadow-sm">
                    {getIcon(item.time)}
                  </div>
                  <div className="flex-grow bg-white p-6 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
                    <div className="flex justify-between items-start mb-2">
                      <span className="text-[10px] font-black uppercase text-indigo-600 tracking-widest">{item.time}</span>
                      <span className="px-2 py-0.5 bg-slate-50 text-[8px] font-black uppercase tracking-tighter text-slate-400 rounded">
                        {item.mood}
                      </span>
                    </div>
                    <h4 className="text-lg font-black text-slate-900 mb-1">{item.activity}</h4>
                    <p className="text-sm text-slate-500 leading-relaxed font-medium">{item.details}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-8 border-t border-slate-100 bg-white text-center shrink-0">
          <p className="text-[9px] font-bold text-slate-300 uppercase tracking-[0.3em] mb-4">Itinerary generated by National Day Quest AI</p>
          <div className="flex gap-4">
             <button 
               onClick={downloadICS}
               className="flex-grow py-4 bg-slate-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest hover:transform hover:-translate-y-0.5 transition-all"
             >
               Save to Calendar
             </button>
             <button 
              onClick={() => window.print()}
              className="px-8 py-4 bg-slate-50 text-slate-900 rounded-2xl font-black text-xs uppercase tracking-widest border border-slate-200 hover:bg-slate-100 transition-all"
             >
               Print
             </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
