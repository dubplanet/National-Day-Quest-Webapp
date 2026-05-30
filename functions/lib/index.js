"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.midnightDealsSync = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const nationalRegistry_1 = require("./data/nationalRegistry");
const floatingHolidays_1 = require("./data/floatingHolidays");
// Initialize Firebase Admin SDK
(0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)("ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a");
// Define Kimi API Key Secret injection
const kimiApiKey = (0, params_1.defineSecret)("KIMI_API_KEY");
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
/**
 * Verifies a URL by making a HEAD request. If it returns 404, falls back to the origin/domain.
 */
async function verifyAndResolveLink(url) {
    if (!url)
        return "https://nationaldayquest.com";
    let cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
        cleanUrl = `https://${cleanUrl}`;
    }
    let origin = "";
    try {
        const parsed = new URL(cleanUrl);
        origin = parsed.origin;
    }
    catch (e) {
        return "https://nationaldayquest.com";
    }
    try {
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), 4000); // 4 seconds timeout
        console.log(`Checking link availability: ${cleanUrl}`);
        const response = await fetch(cleanUrl, {
            method: "HEAD", // Use HEAD - no body download, much faster
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            },
            signal: controller.signal
        });
        clearTimeout(id);
        if (response.status === 404) {
            console.warn(`⚠️ URL returned 404: ${cleanUrl}. Falling back to domain origin: ${origin}`);
            return origin;
        }
        return cleanUrl;
    }
    catch (err) {
        console.warn(`⚠️ Network check failed for ${cleanUrl} (${err.message}). Keeping original.`);
        return cleanUrl;
    }
}
// Trigger daily at 12:00 AM America/New_York (EST)
exports.midnightDealsSync = (0, scheduler_1.onSchedule)({
    schedule: "0 0 * * *",
    timeZone: "America/New_York",
    secrets: [kimiApiKey],
    memory: "256MiB",
    timeoutSeconds: 300
}, async (event) => {
    const apiKey = kimiApiKey.value();
    if (!apiKey) {
        console.error("KIMI_API_KEY secret is not populated or defined!");
        return;
    }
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
    // Daily trivia is served via offline local fallback or pre-existing Firestore documents. No live API generation is run.
    console.log(`Syncing content for ${activeHolidays.length} active holidays: ${activeHolidays.join(", ")}`);
    const modelName = process.env.KIMI_MODEL_NAME || "moonshot-v1-8k";
    for (const holidayName of activeHolidays) {
        const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        // 1. Process Deals
        const dealCacheId = `deal-${slug}-${yyyyMmDd}`;
        const dealDocRef = db.collection("holiday_deals").doc(dealCacheId);
        try {
            const dealSnap = await dealDocRef.get();
            if (!dealSnap.exists) {
                console.log(`Querying Kimi API (${modelName}) for deals on holiday: "${holidayName}"`);
                const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}).

REQUIRED OUTPUT SIZE:
- Generate exactly 4 high-quality specific deals.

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
  * link: The merchant's main official homepage URL (e.g. https://www.guitarcenter.com) or a highly verified permanent deal page. Avoid deep, custom promotion paths (like /promotions or /deals/special-day) that might cause 404 errors. If in doubt, use the root domain.
  * code: The active coupon/promo code (e.g. "FREESHIP", "BOGO") or "No code needed".
  * expiration: Specific expiration details (e.g., "Expires tonight at 11:59 PM").

Return your response strictly as a JSON array of objects conforming to the schema. Do not wrap in markdown code blocks or add any additional explanation.`;
                const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: modelName,
                        messages: [
                            {
                                role: "system",
                                content: "You are an expert QA and SEO automation assistant. You must respond with a raw JSON array matching the requested schema."
                            },
                            {
                                role: "user",
                                content: prompt
                            }
                        ],
                        temperature: 1
                    })
                });
                if (!response.ok) {
                    const errText = await response.text();
                    throw new Error(`Kimi API returned status ${response.status}: ${errText}`);
                }
                const responseData = await response.json();
                let textResult = responseData.choices?.[0]?.message?.content || "[]";
                // Clean markdown code blocks if present
                textResult = textResult.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
                let parsedDeals = JSON.parse(textResult);
                if (!Array.isArray(parsedDeals)) {
                    parsedDeals = [];
                }
                // Enforce the 4 limit explicitly
                parsedDeals = parsedDeals.slice(0, 4);
                // Verify and resolve links to avoid 404s in parallel
                await Promise.all(parsedDeals.map(async (deal) => {
                    if (deal.link) {
                        deal.link = await verifyAndResolveLink(deal.link);
                    }
                }));
                if (parsedDeals.length > 0) {
                    await dealDocRef.set({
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
            else {
                console.log(`Deals for "${holidayName}" already cached for ${yyyyMmDd}. Skipping.`);
            }
        }
        catch (err) {
            console.error(`❌ Failed to sync deals for "${holidayName}":`, err.message);
        }
        // Facts and History are served via offline local fallbacks or pre-existing Firestore documents. No live API generation is run.
    }
    console.log("Midnight sync task successfully completed.");
});
//# sourceMappingURL=index.js.map