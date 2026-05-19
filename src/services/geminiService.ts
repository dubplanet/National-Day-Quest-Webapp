import { GoogleGenAI, Type } from "@google/genai";
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

import { getProfileTitle } from './xpService';
import { isToday, parseISO } from "date-fns";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Models
const TEXT_MODEL = "gemini-3-flash-preview";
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

function getCategoryDeals(holidayName: string): any[] {
  const nameLower = holidayName.toLowerCase();

  // 1. Pizza & Italian Food
  if (
    nameLower.includes('pizza') ||
    nameLower.includes('pasta') ||
    nameLower.includes('spaghetti') ||
    nameLower.includes('lasagna') ||
    nameLower.includes('italian') ||
    nameLower.includes('sauce') ||
    nameLower.includes('domino') ||
    nameLower.includes('pizza hut') ||
    nameLower.includes('papa john')
  ) {
    return [
      {
        store: "Domino's Pizza",
        offer: "Carryout Special: Any 3-topping pizza or Dips & Twists combo",
        link: "https://www.dominos.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Pizza Hut",
        offer: "Large 1-Topping Pizza online carryout special for $9.99",
        link: "https://www.pizzahut.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Papa Johns",
        offer: "25% Off regular menu price pizzas online",
        link: "https://www.papajohns.com",
        code: "25OFF",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Little Caesars",
        offer: "Free 2-liter soda with any online pizza purchase",
        link: "https://littlecaesars.com",
        code: "FREE2L",
        expiration: "Today Only"
      },
      {
        store: "Marco's Pizza",
        offer: "30% Off all menu-price pizzas ordered online",
        link: "https://www.marcos.com",
        code: "GREAT30",
        expiration: "This Sunday"
      },
      {
        store: "California Pizza Kitchen",
        offer: "Buy one pizza, get one free for rewards members",
        link: "https://www.cpk.com",
        code: "BOGOPK",
        expiration: "Today Only"
      },
      {
        store: "Blaze Pizza",
        offer: "Free Drink and Cookie with any 11-inch build-your-own pizza",
        link: "https://www.blazepizza.com",
        code: "BLAZEFREE",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Pizza",
        offer: "Exclusive 25% Off Ceramic Pizza Stones & Peel celebration sets",
        link: "https://nationaldayquest.com",
        code: "PIZZAQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 2. Coffee, Tea & Cafe / Breakfast
  if (
    nameLower.includes('coffee') ||
    nameLower.includes('tea') ||
    nameLower.includes('espresso') ||
    nameLower.includes('latte') ||
    nameLower.includes('starbucks') ||
    nameLower.includes('dunkin') ||
    nameLower.includes('cafe') ||
    nameLower.includes('breakfast') ||
    nameLower.includes('waffle') ||
    nameLower.includes('pancake') ||
    nameLower.includes('brunch') ||
    nameLower.includes('morning')
  ) {
    return [
      {
        store: "Starbucks Rewards",
        offer: "Half-off any handcrafted beverage after 12 PM for members",
        link: "https://www.starbucks.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Dunkin' Donuts",
        offer: "Free Medium Hot or Iced Coffee with any purchase",
        link: "https://www.dunkindonuts.com",
        code: "DUNKINCOFFEE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Peet's Coffee",
        offer: "Buy 1 handcrafted beverage, get 1 free",
        link: "https://www.peets.com",
        code: "COFFEEBOGO",
        expiration: "Today Only"
      },
      {
        store: "Panera Bread",
        offer: "Free Unlimited Sip Club beverage trial for 3 months",
        link: "https://www.panerabread.com",
        code: "SIPFREE",
        expiration: "End of month"
      },
      {
        store: "Caribou Coffee",
        offer: "20% Off any packaged coffee beans or K-Cup pods",
        link: "https://www.cariboucoffee.com",
        code: "CARIBOU20",
        expiration: "This Saturday"
      },
      {
        store: "The Coffee Bean & Tea Leaf",
        offer: "Get a free pastry with the purchase of any large specialty beverage",
        link: "https://www.coffeebean.com",
        code: "SWEETCAFE",
        expiration: "Today Only"
      },
      {
        store: "Keurig Deals",
        offer: "Save 15% on all coffee makers and beverage pods",
        link: "https://www.keurig.com",
        code: "KEURIG15",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Coffee",
        offer: "25% Off our Organic 'Explorer Blend' Whole Bean Roast",
        link: "https://nationaldayquest.com",
        code: "COFFEEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 3. Sweet Treats & Bakery (Desserts, Cake, Cookies, Donuts, Soufflé)
  if (
    nameLower.includes('cookie') ||
    nameLower.includes('donut') ||
    nameLower.includes('cake') ||
    nameLower.includes('chocolate') ||
    nameLower.includes('cupcake') ||
    nameLower.includes('soufflé') ||
    nameLower.includes('bakery') ||
    nameLower.includes('dessert') ||
    nameLower.includes('ice cream') ||
    nameLower.includes('yogurt') ||
    nameLower.includes('candy') ||
    nameLower.includes('sugar') ||
    nameLower.includes('sweet') ||
    nameLower.includes('pie') ||
    nameLower.includes('fudge') ||
    nameLower.includes('french')
  ) {
    return [
      {
        store: "Crumbl Cookies",
        offer: "Buy 3 Cookies, Get 1 Free on the Crumbl app",
        link: "https://crumblcookies.com",
        code: "Claim in App",
        expiration: "This Saturday"
      },
      {
        store: "Nothing Bundt Cakes",
        offer: "Free Bundtlet on your celebratory day when you join the eClub",
        link: "https://www.nothingbundtcakes.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Magnolia Bakery",
        offer: "15% Off world-famous banana pudding and gourmet cakes",
        link: "https://www.magnoliabakery.com",
        code: "SWEETTREAT",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Krispy Kreme",
        offer: "Buy any dozen donuts, get a dozen original glazed for $1",
        link: "https://www.krispykreme.com",
        code: "BOGODOZEN",
        expiration: "Today Only"
      },
      {
        store: "Dairy Queen",
        offer: "Buy one Blizzard Treat, get one free via DQ Rewards app",
        link: "https://www.dairyqueen.com",
        code: "BOGOBLIZZ",
        expiration: "Today Only"
      },
      {
        store: "Cinnabon",
        offer: "10% Off online orders of delicious fresh Minibons",
        link: "https://www.cinnabon.com",
        code: "BON10",
        expiration: "Ongoing"
      },
      {
        store: "Whole Foods Bakery",
        offer: "Save 15% on selected artisanal pastries, tarts, and cakes",
        link: "https://www.wholefoodsmarket.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Bakery",
        offer: "25% Off Premium Baking Kits (includes soufflé and tart dishes)",
        link: "https://nationaldayquest.com",
        code: "BAKEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 4. Burgers, Wings & Savory Grill (Fast Food, Grilling)
  if (
    nameLower.includes('burger') ||
    nameLower.includes('fries') ||
    nameLower.includes('grill') ||
    nameLower.includes('barbecue') ||
    nameLower.includes('bbq') ||
    nameLower.includes('steak') ||
    nameLower.includes('hot dog') ||
    nameLower.includes('sausage') ||
    nameLower.includes('chicken') ||
    nameLower.includes('wing') ||
    nameLower.includes('fast food')
  ) {
    return [
      {
        store: "Burger King",
        offer: "Free order of large French Fries with any online purchase of $1+",
        link: "https://www.bk.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "Wendy's",
        offer: "Free Dave's Single burger with any purchase in the Wendy's app",
        link: "https://www.wendys.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Buffalo Wild Wings",
        offer: "Buy one order of traditional wings, get one free (Tues/Thurs)",
        link: "https://www.buffalowildwings.com",
        code: "BOGOWINGS",
        expiration: "Limited time"
      },
      {
        store: "Sonic Drive-In",
        offer: "Half-price drinks and slushes all day when you order on the app",
        link: "https://www.sonicdrivein.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "McDonald's",
        offer: "Free 10-piece Chicken McNuggets with $5+ purchase in app",
        link: "https://www.mcdonalds.com",
        code: "Claim in App",
        expiration: "This Sunday"
      },
      {
        store: "Shake Shack",
        offer: "Buy one ShackBurger, get one free between 2 PM and 5 PM online",
        link: "https://shakeshack.com",
        code: "SHACKBOGO",
        expiration: "Tonight at 5:00 PM"
      },
      {
        store: "Omaha Steaks",
        offer: "$30 Off all premium steak and grilling bundle purchases of $159+",
        link: "https://www.omahasteaks.com",
        code: "GRILL30",
        expiration: "Limited time"
      },
      {
        store: "National Day Quest Grill",
        offer: "25% Off our Deluxe BBQ Grilling Sets & Engraved Tools",
        link: "https://nationaldayquest.com",
        code: "GRILLQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 5. Mexican, Tacos & Spicy Food
  if (
    nameLower.includes('taco') ||
    nameLower.includes('burrito') ||
    nameLower.includes('nachos') ||
    nameLower.includes('mexican') ||
    nameLower.includes('salsa') ||
    nameLower.includes('spicy') ||
    nameLower.includes('chili')
  ) {
    return [
      {
        store: "Taco Bell",
        offer: "Free Crunchy Taco with any order of $5+ via Taco Bell App",
        link: "https://www.tacobell.com",
        code: "Claim in App",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Chipotle Mexican Grill",
        offer: "Free chips & fresh guacamole with purchase of any entree",
        link: "https://www.chipotle.com",
        code: "CHIPLOVE",
        expiration: "Today Only"
      },
      {
        store: "Qdoba Mexican Eats",
        offer: "Double Rewards Points on all handcrafted burrito bowls",
        link: "https://www.qdoba.com",
        code: "QDOBAPOINTS",
        expiration: "This Sunday"
      },
      {
        store: "Del Taco",
        offer: "Buy one get one free Del Taco or Grilled Chicken Taco",
        link: "https://www.deltaco.com",
        code: "TACOBOGO",
        expiration: "Today Only"
      },
      {
        store: "Moe's Southwest Grill",
        offer: "$5 Off any celebratory meal purchase of $15+ online",
        link: "https://www.moes.com",
        code: "MOES5OFF",
        expiration: "This Saturday"
      },
      {
        store: "Margaritaville Restaurants",
        offer: "Free appetizer with the purchase of two signature entrees",
        link: "https://www.margaritaville.com",
        code: "CELEBRATE",
        expiration: "Limited time"
      },
      {
        store: "Whole Foods",
        offer: "Save 15% on selected fresh organic salsas, chips, and tortillas",
        link: "https://www.wholefoodsmarket.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Tacos",
        offer: "25% Off our Ceramic Taco Stand Holders & Salsa bowls",
        link: "https://nationaldayquest.com",
        code: "TACOQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 6. Drinks, Beverages & Spirits
  if (
    nameLower.includes('beer') ||
    nameLower.includes('wine') ||
    nameLower.includes('whiskey') ||
    nameLower.includes('cocktail') ||
    nameLower.includes('tequila') ||
    nameLower.includes('drink') ||
    nameLower.includes('juice') ||
    nameLower.includes('soda') ||
    nameLower.includes('beverage') ||
    nameLower.includes('bar')
  ) {
    return [
      {
        store: "Total Wine & More",
        offer: "$10 Off any mix-and-match purchase of 12 or more wines",
        link: "https://www.totalwine.com",
        code: "WINE10",
        expiration: "This Saturday"
      },
      {
        store: "Wine.com",
        offer: "$20 Off your first celebratory order of $100+",
        link: "https://www.wine.com",
        code: "NEW20",
        expiration: "Ongoing"
      },
      {
        store: "Drizly / Uber Eats Alcohol",
        offer: "Free Delivery on your first local beverage delivery of $15+",
        link: "https://www.ubereats.com",
        code: "DELIVFREE",
        expiration: "Limited time"
      },
      {
        store: "Saucey",
        offer: "$10 Off your first express delivery order on the app",
        link: "https://www.saucey.com",
        code: "SAUCEY10",
        expiration: "Limited time"
      },
      {
        store: "Starbucks Refreshers",
        offer: "Buy 1 iced refresher or tea, get 1 free after 2 PM",
        link: "https://www.starbucks.com",
        code: "Claim in App",
        expiration: "Today Only"
      },
      {
        store: "Liquid Death",
        offer: "10% Off all mountain waters and celebratory beverage cases",
        link: "https://liquiddeath.com",
        code: "DEATH10",
        expiration: "Ongoing"
      },
      {
        store: "Keurig Drinks",
        offer: "15% Off all specialty iced tea and lemonade drink pods",
        link: "https://www.keurig.com",
        code: "ICED15",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Drinks",
        offer: "25% Off our Deluxe Insulated Tumbler & Celebration Drinkware",
        link: "https://nationaldayquest.com",
        code: "DRINKQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 7. Art, Crafts, Creativity & Design
  if (
    nameLower.includes('creativity') ||
    nameLower.includes('art') ||
    nameLower.includes('paint') ||
    nameLower.includes('drawing') ||
    nameLower.includes('craft') ||
    nameLower.includes('sew') ||
    nameLower.includes('knit') ||
    nameLower.includes('photo') ||
    nameLower.includes('photography') ||
    nameLower.includes('gallery') ||
    nameLower.includes('design')
  ) {
    return [
      {
        store: "Michaels",
        offer: "30% Off all regular priced craft & art supplies online",
        link: "https://www.michaels.com",
        code: "30CREATE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "JOANN Fabrics",
        offer: "25% Off your entire purchase online or in-store",
        link: "https://www.joann.com",
        code: "CREATE25",
        expiration: "Today Only"
      },
      {
        store: "Hobby Lobby",
        offer: "40% Off any single regular priced item in-store",
        link: "https://www.hobbylobby.com",
        code: "No code needed",
        expiration: "Saturday Night"
      },
      {
        store: "Adobe Creative Cloud",
        offer: "Save over 60% on the Creative Cloud All Apps plan",
        link: "https://www.adobe.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Skillshare",
        offer: "Get 1 Month Free of unlimited creative and art class access",
        link: "https://www.skillshare.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Canva Pro",
        offer: "Free 30-day trial of Canva Pro design suite and templates",
        link: "https://www.canva.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Blick Art Materials",
        offer: "20% Off orders of $99+ with free shipping on art supplies",
        link: "https://www.dickblick.com",
        code: "BLICK20",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Crafts",
        offer: "25% Off Premium Canvas Paint & Craft Quest Celebration Kits",
        link: "https://nationaldayquest.com",
        code: "CRAFTQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 8. Tech, Science, Software, Gaming & Education
  if (
    nameLower.includes('tech') ||
    nameLower.includes('technology') ||
    nameLower.includes('computer') ||
    nameLower.includes('software') ||
    nameLower.includes('phone') ||
    nameLower.includes('electronic') ||
    nameLower.includes('game') ||
    nameLower.includes('gaming') ||
    nameLower.includes('xbox') ||
    nameLower.includes('playstation') ||
    nameLower.includes('nintendo') ||
    nameLower.includes('cyber') ||
    nameLower.includes('code') ||
    nameLower.includes('coding') ||
    nameLower.includes('science') ||
    nameLower.includes('space') ||
    nameLower.includes('robot') ||
    nameLower.includes('academy') ||
    nameLower.includes('learn') ||
    nameLower.includes('book') ||
    nameLower.includes('read') ||
    nameLower.includes('library') ||
    nameLower.includes('education')
  ) {
    return [
      {
        store: "Best Buy",
        offer: "Save up to $150 on selected tech items, hardware, and electronics",
        link: "https://www.bestbuy.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "Apple Store",
        offer: "Special student & creator pricing on selected iPad and Mac models",
        link: "https://www.apple.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Newegg",
        offer: "10% Off PC hardware and electronics accessories",
        link: "https://www.newegg.com",
        code: "TECH10",
        expiration: "Today Only"
      },
      {
        store: "Udemy",
        offer: "Get up to 85% Off popular science, tech, and coding courses",
        link: "https://www.udemy.com",
        code: "LEARNTECH",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Microsoft Store",
        offer: "Save 10% on selected Xbox controllers and gaming gear",
        link: "https://www.microsoft.com",
        code: "GAME10",
        expiration: "Limited time"
      },
      {
        store: "Coursera",
        offer: "Get a free 7-day trial of professional tech & science certificate courses",
        link: "https://www.coursera.org",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "HP Store",
        offer: "Extra 5% Off selected home office printers and tech accessories",
        link: "https://www.hp.com",
        code: "HPTECH5",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Academy",
        offer: "3 Months Free Premium access to coding & interactive science quests",
        link: "https://nationaldayquest.com",
        code: "CODEQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 9. Outdoors, Nature, Pets & Environment (Endangered Species, Gardening)
  if (
    nameLower.includes('gardening') ||
    nameLower.includes('garden') ||
    nameLower.includes('plant') ||
    nameLower.includes('flower') ||
    nameLower.includes('endangered') ||
    nameLower.includes('animal') ||
    nameLower.includes('dog') ||
    nameLower.includes('cat') ||
    nameLower.includes('pet') ||
    nameLower.includes('wildlife') ||
    nameLower.includes('park') ||
    nameLower.includes('hiking') ||
    nameLower.includes('camping') ||
    nameLower.includes('fish') ||
    nameLower.includes('hunt') ||
    nameLower.includes('nature') ||
    nameLower.includes('forest') ||
    nameLower.includes('eco') ||
    nameLower.includes('species') ||
    nameLower.includes('earth')
  ) {
    return [
      {
        store: "REI Co-op",
        offer: "20% Off one full-price outdoor or hiking gear item",
        link: "https://www.rei.com",
        code: "OUTDOOR20",
        expiration: "This Saturday"
      },
      {
        store: "Patagonia",
        offer: "Free Shipping on eco-friendly adventure wear and outdoor gear",
        link: "https://www.patagonia.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Dick's Sporting Goods",
        offer: "$10 Off outdoor recreation and camping equipment of $50+",
        link: "https://www.dickssportinggoods.com",
        code: "SPORTS10",
        expiration: "This Sunday"
      },
      {
        store: "WWF Gift Shop",
        offer: "Free shipping on eco-friendly gifts and species adoptions",
        link: "https://worldwildlife.org",
        code: "WWFSAVE",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "The Home Depot",
        offer: "10% Off all plants, seeds, fertilizers, and garden supplies",
        link: "https://www.homedepot.com",
        code: "GARDEN10",
        expiration: "This Sunday"
      },
      {
        store: "Petco",
        offer: "15% Off your first online order of pet food, treats, and supplies",
        link: "https://www.petco.com",
        code: "PETLOVE",
        expiration: "Limited time"
      },
      {
        store: "National Parks Conservation Shop",
        offer: "10% Off National Parks commemorative celebration items",
        link: "https://www.npca.org",
        code: "PARKLOVE",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest Adventures",
        offer: "25% Off Premium Outdoor Explorer & Garden Planting sets",
        link: "https://nationaldayquest.com",
        code: "ECOQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 10. Sports, Fitness, Gym & Wellness
  if (
    nameLower.includes('sport') ||
    nameLower.includes('fitness') ||
    nameLower.includes('gym') ||
    nameLower.includes('run') ||
    nameLower.includes('golf') ||
    nameLower.includes('soccer') ||
    nameLower.includes('football') ||
    nameLower.includes('basketball') ||
    nameLower.includes('baseball') ||
    nameLower.includes('athletic') ||
    nameLower.includes('wellness') ||
    nameLower.includes('yoga')
  ) {
    return [
      {
        store: "Nike Store",
        offer: "Extra 20% Off selected celebratory athletic apparel and shoes",
        link: "https://www.nike.com",
        code: "NIKE20",
        expiration: "This Sunday"
      },
      {
        store: "Under Armour",
        offer: "Free Shipping on activewear and fitness gear orders of $60+",
        link: "https://www.underarmour.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Dick's Sporting Goods",
        offer: "Save up to 40% on sports balls, tennis rackets, and training gear",
        link: "https://www.dickssportinggoods.com",
        code: "No code needed",
        expiration: "This Saturday"
      },
      {
        store: "Planet Fitness",
        offer: "Join for just $1 startup fee and get access to modern fitness tools",
        link: "https://www.planetfitness.com",
        code: "No code needed",
        expiration: "Limited time"
      },
      {
        store: "Fitbit Deals",
        offer: "$30 Off selected fitness trackers and celebratory watches",
        link: "https://www.fitbit.com",
        code: "FITBIT30",
        expiration: "This Saturday"
      },
      {
        store: "Adidas Store",
        offer: "15% Off all fitness sneakers and training wear",
        link: "https://www.adidas.com",
        code: "ACTIVE15",
        expiration: "Today Only"
      },
      {
        store: "Gatorade Store",
        offer: "10% Off all electrolyte sports drinks, powders, and squeeze bottles",
        link: "https://www.gatorade.com",
        code: "ENERGY10",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest active",
        offer: "25% Off our High-Performance Quest Water Bottles & Active packs",
        link: "https://nationaldayquest.com",
        code: "QUESTACTIVE",
        expiration: "Today Only"
      }
    ];
  }

  // 11. Family, Social, Friends & Love (Mother's Day, Relative, Community)
  if (
    nameLower.includes('mother') ||
    nameLower.includes('father') ||
    nameLower.includes('parent') ||
    nameLower.includes('relative') ||
    nameLower.includes('sibling') ||
    nameLower.includes('friend') ||
    nameLower.includes('relationship') ||
    nameLower.includes('party') ||
    nameLower.includes('family') ||
    nameLower.includes('reunion') ||
    nameLower.includes('community') ||
    nameLower.includes('social') ||
    nameLower.includes('love')
  ) {
    return [
      {
        store: "Etsy",
        offer: "15% Off selected unique, custom handcrafted gifts for relatives & family",
        link: "https://www.etsy.com",
        code: "FAMILY15",
        expiration: "This Sunday"
      },
      {
        store: "1-800-Flowers",
        offer: "20% Off celebratory floral arrangements and beautiful bouquets",
        link: "https://www.1800flowers.com",
        code: "LOVEFLOWERS",
        expiration: "Today Only"
      },
      {
        store: "Shutterfly",
        offer: "Free Custom Photo Book or 40% off custom family gifts",
        link: "https://www.shutterfly.com",
        code: "MEMORIES",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "GiftTree",
        offer: "15% Off gourmet gift baskets, chocolates, and celebration crates",
        link: "https://www.gifttree.com",
        code: "CELEBRATE15",
        expiration: "This Saturday"
      },
      {
        store: "Harry & David",
        offer: "15% Off all premium fresh fruit baskets and celebration assortments",
        link: "https://www.harryanddavid.com",
        code: "GIFT15",
        expiration: "Limited time"
      },
      {
        store: "Hallmark Gold Crown",
        offer: "$5 Off any greeting card and celebration gift purchase of $10+",
        link: "https://www.hallmark.com",
        code: "HALLMARK5",
        expiration: "Ongoing"
      },
      {
        store: "Minted",
        offer: "15% Off custom celebratory greeting cards, announcements, and gifts",
        link: "https://www.minted.com",
        code: "FAMILY15",
        expiration: "This Sunday"
      },
      {
        store: "National Day Quest Social",
        offer: "25% Off custom engraved celebration photo frames & Quest albums",
        link: "https://nationaldayquest.com",
        code: "SOCIALQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 12. Fashion, Beauty & Retail Shopping
  if (
    nameLower.includes('shopping') ||
    nameLower.includes('deal') ||
    nameLower.includes('fashion') ||
    nameLower.includes('clothing') ||
    nameLower.includes('shoe') ||
    nameLower.includes('apparel') ||
    nameLower.includes('beauty') ||
    nameLower.includes('makeup') ||
    nameLower.includes('cosmetics') ||
    nameLower.includes('jewelry') ||
    nameLower.includes('retail') ||
    nameLower.includes('store')
  ) {
    return [
      {
        store: "Sephora",
        offer: "Free beauty sample bag with any online purchase of $25+ for members",
        link: "https://www.sephora.com",
        code: "BEAUTYBAG",
        expiration: "Today Only"
      },
      {
        store: "Nordstrom",
        offer: "Save up to 40% in the Nordstrom Anniversary/Seasonal Sale",
        link: "https://www.nordstrom.com",
        code: "No code needed",
        expiration: "This Sunday"
      },
      {
        store: "Ulta Beauty",
        offer: "20% Off any single qualifying item online or in-store",
        link: "https://www.ulta.com",
        code: "ULTABEAUTY20",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Target Circle",
        offer: "15% Off selected clothing and activewear in the Target app",
        link: "https://www.target.com",
        code: "Claim in App",
        expiration: "This Saturday"
      },
      {
        store: "ASOS",
        offer: "Extra 15% Off fashion apparel and accessories for new customers",
        link: "https://www.asos.com",
        code: "NEWASOS",
        expiration: "Ongoing"
      },
      {
        store: "Macy's",
        offer: "Extra 20% Off designer brand clothes, accessories, and shoes",
        link: "https://www.macys.com",
        code: "MACYS20",
        expiration: "Limited time"
      },
      {
        store: "Zappos",
        offer: "10% Off top brand athletic shoes and active boots online",
        link: "https://www.zappos.com",
        code: "ZAPPOS10",
        expiration: "This Saturday"
      },
      {
        store: "National Day Quest Gear",
        offer: "25% Off all official National Day Quest premium hoodies & t-shirts",
        link: "https://nationaldayquest.com",
        code: "QUESTGEAR",
        expiration: "Today Only"
      }
    ];
  }

  // 13. Travel, Vacation & Adventure
  if (
    nameLower.includes('travel') ||
    nameLower.includes('flight') ||
    nameLower.includes('airline') ||
    nameLower.includes('hotel') ||
    nameLower.includes('cruise') ||
    nameLower.includes('trip') ||
    nameLower.includes('vacation') ||
    nameLower.includes('map') ||
    nameLower.includes('adventure')
  ) {
    return [
      {
        store: "Expedia",
        offer: "Save 10% or more on selected celebratory hotel stays for members",
        link: "https://www.expedia.com",
        code: "Claim in App",
        expiration: "Ongoing"
      },
      {
        store: "Booking.com",
        offer: "Up to 15% Off local getaway deals and resort celebrations",
        link: "https://www.booking.com",
        code: "No code needed",
        expiration: "This Sunday"
      },
      {
        store: "Airbnb",
        offer: "Explore unique local guest cabins and adventure retreats",
        link: "https://www.airbnb.com",
        code: "No code needed",
        expiration: "Ongoing"
      },
      {
        store: "Southwest Airlines",
        offer: "Save up to $100 on mix-and-match flight & hotel travel packages",
        link: "https://www.southwest.com",
        code: "TRAVEL100",
        expiration: "Tonight at 11:59 PM"
      },
      {
        store: "Uber",
        offer: "$10 Off your next reservation ride to a celebration",
        link: "https://www.uber.com",
        code: "RIDEQUEST",
        expiration: "Limited time"
      },
      {
        store: "Hertz Rent-A-Car",
        offer: "Save 15% on weekend luxury car rentals online",
        link: "https://www.hertz.com",
        code: "HERTZ15",
        expiration: "This Sunday"
      },
      {
        store: "TripAdvisor",
        offer: "10% Off tickets and passes to top outdoor local activities",
        link: "https://www.tripadvisor.com",
        code: "ADVENTURE10",
        expiration: "Ongoing"
      },
      {
        store: "National Day Quest Travel",
        offer: "25% Off our Eco-Leather Quest Passport & Luggage Tag sets",
        link: "https://nationaldayquest.com",
        code: "TRAVELQUEST",
        expiration: "Today Only"
      }
    ];
  }

  // 14. DEFAULT / General Celebration (Rich fallback)
  return [
    {
      store: "Uber Eats",
      offer: "$15 Off your first local gourmet dinner order of $20+",
      link: "https://www.ubereats.com",
      code: "US15EATS",
      expiration: "End of year"
    },
    {
      store: "DoorDash",
      offer: "$10 Off your celebratory food or snack delivery order of $15+",
      link: "https://www.doordash.com",
      code: "FESTIVAL10",
      expiration: "Tonight at 11:59 PM"
    },
    {
      store: "Grubhub",
      offer: "Free food delivery on orders over $15 for Grubhub+ members",
      link: "https://www.grubhub.com",
      code: "DELISHFREE",
      expiration: "Today Only"
    },
    {
      store: "Target",
      offer: "Save 10% on celebration supplies, snacks, and decorations",
      link: "https://www.target.com",
      code: "Claim in App",
      expiration: "This Saturday"
    },
    {
      store: "Amazon Deals",
      offer: "Save up to 40% on daily celebration gifts and quest supplies",
      link: "https://www.amazon.com",
      code: "No code needed",
      expiration: "Ongoing"
    },
    {
      store: "Etsy",
      offer: "10% Off selected handcrafted decorations and celebration sets",
      link: "https://www.etsy.com",
      code: "QUEST10",
      expiration: "Limited time"
    },
    {
      store: "Gourmet Gift Baskets",
      offer: "15% Off all premium holiday and celebration gift baskets",
      link: "https://www.gourmetgiftbaskets.com",
      code: "CELEBRATE15",
      expiration: "48 Hours"
    },
    {
      store: "National Day Quest",
      offer: "25% Off Deluxe Quest Kits (includes badges, stickers, and maps)",
      link: "https://nationaldayquest.com",
      code: "QUEST25",
      expiration: "Today Only"
    }
  ];
}

export async function fetchRealTimeDeals(holidayName: string, date: string) {
  // Get today's date in Eastern Time (America/New_York) to ensure consistent 12:00 AM start
  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });

  const fallbackDeals = getCategoryDeals(holidayName).map(deal => ({
    ...deal,
    link: normalizeUrl(deal.link)
  }));

  // Simulation Mode: If holiday name has "test" or "promo", always return fallbacks instantly
  if (holidayName.toLowerCase().includes('test') || holidayName.toLowerCase().includes('promo')) {
    return fallbackDeals;
  }

  // Scenario B: Future Date
  if (date > todayEST) {
    return [{
      store: "🕵️‍♂️ Deal Hunters",
      offer: `The deal hunters are still scouting! Real-time discounts for ${holidayName} are released exactly on ${date}. Save this date and check back to grab your exclusive offers!`,
      isPlaceholder: true,
      expiration: "Releases on day-of"
    }];
  }

  // Scenario C: Past Date
  if (date < todayEST) {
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

