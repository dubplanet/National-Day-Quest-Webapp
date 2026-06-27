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
// Reads from Firestore cache (populated by midnight cloud function via Kimi).
// Static fallback if cache is empty — NO live AI call needed on client.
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
// Reads from Firestore cache (populated by midnight cloud function via Kimi).
// Static fallback if cache is empty — NO live AI call needed on client.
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
  const isDealsIntent = lowerQuery.includes('deal') || lowerQuery.includes('discount') || lowerQuery.includes('coupon') || lowerQuery.includes('promo') || lowerQuery.includes('offer') || lowerQuery.includes('sale') || lowerQuery.includes('scan') || lowerQuery.includes('loot');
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

  if (isDealsIntent) {
    let response = `Ah, seeking loot! The Archive contains active deals for today's celebrations.\n\n`;
    if (holidayNames.length > 0) {
      response += `You can scan for all active discounts directly in the Archive:\n`;
      holidayNames.forEach(name => {
        response += `- Click **[Detail](/${todayEST}/${getSlug(name)})** for **${name}** and go to the **Active Loot & Deals** section.\n`;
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

  return [
    { time: "09:00 AM", activity: "Kick-off Celebration", details: "Start your day with a festive breakfast themed after the event.", mood: "Excited" },
    { time: "01:00 PM", activity: "Commemorative Walk", details: "Visit a local park or favorite spot to honor the day.", mood: "Peaceful" },
    { time: "07:00 PM", activity: "Celebratory Dinner", details: "Gather friends or family for a meal dedicated to the occasion.", mood: "Festive" }
  ];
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
  const lowerName = holidayName.toLowerCase();
  if (lowerName.includes("hamburger") && date === "2026-05-28") {
    return [
      { store: "Burger King", offer: "Royal Perks members get a free hamburger with any $3+ purchase via the app or website at participating locations.", code: "Claim in App", expiration: "May 28, 2026", type: "app-only", link: "https://www.bk.com" },
      { store: "Shake Shack", offer: "Free ShackBurger with $10+ purchase.", code: "FREEBURGER", expiration: "Through May 31", type: "online", link: "https://www.shakeshack.com" },
      { store: "Dairy Queen", offer: "Rewards members get $1 off any Signature Stackburger (e.g., FlameThrower, Bacon Cheese Deluxe, Original Cheeseburger).", code: "Claim in App", expiration: "Through May 31", type: "app-only", link: "https://www.dairyqueen.com" },
      { store: "Checkers & Rally’s", offer: "Buy One, Get One Free Classic Burgers.", code: "No code needed", expiration: "May 27–28", type: "in-store", link: "https://www.checkers.com" },
      { store: "Del Taco", offer: "Rewards members get BOGO Double Del Cheeseburgers.", code: "Claim in App", expiration: "Through May 30", type: "app-only", link: "https://www.deltaco.com" },
      { store: "Carl’s Jr.", offer: "Rewards members get a Famous Star burger for $1 with $15+ purchase.", code: "Claim in App", expiration: "May 28, 2026", type: "app-only", link: "https://www.carlsjr.com" },
      { store: "Whataburger", offer: "Rewards members get a free Whataburger when ordering medium fries + medium drink online or in-app.", code: "Claim in App", expiration: "May 28, 2026", type: "app-only", link: "https://www.whataburger.com" },
      { store: "Jack in the Box", offer: "Rewards members get a free Jr. Jumbo Jack with $1+ order.", code: "Claim in App", expiration: "May 28, 2026", type: "app-only", link: "https://www.jackinthebox.com" },
      { store: "Sonic", offer: "Free Sonic Smasher or All-American Smasher with $5 purchase.", code: "Claim in App", expiration: "All month", type: "app-only", link: "https://www.sonicdrivein.com" },
      { store: "Smashburger", offer: "Single-patty Smash Burger for $5.28 all day.", code: "No code needed", expiration: "May 28, 2026", type: "in-store", link: "https://www.smashburger.com" },
      { store: "Buffalo Wild Wings", offer: "50% off any burger.", code: "GOBURGER", expiration: "May 28 only", type: "online", link: "https://www.buffalowildwings.com" },
      { store: "Steak ‘n Shake", offer: "Wear/show an American flag item for a free Double Steakburger.", code: "Show Flag", expiration: "May 28, 2026", type: "in-store", link: "https://www.steaknshake.com" },
      { store: "White Castle", offer: "10-Sack of Original Sliders for $8.99 on May 28.", code: "No code needed", expiration: "May 28, 2026", type: "in-store", link: "https://www.whitecastle.com" }
    ];
  }

  if (lowerName.includes("macaroon") && date === "2026-05-31") {
    return [
      { store: "Mrs. Fields", offer: "Get 15% off all cookies and coconut macaroons with promo code SWEET15.", code: "SWEET15", expiration: "May 31, 2026", type: "online", link: "https://www.mrsfields.com" },
      { store: "Crumbl Cookies", offer: "Loyalty members get a free macaroon-inspired cookie with any 4-pack purchase via the Crumbl App.", code: "Claim in App", expiration: "Through June 2", type: "app-only", link: "https://www.crumblcookies.com" },
      { store: "Le Macaron", offer: "Buy 5 signature pastries, get 1 free at all participating locations.", code: "No code needed", expiration: "May 31, 2026", type: "in-store", link: "https://lemacaron-us.com" },
      { store: "Great American Cookies", offer: "Buy One, Get One Free Classic Coconut Macaroons.", code: "No code needed", expiration: "May 31 only", type: "in-store", link: "https://www.greatamericancookies.com" },
      { store: "Starbucks", offer: "Rewards members get 50 bonus Stars with the purchase of any bakery item, including coconut macaroons.", code: "Claim in App", expiration: "May 31, 2026", type: "app-only", link: "https://www.starbucks.com" },
      { store: "Panera Bread", offer: "$2 off any bakery treat, including coconut macaroons, with minimum purchase of $7.", code: "PANERATREAT", expiration: "Through June 1", type: "online", link: "https://www.panerabread.com" },
      { store: "Dunkin'", offer: "Boost members get a free medium hot or iced coffee with any macaroon or bakery purchase.", code: "Claim in App", expiration: "May 31, 2026", type: "app-only", link: "https://www.dunkindonuts.com" },
      { store: "Insomnia Cookies", offer: "Get a free chocolate-drizzled coconut macaroon with any cookie box order.", code: "MACAROONFREE", expiration: "May 31, 2026", type: "online", link: "https://www.insomniacookies.com" },
      { store: "Whole Foods Market", offer: "Prime members get 20% off all pre-packaged and fresh bakery coconut macaroons.", code: "Prime Savings", expiration: "Through June 3", type: "in-store", link: "https://www.wholefoodsmarket.com" },
      { store: "Trader Joe's", offer: "Special National Macaroon Day pricing on gluten-free Coconut Macaroons starting at $3.49.", code: "No code needed", expiration: "While supplies last", type: "in-store", link: "https://www.traderjoes.com" },
      { store: "Cheryl's Cookies", offer: "$10 off any macaroon or cookie gift platter of $40 or more.", code: "BAKE10", expiration: "Through June 2", type: "online", link: "https://www.cheryls.com" },
      { store: "Magnolia Bakery", offer: "Receive a free mini coconut macaroon with any cupcake purchase online or in-app.", code: "MAGNOLIA", expiration: "May 31, 2026", type: "online", link: "https://www.magnoliabakery.com" }
    ];
  }

  if ((lowerName.includes("donut") || lowerName.includes("doughnut")) && date === "2026-06-05") {
    return [
      {
        store: "Krispy Kreme",
        offer: "Free Dozen Donuts on National Donut Day",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "in-store",
        link: "https://www.krispykreme.com"
      },
      {
        store: "Dunkin'",
        offer: "Free Donut with any purchase",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "online",
        link: "https://www.dunkindonuts.com"
      },
      {
        store: "7-Eleven and Speedway",
        offer: "Rewards members can purchase classic glazed donuts for 50 cents each",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "in-store",
        link: "https://www.7-eleven.com"
      },
      {
        store: "Duck Donuts",
        offer: "Visit any participating location to receive one free classic donut",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "online",
        link: "https://www.duckdonuts.com"
      },
      {
        store: "Paris Baguette",
        offer: "Rewards members receive a free sugar mochi or small twisted donut with any purchase.",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "online",
        link: "https://parisbaguette.com/"
      },
      {
        store: "Shipley Do-Nuts",
        offer: "Rewards members can get a free signature glazed donut with any purchase",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "app-only",
        link: "https://shipleydonuts.com/"
      },
      {
        store: "Tim Hortons",
        offer: "Rewards members can get a free classic or specialty donut with any beverage purchase",
        code: "No code needed",
        expiration: "June 5, 2026",
        type: "app-only",
        link: "https://www.timhortons.com/"
      }
    ];
  }

  if (lowerName.includes("father") && date === "2026-06-21") {
    return [
      {
        store: "Applebee’s",
        offer: "Get a $10 bonus card with the purchase of a $50 gift card in restaurants and online.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.applebees.com"
      },
      {
        store: "Black Rock Coffee Bar",
        offer: "Get a free 16-ounce drink with a $5 purchase on June 21.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://brcoffeebar.com"
      },
      {
        store: "Buffalo’s Cafe",
        offer: "Dads can order a $10 Canyon Burger with fries or tumbleweed chips. Valid for dine-in or online orders at participating locations. Not valid with other deals.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://buffalos.com"
      },
      {
        store: "Buffalo Wild Wings",
        offer: "Buy a $50 gift card and get a $10 bonus card that can be redeemed between June 22 — July 31.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.buffalowildwings.com"
      },
      {
        store: "ButcherBox",
        offer: "Save 20% off all ButcherBox gift boxes over $100 with the code TODAYDADS.",
        code: "TODAYDADS",
        expiration: "June 22, 2026",
        type: "online",
        link: "https://www.butcherbox.com"
      },
      {
        store: "California Tortilla",
        offer: "Score a $10 coupon with every $25 gift card purchase.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://californiatortilla.com"
      },
      {
        store: "Capriotti’s Sandwich Shop",
        offer: "Rewards members who buy an American Wagyu sub at participating locations nationwide score a free combo upgrade with chips and a drink.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://capriottis.com"
      },
      {
        store: "Carvel",
        offer: "Purchase a 48-ounce cake in-store and add a four-pack of Fudgie Pops for $9.99 at participating shops while supplies last. Cannot be combined with other deals.",
        code: "No code needed",
        expiration: "While supplies last",
        type: "in-store",
        link: "https://www.carvel.com"
      },
      {
        store: "Checkers & Rally’s",
        offer: "Get a $3 deal on Double Sandwiches: Sourdough Double Melt, Cheese Double, and Double Spicy Chicken.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.checkers.com"
      },
      {
        store: "Chef Merito",
        offer: "Save 25% off three 25-ounce marinades and two 14-ounce seasonings with the code TODAYCHEF.",
        code: "TODAYCHEF",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.chefmerito.com"
      },
      {
        store: "Chipotle",
        offer: "Rewards members score a free side or topping of Cilantro Lime Sauce when they buy an entrée in restaurants or via the app/website.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.chipotle.com"
      },
      {
        store: "Dairy Queen",
        offer: "Rewards members can take home a medium Cooler or Sparkler for 50 cents in the app.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.dairyqueen.com"
      },
      {
        store: "Del Taco",
        offer: "Rewards members save 20% off orders of $10 or more (up to $10 off) at participating locations when ordering in the app or website.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.deltaco.com"
      },
      {
        store: "Dickey’s Barbecue Pit",
        offer: "Save 15% off online/app orders of $75+ with the code DAD85.",
        code: "DAD85",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.dickeys.com"
      },
      {
        store: "Dillas Primo Quesadillas",
        offer: "Diehard loyalty members can get free Gorilla Fries. No purchase necessary. Single-use, cannot be combined with other discounts.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://dillasquesadillas.com"
      },
      {
        store: "Dog Haus",
        offer: "Rewards members earn four times the points on all purchases made on Father’s Day in the app.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://doghaus.com"
      },
      {
        store: "Fazoli’s",
        offer: "Get a free regular fettuccine alfredo or spaghetti with meat sauce or marinara with an entrée purchase with code Father26.",
        code: "Father26",
        expiration: "June 23, 2026",
        type: "online",
        link: "https://fazolis.com"
      },
      {
        store: "Ford’s Garage",
        offer: "Order a 12-ounce New York Strip Steak for $27.99, and score a $10 bonus card with the purchase of a $50 gift card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.fordsgarageusa.com"
      },
      {
        store: "Freddy’s Frozen Custard & Steakburgers",
        offer: "Order a mini Cookie Dough Overload Concrete for $2.99 on June 21.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.freddysusa.com"
      },
      {
        store: "Friendly’s Restaurants",
        offer: "Rewards members get a free scoop, cone, or dish on Father's Day.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.friendlysrestaurants.com"
      },
      {
        store: "Golden Corral",
        offer: "Serving a Father’s Day buffet on June 21. Rewards members who dine in save $5 off their next purchase of $25+ (valid through July 3).",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.goldencorral.com"
      },
      {
        store: "Goode Company",
        offer: "Save 15% off select products, including pecan pies, gift boxes, pantry items, and more with code TODAY15 (min purchase $40, online, single use, can't combine).",
        code: "TODAY15",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://goodecompany.com"
      },
      {
        store: "GourmetGiftBaskets.com",
        offer: "Save 20% off with the code TODAYDAD26.",
        code: "TODAYDAD26",
        expiration: "September 30, 2026",
        type: "online",
        link: "https://www.gourmetgiftbaskets.com"
      },
      {
        store: "Grimaldi’s Pizzeria",
        offer: "Father’s Day bundle: 18-inch traditional pizza, a large house Caesar salad, and a bottle of Tribute wine. Prices start at $56.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.grimaldispizzeria.com"
      },
      {
        store: "Happy Joe’s",
        offer: "Get a free adult buffet for dads with purchase of an adult buffet, or a free small dessert pizza with the purchase of any large pizza.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.happyjoes.com"
      },
      {
        store: "Hash Kitchen",
        offer: "The first 200 dads to visit Hash Kitchen get a free Happy Dad Peach Iced Tea in Texas, or a free root beer in Utah on June 21.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.hashkitchen.com"
      },
      {
        store: "Huddle House",
        offer: "Loyalty members can get a free slice of pie or a fried waffle basket.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.huddlehouse.com"
      },
      {
        store: "Hurricane Grill & Wings",
        offer: "Dads save $5 off a purchase of $35+ with code DAD2026. Valid for dine-in or takeout at participating locations, can't combine.",
        code: "DAD2026",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.hurricanewings.com"
      },
      {
        store: "Jamba",
        offer: "The first 100 customers on June 21 get a scratch-off ticket for a chance to win free smoothies for a year.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.jamba.com"
      },
      {
        store: "Jason’s Deli",
        offer: "Rewards members score a free dessert with purchase. Also, get a $5 bonus card when you buy a $50 gift card.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.jasonsdeli.com"
      },
      {
        store: "Jollibee",
        offer: "Rewards members in the U.S. save $10 off an order of $45+.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.jollibeefoods.com"
      },
      {
        store: "KFC",
        offer: "Rewards members save 25% off the 12-piece Chicken Meal in the app or website. Cannot be combined with other discounts.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.kfc.com"
      },
      {
        store: "Lime Fresh Mexican Grill",
        offer: "Dads who dine in get a free beer when they buy an entrée.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://limefreshmexicangrill.com"
      },
      {
        store: "Long John Silver’s",
        offer: "Buy one platter, get one free online with the code FATHERSDAY at participating locations. Cannot be combined with other discounts.",
        code: "FATHERSDAY",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.ljsilvers.com"
      },
      {
        store: "Main Event",
        offer: "Score a $15 bonus card (valid through August 30) with the purchase of a $50 gift card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.mainevent.com"
      },
      {
        store: "Mightylicious",
        offer: "Save 10% off with the code CELEBRATESUMMER10.",
        code: "CELEBRATESUMMER10",
        expiration: "June 30, 2026",
        type: "online",
        link: "https://mightylicious.com"
      },
      {
        store: "MOD Pizza",
        offer: "Buy a $30 gift card and score a reward for a free MOD-sized pizza or salad and a 16-ounce fountain beverage (redeemable starting June 22).",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://modpizza.com"
      },
      {
        store: "Monte’s Fine Foods",
        offer: "Save 20% off pasta and sauce through June 21. No code required.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://montesfinefoods.com"
      },
      {
        store: "Moxies",
        offer: "Buy a $100 gift card and get $20 in bonus cards through June 21.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://moxies.com"
      },
      {
        store: "Native Grill & Wings",
        offer: "Save $10 off a purchase of $60+ with code DAD2026 (dine-in, takeout, or online). Cannot be combined with other deals.",
        code: "DAD2026",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://nativegrillandwings.com"
      },
      {
        store: "Noodles & Company",
        offer: "Rewards members earn double points in honor of Father's Day.",
        code: "Claim in App",
        expiration: "June 21, 2026",
        type: "app-only",
        link: "https://www.noodles.com"
      },
      {
        store: "North Italia",
        offer: "Buy a $50 gift card and score a $10 bonus card redeemable June 22 — July 19.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.northitalia.com"
      },
      {
        store: "Outback Steakhouse",
        offer: "Earn two $10 bonus cards with the purchase of a $50 gift card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.outback.com"
      },
      {
        store: "Panda Express",
        offer: "Buy a $30 gift card online and get an $8 bonus card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.pandaexpress.com"
      },
      {
        store: "PJ’s Coffee",
        offer: "Buy one, get one free offer on cold brew until 2 p.m. while supplies last.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.pjscoffee.com"
      },
      {
        store: "Pure Leaf",
        offer: "Get free Pure Leaf iced tea online and free Pure Leaf Mental Focus sparkling/functional iced tea online.",
        code: "No code needed",
        expiration: "June 23, 2026",
        type: "online",
        link: "https://www.pureleaf.com"
      },
      {
        store: "Red Robin",
        offer: "Earn $10 in bonus bucks after purchasing a $50 gift card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "online",
        link: "https://www.redrobin.com"
      },
      {
        store: "Round Table Pizza",
        offer: "Order a $29.99 Bundle Deal that comes with Montague’s All Meat Marvel Pizza and two Shareables with the code RTP878.",
        code: "RTP878",
        expiration: "June 23, 2026",
        type: "online",
        link: "https://www.roundtablepizza.com"
      },
      {
        store: "Ruby Tuesday",
        offer: "Order a Woodford Reserve Old Fashioned for $6. Also, get a $10 bonus card (redeemable June 22 — August 23) when you buy a $50 gift card.",
        code: "No code needed",
        expiration: "June 21, 2026",
        type: "in-store",
        link: "https://www.rubytuesday.com"
      }
    ];
  }

  const todayEST = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const isToday = date === todayEST;

  const cacheId = `deal-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`;

  // 1. Attempt to fetch from Firestore first
  let cachedDeals: any[] = [];
  try {
    const cacheRef = doc(db, 'holiday_deals', cacheId);
    const cachedSnap = await getDoc(cacheRef);
    if (cachedSnap.exists()) {
      const data = cachedSnap.data();
      cachedDeals = (data.deals || []).map((deal: any) => ({
        ...deal,
        link: normalizeUrl(deal.link)
      }));
    }
  } catch (err) {
    console.warn(`Firestore deals fetch failed for ${cacheId}:`, err);
  }

  // Detect Amazon-only results — treat them as needing a re-sync just like placeholders
  const allAmazon = cachedDeals.length > 0 && cachedDeals.every((d: any) =>
    (d.store || "").toLowerCase().includes("amazon"));
  const hasRealDeals = cachedDeals.length > 0 && !cachedDeals[0].isPlaceholder && !allAmazon;

  // 2. Trigger real-time sync via Tavily & Kimi if no real deals are cached
  if (!hasRealDeals) {
    try {
      const isDev = process.env.NODE_ENV !== 'production' || (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'));
      const functionsUrl = isDev 
        ? `http://localhost:5001/my-project-1491456266657/us-central1/forceSyncDeals?date=${date}`
        : `https://us-central1-my-project-1491456266657.cloudfunctions.net/forceSyncDeals?date=${date}`;
      
      console.log(`Triggering live deals sync from Google Search / Tavily for ${holidayName} on ${date}...`);
      const response = await fetch(functionsUrl);
      if (response.ok) {
        const cacheRef = doc(db, 'holiday_deals', cacheId);
        const cachedSnap = await getDoc(cacheRef);
        if (cachedSnap.exists()) {
          const data = cachedSnap.data();
          const freshDeals = (data.deals || []).map((deal: any) => ({
            ...deal,
            link: normalizeUrl(deal.link)
          }));
          if (freshDeals.length > 0 && !freshDeals[0].isPlaceholder) {
            return freshDeals;
          }
        }
      }
    } catch (syncErr) {
      console.warn("Real-time Tavily search sync failed:", syncErr);
    }
  }

  if (cachedDeals.length > 0) {
    return cachedDeals;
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
