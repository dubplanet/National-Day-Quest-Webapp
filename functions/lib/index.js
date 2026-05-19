"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.midnightDealsSync = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const genai_1 = require("@google/genai");
const nationalRegistry_1 = require("./data/nationalRegistry");
const floatingHolidays_1 = require("./data/floatingHolidays");
// Initialize Firebase Admin SDK
(0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)();
// Define Gemini API Key Secret injection
const geminiApiKey = (0, params_1.defineSecret)("GEMINI_API_KEY");
/**
 * Returns today's active date components aligned exactly to America/New_York timezone
 */
function getNewYorkDateComponents() {
    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });
    const parts = formatter.formatToParts(new Date());
    const year = parts.find(p => p.type === "year")?.value || "";
    const monthStr = parts.find(p => p.type === "month")?.value || "";
    const dayStr = parts.find(p => p.type === "day")?.value || "";
    const monthZeroIndexed = parseInt(monthStr, 10) - 1;
    return {
        year: parseInt(year, 10),
        monthZeroIndexed,
        monthStr,
        dayStr,
        mmDd: `${monthStr}-${dayStr}`,
        yyyyMmDd: `${year}-${monthStr}-${dayStr}`
    };
}
// Trigger daily at 12:00 AM America/New_York (EST)
exports.midnightDealsSync = (0, scheduler_1.onSchedule)({
    schedule: "0 0 * * *",
    timeZone: "America/New_York",
    secrets: [geminiApiKey],
    memory: "256MiB",
    timeoutSeconds: 300
}, async (event) => {
    const apiKey = geminiApiKey.value();
    if (!apiKey) {
        console.error("GEMINI_API_KEY secret is not populated or defined!");
        return;
    }
    const ai = new genai_1.GoogleGenAI({ apiKey });
    const { year, monthZeroIndexed, mmDd, yyyyMmDd } = getNewYorkDateComponents();
    const activeHolidays = [];
    // 1. Identify Fixed Date Holidays
    if (nationalRegistry_1.nationalRegistry[mmDd]) {
        activeHolidays.push(...nationalRegistry_1.nationalRegistry[mmDd]);
    }
    // 2. Identify Floating Date Holidays
    const yearFloats = floatingHolidays_1.floatingHolidays[year] || [];
    yearFloats.forEach(h => {
        if (h.month === monthZeroIndexed && h.dayOfMonth === parseInt(yyyyMmDd.split("-")[2], 10)) {
            activeHolidays.push(h.name);
        }
    });
    if (activeHolidays.length === 0) {
        console.log(`No active holidays found in America/New_York timezone for ${yyyyMmDd}.`);
        return;
    }
    console.log(`Syncing deals for ${activeHolidays.length} active holidays: ${activeHolidays.join(", ")}`);
    for (const holidayName of activeHolidays) {
        const cacheId = `deal-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${yyyyMmDd}`;
        // Check if deals are already cached in Firestore
        const docRef = db.collection("holiday_deals").doc(cacheId);
        const snap = await docRef.get();
        if (snap.exists) {
            console.log(`Deals for "${holidayName}" already cached for ${yyyyMmDd}. Skipping.`);
            continue;
        }
        try {
            console.log(`Querying Gemini API for holiday: "${holidayName}"`);
            const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}).

REQUIRED OUTPUT SIZE:
- Generate exactly 10 high-quality specific deals.

THEMATIC RELEVANCE IS MANDATORY:
- Every single deal MUST be directly relevant to the theme of "${holidayName}".
- For example, if it is a food holiday, search for deals at relevant restaurants, diners, and specialty food merchants.
- If it is a nature, gardening, or outdoor holiday, search for deals at REI, Home Depot, nurseries, or eco-friendly brands.
- If it is a creative, craft, or learning holiday, search for deals at craft stores, online course platforms, software, or art supplies.
- NEVER return generic, unrelated ads.

DATA FORMAT REQUIREMENT:
- For each deal, you MUST provide:
  * store: The real brand or merchant name.
  * offer: A descriptive, exciting title of the deal/discount (e.g., "BOGO Pizza", "20% Off all activewear").
  * link: A direct HTTP/HTTPS URL to the merchant's promotion page or official site.
  * code: The active coupon/promo code (e.g. "FREESHIP", "BOGO") or "No code needed".
  * expiration: Specific expiration details (e.g., "Expires tonight at 11:59 PM").`;
            const response = await ai.models.generateContent({
                model: "gemini-3-flash-preview",
                contents: prompt,
                config: {
                    responseMimeType: "application/json",
                    responseSchema: {
                        type: genai_1.Type.ARRAY,
                        items: {
                            type: genai_1.Type.OBJECT,
                            properties: {
                                store: { type: genai_1.Type.STRING },
                                offer: { type: genai_1.Type.STRING },
                                link: { type: genai_1.Type.STRING },
                                code: { type: genai_1.Type.STRING },
                                expiration: { type: genai_1.Type.STRING }
                            },
                            required: ["store", "offer"]
                        }
                    }
                }
            });
            const textResult = response.text || "[]";
            let parsedDeals = JSON.parse(textResult);
            if (!Array.isArray(parsedDeals)) {
                parsedDeals = [];
            }
            // Enforce the 10 limit explicitly
            parsedDeals = parsedDeals.slice(0, 10);
            if (parsedDeals.length > 0) {
                await docRef.set({
                    deals: parsedDeals,
                    holidayName,
                    date: yyyyMmDd,
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
                console.log(`✓ Successfully synced ${parsedDeals.length} deals for "${holidayName}".`);
            }
            else {
                console.warn(`⚠ No deals generated for "${holidayName}".`);
            }
        }
        catch (err) {
            console.error(`❌ Failed to sync deals for "${holidayName}":`, err.message);
        }
    }
    console.log("Midnight sync task successfully completed.");
});
//# sourceMappingURL=index.js.map