import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, Link } from 'react-router-dom';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, setMonth as setDateMonth, setYear as setDateYear } from 'date-fns';
import { ChevronLeft, ChevronRight, Gift, Pizza, Sparkles, Zap, Cake, Calendar as CalendarIcon, Search, X, Check, Bell } from 'lucide-react';
import { getHolidays } from '../services/holidayService';
import { Holiday } from '../types';
import { useAuth } from '../context/AuthContext';
import { useSearch } from '../context/SearchContext';
import { motion, AnimatePresence } from 'motion/react';
const HolidayDetail = React.lazy(() => import('./HolidayDetail').then(module => ({ default: module.HolidayDetail })));
import { HolidayLogo } from './HolidayLogo';
import { HeroSection } from './HeroSection';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';
import { formatDateObjToMMDDYYYY, formatToMMDDYYYY, triggerConfetti, triggerFireworks, getTimeRemaining, getLocalTimeRemaining } from '../lib/utils';
import { signInWithGoogle, db } from '../lib/firebase';
import { doc, updateDoc, arrayUnion, collection, query, onSnapshot } from 'firebase/firestore';
import { Toast } from './Toast';
import { claimHolidayReward, checkRewardStatus } from '../services/xpService';
import holidayContent from '../data/holidayContent.json';
const DailyTrivia = React.lazy(() => import('./DailyTrivia').then(module => ({ default: module.DailyTrivia })));

const MotionLink = motion(Link);

// ─── Image URL Resolution ─────────────────────────────────────────────────────
function getHolidayImagePath(name: string): string | null {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const data = (holidayContent as any)[slug];
  if (!data?.hasImage) return null;
  // Prefer webp, fallback slug special-case for paperclip
  const base = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
  const fmt  = data.imageFormat === 'webp' ? 'webp' : 'jpg';
  return `/holiday-images/${base}.${fmt}`;
}

// ─── Category Gradient Fallbacks ─────────────────────────────────────────────
function getCategoryGradient(categories?: string[]): string {
  const cat = (categories?.[0] || '').toLowerCase();
  if (/food|beverage|drink|bake|cook/.test(cat))         return 'bg-gradient-to-br from-orange-500 via-rose-500 to-red-600';
  if (/animal/.test(cat))                                return 'bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600';
  if (/health|wellness/.test(cat))                       return 'bg-gradient-to-br from-sky-500 via-blue-500 to-cyan-600';
  if (/music|art/.test(cat))                             return 'bg-gradient-to-br from-purple-500 via-violet-500 to-fuchsia-600';
  if (/science|tech|space/.test(cat))                    return 'bg-gradient-to-br from-blue-600 via-indigo-600 to-violet-700';
  if (/sport/.test(cat))                                 return 'bg-gradient-to-br from-yellow-500 via-orange-500 to-amber-600';
  if (/nature|environment/.test(cat))                    return 'bg-gradient-to-br from-green-500 via-emerald-600 to-teal-700';
  if (/histor|cultur/.test(cat))                         return 'bg-gradient-to-br from-amber-500 via-yellow-500 to-orange-600';
  if (/birthday|quest/.test(cat))                        return 'bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600';
  return 'bg-gradient-to-br from-indigo-600 via-violet-600 to-purple-700';
}

