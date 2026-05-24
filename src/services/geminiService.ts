import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { nationalRegistry } from '../data/nationalRegistry';
import { floatingHolidays } from '../data/floatingHolidays';

import { getProfileTitle } from './xpService';
import { isToday } from "date-fns";

// ─── Kimi K2.6 API (all AI — cost-effective, no Gemini dependency) ────────────
const KIMI_API_BASE = "https://api.moonshot.ai/v1";
const KIMI_MODEL = "kimi-k2.6";
const KIMI_API_KEY = process.env.KIMI_API_KEY || "";

// ─── Kimi helper ─────────────────────────────────────────────────────────────
async function callKimi(systemPrompt: string, userPrompt: string): Promise<string> {
  const response = await fetch(`${KIMI_API_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${KIMI_API_KEY}`
    },
    body: JSON.stringify({
      model: KIMI_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 1
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Kimi API error ${response.status}: ${errText}`);
  }

  const data: any = await response.json();
  return data.choices?.[0]?.message?.content || "";
}

// ─── Strip markdown code fences if Kimi wraps JSON ──────────────────────────
function stripJsonFences(text: string): string {
  return text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/, "").trim();
}

// ─── Rate-limit state (shared across Kimi calls) ─────────────────────────────
let RATE_LIMITED = false;
let lastRateLimitReset = 0;

async function withKimiRetry<T>(fn: () => Promise<T>, retries = 2, delay = 2000): Promise<T> {
  if (RATE_LIMITED) {
    const now = Date.now();
    if (now - lastRateLimitReset < 60000) {
      throw new Error("KIMI_RATE_LIMIT_COOLDOWN");
    }
    RATE_LIMITED = false;
  }

  try {
    return await fn();
  } catch (error: any) {
    const msg = String(error).toLowerCase();
    const isRateLimit = msg.includes('429') || msg.includes('rate') || msg.includes('limit') || msg.includes('quota');
    if (isRateLimit && retries > 0) {
      console.warn(`Kimi rate limited. Retrying in ${delay}ms... (${retries} left)`);
      await new Promise(r => setTimeout(r, delay));
      return withKimiRetry(fn, retries - 1, delay * 2);
    }
    if (isRateLimit) {
      RATE_LIMITED = true;
      lastRateLimitReset = Date.now();
    }
    throw error;
  }
}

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

// ─── Mock fallback for calendar enrichment ───────────────────────────────────
const GLOBAL_MOCK_HOLIDAYS = [
  { name: "National Pizza Day", date: "2026-05-09", description: "A day to celebrate one of the world's most popular foods!", category: "Food", categories: ["Food", "Major"], emoji: "🍕", themeGradient: "sunset" },
  { name: "National Gardening Day", date: "2026-05-10", description: "Get outside and plant something beautiful.", category: "Activity", categories: ["Activity"], emoji: "🌱", themeGradient: "emerald" },
  { name: "Mother's Day", date: "2026-05-10", description: "Celebrating mothers and mother figures everywhere.", category: "Major", categories: ["Major", "Social"], emoji: "🌸", themeGradient: "rose" },
  { name: "National Tech Day", date: "2026-05-11", description: "Recognizing the impact of technology on our lives.", category: "Learning", categories: ["Learning", "Social"], emoji: "💻", themeGradient: "steel" },
  { name: "National Mini Golf Day", date: "2026-05-12", description: "Grab a putter and hit the small greens!", category: "Activity", categories: ["Activity", "Humor"], emoji: "⛳", themeGradient: "emerald" },
];

// ─── getHolidayFacts ──────────────────────────────────────────────────────────
// Reads from Firestore cache (populated by midnight cloud function via Kimi).
// Static fallback if cache is empty — NO live AI call needed on client.
export async function getHolidayFacts(holiday: string) {
  const cacheId = `fact-${holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  const fallbackFact = `"${holiday}" is a widely observed celebration with deep cultural roots. This day typically focuses on community themes, historical remembrance, and brings people together through shared traditions.`;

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

  console.log(`Cache miss for facts on "${holiday}". Serving local fallback.`);
  return fallbackFact;
}

// ─── getHolidayHistory ────────────────────────────────────────────────────────
// Reads from Firestore cache (populated by midnight cloud function via Kimi).
// Static fallback if cache is empty — NO live AI call needed on client.
export async function getHolidayHistory(holiday: string, date: string, description?: string) {
  const cacheId = `history-${holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  const fallbackHistory = `## Historical Significance of ${holiday}

The commemoration of **${holiday}** represents a key cultural and social milestone. Traditionally celebrated on ${date.split('-')[1] || '01'}/${date.split('-')[2] || '01'} each year, this day honors the core values of community, awareness, and shared celebration. Over the years, it has served as an important touchstone for bringing together individuals, families, and organizations to recognize and propagate the positive impact associated with this observance.

## Evolution and Modern Commemoration

Since its establishment, the observance of **${holiday}** has evolved alongside changing cultural landscapes. Initially marked by localized events and regional participation, the celebration has expanded to national and global recognition. Today, modern technology, online networks, and social organizations have amplified its reach, allowing participants to share stories, coordinate initiatives, and support related causes globally.

## Facts & General Observations

- **Annual Focus:** Emphasizes continuous learning, community cooperation, and thematic appreciation.
- **Engagement:** Attracts participation across educational institutions, community groups, and digital media channels.
- **Legacy:** Serves as a recurring calendar milestone dedicated to keeping foundational traditions vibrant and accessible for future generations.

${description ? `## Overview\n${description.replace(/Tap details to learn more!/gi, '').trim()}` : ''}`;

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
  const isDealsIntent = lowerQuery.includes('deal') || lowerQuery.includes('discount') || lowerQuery.includes('coupon') || lowerQuery.includes('promo') || lowerQuery.includes('offer') || lowerQuery.includes('sale') || lowerQuery.includes('scan') || lowerQuery.includes('loot');
  const isFactIntent = lowerQuery.includes('fact') || lowerQuery.includes('surprise') || lowerQuery.includes('history') || lowerQuery.includes('origin') || lowerQuery.includes('learn') || lowerQuery.includes('fun');
  const isRemindersIntent = lowerQuery.includes('reminder') || lowerQuery.includes('event') || lowerQuery.includes('calendar') || lowerQuery.includes('schedule') || lowerQuery.includes('upcoming') || lowerQuery.includes('tomorrow');
  const isXpIntent = lowerQuery.includes('xp') || lowerQuery.includes('level') || lowerQuery.includes('rank') || lowerQuery.includes('progress') || lowerQuery.includes('point') || lowerQuery.includes('score') || lowerQuery.includes('roadmap');

  if (isTodayIntent) {
    let response = `Greetings, Seeker! The Archive shows the following celebrations active for today:\n\n`;
    if (holidayNames.length > 0) {
      holidayNames.forEach(name => {
        response += `* **${name}** [Detail](/holiday/${todayEST})\n`;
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

  if (isDealsIntent) {
    let response = `Ah, seeking loot! The Archive contains active deals for today's celebrations.\n\n`;
    if (holidayNames.length > 0) {
      response += `You can scan for all active discounts directly in the Archive:\n`;
      holidayNames.forEach(name => {
        response += `- Click **[Detail](/holiday/${todayEST})** for **${name}** and go to the **Active Loot & Deals** section.\n`;
      });
      response += `\n`;
    }
    response += `Here are today's featured Quest partner codes:\n`;
    response += `- **Target**: Save 10% on celebration supplies with code \`Claim in App\` [Target](https://www.target.com)\n`;
    response += `- **DoorDash**: $10 Off celebratory delivery of $15+ with code \`FESTIVAL10\` [DoorDash](https://www.doordash.com)\n`;
    response += `- **Grubhub**: Free delivery on orders over $15 with code \`DELISHFREE\` [Grubhub](https://www.grubhub.com)\n`;
    response += `- **National Day Quest**: 25% Off Deluxe Quest Kits with code \`QUEST25\` [NDQ Shop](https://nationaldayquest.com)\n`;
    return response;
  }

  if (isFactIntent) {
    let response = `A curious Seeker! Our database records indicate that National Days celebrate the diverse cultural tapestry of our society.\n\n`;
    if (holidayNames.length > 0) {
      response += `For today's holiday details:\n`;
      holidayNames.forEach(name => {
        response += `- **${name}**: Learn about its history and fun facts by visiting the **[Detail](/holiday/${todayEST})** view.\n`;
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
        response += `- **${name}** on ${e.date} [Detail](/holiday/${e.date})\n`;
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
* **Deals & Discounts**: Promo codes and active shopping coupons.
* **Seeker Progress**: Your XP, level, rank, and the quest roadmap.
* **Upcoming Reminders**: Your scheduled calendar events.
* **Surprise Fact**: Historical archives and fun facts.

How shall we proceed with today's adventure?`;
}

// ─── fetchHolidaysForMonth ────────────────────────────────────────────────────
// MIGRATED FROM GEMINI → KIMI K2.6
// Reads from Firestore cache first (populated by midnight cloud function).
// If cache miss, calls Kimi to enrich the local registry holidays for the month.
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

  const localHolidaysJson = JSON.stringify(localHolidaysList, null, 2);
  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(year, month));

  const systemPrompt = "You are a holiday research assistant. You must respond with a raw JSON array matching the requested schema. Do not wrap in markdown code blocks.";
  const userPrompt = `You are a holiday research assistant. Enrich the predefined list of holidays for ${monthName} ${year}.

Predefined holidays:
${localHolidaysJson}

CRITICAL REQUIREMENTS:
1. Return enrichments ONLY for the holidays listed above. DO NOT add other holidays or change names/dates.
2. For EACH holiday return a JSON object with:
   - name: Exact name from the list
   - date: Exact date from the list (YYYY-MM-DD)
   - description: Concise plain text description (NO markdown)
   - category: One of 'Major', 'Food', 'Activity', 'Social', 'Humor', or 'Learning'
   - categories: Array of categories
   - emoji: A single highly relevant emoji
   - themeGradient: Exactly one of: 'steel', 'emerald', 'sunset', 'cyberpunk', 'royal', 'rose'
   - isFoodDeal: Boolean
   - isRetailDeal: Boolean
   - isFreeEvent: Boolean
   - isKidFriendly: Boolean

Return strictly as a JSON array. No markdown, no extra text.`;

  try {
    const rawText = await withKimiRetry(() => callKimi(systemPrompt, userPrompt));
    const cleaned = stripJsonFences(rawText);
    let holidays = JSON.parse(cleaned);

    if (!Array.isArray(holidays)) throw new Error("Response was not an array");

    holidays = holidays.map((h: any) => ({
      ...h,
      id: h.id || `ai-${h.date}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      categories: h.categories || [h.category]
    }));

    if (holidays.length > 0) {
      try {
        await setDoc(doc(db, 'holiday_calendars', cacheId), {
          holidays,
          month,
          year,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Cache write error:", err);
      }
    }

    return holidays;
  } catch (error: any) {
    console.warn("Kimi calendar enrichment failed:", error?.message);
    const msg = String(error).toLowerCase();
    if (msg.includes('429') || msg.includes('rate') || msg.includes('limit')) {
      return GLOBAL_MOCK_HOLIDAYS.map(h => ({
        ...h,
        id: `mock-${h.date}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      }));
    }
    return [];
  }
}

// ─── generateCelebrationItinerary ────────────────────────────────────────────
// MIGRATED FROM GEMINI → KIMI K2.6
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

  const systemPrompt = "You are a celebration planning expert. You must respond with a raw JSON array matching the requested schema. Do not wrap in markdown code blocks.";
  const userPrompt = `Create a magical 24-hour celebration itinerary for "${eventName}".
The user is in ${location} and likes ${hobbies.join(', ')}.

Provide a structured schedule covering:
- Early Morning (Kick-off)
- Late Morning (Active exploration)
- Lunch (Themed meal)
- Afternoon (Social or hobby-focused)
- Evening (Grand finale dinner)
- Night (Celebratory wind-down)

All text must be strictly plain text without any markdown (no ** or ##).
Respond as a JSON array where each item has: time (string), activity (string), details (string), mood (string).
Return strictly as a JSON array. No markdown, no extra text.`;

  try {
    const rawText = await withKimiRetry(() => callKimi(systemPrompt, userPrompt));
    const cleaned = stripJsonFences(rawText);
    const items = JSON.parse(cleaned);

    if (!Array.isArray(items)) throw new Error("Response was not an array");

    if (items.length > 0) {
      try {
        await setDoc(doc(db, 'holiday_itineraries', cacheId), {
          items,
          eventName,
          location,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Cache write error:", err);
      }
    }

    return items;
  } catch (error: any) {
    console.warn("Kimi itinerary generation failed:", error?.message);
    return [
      { time: "09:00 AM", activity: "Kick-off Celebration", details: "Start your day with a festive breakfast themed after the event.", mood: "Excited" },
      { time: "01:00 PM", activity: "Commemorative Walk", details: "Visit a local park or favorite spot to honor the day.", mood: "Peaceful" },
      { time: "07:00 PM", activity: "Celebratory Dinner", details: "Gather friends or family for a meal dedicated to the occasion.", mood: "Festive" }
    ];
  }
}


function normalizeUrl(url: string | undefined): string {
  if (!url) return '';
  let trimmed = url.trim();
  if (trimmed.includes('example.com')) return 'https://nationaldayquest.com';
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `https://${trimmed}`;
  return trimmed;
}

// ─── fetchRealTimeDeals ───────────────────────────────────────────────────────
// Reads from Firestore cache ONLY (deals written by midnight cloud function via Kimi).
// NO client-side AI calls for deals.
export async function fetchRealTimeDeals(
  holidayName: string,
  date: string,
  categories: string[] = [],
  isFoodDeal = false,
  isRetailDeal = false
) {
  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const isToday = date === todayEST;

  const cacheId = `deal-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`;

  // Retry up to 3 times for today's date to handle transient network issues
  const maxAttempts = isToday ? 3 : 1;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const cacheRef = doc(db, 'holiday_deals', cacheId);
      const cachedSnap = await getDoc(cacheRef);
      if (cachedSnap.exists()) {
        const data = cachedSnap.data();
        const cachedDeals = (data.deals || []).map((deal: any) => ({
          ...deal,
          link: normalizeUrl(deal.link)
        }));
        if (cachedDeals.length > 0) return cachedDeals;
      }
      break; // Doc doesn't exist — no point retrying
    } catch (err) {
      console.warn(`Firestore deals fetch attempt ${attempt}/${maxAttempts} failed for ${cacheId}:`, err);
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
      }
    }
  }

  const isDev = process.env.NODE_ENV !== 'production' || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));

  if (!isDev && date > todayEST) {
    return [{
      store: "🕵️‍♂️ Deal Hunters",
      offer: `The deal hunters are still scouting! Real-time discounts for ${holidayName} are released exactly on ${date}. Save this date and check back to grab your exclusive offers!`,
      isPlaceholder: true,
      expiration: "Releases on day-of"
    }];
  }

  if (!isDev && date < todayEST) {
    return [{
      store: "⏰ Past Event",
      offer: `The celebration for ${holidayName} on ${date} has concluded. Real-time deals are only active on the day of the event. Check the calendar for upcoming holidays!`,
      isPlaceholder: true,
      expiration: "Event ended"
    }];
  }

  if (!isDev && isToday) {
    return [{
      store: "⚡ Syncing Live Deals",
      offer: `Live deals for ${holidayName} are being finalized! Our automated deal sync runs at midnight EST. If you're seeing this shortly after midnight, please refresh in a few moments to grab your exclusive offers!`,
      isPlaceholder: true,
      expiration: "Syncing..."
    }];
  }

  return [{
    store: "🕵️‍♂️ Deal Hunters",
    offer: `We are scanning for active discounts for this holiday. Check back shortly!`,
    isPlaceholder: true,
    expiration: "Scouting..."
  }];
}
