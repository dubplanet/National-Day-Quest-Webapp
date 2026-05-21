import { GoogleGenAI, Type } from "@google/genai";
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getCategoryDeals } from '../data/fallbackDeals';

import { getProfileTitle } from './xpService';
import { isToday, parseISO } from "date-fns";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Models
const TEXT_MODEL = "gemini-2.5-flash";
const IMAGE_MODEL = "gemini-2.5-flash-image";

export async function validateQuestStatus(selectedDate: string) {
  const date = parseISO(selectedDate);
  if (isToday(date)) return 'ACTIVE';
  return date > new Date() ? 'UPCOMING' : 'ARCHIVED';
}

function cleanText(text: string): string {
  return text
    .replace(/\n{3,}/g, '\n\n') // Remove excessive newlines
    .trim();
}

let QUOTA_EXCEEDED = false;
let lastQuotaReset = 0;

async function withRetry<T>(fn: () => Promise<T>, retries = 2, delay = 2000): Promise<T> {
  // If we recently hit quota, wait a bit or throw early
  if (QUOTA_EXCEEDED) {
    const now = Date.now();
    if (now - lastQuotaReset < 60000) { // 1 minute cool down
      throw new Error("QUOTA_EXCEEDED_COOLDOWN");
    }
    QUOTA_EXCEEDED = false;
  }

  try {
    return await fn();
  } catch (error: any) {
    const errorMsg = String(error).toLowerCase();
    const isRateLimit = errorMsg.includes('429') || errorMsg.includes('quota') || errorMsg.includes('limit') || errorMsg.includes('exhausted');

    if (isRateLimit) {
      if (retries > 0) {
        console.warn(`Gemini Quota Exceeded. Retrying in ${delay}ms... (${retries} retries left)`);
        await new Promise(resolve => setTimeout(resolve, delay));
        return withRetry(fn, retries - 1, delay * 2);
      } else {
        QUOTA_EXCEEDED = true;
        lastQuotaReset = Date.now();
      }
    }

    throw error;
  }
}

const GLOBAL_MOCK_HOLIDAYS = [
  { name: "National Pizza Day", date: "2026-05-09", description: "A day to celebrate one of the world's most popular foods!", category: "Food", categories: ["Food", "Major"], emoji: "🍕", themeGradient: "sunset" },
  { name: "National Gardening Day", date: "2026-05-10", description: "Get outside and plant something beautiful.", category: "Activity", categories: ["Activity"], emoji: "🌱", themeGradient: "emerald" },
  { name: "Mother's Day", date: "2026-05-10", description: "Celebrating mothers and mother figures everywhere.", category: "Major", categories: ["Major", "Social"], emoji: "🌸", themeGradient: "rose" },
  { name: "National Tech Day", date: "2026-05-11", description: "Recognizing the impact of technology on our lives.", category: "Learning", categories: ["Learning", "Social"], emoji: "💻", themeGradient: "steel" },
  { name: "National Mini Golf Day", date: "2026-05-12", description: "Grab a putter and hit the small greens!", category: "Activity", categories: ["Activity", "Humor"], emoji: "⛳", themeGradient: "emerald" },
];

