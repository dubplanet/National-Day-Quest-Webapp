import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, setMonth as setDateMonth, setYear as setDateYear, parseISO, isValid } from 'date-fns';
import { ChevronLeft, ChevronRight, Gift, Pizza, Sparkles, Zap, Cake, Calendar as CalendarIcon, Search, X, Check, Bell } from 'lucide-react';
import { getHolidays } from '../services/holidayService';
import { Holiday } from '../types';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { motion, AnimatePresence } from 'motion/react';
import { HolidayDetail } from './HolidayDetail';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';
import { formatDateObjToMMDDYYYY, formatToMMDDYYYY, triggerConfetti, getTimeRemaining, getLocalTimeRemaining } from '../lib/utils';
import { signInWithGoogle } from '../lib/firebase';
import { claimHolidayReward, checkRewardStatus } from '../services/xpService';

const MotionLink = motion(Link);

export const CalendarView: React.FC = () => {
  const { user, profile } = useAuth();
  const { searchQuery, setSearchQuery } = useSearch();
  const location = useLocation();
  const navigate = useNavigate();
  const { date: dateParam, slug: slugParam } = useParams();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date());
  const [showGuestConfetti, setShowGuestConfetti] = useState(false);
  const [showXPFloat, setShowXPFloat] = useState(false);
  const [showSignupPrompt, setShowSignupPrompt] = useState(false);
  const [isTodayQuestClaimed, setIsTodayQuestClaimed] = useState(false);
  const [shouldAnimateHero, setShouldAnimateHero] = useState(false);
  
  // Timer for Next Quest
  const [mainTimer, setMainTimer] = useState(getLocalTimeRemaining());

  useEffect(() => {
    const hasSeenAnimation = sessionStorage.getItem('hero_reveal_seen');
    if (!hasSeenAnimation) {
      setShouldAnimateHero(true);
      sessionStorage.setItem('hero_reveal_seen', 'true');
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      const remaining = getLocalTimeRemaining();
      setMainTimer(remaining);
      
      // Midnight Flip Logic: if total is exactly 0 or hits -ve, we might need a refresh
      // Typically we just let state update, but user asked for localized midnight flip
      if (remaining.total <= 0 && remaining.total > -1500) {
        window.location.reload(); 
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Helper to get slug from name
  const getSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const getHolidaysForDay = (day: Date) => {
    // Robust local date string generation using date-fns
    const dayStr = format(day, 'yyyy-MM-dd');
    
    let publicHolidays = holidays.filter(h => h.date === dayStr);
    
    // Add personal events
    const personal = (profile?.personalEvents || [])
      .filter(e => {
        // Parse YYYY-MM-DD manually to avoid timezone shift
        const [y, m, d] = e.date.split('-').map(Number);
        const eventMonth = m - 1;
        const eventDay = d;

        // If recurring (birthday), check if month and day match. Otherwise check exact year too.
        if (e.isRecurring) {
          return eventMonth === day.getMonth() && eventDay === day.getDate();
        }
        return e.date === dayStr;
      })
      .map(e => ({
        id: e.id,
        name: e.name,
        date: dayStr,
        description: `Your personal ${e.type} quest!`,
        categories: [e.type === 'birthday' ? 'Birthday' : 'Quest'],
        isPersonal: true,
        type: e.type
      }));

    return [...personal, ...publicHolidays];
  };

  const todayHolidays = React.useMemo(() => getHolidaysForDay(new Date()), [holidays, profile]);
  const selectedHolidays = React.useMemo(() => selectedDay ? getHolidaysForDay(selectedDay) : [], [selectedDay, holidays, profile]);

  const todayHolidayId = todayHolidays[0]?.id;

  useEffect(() => {
    const checkStatus = async () => {
      if (user?.uid && todayHolidayId) {
        try {
          const status = await checkRewardStatus(user.uid, todayHolidayId);
          if (status) {
            setIsTodayQuestClaimed(status.allianceClaimed);
          }
        } catch (err) {
          console.error("Check status failed:", err);
        }
      }
    };
    if (todayHolidayId) checkStatus();
  }, [user?.uid, todayHolidayId]);

  // Sync state with URL params
  useEffect(() => {
    if (dateParam) {
      const parsedDate = parseISO(dateParam);
      if (isValid(parsedDate)) {
        setSelectedDay(parsedDate);
        if (!isSameMonth(parsedDate, currentDate)) {
          setCurrentDate(parsedDate);
        }
      }
    } else {
      // Robust local today initialization
      const today = new Date();
      setSelectedDay(today);
      if (!isSameMonth(today, currentDate)) {
        setCurrentDate(today);
      }
    }
  }, [dateParam]);

  const holidaySearchResults = React.useMemo(() => {
    // ... rest of search results logic (unchanged)
    if (!searchQuery || searchQuery.trim().length < 2) return [];
    
    const query = searchQuery.toLowerCase().trim();
    const results: Holiday[] = [];
    
    // Attempt to match query against date formats
    const monthNames = [
      'january', 'february', 'march', 'april', 'may', 'june',
      'july', 'august', 'september', 'october', 'november', 'december'
    ];
    const monthNamesShort = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

    // Possible date matching
    let targetMmDd: string | null = null;
    
    // Format: "M/D" or "MM/DD"
    const slashMatch = query.match(/^(\d{1,2})\/(\d{1,2})$/);
    if (slashMatch) {
      targetMmDd = `${slashMatch[1].padStart(2, '0')}-${slashMatch[2].padStart(2, '0')}`;
    }

    // Format: "Month D" or "Month Dth"
    const wordMatch = query.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/);
    if (wordMatch) {
      const mIdx = monthNames.findIndex(m => m.startsWith(wordMatch[1])) || monthNamesShort.indexOf(wordMatch[1]);
      if (mIdx !== -1) {
        targetMmDd = `${(mIdx + 1).toString().padStart(2, '0')}-${wordMatch[2].padStart(2, '0')}`;
      }
    }

    // Search in nationalRegistry (Fixed Dates)
    Object.entries(nationalRegistry).forEach(([mmDd, names]) => {
      const isDateMatch = targetMmDd ? mmDd === targetMmDd : false;
      
      // Dedup names to prevent duplicate keys if they exist in registry
      const uniqueNames = Array.from(new Set(names));
      uniqueNames.forEach(name => {
        if (name.toLowerCase().includes(query) || isDateMatch) {
          results.push({
            id: `search-${mmDd}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            name: name,
            date: `2026-${mmDd}`, // Reference year for search result display
            description: `${name} is observed on ${mmDd.split('-')[0]}/${mmDd.split('-')[1]} every year.`,
            categories: ['National Day'],
            type: 'national'
          } as Holiday);
        }
      });
    });

    return results.slice(0, 50); // Limit results
  }, [searchQuery]);

  const selectedHoliday = React.useMemo(() => {
    // If slug is present in URL, try to find the holiday on the selected day
    if (slugParam && selectedDay) {
      const dayHolidays = getHolidaysForDay(selectedDay);
      const match = dayHolidays.find(h => getSlug(h.name) === slugParam);
      if (match) return match;

      // Fallback: Check search results if slug matches
      const searchMatch = holidaySearchResults.find(h => getSlug(h.name) === slugParam);
      if (searchMatch) return searchMatch;

      // Fallback: Check all holidays in current view
      const viewMatch = holidays.find(h => getSlug(h.name) === slugParam);
      if (viewMatch) return viewMatch;
    }

    return undefined;
  }, [slugParam, selectedDay, holidays, holidaySearchResults, profile]);

  // Deep linking logic removed in favor of nested routing (/:date/:slug)
  
  const handleCloseDetail = () => {
    if (dateParam) {
      navigate(`/${dateParam}`, { replace: true });
    } else if (selectedDay) {
      navigate(`/${format(selectedDay, 'yyyy-MM-dd')}`, { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  useEffect(() => {
    const fetch = async () => {
      try {
        setLoading(true);
        const data = await getHolidays(currentDate.getMonth(), currentDate.getFullYear());
        
        // Dedup by name + final date as a safety measure
        const uniqueHolidaysSet = new Map<string, Holiday>();
        data.forEach(h => {
          const key = `${h.name.toLowerCase()}-${h.date}`;
          if (!uniqueHolidaysSet.has(key)) {
            uniqueHolidaysSet.set(key, h);
          }
        });

        const finalData = Array.from(uniqueHolidaysSet.values());
        setHolidays(finalData);
      } catch (error) {
        console.error("Error fetching holidays:", error);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, [currentDate]);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const weekStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const weekEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  
  const calendarDays = eachDayOfInterval({ start: weekStart, end: weekEnd });

  // SEO and JSON-LD Logic
  useEffect(() => {
    const displayDate = selectedDay || new Date();
    const formattedDate = formatDateObjToMMDDYYYY(displayDate);
    const seoTitle = `What national day is today? ${formattedDate}`;
    
    // Update Document Title and Meta Tags
    document.title = seoTitle;
    
    // Update OG Title for social sharing
    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (!ogTitle) {
      ogTitle = document.createElement('meta');
      ogTitle.setAttribute('property', 'og:title');
      document.head.appendChild(ogTitle);
    }
    ogTitle.setAttribute('content', seoTitle);

    // Update Meta Description
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    const description = `Discover today's national holidays and special events for ${formattedDate}. Join the daily quest and celebrate with us!`;
    metaDesc.setAttribute('content', description);

    // Remove existing Schema script if any
    const existingScript = document.getElementById('seo-schema');
    if (existingScript) existingScript.remove();

    // Create JSON-LD
    const schemaData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "SpecialAnnouncement",
          "name": seoTitle,
          "text": `Discover today's national holidays and special events for ${formattedDate}.`,
          "datePublished": new Date().toISOString(),
          "url": window.location.href
        },
        {
          "@type": "FAQPage",
          "mainEntity": [{
            "@type": "Question",
            "name": "What national day is today?",
            "acceptedAnswer": {
              "@type": "Answer",
              "text": `${formattedDate} is ${todayHolidays.map(h => h.name).join(', ')}.`
            }
          }]
        },
        {
          "@type": "SpeakableSpecification",
          "cssSelector": [".featured-quest-name", ".quest-date"]
        },
        ...selectedHolidays.map(h => ({
          "@type": "Event",
          "name": h.name,
          "startDate": h.date,
          "description": h.description,
          "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
          "eventStatus": "https://schema.org/EventScheduled",
          "location": {
            "@type": "VirtualLocation",
            "url": window.location.href
          }
        }))
      ]
    };

    const script = document.createElement('script');
    script.id = 'seo-schema';
    script.type = 'application/ld+json';
    script.text = JSON.stringify(schemaData);
    document.head.appendChild(script);

    return () => {
      const cleanupScript = document.getElementById('seo-schema');
      if (cleanupScript) cleanupScript.remove();
    };
  }, [selectedDay, selectedHolidays]);

  const getNextPersonalEvent = () => {
    if (!profile?.personalEvents || profile.personalEvents.length === 0) return null;
    const nowStr = format(new Date(), 'yyyy-MM-dd');
    
    const sorted = [...profile.personalEvents].sort((a, b) => {
      return a.date.localeCompare(b.date);
    });
    
    // Find the first event that is today or in the future
    const next = sorted.find(e => e.date >= nowStr);
    return next || sorted[0]; // Roll over to first event if all are in the past
  };

  const nextEvent = getNextPersonalEvent();

  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setCurrentDate(setDateMonth(currentDate, parseInt(e.target.value)));
  };

  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setCurrentDate(setDateYear(currentDate, parseInt(e.target.value)));
  };

  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const yearsList = Array.from({ length: 11 }, (_, i) => 2020 + i);

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 md:py-8 space-y-6 md:space-y-8">
      <AnimatePresence>
        {selectedHoliday && (
          <HolidayDetail 
            holiday={selectedHoliday} 
            onClose={handleCloseDetail} 
          />
        )}
      </AnimatePresence>

      <motion.div 
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1.5, ease: "easeOut" }}
        className="text-center pt-4 md:pt-8"
      >
        <h1 
          className="text-3xl md:text-5xl lg:text-6xl font-light text-[#001f3f] tracking-tight leading-tight"
          id="main-seo-header"
        >
          What national day is today? <span className="quest-date font-black">{format(new Date(), 'MM/dd/yyyy')}</span>
        </h1>
      </motion.div>

      {/* NEW Restructured Hero Section */}
      <div className="flex flex-col lg:flex-row items-stretch justify-between gap-8 lg:gap-12 min-h-[500px]">
        {/* Left Column: Calendar Container */}
        <div className="w-full lg:w-[420px] shrink-0 space-y-6">
          {/* Next Quest Countdown Card */}
          <AnimatePresence mode="wait">
            <motion.div 
              key={mainTimer.total <= 0 ? 'flipped' : 'counting'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-[48px] p-8 md:p-10 bg-[#0c111d] border-2 border-slate-800/30 shadow-2xl overflow-hidden relative"
            >
              <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
                {/* Left: Timer Box */}
                <div className="flex flex-col items-center md:items-start space-y-6">
                  <div className="flex flex-col items-center sm:items-start md:ml-12">
                    <h4 className="text-[10px] sm:text-[12px] font-black uppercase text-[#818cf8] tracking-[0.2em] leading-none mb-1.5">
                      TODAY’S QUEST ENDS
                    </h4>
                    <div className="w-full flex justify-center sm:justify-start pr-0 sm:pr-8">
                       <span className="text-[8px] sm:text-[10px] font-black uppercase text-[#818cf8]/50 tracking-[0.3em]">IN</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-6">
                    <div className="relative group">
                      <span className="text-5xl sm:text-7xl md:text-8xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_20px_rgba(255,184,0,0.5)]">
                        {mainTimer.hh}
                      </span>
                    </div>
                    <div className="flex flex-col gap-3 mx-1">
                      <div className="w-2 h-2 rounded-full bg-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
                      <div className="w-2 h-2 rounded-full bg-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
                    </div>
                    <div className="relative group">
                      <span className="text-5xl sm:text-7xl md:text-8xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_20px_rgba(255,184,0,0.5)]">
                        {mainTimer.mm}
                      </span>
                    </div>
                    <div className="flex flex-col gap-3 mx-1">
                      <div className="w-2 h-2 rounded-full bg-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
                      <div className="w-2 h-2 rounded-full bg-indigo-500/50 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
                    </div>
                    <div className="relative group">
                      <span className="text-5xl sm:text-7xl md:text-8xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_20px_rgba(255,184,0,0.5)]">
                        {mainTimer.ss}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Tomorrow Info */}
                <div className="flex flex-col items-center md:items-end text-center md:text-right space-y-2 mt-4 md:mt-12 shrink-0">
                  <p className="text-[12px] sm:text-[14px] font-bold text-slate-500 uppercase tracking-[0.25em] leading-none mb-1">UNTIL TOMORROW'S</p>
                  <p className="text-[20px] sm:text-[24px] font-black text-white uppercase tracking-[0.1em] leading-tight">QUEST</p>
                </div>
              </div>
              
              {/* Subtle Atmospheric Effects */}
              <div className="absolute -bottom-24 -left-24 w-80 h-80 bg-indigo-600/10 rounded-full blur-[120px] pointer-events-none" />
              <div className="absolute top-0 right-0 w-full h-full bg-gradient-to-br from-indigo-500/5 to-transparent pointer-events-none" />
            </motion.div>
          </AnimatePresence>

          {/* Monthly Calendar Card */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="rounded-[32px] p-6 md:p-8 bg-white border-2 border-slate-100 shadow-xl overflow-hidden"
          >
            <div className="flex justify-between items-center mb-6 md:mb-8">
              <div className="flex gap-2">
                <select
                  value={currentDate.getMonth()}
                  onChange={handleMonthChange}
                  className="bg-transparent font-black text-2xl md:text-3xl text-slate-900 border-none p-0 focus:ring-0 cursor-pointer hover:text-indigo-600 transition-colors appearance-none"
                >
                  {monthsList.map((month, i) => (
                    <option key={month} value={i}>{month}</option>
                  ))}
                </select>
                <select
                  value={currentDate.getFullYear()}
                  onChange={handleYearChange}
                  className="bg-transparent font-black text-2xl md:text-3xl text-slate-400 border-none p-0 focus:ring-0 cursor-pointer hover:text-indigo-600 transition-colors appearance-none"
                >
                  {yearsList.map(year => (
                    <option key={year} value={year}>{year}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setCurrentDate(subMonths(currentDate, 1))} className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">
                  <ChevronLeft className="w-5 h-5 text-slate-900" />
                </button>
                <button onClick={() => setCurrentDate(addMonths(currentDate, 1))} className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors">
                  <ChevronRight className="w-5 h-5 text-slate-900" />
                </button>
              </div>
            </div>
            
            <div className="grid grid-cols-7 gap-2 text-center text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">
              <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
            </div>
            
            <div className="grid grid-cols-7 gap-2 relative">
              {calendarDays.map((day) => {
                const holidaysCount = getHolidaysForDay(day).length;
                const isToday = isSameDay(day, new Date());
                const isSelected = selectedDay && isSameDay(day, selectedDay);
                const isCurrentMonth = isSameMonth(day, monthStart);

                if (!isCurrentMonth) return <div key={`empty-${day.toISOString()}`} />;

                return (
                  <MotionLink
                    key={`day-${day.toISOString()}`}
                    to={`/${format(day, 'yyyy-MM-dd')}`}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={`
                      aspect-square flex flex-col items-center justify-center rounded-2xl text-xs font-black transition-all border-2 relative group/day
                      ${isSelected ? 'text-white border-indigo-600 shadow-md scale-105 z-10' : 'hover:bg-slate-50 border-transparent'}
                      ${isToday && !isSelected ? 'border-amber-400 text-slate-900 font-bold' : ''}
                      ${holidaysCount > 0 && !isSelected && !isToday ? 'bg-indigo-50 text-indigo-900' : ''}
                    `}
                    style={isSelected ? { backgroundColor: '#4f46e5' } : {}}
                  >
                    {format(day, 'd')}
                    {holidaysCount > 0 && (
                      <div className={`absolute bottom-1.5 w-1 h-1 rounded-full ${isSelected ? 'bg-white' : isToday ? 'bg-amber-600' : 'bg-rose-500'}`} />
                    )}

                    {/* Hover Tooltip */}
                    {holidaysCount > 0 && (
                      <div className={`
                        absolute bottom-full mb-3 w-56 bg-slate-900 text-white p-4 rounded-2xl text-[10px] pointer-events-none opacity-0 group-hover/day:opacity-100 transition-all z-50 shadow-2xl transform translate-y-1 group-hover/day:translate-y-0
                        ${day.getDay() <= 1 ? 'left-0 translate-x-0' : day.getDay() >= 5 ? 'right-0 translate-x-0 left-auto' : 'left-1/2 -translate-x-1/2'}
                      `}>
                        <div className="text-[9px] font-black uppercase tracking-[0.2em] text-indigo-400 mb-2 font-sans">Events On This Day</div>
                        <div className="space-y-1 text-left font-sans">
                          {getHolidaysForDay(day).slice(0, 4).map((h, idx) => (
                            <div key={h.id || `${day.toISOString()}-${idx}`} className="flex items-start gap-1.5 leading-tight">
                              <div className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${h.isPersonal ? 'bg-rose-500' : 'bg-indigo-400'}`} />
                              <span className="font-bold text-left">{h.name}</span>
                            </div>
                          ))}
                          {holidaysCount > 4 && <div className="text-slate-400 pl-3 font-bold">+{holidaysCount - 4} more quests</div>}
                        </div>
                        <div className={`
                          absolute top-full border-8 border-transparent border-t-slate-900
                          ${day.getDay() <= 1 ? 'left-3' : day.getDay() >= 5 ? 'right-3' : 'left-1/2 -translate-x-1/2'}
                        `} />
                      </div>
                    )}
                  </MotionLink>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* Center / Right Section Removed as requested */}
      </div>
      <div className="pt-8">
        {/* List Column: Daily Quest Discovery */}
        <div className="space-y-8">
          <div className="space-y-2 border-l-4 border-indigo-600 pl-6">
            <h2 className="text-4xl md:text-5xl font-black text-[#001f3f] tracking-tighter">
              {selectedDay ? formatDateObjToMMDDYYYY(selectedDay) : formatDateObjToMMDDYYYY(new Date())}
            </h2>
            <p className="text-xs font-black text-indigo-400 uppercase tracking-[0.3em] opacity-60">
              Daily Quest Discovery
            </p>
          </div>

          <div className="space-y-4">
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-24 bg-slate-50 animate-pulse rounded-3xl border border-slate-100" />
              ))
            ) : selectedHolidays.length > 0 ? (
              selectedHolidays.map((h) => (
                <motion.div
                  key={h.id}
                  layoutId={h.id}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="p-6 rounded-[32px] bg-white border-2 border-slate-100 hover:border-indigo-600 transition-all group flex items-center gap-6 shadow-sm"
                >
                  <div className="p-4 bg-slate-50 rounded-2xl group-hover:bg-indigo-50 transition-colors shrink-0">
                    {h.isPersonal ? (
                      h.type === 'birthday' ? <Cake className="w-6 h-6 text-rose-500" /> : <Gift className="w-6 h-6 text-indigo-500" />
                    ) : (
                      h.categories?.includes('Food') ? <Pizza className="w-6 h-6 text-orange-500" /> : <Gift className="w-6 h-6 text-indigo-500" />
                    )}
                  </div>

                  <div className="flex-grow flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-black text-slate-900 group-hover:text-indigo-600 transition-colors uppercase tracking-tight leading-tight">{h.name}</h4>
                      <p className="text-slate-500 font-bold text-[10px] uppercase tracking-wider mt-1 flex items-center gap-2">
                         {h.isPersonal ? 'Your Event' : 'National Day'}
                      </p>
                    </div>

                    <Link 
                      to={`/${format(parseISO(h.date), 'yyyy-MM-dd')}/${getSlug(h.name)}`}
                      className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shrink-0 shadow-sm hover:bg-indigo-700"
                    >
                      Details
                    </Link>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="py-20 text-center bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200">
                <Gift className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                <h3 className="text-xl font-black text-slate-900">
                  No events found
                </h3>
                <p className="text-slate-500 font-bold text-sm max-w-xs mx-auto mt-2">
                  Check out a different date or month to discover more quests!
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Global Search Results Section at Bottom */}
      <div className="pt-12 border-t border-slate-100">
          <div className="rounded-[32px] bg-slate-50 border-2 border-slate-100 p-8 md:p-12 space-y-8 min-h-[400px]">
          <div className="max-w-3xl mx-auto space-y-4 text-center">
            <h3 className="text-3xl font-black text-slate-900">Deep Search</h3>
            <p className="text-slate-500 font-bold">Search through thousands of national days and holidays across the globe.</p>
            
            <div className="relative group mt-8">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
              <input
                type="text"
                placeholder="Search quest name or date (e.g. Pizza, Oct 12)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border-2 border-slate-100 rounded-[2.5rem] py-6 pl-16 pr-6 text-lg font-black placeholder:text-slate-400 focus:outline-none focus:ring-8 focus:ring-indigo-600/5 focus:border-indigo-600 transition-all shadow-lg"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-6 top-1/2 -translate-y-1/2 p-2 hover:bg-slate-100 rounded-full text-slate-400"
                >
                  <X className="w-6 h-6" />
                </button>
              )}
            </div>
          </div>

          <AnimatePresence>
            {searchQuery && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="space-y-6"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <h4 className="text-xs font-black uppercase text-slate-400 tracking-[0.3em]">
                    Results for "{searchQuery}"
                  </h4>
                  <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full uppercase tracking-widest">
                    {holidaySearchResults.length} found
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {holidaySearchResults.length > 0 ? (
                    holidaySearchResults.map((h) => (
                      <motion.div
                        key={h.id}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="p-5 bg-white rounded-3xl border border-slate-200 hover:border-indigo-600 transition-all group flex items-start gap-4 shadow-sm"
                      >
                        <div className="p-3 bg-slate-50 rounded-xl group-hover:bg-indigo-50 transition-colors shrink-0">
                           {h.categories?.includes('Food') ? <Pizza className="w-5 h-5 text-orange-500" /> : <Gift className="w-5 h-5 text-indigo-500" />}
                        </div>
                        <div className="flex-grow min-w-0">
                           <h5 className="font-black text-sm text-slate-900 truncate uppercase tracking-tight">{h.name}</h5>
                           <p className="text-[10px] font-bold text-slate-400 mt-1">{formatToMMDDYYYY(h.date)}</p>
                           <Link 
                             to={`/${format(parseISO(h.date), 'yyyy-MM-dd')}/${getSlug(h.name)}`}
                             className="mt-3 text-[9px] font-black uppercase text-indigo-600 hover:text-indigo-800 transition-colors tracking-widest"
                           >
                             View Details →
                           </Link>
                        </div>
                      </motion.div>
                    ))
                  ) : (
                    <div className="col-span-full py-12 text-center text-slate-400 font-bold">
                       No matches found. Try a different keyword!
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