export const CalendarView: React.FC = () => {
  const [isDark, setIsDark] = React.useState(() => document.documentElement.classList.contains('theme-dark'));

  React.useEffect(() => {
    const handleTheme = (e: Event) => {
      const custom = e as CustomEvent<{ isDark: boolean }>;
      setIsDark(custom.detail.isDark);
    };
    window.addEventListener('theme-changed', handleTheme);
    return () => window.removeEventListener('theme-changed', handleTheme);
  }, []);
  const { user, profile } = useAuth();
  const { searchQuery, setSearchQuery } = useSearch();
  const location = useLocation();
  const navigate = useNavigate();
  const { date: dateParam, slug: slugParam } = useParams();

  const calendarRef = React.useRef<HTMLDivElement>(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<Date | null>(new Date());
  const [showGuestConfetti, setShowGuestConfetti] = useState(false);
  const [showXPFloat, setShowXPFloat] = useState(false);
  const [showSignupPrompt, setShowSignupPrompt] = useState(false);
  const [isTodayQuestClaimed, setIsTodayQuestClaimed] = useState(false);
  const [shouldAnimateHero, setShouldAnimateHero] = useState(false);
  const [memorialDayCelebration, setMemorialDayCelebration] = useState(false);
  const [independenceDayCelebration, setIndependenceDayCelebration] = useState(false);
  const [sharedEvent, setSharedEvent] = useState<{ name: string; date: string; type: string } | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [dbOverrides, setDbOverrides] = useState<Holiday[]>([]);

  useEffect(() => {
    const q = query(collection(db, 'holidays'));
    const unsubscribe = onSnapshot(q, (snap) => {
      const list = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Holiday));
      setDbOverrides(list);
    }, (err) => console.error("Error fetching db overrides for search:", err));
    return () => unsubscribe();
  }, []);
  
  // Parse shared personal event from query parameters
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const eventName = params.get('sharedEvent');
    const eventDate = params.get('date');
    const eventType = params.get('type');

    if (eventName && eventDate) {
      setSharedEvent({
        name: eventName,
        date: eventDate,
        type: eventType || 'custom'
      });
      // Trigger a celebratory confetti shower
      setTimeout(() => {
        triggerConfetti();
      }, 800);
    }
  }, []);

  const handleAddSharedEvent = async () => {
    if (!user || !sharedEvent) return;
    setIsAddingEvent(true);
    try {
      const userRef = doc(db, 'users', user.uid);
      const newEvent = {
        id: `event-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        name: sharedEvent.name,
        type: sharedEvent.type as any,
        date: sharedEvent.date,
        isRecurring: false
      };
      await updateDoc(userRef, {
        personalEvents: arrayUnion(newEvent)
      });
      setToast({ message: 'Celebration added to your calendar!', type: 'success' });
      setSharedEvent(null);
      // Remove query parameters from URL
      navigate('/', { replace: true });
    } catch (err) {
      console.error("Failed to add shared event:", err);
      setToast({ message: 'Failed to add celebration.', type: 'error' });
    } finally {
      setIsAddingEvent(false);
    }
  };

  // Memorial Day One-Time Celebration Logic
  useEffect(() => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    const yearHolidays = floatingHolidays[currentYear] || [];
    const memorialDayConfig = yearHolidays.find(h => h.name === 'Memorial Day');
    const isMemorialDay = memorialDayConfig && currentMonth === memorialDayConfig.month && currentDay === memorialDayConfig.dayOfMonth;

    // Check for test query param
    const params = new URLSearchParams(window.location.search);
    const isTest = params.get('test') === 'memorial-day';

    if (isTest || isMemorialDay) {
      const storageKey = `has_seen_memorial_day_${currentYear}`;
      const hasSeen = localStorage.getItem(storageKey);

      if (isTest || !hasSeen) {
        if (!isTest) {
          localStorage.setItem(storageKey, 'true');
        }
        // Delay slightly for smooth page load/entrance transition
        const timer = setTimeout(() => {
          setMemorialDayCelebration(true);
          // Trigger American colored confetti: Red (#EF4444), White (#FFFFFF), Blue (#3B82F6)
          triggerConfetti(['#EF4444', '#FFFFFF', '#3B82F6']);
        }, 1000);

        return () => clearTimeout(timer);
      }
    }
  }, []);

  useEffect(() => {
    if (memorialDayCelebration) {
      const timer = setTimeout(() => {
        setMemorialDayCelebration(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [memorialDayCelebration]);

  // Independence Day One-Time Celebration Logic
  useEffect(() => {
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth();
    const currentDay = today.getDate();

    const isIndependenceDay = currentMonth === 6 && currentDay === 4;

    // Check for test query param
    const params = new URLSearchParams(window.location.search);
    const isTest = params.get('test') === 'july-4th';

    if (isTest || isIndependenceDay) {
      const storageKey = `has_seen_independence_day_${currentYear}`;
      const hasSeen = localStorage.getItem(storageKey);

      if (isTest || !hasSeen) {
        if (!isTest) {
          localStorage.setItem(storageKey, 'true');
        }
        // Delay slightly for smooth page load/entrance transition
        const timer = setTimeout(() => {
          setIndependenceDayCelebration(true);
          triggerFireworks();
        }, 1000);

        return () => clearTimeout(timer);
      }
    }
  }, []);

  useEffect(() => {
    if (independenceDayCelebration) {
      const timer = setTimeout(() => {
        setIndependenceDayCelebration(false);
      }, 7000);
      return () => clearTimeout(timer);
    }
  }, [independenceDayCelebration]);

  
  // Direct DOM Timer for Next Quest to completely prevent React re-renders & lower TBT
  useEffect(() => {
    const updateTimerDOM = () => {
      const remaining = getLocalTimeRemaining();
      const hhNode = document.getElementById('timer-hours');
      const mmNode = document.getElementById('timer-minutes');
      const ssNode = document.getElementById('timer-seconds');
      
      if (hhNode) hhNode.textContent = remaining.hh;
      if (mmNode) mmNode.textContent = remaining.mm;
      if (ssNode) ssNode.textContent = remaining.ss;
      
      if (remaining.total <= 0 && remaining.total > -1500) {
        window.location.reload(); 
      }
    };
    
    // Initial run
    updateTimerDOM();
    const interval = setInterval(updateTimerDOM, 1000);
    return () => clearInterval(interval);
  }, []);

  // Helper to get slug from name
  const getSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const holidaysByDate = React.useMemo(() => {
    const map = new Map<string, Holiday[]>();
    
    // Group public holidays
    holidays.forEach(h => {
      if (!map.has(h.date)) map.set(h.date, []);
      map.get(h.date)!.push(h);
    });

    // Group personal events
    const currentYear = currentDate.getFullYear();
    const seenNamesByDate = new Map<string, Set<string>>();

    (profile?.personalEvents || []).forEach(e => {
      const [y, m, d] = e.date.split('-').map(Number);
      
      // Only show personal celebrations for the currently viewed calendar year
      if (y !== currentYear) return;

      const dateStr = e.date;

      // Deduplicate: if we already saw an event with this name on this day, skip it
      if (!seenNamesByDate.has(dateStr)) {
        seenNamesByDate.set(dateStr, new Set());
      }
      const seen = seenNamesByDate.get(dateStr)!;
      if (seen.has(e.name.toLowerCase())) return;
      seen.add(e.name.toLowerCase());

      if (!map.has(dateStr)) map.set(dateStr, []);
      map.get(dateStr)!.push({
        id: e.id,
        name: e.name,
        date: dateStr,
        description: `Your personal ${e.type} quest!`,
        categories: [e.type === 'birthday' ? 'Birthday' : 'Quest'],
        isPersonal: true,
        type: e.type
      } as Holiday);
    });
    
    return map;
  }, [holidays, profile, currentDate]);

  const getHolidaysForDay = React.useCallback((day: Date) => {
    const dayStr = format(day, 'yyyy-MM-dd');
    const dayHolidays = holidaysByDate.get(dayStr) || [];
    return [...dayHolidays].sort((a, b) => {
      const aIsIndy = a.name.toLowerCase() === "independence day";
      const bIsIndy = b.name.toLowerCase() === "independence day";
      if (aIsIndy && !bIsIndy) return -1;
      if (!aIsIndy && bIsIndy) return 1;

      const aIsFather = a.name.toLowerCase() === "father's day";
      const bIsFather = b.name.toLowerCase() === "father's day";
      if (aIsFather && !bIsFather) return -1;
      if (!aIsFather && bIsFather) return 1;
      return 0;
    });
  }, [holidaysByDate]);

  const todayHolidays = React.useMemo(() => getHolidaysForDay(new Date()), [holidays, profile]);
  const selectedHolidays = React.useMemo(() => selectedDay ? getHolidaysForDay(selectedDay) : [], [selectedDay, holidays, profile]);

  // Split holidays into daily events and monthly awareness events
  const dailyHolidays = React.useMemo(
    () => selectedHolidays.filter(h => !h.name.startsWith('(Monthly)')),
    [selectedHolidays]
  );

  // Monthly events: always look at the 1st of the selected (or today's) month
  // so they persist from the 1st through the last day of the month.
  const monthlyHolidays = React.useMemo(() => {
    const refDay = selectedDay || new Date();
    const firstOfMonthStr = format(startOfMonth(refDay), 'yyyy-MM-dd');
    const firstDayHolidays = holidaysByDate.get(firstOfMonthStr) || [];
    return firstDayHolidays.filter(h => h.name.startsWith('(Monthly)'));
  }, [selectedDay, holidaysByDate]);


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
      const cleanDateParam = dateParam.replace("what-national-day-is-today-", "");
      const parts = cleanDateParam.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts.map(Number);
        const parsedDate = new Date(y, m - 1, d, 0, 0, 0, 0);
        if (!isNaN(parsedDate.getTime())) {
          setSelectedDay(parsedDate);
          if (!isSameMonth(parsedDate, currentDate)) {
            setCurrentDate(parsedDate);
          }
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

    // Search in floatingHolidays (Floating Dates like Mother's/Father's Day)
    const currentYear = currentDate.getFullYear();
    const yearFloating = floatingHolidays[currentYear] || floatingHolidays[2026] || [];
    yearFloating.forEach(fh => {
      const mm = (fh.month + 1).toString().padStart(2, '0');
      const dd = fh.dayOfMonth.toString().padStart(2, '0');
      const mmDd = `${mm}-${dd}`;
      const isDateMatch = targetMmDd ? mmDd === targetMmDd : false;

      if (fh.name.toLowerCase().includes(query) || isDateMatch) {
        results.push({
          id: `search-floating-${currentYear}-${mmDd}-${fh.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: fh.name,
          date: `${currentYear}-${mmDd}`,
          description: `${fh.name} is a special celebration observed on ${mm}/${dd} in ${currentYear}.`,
          categories: ['National Day', 'Holiday'],
          type: 'national'
        } as Holiday);
      }
    });

    // Search in manual overrides from database (dbOverrides)
    dbOverrides.forEach(ov => {
      const match = targetMmDd ? ov.date.endsWith(targetMmDd) : false;
      if (ov.name.toLowerCase().includes(query) || match) {
        const isDup = results.some(r => r.name.toLowerCase() === ov.name.toLowerCase() && r.date === ov.date);
        if (!isDup) {
          results.push({
            ...ov,
            id: ov.id || `search-override-${ov.date}-${ov.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
          });
        }
      }
    });

    return results.slice(0, 50); // Limit results
  }, [searchQuery, currentDate, dbOverrides]);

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
    const description = `Discover today's national holidays, special events, and fun history for ${formattedDate}. Join our interactive daily quest, test your trivia knowledge, and earn badges as you celebrate with us!`;
    metaDesc.setAttribute('content', description);

    // Remove existing Schema script if any
    const existingScript = document.getElementById('seo-schema');
    if (existingScript) existingScript.remove();

    // Create JSON-LD
    const schemaData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "@id": "https://nationaldayquest.com/#app",
          "name": "National Day Quest",
          "url": "https://nationaldayquest.com/",
          "applicationCategory": "EducationalGame, CalendarApplication",
          "operatingSystem": "All",
          "description": "An interactive, gamified portal designed to answer the daily search question 'what national day is today?'. Users explore daily national days, solve dynamic trivia quests, upload celebration journals, and earn unique achievement badges.",
          "browserRequirements": "Requires JavaScript. Requires HTML5.",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          }
        },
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
              "text": `${formattedDate} is ${todayHolidays.map(h => h.name).join(', ')}. Complete interactive daily quests and trivia to celebrate!`
            }
          }]
        },
        {
          "@type": "SpeakableSpecification",
          "cssSelector": [".featured-quest-name", ".quest-date"]
        },
        ...selectedHolidays.map(h => {
          const holidaySlug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const holidayUrl = `${window.location.origin}/what-national-day-is-today-${formattedDate}/${holidaySlug}`;
          return {
            "@type": "Event",
            "@id": `${holidayUrl}#event`,
            "name": h.name,
            "startDate": h.date,
            "endDate": h.date,
            "description": `${h.description || `Celebrate ${h.name} on ${formattedDate}!`}. Take part in our interactive gaming quest and post photo updates to earn XP!`,
            "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
            "eventStatus": "https://schema.org/EventScheduled",
            "location": {
              "@type": "VirtualLocation",
              "url": holidayUrl
            },
            "about": {
              "@type": "Thing",
              "name": "National Celebration"
            }
          };
        }),
        ...selectedHolidays.map(h => {
          const holidaySlug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
          const holidayUrl = `${window.location.origin}/what-national-day-is-today-${formattedDate}/${holidaySlug}`;
          return {
            "@type": "PlayGameAction",
            "agent": {
              "@type": "Person",
              "name": "User"
            },
            "object": {
              "@type": "Event",
              "@id": `${holidayUrl}#event`
            },
            "instrument": {
              "@type": "WebApplication",
              "@id": "https://nationaldayquest.com/#app"
            },
            "name": `Solve trivia quest and celebrate ${h.name}`,
            "description": `An educational game challenge checking user celebration and trivia knowledge for ${h.name}.`
          };
        })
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

  const yearsList = Object.keys(floatingHolidays).map(Number).sort((a, b) => a - b);

  return (
    <div className="max-w-7xl mx-auto px-4 py-4 md:py-8 space-y-6 md:space-y-8">
      {/* Toast Notifications */}
      <AnimatePresence>
        {toast && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[1100] pointer-events-none">
            <Toast
              message={toast.message}
              type={toast.type}
              onClose={() => setToast(null)}
            />
          </div>
        )}
      </AnimatePresence>

      {/* Shared Personal Event Invitation Overlay */}
      <AnimatePresence>
        {sharedEvent && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-[3.5rem] shadow-2xl p-8 md:p-12 w-full max-w-lg border border-slate-100 dark:border-slate-800 relative text-center overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-rose-500 via-yellow-400 to-indigo-500" />
              
              <button 
                onClick={() => {
                  setSharedEvent(null);
                  navigate('/', { replace: true });
                }}
                className="absolute top-8 right-8 p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                title="Close Invitation"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="space-y-6">
                <div className="w-18 h-18 bg-rose-50 dark:bg-rose-950/30 rounded-3xl flex items-center justify-center mx-auto border border-rose-100 dark:border-rose-900/50 shadow-inner">
                  <span className="text-4xl animate-bounce">🎉</span>
                </div>

                <div className="space-y-2">
                  <span className="text-[10px] bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 px-3 py-1 rounded-full font-black uppercase tracking-widest border border-rose-100 dark:border-rose-900/50">
                    Special Celebration Invitation
                  </span>
                  <h3 className="text-3xl font-black text-slate-900 dark:text-white uppercase tracking-tight leading-tight">
                    {sharedEvent.name}
                  </h3>
                  <p className="text-slate-500 dark:text-slate-400 font-bold text-sm">
                    Invited to celebrate on {format(new Date(sharedEvent.date + 'T00:00:00'), 'MMMM d, yyyy')}
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/40 rounded-[2rem] p-6 border border-slate-100 dark:border-slate-800/60 flex items-center gap-4 text-left">
                  <div className="w-12 h-12 bg-white dark:bg-slate-850 rounded-2xl flex items-center justify-center text-2xl shadow-sm border border-slate-100 dark:border-slate-700">
                    {sharedEvent.type === 'birthday' ? '🎂' : sharedEvent.type === 'anniversary' ? '💍' : '🎈'}
                  </div>
                  <div>
                    <h4 className="font-black text-slate-900 dark:text-white text-sm uppercase tracking-tight">{sharedEvent.name}</h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                      Type: {sharedEvent.type}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  {user ? (
                    <button
                      onClick={handleAddSharedEvent}
                      disabled={isAddingEvent}
                      className="flex-1 py-4.5 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-indigo-600/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50"
                    >
                      {isAddingEvent ? 'Saving...' : 'Add to My Calendar'}
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('open_auth_modal'));
                      }}
                      className="flex-1 py-4.5 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-indigo-600/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                    >
                      Sign In to Save
                    </button>
                  )}
                  
                  <button
                    onClick={() => {
                      setSharedEvent(null);
                      navigate('/', { replace: true });
                    }}
                    className="flex-1 py-4.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
                  >
                    Explore Calendar
                  </button>
                </div>
              </div>

              <div className="absolute -top-24 -left-24 w-48 h-48 bg-rose-500/10 blur-[80px] rounded-full pointer-events-none" />
              <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-indigo-600/10 blur-[80px] rounded-full pointer-events-none" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Memorial Day Celebration Overlay */}
      <AnimatePresence>
        {memorialDayCelebration && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 80, scale: 0.8 }}
              animate={{ opacity: 1, y: -60, scale: 1.25 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 2.0, ease: [0.16, 1, 0.3, 1] }}
              className="text-lg sm:text-2xl md:text-3xl font-black bg-gradient-to-r from-red-500 via-slate-100 to-blue-500 bg-clip-text text-transparent drop-shadow-[0_2px_15px_rgba(255,255,255,0.45)] flex items-center gap-2 sm:gap-3 px-6 py-3.5 sm:px-8 sm:py-4.5 bg-slate-950/95 backdrop-blur-md rounded-full border-2 border-indigo-500/30 whitespace-nowrap shadow-[0_0_60px_rgba(239,68,68,0.25),_0_0_60px_rgba(59,130,246,0.25)] uppercase tracking-wider"
            >
              <span className="text-xl sm:text-3xl shrink-0 animate-bounce">🇺🇸</span>
              <span>Happy Memorial Day!</span>
              <span className="text-xl sm:text-3xl shrink-0 animate-bounce" style={{ animationDelay: '0.2s' }}>🇺🇸</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Independence Day Celebration Overlay */}
      <AnimatePresence>
        {independenceDayCelebration && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 80, scale: 0.8 }}
              animate={{ opacity: 1, y: -60, scale: 1.25 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 2.0, ease: [0.16, 1, 0.3, 1] }}
              className="text-lg sm:text-2xl md:text-3xl font-black bg-gradient-to-r from-red-500 via-white to-blue-500 bg-clip-text text-transparent drop-shadow-[0_2px_15px_rgba(255,255,255,0.45)] flex items-center gap-2 sm:gap-3 px-6 py-3.5 sm:px-8 sm:py-4.5 bg-slate-950/95 backdrop-blur-md rounded-full border-2 border-indigo-500/30 whitespace-nowrap shadow-[0_0_60px_rgba(239,68,68,0.35),_0_0_60px_rgba(59,130,246,0.35)] uppercase tracking-wider"
            >
              <span className="text-xl sm:text-3xl shrink-0 animate-bounce">🎆</span>
              <span>Happy 4th of July!</span>
              <span className="text-xl sm:text-3xl shrink-0 animate-bounce" style={{ animationDelay: '0.2s' }}>🎆</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <React.Suspense fallback={null}>
        <AnimatePresence>
          {selectedHoliday && (
            <HolidayDetail 
              key={`holiday-detail-${selectedHoliday.id}`}
              holiday={selectedHoliday} 
              onClose={handleCloseDetail} 
            />
          )}
        </AnimatePresence>
      </React.Suspense>

      {/* ─── Premium Hero Section ─── */}
      <HeroSection
        todayEvents={todayHolidays}
        isDark={isDark}
        onScrollToCalendar={() => calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      />

      {/* NEW Restructured Hero Section */}
      <div ref={calendarRef} className="flex justify-center w-full min-h-[400px]">
        {/* Calendar Container */}
        <div className="w-full lg:max-w-4xl shrink-0 space-y-6 md:space-y-8">
          


          {/* Redesigned Slim Countdown Banner */}
          <AnimatePresence mode="wait">
            <motion.div 
              key="counting"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full rounded-[2.5rem] bg-[#0c111d] border border-slate-800/40 shadow-[0_0_50px_rgba(79,70,229,0.15)] overflow-hidden relative"
            >
              <div className="relative z-10 px-6 py-4 md:px-12 md:h-24 flex flex-col md:flex-row items-center justify-between gap-4 md:gap-8">
                {/* Left Portion */}
                <div className="flex flex-col items-center md:items-start shrink-0">
                   <h4 className="text-[10px] font-black uppercase tracking-[0.3em] leading-none" style={{ color: '#818cf8' }}>
                    TODAY’S QUEST ENDS IN
                  </h4>
                </div>

                {/* Center Portion (Timer) */}
                <div className="flex items-center gap-4 md:gap-8 justify-center flex-grow">
                  <div className="flex items-center gap-2 md:gap-4">
                    <span id="timer-hours" className="text-3xl md:text-5xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_15px_rgba(99,102,241,0.6)]">
                      00
                    </span>
                    <span className="text-xl md:text-2xl text-indigo-500/50 font-black animate-pulse">:</span>
                    <span id="timer-minutes" className="text-3xl md:text-5xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_15px_rgba(99,102,241,0.6)]">
                      00
                    </span>
                    <span className="text-xl md:text-2xl text-indigo-500/50 font-black animate-pulse">:</span>
                    <span id="timer-seconds" className="text-3xl md:text-5xl font-black text-white tabular-nums tracking-tighter drop-shadow-[0_0_15px_rgba(99,102,241,0.6)]">
                      00
                    </span>
                  </div>
                </div>

                {/* Right Portion */}
                <div className="flex flex-col items-center md:items-end text-center md:text-right shrink-0">
                  <p className="text-[10px] md:text-[11px] font-black uppercase tracking-[0.3em] leading-none" style={{ color: '#94a3b8' }}>
                    UNTIL TOMORROW’S QUEST
                  </p>
                </div>
              </div>
              
              {/* Subtle Glow Accents */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-1/2 h-full bg-indigo-600/5 blur-[100px] pointer-events-none" />
              <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-indigo-500/20 to-transparent" />
            </motion.div>
          </AnimatePresence>
          {/* Monthly Calendar Card */}

          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className={`calendar-container-glow rounded-[32px] p-6 md:p-8 backdrop-blur-xl overflow-hidden relative z-10 transform-gpu transition-all duration-500 hover:-translate-y-1 ${
              isDark
                ? 'bg-slate-900/90 border border-slate-700/50 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.4)]'
                : 'bg-white/90 border border-white shadow-[0_30px_60px_-15px_rgba(0,0,0,0.1),_0_0_20px_rgba(0,0,0,0.02)] hover:shadow-[0_40px_80px_-20px_rgba(0,0,0,0.15)]'
            }`}
          >
            <div className="flex justify-between items-center mb-6 md:mb-8">
              <div className="flex items-baseline gap-2">
                <select
                  value={currentDate.getMonth()}
                  onChange={handleMonthChange}
                  className={`bg-transparent font-black text-2xl md:text-3xl border-none p-0 focus:ring-0 cursor-pointer hover:text-indigo-400 transition-colors appearance-none ${
                    isDark ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {monthsList.map((month, i) => (
                    <option key={month} value={i} className={isDark ? 'bg-slate-800 text-white' : ''}>{month}</option>
                  ))}
                </select>
                <select
                  value={currentDate.getFullYear()}
                  onChange={handleYearChange}
                  className={`bg-transparent font-black text-2xl md:text-3xl border-none p-0 focus:ring-0 cursor-pointer hover:text-indigo-400 transition-colors appearance-none ${
                    isDark ? 'text-slate-400' : 'text-slate-400'
                  }`}
                >
                  {yearsList.map(year => (
                    <option key={year} value={year} className={isDark ? 'bg-slate-800 text-white' : ''}>{year}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => setCurrentDate(subMonths(currentDate, 1))} 
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all ${
                    isDark
                      ? 'bg-slate-700/70 hover:bg-indigo-600 text-slate-300 hover:text-white border border-slate-600/50'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                  aria-label="Previous Month"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setCurrentDate(addMonths(currentDate, 1))} 
                  className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-all ${
                    isDark
                      ? 'bg-slate-700/70 hover:bg-indigo-600 text-slate-300 hover:text-white border border-slate-600/50'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                  aria-label="Next Month"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <div className={`grid grid-cols-7 gap-2 text-center text-[10px] md:text-sm lg:text-base font-black uppercase tracking-widest mb-4 pb-3 border-b ${
              isDark ? 'text-slate-400 border-slate-700/50' : 'text-slate-400 border-slate-100'
            }`}>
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
                      aspect-square flex flex-col items-center justify-center rounded-2xl text-xs md:text-lg lg:text-2xl font-black transition-all border-2 relative group/day
                      ${isSelected ? 'text-white border-indigo-600 shadow-md scale-105 z-10' : isDark ? 'hover:bg-slate-700/50 border-transparent text-slate-200' : 'hover:bg-slate-50 border-transparent text-slate-800'}
                      ${isToday && !isSelected ? isDark ? 'border-amber-400 text-amber-300 font-bold bg-amber-400/10' : 'border-amber-400 text-slate-900 font-bold' : ''}
                      ${holidaysCount > 0 && !isSelected && !isToday ? isDark ? 'bg-indigo-900/30 text-indigo-200' : 'bg-indigo-50 text-indigo-900' : ''}
                    `}
                    style={isSelected ? { backgroundColor: '#4f46e5' } : {}}
                  >
                    <motion.div
                      className="absolute inset-0 rounded-2xl border-2 pointer-events-none"
                      style={{ borderColor: 'var(--primary-theme)' }}
                      initial={{ scale: 1, opacity: 0 }}
                      animate={{ 
                        scale: [1, 1.15, 1],
                        opacity: [0, 0.4, 0]
                      }}
                      transition={{
                        duration: 4,
                        repeat: Infinity,
                        delay: (day.getDate() * 1.3) % 4,
                        ease: "easeInOut"
                      }}
                    />
                    {format(day, 'd')}
                    {holidaysCount > 0 && (
                      <div className={`absolute bottom-1.5 w-1 h-1 rounded-full ${isSelected ? 'bg-white' : isToday ? 'bg-amber-600' : 'bg-rose-500'}`} />
                    )}

                    {/* Hover Tooltip */}
                    {holidaysCount > 0 && (
                      <div className={`
                        absolute bottom-full mb-3 w-56 bg-slate-900 text-white p-4 rounded-2xl text-[10px] pointer-events-none opacity-0 group-hover/day:opacity-100 group-focus/day:opacity-100 group-active/day:opacity-100 transition-all z-50 shadow-2xl transform translate-y-1 group-hover/day:translate-y-0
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
      <div>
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
                <div key={i} className="rounded-[24px] overflow-hidden" style={{ aspectRatio: '16/7' }}>
                  <div className="w-full h-full bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 animate-pulse" />
                </div>
              ))
            ) : dailyHolidays.length > 0 ? (
              dailyHolidays.map((h) => {
                const imgUrl = h.isPersonal ? null : getHolidayImagePath(h.name);
                return (
                  <MotionLink
                    key={h.id}
                    to={`/${h.date}/${getSlug(h.name)}`}
                    layoutId={h.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                    className="relative overflow-hidden rounded-[24px] md:rounded-[28px] group shadow-md hover:shadow-xl transition-all duration-300 cursor-pointer block"
                    style={{ minHeight: '120px' }}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                  >
                    {/* ── Background: image or gradient ── */}
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className={`absolute inset-0 ${h.isPersonal ? 'bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600' : getCategoryGradient(h.categories)} transition-transform duration-700 group-hover:scale-105`} />
                    )}

                    {/* ── Dark gradient overlay for text readability ── */}
                    {imgUrl ? (
                      <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent" />
                    ) : (
                      <>
                        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-black/10" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      </>
                    )}

                    {/* ── Content overlay ── */}
                    <div className="relative z-10 p-4 md:p-5 flex items-center justify-between gap-4" style={{ minHeight: '120px' }}>
                      <div className="min-w-0 flex-1">
                        <p className={`!text-white text-[10px] font-black uppercase tracking-[0.2em] mb-1.5 ${imgUrl ? 'text-shadow-outline' : 'opacity-90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'}`}>
                          {h.isPersonal ? '⭐ Your Event' : '🎯 National Day'}
                        </p>
                        <h4 className={`!text-white leading-tight break-words uppercase ${imgUrl ? 'font-bebas text-xl md:text-3xl tracking-widest text-shadow-outline' : 'font-black text-base md:text-lg lg:text-xl drop-shadow-[0_2px_10px_rgba(0,0,0,1)]'}`}>
                          {h.name}
                        </h4>
                        {(() => {
                          const displayCats = (h.categories || []).filter(c => !/national day|holiday|quest/i.test(c));
                          if (displayCats.length === 0) return null;
                          return (
                            <p className={`!text-white text-[10px] font-black uppercase tracking-wider mt-1.5 ${imgUrl ? 'text-shadow-outline' : 'opacity-85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]'}`}>
                              {displayCats.slice(0, 2).join(' · ')}
                            </p>
                          );
                        })()}
                      </div>

                      {/* Arrow affordance — visual only, whole card is the link */}
                      <div className="shrink-0 w-9 h-9 rounded-2xl flex items-center justify-center border border-white/30 bg-white/15 backdrop-blur-sm text-white group-hover:bg-white group-hover:text-slate-900 group-hover:border-white transition-all duration-200 shadow-lg">
                        <span className="text-sm font-black">→</span>
                      </div>
                    </div>
                  </MotionLink>
                );
              })
            ) : !loading && monthlyHolidays.length === 0 ? (
              <div className="py-20 text-center bg-slate-50 rounded-[3rem] border-2 border-dashed border-slate-200">
                <div className="flex justify-center mb-4">
                  <HolidayLogo name="Calendar" categories={['Social']} size="lg" />
                </div>
                <h3 className="text-xl font-black text-slate-900">
                  No events found
                </h3>
                <p className="text-slate-500 font-bold text-sm max-w-xs mx-auto mt-2">
                  Check out a different date or month to discover more quests!
                </p>
              </div>
            ) : null}
          </div>

          {/* ── Month of [X] — Monthly Awareness Horizontal Scroll ── */}
          {!loading && monthlyHolidays.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="space-y-4 pt-2"
            >
              {/* Section Header */}
              <div className="space-y-1 border-l-4 border-amber-400 pl-6">
                <h2 className={`text-3xl md:text-4xl font-black tracking-tighter ${
                  isDark ? 'text-white' : 'text-[#001f3f]'
                }`}>
                  Month of {selectedDay
                    ? format(selectedDay, 'MMMM')
                    : format(new Date(), 'MMMM')}
                </h2>
                <p className="text-xs font-black text-amber-500 uppercase tracking-[0.3em] opacity-80">
                  Monthly Awareness Events
                </p>
              </div>

              {/* Horizontal Scroll Container */}
              <div
                className="flex gap-4 overflow-x-auto pb-3"
                style={{
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {monthlyHolidays.map((h, idx) => {
                  // Strip the "(Monthly) " prefix for display
                  const displayName = h.name.replace(/^\(Monthly\)\s*/i, '');
                  const imgUrl = getHolidayImagePath(h.name);
                  return (
                    <MotionLink
                      key={h.id}
                      to={`/${h.date}/${getSlug(h.name)}`}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.35, delay: idx * 0.05 }}
                      whileHover={{ scale: 1.03, y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      className="relative shrink-0 rounded-[20px] overflow-hidden group shadow-md hover:shadow-xl transition-all duration-300 cursor-pointer"
                      style={{ width: '180px', height: '220px' }}
                    >
                      {/* Background */}
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                        />
                      ) : (
                        <div className={`absolute inset-0 ${getCategoryGradient(h.categories)} transition-transform duration-700 group-hover:scale-110`} />
                      )}

                      {/* Dark overlay */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                      {/* Monthly badge */}
                      <div className="absolute top-3 left-3">
                        <span className="text-[9px] font-black uppercase tracking-widest bg-amber-400 text-slate-900 px-2 py-0.5 rounded-full">
                          📅 Month
                        </span>
                      </div>

                      {/* Name at bottom */}
                      <div className="absolute bottom-0 left-0 right-0 p-3">
                        <h5 className="!text-white font-black text-xs uppercase leading-tight line-clamp-3 drop-shadow-[0_2px_8px_rgba(0,0,0,1)]">
                          {displayName}
                        </h5>
                      </div>
                    </MotionLink>
                  );
                })}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Global Search Results Section at Bottom */}
      <div className="pt-8 border-t border-slate-100">
        <div className="rounded-[32px] bg-slate-50 border-2 border-slate-100 p-6 md:p-8 space-y-6 min-h-[180px]">
          <div className="max-w-3xl mx-auto space-y-3 text-center">
            <h3 className="text-2xl font-black text-slate-900">Deep Search</h3>
            <p className="text-xs text-slate-500 font-bold">Search through thousands of national days and holidays across the globe.</p>
            
            <div className="relative group mt-4">
              <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-indigo-600 transition-colors" />
              <input
                type="text"
                placeholder="Search quest name or date (e.g. Pizza, Oct 12)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border-2 border-slate-100 rounded-[2rem] py-4 pl-14 pr-6 text-base font-black placeholder:text-slate-400 focus:outline-none focus:ring-8 focus:ring-indigo-600/5 focus:border-indigo-600 transition-all shadow-md"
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
                    holidaySearchResults.map((h) => {
                      const imgUrl = getHolidayImagePath(h.name);
                      return (
                        <motion.div
                          key={h.id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="relative overflow-hidden rounded-3xl group shadow-sm hover:shadow-lg transition-all duration-300"
                        >
                          {/* Image or gradient thumbnail */}
                          <div className="relative overflow-hidden" style={{ aspectRatio: '16/9' }}>
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className={`w-full h-full ${getCategoryGradient(h.categories)} flex items-center justify-center transition-transform duration-500 group-hover:scale-105`}>
                                <HolidayLogo name={h.name} categories={h.categories} size="sm" />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                            <span className="absolute bottom-2 left-3 !text-white/90 text-[10px] font-black uppercase tracking-widest drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">{formatToMMDDYYYY(h.date)}</span>
                          </div>
                          {/* Text info */}
                          <div className="p-3 bg-white border-x border-b border-slate-100 rounded-b-3xl">
                            <h5 className="font-black text-xs text-slate-900 leading-tight uppercase tracking-tight line-clamp-2">{h.name}</h5>
                            <Link
                              to={`/${h.date}/${getSlug(h.name)}`}
                              className="mt-2 inline-block text-[9px] font-black uppercase text-indigo-600 hover:text-indigo-800 transition-colors tracking-widest"
                            >
                              View Details →
                            </Link>
                          </div>
                        </motion.div>
                      );
                    })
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

      {/* Daily Trivia Quest Widget */}
      <React.Suspense fallback={null}>
        <DailyTrivia />
      </React.Suspense>
    </div>
  );
};
