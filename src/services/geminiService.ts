import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';
import holidayContent from '../data/holidayContent.json';

import { getProfileTitle } from './xpService';
import { isToday } from "date-fns";

export async function validateQuestStatus(selectedDate: string) {
  const [y, m, d] = selectedDate.split('-').map(Number);
  const date = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (isToday(date)) return 'ACTIVE';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date > today ? 'UPCOMING' : 'ARCHIVED';
}

function cleanText(text: string): string {
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

function getSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

// ─── Mock fallback for calendar enrichment ───────────────────────────────────
const GLOBAL_MOCK_HOLIDAYS = [
  { name: "National Pizza Day", date: "2026-05-09", description: "A day to celebrate one of the world's most popular foods!", category: "Food", categories: ["Food", "Major"], emoji: "🍕", themeGradient: "sunset" },
  { name: "National Gardening Day", date: "2026-05-10", description: "Get outside and plant something beautiful.", category: "Activity", categories: ["Activity"], emoji: "🌱", themeGradient: "emerald" },
  { name: "Mother's Day", date: "2026-05-10", description: "Celebrating mothers and mother figures everywhere.", category: "Major", categories: ["Major", "Social"], emoji: "🌸", themeGradient: "rose" },
  { name: "National Tech Day", date: "2026-05-11", description: "Recognizing the impact of technology on our lives.", category: "Learning", categories: ["Learning", "Social"], emoji: "💻", themeGradient: "steel" },
  { name: "National Mini Golf Day", date: "2026-05-12", description: "Grab a putter and hit the small greens!", category: "Activity", categories: ["Activity", "Humor"], emoji: "⛳", themeGradient: "emerald" },
];

// ─── getHolidayFacts ──────────────────────────────────────────────────────────
// Reads from Firestore cache with static local fallback.
export async function getHolidayFacts(holiday: string) {
  const slug = holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const cacheId = `fact-${slug}`;

  try {
    const cacheRef = doc(db, 'holiday_facts', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      if (data.text) return data.text as string;
    }
  } catch (err) {
    console.warn("Cache read error for fact:", err);
  }

  // Fallback to local static cache
  const localData = (holidayContent as any)[slug];
  if (localData && localData.fact) {
    return localData.fact;
  }

  const fallbackFact = `"${holiday}" is a widely observed celebration with deep cultural roots. This day typically focuses on community themes, historical remembrance, and brings people together through shared traditions.`;
  console.log(`Cache miss for facts on "${holiday}". Serving local fallback.`);
  return fallbackFact;
}

// ─── getHolidayHistory ────────────────────────────────────────────────────────
// Reads from Firestore cache with static local fallback.
export async function getHolidayHistory(holiday: string, date: string, description?: string) {
  const slug = holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const cacheId = `history-${slug}`;

  try {
    const cacheRef = doc(db, 'holiday_history', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      if (data.text) return data.text as string;
    }
  } catch (err) {
    console.warn("Cache read error for history:", err);
  }

  // Fallback to local static cache
  const localData = (holidayContent as any)[slug];
  if (localData && localData.history) {
    return localData.history;
  }

  const fallbackHistory = `## Historical Significance of ${holiday}

The commemoration of **${holiday}** represents a key cultural and social milestone. Traditionally celebrated on ${date.split('-')[1] || '01'}/${date.split('-')[2] || '01'} each year, this day honors the core values of community, awareness, and shared celebration. Over the years, it has served as an important touchstone for bringing together individuals, families, and organizations to recognize and propagate the positive impact associated with this observance.

## Evolution and Modern Commemoration

Since its establishment, the observance of **${holiday}** has evolved alongside changing cultural landscapes. Initially marked by localized events and regional participation, the celebration has expanded to national and global recognition. Today, modern technology, online networks, and social organizations have amplified its reach, allowing participants to share stories, coordinate initiatives, and support related causes globally.

## Facts & General Observations

- **Annual Focus:** Emphasizes continuous learning, community cooperation, and thematic appreciation.
- **Engagement:** Attracts participation across educational institutions, community groups, and digital media channels.
- **Legacy:** Serves as a recurring calendar milestone dedicated to keeping foundational traditions vibrant and accessible for future generations.

${description ? `## Overview\n${description.replace(/Tap details to learn more!/gi, '').trim()}` : ''}`;

  console.log(`Cache miss for history on "${holiday}". Serving local fallback.`);
  return fallbackHistory;
}

// ─── getOracleResponse ────────────────────────────────────────────────────────
// Fully static/rule-based — NO AI calls. Uses keyword intent matching.
export async function getOracleResponse(
  query: string,
  profile: any,
  upcomingEvents: any[],
  todayNationalDay: string,
  history: { role: 'user' | 'model', parts: { text: string }[] }[] = []
) {
  const lowerQuery = query.toLowerCase();
  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  const seekerProfile = profile
    ? `Name: ${profile.displayName || 'Anonymous Seeker'}, Level: ${profile.level || 1}, XP: ${profile.xp || 0}, Rank: ${getProfileTitle(profile.xp || 0)}`
    : 'Unknown Seeker';

  const holidayNames = todayNationalDay
    ? todayNationalDay.split(',').map(name => name.trim()).filter(Boolean)
    : [];

  const isTodayIntent = lowerQuery.includes('today') || lowerQuery.includes('quest') || lowerQuery.includes('holiday') || lowerQuery.includes('celebrat') || lowerQuery.includes('happen') || lowerQuery.includes('what is');
  const isFactIntent = lowerQuery.includes('fact') || lowerQuery.includes('surprise') || lowerQuery.includes('history') || lowerQuery.includes('origin') || lowerQuery.includes('learn') || lowerQuery.includes('fun');
  const isRemindersIntent = lowerQuery.includes('reminder') || lowerQuery.includes('event') || lowerQuery.includes('calendar') || lowerQuery.includes('schedule') || lowerQuery.includes('upcoming') || lowerQuery.includes('tomorrow');
  const isXpIntent = lowerQuery.includes('xp') || lowerQuery.includes('level') || lowerQuery.includes('rank') || lowerQuery.includes('progress') || lowerQuery.includes('point') || lowerQuery.includes('score') || lowerQuery.includes('roadmap');

  if (isTodayIntent) {
    let response = `Greetings, Seeker! The Archive shows the following celebrations active for today:\n\n`;
    if (holidayNames.length > 0) {
      holidayNames.forEach(name => {
        response += `* **${name}** [Detail](/${todayEST}/${getSlug(name)})\n`;
      });
    } else {
      response += `* No specific national holidays logged for today. Check the calendar for upcoming quests!\n`;
    }
    response += `\n**Active Quests:**\n`;
    response += `- **Daily Trivia**: Answer the daily trivia question on the dashboard to earn +15 XP!\n`;
    response += `- **Reminder Set**: Set reminders for upcoming events in the Archive to earn +10 XP!\n`;
    response += `- **Social Sharing**: Share today's celebrations with fellow Seekers to earn +10 XP!\n`;
    return response;
  }

  if (isFactIntent) {
    let response = `A curious Seeker! Our database records indicate that National Days celebrate the diverse cultural tapestry of our society.\n\n`;
    if (holidayNames.length > 0) {
      response += `For today's holiday details:\n`;
      holidayNames.forEach(name => {
        response += `- **${name}**: Learn about its history and fun facts by visiting the **[Detail](/${todayEST}/${getSlug(name)})** view.\n`;
      });
    } else {
      response += `No specific national holidays logged for today. Try checking the calendar for historical facts of other days!\n`;
    }
    return response;
  }

  if (isRemindersIntent) {
    let response = `Accessing the Seeker's calendar log... Here are your upcoming registered quests:\n\n`;
    if (upcomingEvents.length > 0) {
      upcomingEvents.forEach(e => {
        const name = e.name || e.holidayName || 'Celebration';
        response += `- **${name}** on ${e.date} [Detail](/${e.date}/${getSlug(name)})\n`;
      });
    } else {
      response += `* No upcoming quests or reminders scheduled. Visit the Calendar to register new alerts!\n`;
    }
    response += `\nRemember, setting reminders for upcoming holidays builds your Quest Streak and unlocks +10 XP!`;
    return response;
  }

  if (isXpIntent) {
    return `Accessing Seeker profile logs... 

* **Seeker Name:** ${profile?.displayName || 'Anonymous Seeker'}
* **Rank:** ${getProfileTitle(profile?.xp || 0)}
* **Current XP:** ${profile?.xp || 0} XP
* **Current Level:** ${profile?.level || 1}

**Quest Leveling Roadmap:**
* Level 1: Seeker (0 XP)
* Level 5: Scout (500 XP)
* Level 10: Veteran (1,000 XP)
* Level 25: Elite (2,500 XP)
* Level 50: Master (5,000 XP)

**How to Earn XP:**
* Daily Trivia Quest (+15 XP)
* Setting reminders (+10 XP)
* Social shares (+10 XP)
* Birthday quests (+50 XP)

Complete Daily Trivia and set event reminders to level up your status!`;
  }

  return `Greetings, Seeker! I am the **Digital Archivist**, your guide to the National Day Quest.

My systems are connected to the Quest Database. You can query me about:
* **Today's Quests**: Today's active national days and XP challenges.
* **Seeker Progress**: Your XP, level, rank, and the quest roadmap.
* **Upcoming Reminders**: Your scheduled calendar events.
* **Surprise Fact**: Historical archives and fun facts.

How shall we proceed with today's adventure?`;
}

// ─── fetchHolidaysForMonth ────────────────────────────────────────────────────
// Reads from Firestore cache first, falling back to local registry holidays for the month.
export async function fetchHolidaysForMonth(month: number, year: number) {
  const monthStr = (month + 1).toString().padStart(2, '0');
  const cacheId = `calendar-${year}-${monthStr}`;

  try {
    const cacheRef = doc(db, 'holiday_calendars', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      return cachedSnap.data().holidays as any[];
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  // Build local registry list for this month
  const localHolidaysList: { name: string; date: string }[] = [];
  const yearStr = year.toString();

  Object.entries(nationalRegistry).forEach(([mmDd, names]) => {
    if (mmDd.startsWith(monthStr)) {
      const dateStr = `${yearStr}-${mmDd}`;
      names.forEach(name => localHolidaysList.push({ name, date: dateStr }));
    }
  });

  const floatingForYear = floatingHolidays[year] || [];
  floatingForYear.forEach(h => {
    if (h.month === month) {
      const dateStr = `${yearStr}-${(h.month + 1).toString().padStart(2, '0')}-${h.dayOfMonth.toString().padStart(2, '0')}`;
      localHolidaysList.push({ name: h.name, date: dateStr });
    }
  });

  return localHolidaysList.map(h => {
    const lower = h.name.toLowerCase();
    const isFood = lower.includes("donut") || lower.includes("doughnut") || lower.includes("hamburger") || lower.includes("macaroon") || lower.includes("pizza");
    return {
      name: h.name,
      date: h.date,
      id: `local-${h.date}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      description: `${h.name} is observed on this day.`,
      category: 'National Day',
      categories: ['National Day'],
      emoji: isFood ? (lower.includes("pizza") ? '🍕' : lower.includes("hamburger") ? '🍔' : lower.includes("donut") || lower.includes("doughnut") ? '🍩' : '🍪') : '🎉',
      themeGradient: 'steel',
      isFoodDeal: isFood,
      isRetailDeal: false,
      isFreeEvent: false,
      isKidFriendly: false
    };
  });
}

// ─── generateCelebrationItinerary ────────────────────────────────────────────
export async function generateCelebrationItinerary(eventName: string, hobbies: string[], location: string) {
  const cacheId = `itinerary-${eventName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${location.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  try {
    const cacheRef = doc(db, 'holiday_itineraries', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      return cachedSnap.data().items as any[];
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  return [
    { time: "09:00 AM", activity: "Kick-off Celebration", details: "Start your day with a festive breakfast themed after the event.", mood: "Excited" },
    { time: "01:00 PM", activity: "Commemorative Walk", details: "Visit a local park or favorite spot to honor the day.", mood: "Peaceful" },
    { time: "07:00 PM", activity: "Celebratory Dinner", details: "Gather friends or family for a meal dedicated to the occasion.", mood: "Festive" }
  ];
}