export async function getHolidayFacts(holiday: string) {
  const cacheId = `fact-${holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  // High-quality generic fallback
  const fallbackFact = `"${holiday}" is a widely observed celebration with deep cultural roots. This day typically focuses on community themes, historical remembrance, and brings people together through shared traditions.`;

  try {
    const cacheRef = doc(db, 'holiday_facts', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      // Use cache for up to 30 days
      const updatedAt = data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date(data.updatedAt);
      const limit = new Date();
      limit.setDate(limit.getDate() - 30);
      if (updatedAt > limit) {
        return data.text as string;
      }
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  const prompt = `Provide 2-3 strictly factual sentences explaining "${holiday}". 
  Focus on its history and origin. Do not use markdown like ## or **. 
  Keep it clear and professional. Just the facts.`;

  try {
    // If the API key is likely exhausted or we want to bypass for testing
    if (holiday.toLowerCase().includes('test')) return fallbackFact;

    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
    }));
    const text = cleanText(response.text || '');

    if (text) {
      try {
        await setDoc(doc(db, 'holiday_facts', cacheId), {
          text,
          holiday,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Cache write error:", err);
      }
    }

    return text || fallbackFact;
  } catch (error: any) {
    console.error("Gemini Fact Error:", error);
    return fallbackFact;
  }
}

export async function getHolidayHistory(holiday: string, date: string, description?: string) {
  const cacheId = `history-${holiday.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  try {
    const cacheRef = doc(db, 'holiday_history', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      const updatedAt = data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date(data.updatedAt);
      const limit = new Date();
      limit.setDate(limit.getDate() - 30);
      if (updatedAt > limit) return data.text as string;
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  const prompt = `Role: Expert Research Historian & Technical SEO Writer.
  Objective: Generate 300+ words of strictly factual, high-authority content for "${holiday}" history.
  
  1. Structural Requirements
  - Target Word Count: 300–350 words.
  - Headings: Use ONLY H2 tags (##) for logical data hierarchy. Do NOT use H1.
  - Tone: Objective, scholarly, and encyclopedic. 
  - Constraint: NO "Quest" terminology, NO "Seeker" greetings, and NO instructional "how-to" advice. Focus entirely on history, data, and established facts.

  2. Content Breakdown
  - Origins & Founding: Detail the history of how "${holiday}" was established. Include names, proclamations, the year, and location of the first observance.
  - Historical Development: Trace evolution to present. Note legal recognition, changes in classification, and milestones.
  - Contemporary Observance & Data: Factual info on modern recognition, statistics, and organizational participation.

  3. SEO Rules
  - Primary Keywords: Integrate "${holiday} History", "${holiday} Facts", and "${date} National Day" naturally in the first 50 words.
  - LSI Keywords: Use "Observance," "Commemoration," "Tradition," "Establishment".
  - Formatting: Use short, dense paragraphs. Clean text for minimalist UI.`;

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
    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
    }));
    const text = cleanText(response.text || '');

    if (text) {
      try {
        await setDoc(doc(db, 'holiday_history', cacheId), {
          text,
          holiday,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Cache write error:", err);
      }
      return text;
    }

    return fallbackHistory;
  } catch (error: any) {
    console.error("Gemini History Error:", error);
    return fallbackHistory;
  }
}

export async function getOracleResponse(
  query: string,
  profile: any,
  upcomingEvents: any[],
  todayNationalDay: string,
  history: { role: 'user' | 'model', parts: { text: string }[] }[] = []
) {
  const lowerQuery = query.toLowerCase();
  
  // Format today's date in America/New_York to match local timezone settings
  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  
  const seekerProfile = profile 
    ? `Name: ${profile.displayName || 'Anonymous Seeker'}, Level: ${profile.level || 1}, XP: ${profile.xp || 0}, Rank: ${getProfileTitle(profile.xp || 0)}`
    : 'Unknown Seeker';

  // Extract separate holiday names from the comma-separated string
  const holidayNames = todayNationalDay
    ? todayNationalDay.split(',').map(name => name.trim()).filter(Boolean)
    : [];

  // Match keyword intents
  const isTodayIntent = lowerQuery.includes('today') || lowerQuery.includes('quest') || lowerQuery.includes('holiday') || lowerQuery.includes('celebrat') || lowerQuery.includes('happen') || lowerQuery.includes('what is');
  const isDealsIntent = lowerQuery.includes('deal') || lowerQuery.includes('discount') || lowerQuery.includes('coupon') || lowerQuery.includes('promo') || lowerQuery.includes('offer') || lowerQuery.includes('sale') || lowerQuery.includes('scan') || lowerQuery.includes('loot');
  const isFactIntent = lowerQuery.includes('fact') || lowerQuery.includes('surprise') || lowerQuery.includes('history') || lowerQuery.includes('origin') || lowerQuery.includes('learn') || lowerQuery.includes('fun');
  const isRemindersIntent = lowerQuery.includes('reminder') || lowerQuery.includes('event') || lowerQuery.includes('calendar') || lowerQuery.includes('schedule') || lowerQuery.includes('upcoming') || lowerQuery.includes('tomorrow');
  const isXpIntent = lowerQuery.includes('xp') || lowerQuery.includes('level') || lowerQuery.includes('rank') || lowerQuery.includes('progress') || lowerQuery.includes('point') || lowerQuery.includes('score') || lowerQuery.includes('roadmap');

  if (isTodayIntent) {
    let response = `Greetings, Seeker! The Archive shows the following celebrations active for today:

`;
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
    let response = `Ah, seeking loot! The Archive contains active deals for today's celebrations.

`;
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
    let response = `A curious Seeker! Our database records indicate that National Days celebrate the diverse cultural tapestry of our society.

`;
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

  // Default Fallback
  return `Greetings, Seeker! I am the **Digital Archivist**, your guide to the National Day Quest.

My systems are connected to the Quest Database. You can query me about:
* **Today's Quests**: Today's active national days and XP challenges.
* **Deals & Discounts**: Promo codes and active shopping coupons.
* **Seeker Progress**: Your XP, level, rank, and the quest roadmap.
* **Upcoming Reminders**: Your scheduled calendar events.
* **Surprise Fact**: Historical archives and fun facts.

How shall we proceed with today's adventure?`;
}

export async function fetchHolidaysForMonth(month: number, year: number) {
  const cacheId = `calendar-${year}-${month.toString().padStart(2, '0')}`;

  try {
    const cacheRef = doc(db, 'holiday_calendars', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      return cachedSnap.data().holidays as any[];
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  const monthName = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(year, month));
  const prompt = `Research and list a comprehensive and ACCURATE set of holidays for the month of ${monthName} in the year ${year}.
  
  CRITICAL REQUIREMENTS:
  1. For EVERY single calendar day, provide at least 3-5 unique items.
  2. You MUST include all major federal, religious, and cultural holidays (e.g., Mother's Day, Memorial Day, Cinco de Mayo, etc.).
  3. VERIFY DATE ACCURACY: Major holidays MUST be on their correct historical dates (e.g., Cinco de Mayo is ALWAYS May 5th).
  4. Supplement with fun "National Days" (e.g., National Pizza Day).
  5. The date format MUST be exactly "YYYY-MM-DD".
  
  6. FOR EACH ITEM: Include REAL or highly recurring deals/discounts if they exist.
  7. ALL descriptions MUST be strictly plain text, concise, and professional. NO markdown formatting like ## or **.
  8. BRANDING METADATA: Provide a single highly relevant emoji and select a themeGradient.
     - themeGradient MUST be exactly one of: 'steel' (tactical/military/memorial), 'emerald' (aquatic/animals/nature), 'sunset' (food/dining/cuisine), 'cyberpunk' (neon/crafts/piercing/bold), 'royal' (luxury/festivity/indigo), or 'rose' (affection/romance/birthdays).
  
  Categorize as 'Major', 'Food', 'Activity', 'Social', 'Humor', or 'Learning'.
  Provide highly readable, black-text-friendly descriptions.`;

  try {
    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              date: { type: Type.STRING, description: "Exactly YYYY-MM-DD" },
              description: { type: Type.STRING },
              category: { type: Type.STRING },
              categories: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              emoji: { type: Type.STRING, description: "A highly relevant single emoji (e.g. 🎖️, 🍕, 🌊)" },
              themeGradient: { type: Type.STRING, description: "Curated gradient matching the theme. Select exactly one of: 'steel', 'emerald', 'sunset', 'cyberpunk', 'royal', 'rose'" },
              isFoodDeal: { type: Type.BOOLEAN },
              isRetailDeal: { type: Type.BOOLEAN },
              isFreeEvent: { type: Type.BOOLEAN },
              isKidFriendly: { type: Type.BOOLEAN },
              deals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    store: { type: Type.STRING },
                    offer: { type: Type.STRING },
                    code: { type: Type.STRING },
                    type: { type: Type.STRING, enum: ["online", "in-store", "app-only"] }
                  },
                  required: ["store", "offer", "type"]
                }
              }
            },
            required: ["name", "date", "description", "category", "emoji", "themeGradient"]
          }
        }
      }
    }));

    const text = response.text;
    if (!text) return [];
    let holidays = JSON.parse(text);

    // Ensure every holiday has a unique ID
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
    const errorMsg = String(error).toLowerCase();
    if (errorMsg.includes('429') || errorMsg.includes('quota') || errorMsg.includes('limit') || errorMsg.includes('exhausted')) {
      console.warn("Calendar generation rate limited. Returning high-quality mock data for testing.");
      return GLOBAL_MOCK_HOLIDAYS.map(h => ({
        ...h,
        id: `mock-${h.date}-${h.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      }));
    }
    return [];
  }
}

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

  const prompt = `Create a magical 24-hour celebration itinerary for "${eventName}".
  The user is in ${location} and likes ${hobbies.join(', ')}.
  
  Provide a structured schedule covering:
  - Early Morning (Kick-off)
  - Late Morning (Active exploration)
  - Lunch (Themed meal)
  - Afternoon (Social or hobby-focused)
  - Evening (Grand finale dinner)
  - Night (Celebratory wind-down)
  
  All text must be strictly plain text without any markdown (no ** or ##).
  Respond in JSON format with a list of items each having: time, activity, details, and mood.`;

  try {
    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              time: { type: Type.STRING },
              activity: { type: Type.STRING },
              details: { type: Type.STRING },
              mood: { type: Type.STRING }
            },
            required: ["time", "activity", "details", "mood"]
          }
        }
      }
    }));

    const items = JSON.parse(response.text || "[]");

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
    const errorMsg = error?.message || '';
    if (errorMsg.indexOf('429') !== -1 || errorMsg.indexOf('RESOURCE_EXHAUSTED') !== -1) {
      return [
        { time: "09:00 AM", activity: "Kick-off Celebration", details: "Start your day with a festive breakfast themed after the event.", mood: "Excited" },
        { time: "01:00 PM", activity: "Commemorative Walk", details: "Visit a local park or favorite spot to honor the day.", mood: "Peaceful" },
        { time: "07:00 PM", activity: "Celebratory Dinner", details: "Gather friends or family for a meal dedicated to the occasion.", mood: "Festive" }
      ];
    }
    return [];
  }
}

export async function generateCelebrationCardImage(celebrationType: string, customDetails: string = '', recipient: string = '', sender: string = '', emotionalTone: string = 'Joyful'): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const themeBlock = generateCelebrationTheme(celebrationType);

  const textPrompt = `
PRIMARY TEXT: "To: ${recipient || 'You'}"
SUB-TEXT: "With love from ${sender || 'Me'}"
EMOTIONAL TONE: ${emotionalTone}
TEXT STYLE: The text must be rendered in 3D glowing neon or metallic gold and integrated into the scene naturally (e.g., as part of the architecture, on a ribbon, or etched into a surface), not just floating in a box. Correct spelling is mandatory, high-resolution typography. The wording should reflect a ${emotionalTone} mood.`;

  const mainPrompt = `Create a 3D VERTICAL greeting card diorama.

LAYOUT: 
- TOP HALF: The "Cover" of the card. Artistic and atmospheric design representing ${celebrationType}.
- BOTTOM HALF: The "Internal Message" panel. A cinematic, high-detail 3D scene featuring ${themeBlock} with floating elements and a signature space at the very bottom.
- The two panels should be vertically stacked to fill a 9:16 portrait canvas.

MOOD & TONE: ${emotionalTone}.

${textPrompt}

ADDITIONAL CONTEXT: ${customDetails}

STYLE REQUIREMENTS:
- Hallmark premium luxury greeting card aesthetic (vertical fold style)
- Portrait aspect ratio (9:16)
- Luxury studio lighting, cinematic atmosphere
- High-detail 8k resolution textures (rendered with extreme clarity)
- NO glass containers, NO hexagons, NO boxes surrounding the scene. The scene should be open and expansive.
- Vibrant but sophisticated color grading.
- High-resolution textures and a cinematic atmosphere.`;

  try {
    const response = await withRetry(() => ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: {
        parts: [{ text: mainPrompt }],
      },
      config: {
        imageConfig: {
          aspectRatio: "9:16",
        },
      },
    }));

    const parts = response.candidates?.[0]?.content?.parts;
    if (!parts) throw new Error('No parts in response');

    for (const part of parts) {
      if (part.inlineData) {
        return `data:image/png;base64,${part.inlineData.data}`;
      }
    }
    throw new Error('No image data found in response parts');
  } catch (error) {
    console.error('Error generating card image:', error);
    throw error;
  }
}

function generateCelebrationTheme(celebrationType: string): string {
  switch (celebrationType) {
    case 'Birthday':
      return `VISUAL BLOCK: Apply a vibrant, high-energy palette of yellows, blues, and multi-color accents. 
      The MANDATORY THEME of the diorama must be floating balloons, streamers, and a tiered cake. 
      The scene should be bright and celebratory with sparkling particles.`;

    case 'Christmas':
      return `VISUAL BLOCK: Use a deep red, forest green, and gold palette. 
      The MANDATORY THEME must be a cozy winter scene with a decorated evergreen tree, 
      wrapped presents, and soft falling snow. 
      Lighting: Warm amber glow from a miniature fireplace or fairy lights.`;

    case 'Mother\'s Day':
      return `VISUAL BLOCK: A soft, elegant palette of pastels—lavender, blush pink, and mint green. 
      The MANDATORY THEME is a lush botanical garden with blooming peonies and a "World's Best Mom" porcelain trophy. 
      Lighting: Soft, diffused daylight filtering through cherry blossom trees.`;

    case 'Father\'s Day':
      return `VISUAL BLOCK: A sophisticated palette of navy blue, tan leather, and forest green. 
      The MANDATORY THEME is a "Great Outdoors" setup with a miniature campfire, 
      a pair of hiking boots, and a tiny rustic cabin. 
      Lighting: Golden hour sunset glow with long, dramatic shadows.`;

    case 'Anniversary':
      return `VISUAL BLOCK: A romantic palette of champagne gold, ivory, and deep burgundy. 
      The MANDATORY THEME is a moonlit dinner for two on a balcony overlooking a tiny European city, 
      complete with two sparkling glasses and a single red rose. 
      Lighting: Dreamy moonlight mixed with tiny flickering candles.`;

    default:
      return `VISUAL BLOCK: A whimsical and colorful palette.
      The MANDATORY THEME is a magical park with oversized flowers and friendly animals.
      Lighting: Bright and cheerful morning sun.`;
  }
}

function normalizeUrl(url: string | undefined): string {
  if (!url) return '';
  let trimmed = url.trim();
  // If it is just a placeholder like example.com or relative link, keep it or point to nationaldayquest.com
  if (trimmed.includes('example.com')) {
    return 'https://nationaldayquest.com';
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  return trimmed;
}



export async function fetchRealTimeDeals(
  holidayName: string,
  date: string,
  categories: string[] = [],
  isFoodDeal = false,
  isRetailDeal = false
) {
  // Get today's date in Eastern Time (America/New_York) to ensure consistent 12:00 AM start
  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  const fallbackDeals = getCategoryDeals(holidayName, categories, isFoodDeal, isRetailDeal).map(deal => ({
    ...deal,
    link: normalizeUrl(deal.link)
  }));

  // Simulation Mode: If holiday name has "test" or "promo", always return fallbacks instantly
  if (holidayName.toLowerCase().includes('test') || holidayName.toLowerCase().includes('promo')) {
    return fallbackDeals;
  }

  // Bypassed in development/local environment for easier testing of different days' routes/states
  const isDev = process.env.NODE_ENV !== 'production' || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));

  // Scenario B: Future Date
  if (!isDev && date > todayEST) {
    return [{
      store: "🕵️‍♂️ Deal Hunters",
      offer: `The deal hunters are still scouting! Real-time discounts for ${holidayName} are released exactly on ${date}. Save this date and check back to grab your exclusive offers!`,
      isPlaceholder: true,
      expiration: "Releases on day-of"
    }];
  }

  // Scenario C: Past Date
  if (!isDev && date < todayEST) {
    return [{
      store: "⏰ Past Event",
      offer: `The celebration for ${holidayName} on ${date} has concluded. Real-time deals are only active on the day of the event. Check the calendar for upcoming holidays!`,
      isPlaceholder: true,
      expiration: "Event ended"
    }];
  }

  const cacheId = `deal-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`;

  try {
    const cacheRef = doc(db, 'holiday_deals', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      // Only use cache if it was updated today (to keep deals fresh)
      const updatedAt = data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date(data.updatedAt);
      const now = new Date();
      if (updatedAt.toDateString() === now.toDateString()) {
        const cachedDeals = (data.deals as any[]).map(deal => ({
          ...deal,
          link: normalizeUrl(deal.link)
        }));
        return cachedDeals;
      }
    }
  } catch (err) {
    console.warn("Cache read error:", err);
  }

  const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to perform a deep research search to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${date}).

REQUIRED OUTPUT SIZE:
- Generate exactly 10 to 12 highly specific, relevant deals. Do not return only 4 or 5 deals.

THEMATIC RELEVANCE IS MANDATORY:
- You are a deal-generation API. You MUST tie the deal directly to the primary theme of the provided event. For example, if the event is about fitness, do not suggest fast food delivery; suggest gym gear or healthy meal prep. Avoid generic terms like 'celebratory' or 'celebration supplies' unless the event is explicitly a party holiday.
- Every single deal MUST be directly relevant to the theme of "${holidayName}".
- For example, if it is a food holiday, search for deals at relevant restaurants, diners, and specialty food merchants.
- If it is a nature, gardening, or outdoor holiday, search for deals at REI, Home Depot, nurseries, or eco-friendly brands.
- If it is a creative, craft, or learning holiday, search for deals at craft stores, online course platforms, software, or art supplies.
- NEVER return generic, unrelated ads (like a crafts coupon for a science day, or a pizza coupon for a wildlife day).

DATA FORMAT REQUIREMENT:
- For each deal, you MUST provide:
  * store: The real brand or merchant name.
  * offer: A descriptive, exciting title of the deal/discount (e.g., "BOGO Pizza", "20% Off all activewear").
  * link: A direct HTTP/HTTPS URL to the merchant's promotion page or official site.
  * code: The active coupon/promo code (e.g. "FREESHIP", "BOGO") or "No code needed".
  * expiration: Specific expiration details (e.g., "Expires tonight at 11:59 PM", "Valid all week").
  
Return your response strictly as a JSON array of objects conforming to the schema. Do not wrap in markdown code blocks.`;

  try {
    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              store: { type: Type.STRING },
              offer: { type: Type.STRING },
              link: { type: Type.STRING },
              code: { type: Type.STRING },
              expiration: { type: Type.STRING }
            },
            required: ["store", "offer"]
          }
        }
      }
    }));

    const parsedDeals = JSON.parse(response.text || "[]");
    const normalizedDeals = parsedDeals.map((deal: any) => ({
      ...deal,
      link: normalizeUrl(deal.link)
    }));

    if (normalizedDeals.length >= 0) { // Store even empty results to prevent re-fetching the same day
      try {
        await setDoc(doc(db, 'holiday_deals', cacheId), {
          deals: normalizedDeals,
          holidayName,
          date,
          updatedAt: serverTimestamp()
        });
      } catch (err) {
        console.warn("Cache write error:", err);
      }
    }

    return normalizedDeals.length > 0 ? normalizedDeals : fallbackDeals;
  } catch (error: any) {
    console.error("Gemini Deals Error:", error);
    return fallbackDeals;
  }
}

export async function generateTriviaQuestion(holiday: string, dateStr: string) {
  const prompt = `Role: Expert Quizmaster & Historian.
  Objective: Generate a multiple-choice trivia question about the holiday "${holiday}" (celebrated on ${dateStr}).
  
  The question must have exactly 3 options. One of the options must be correct, and the others must be incorrect but highly plausible.
  Ensure the question is fun, informative, and focuses on historical origins or interesting facts about "${holiday}".`;

  try {
    const response = await withRetry(() => ai.models.generateContent({
      model: TEXT_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            correctIndex: { type: Type.INTEGER }
          },
          required: ["question", "options", "correctIndex"]
        }
      }
    }));

    const data = JSON.parse(response.text || "{}");

    if (data.question && Array.isArray(data.options) && data.options.length === 3 && typeof data.correctIndex === 'number') {
      return data;
    }
    throw new Error("Invalid schema structure returned from Gemini");
  } catch (error) {
    console.error("generateTriviaQuestion Gemini error:", error);
    return null;
  }
}

