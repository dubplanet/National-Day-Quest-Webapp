"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendTestPushNotification = exports.generateOgImage = exports.generateBanner = exports.forceSyncDeals = exports.serveDynamicMeta = exports.midnightDealsSync = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const nationalRegistry_1 = require("./data/nationalRegistry");
const floatingHolidays_1 = require("./data/floatingHolidays");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
let holidayContentData = null;
function getHolidayContent() {
    if (!holidayContentData) {
        holidayContentData = require("./data/holidayContent.json");
    }
    return holidayContentData;
}
let curatedDealsData = null;
function getCuratedDeals() {
    if (!curatedDealsData) {
        curatedDealsData = require("./data/curatedDeals.json");
    }
    return curatedDealsData;
}
// Deploy hook timestamp: 2026-06-13T21:02:00-04:00
// Initialize Firebase Admin SDK
(0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)("ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a");
// Define Kimi API Key Secret injection
const kimiApiKey = (0, params_1.defineSecret)("KIMI_API_KEY");
const tavilyApiKey = (0, params_1.defineSecret)("TAVILY_API_KEY");
const hfApiKey = (0, params_1.defineSecret)("HF_API_KEY");
/**
 * Returns today's active date components aligned exactly to America/New_York timezone
 */
function getNewYorkDateComponents(targetDate = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });
    const parts = formatter.formatToParts(targetDate);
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
/**
 * Queries Tavily API for active deals for a given holiday and date.
 */
async function searchActiveDealsOnWeb(holidayName, dateStr, apiKey) {
    const query = `${holidayName} deals coupons promotions specials ${dateStr.split('-')[0]}`;
    console.log(`Querying Tavily Search API for: "${query}"`);
    try {
        const response = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                api_key: apiKey,
                query: query,
                search_depth: "advanced",
                max_results: 5,
                include_answer: false
            })
        });
        if (!response.ok) {
            const errText = await response.text();
            console.warn(`Tavily API returned status ${response.status}: ${errText}`);
            return "";
        }
        const data = await response.json();
        const results = data.results || [];
        if (results.length === 0) {
            console.log("No Tavily search results found.");
            return "";
        }
        const snippets = results.map((r, idx) => {
            return `[Result ${idx + 1}] Title: ${r.title}\nURL: ${r.url}\nContent: ${r.content}\n`;
        }).join("\n");
        return snippets;
    }
    catch (err) {
        console.error("Failed to query Tavily search:", err.message);
        return "";
    }
}
/**
 * Wraps a target merchant URL in our affiliate link format to monetize clicks.
 */
function wrapAffiliateLink(url, storeName) {
    if (!url)
        return "https://nationaldayquest.com";
    let cleanUrl = url.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
        cleanUrl = `https://${cleanUrl}`;
    }
    const lowerStore = storeName.toLowerCase();
    const affiliateId = "ndqpartner2026";
    if (lowerStore.includes("walmart")) {
        return `https://goto.walmart.com/c/${affiliateId}/123456/7890?u=${encodeURIComponent(cleanUrl)}`;
    }
    if (lowerStore.includes("target")) {
        return `https://target.tbqr.net/c/${affiliateId}/123456/7890?u=${encodeURIComponent(cleanUrl)}`;
    }
    if (lowerStore.includes("amazon")) {
        const tag = "yardvibez-20";
        try {
            const parsed = new URL(cleanUrl);
            parsed.searchParams.set("tag", tag);
            return parsed.toString();
        }
        catch (e) {
            return `${cleanUrl}?tag=${tag}`;
        }
    }
    if (lowerStore.includes("homedepot") || lowerStore.includes("home depot")) {
        return `https://homedepot.sjv.io/c/${affiliateId}/123456/7890?u=${encodeURIComponent(cleanUrl)}`;
    }
    if (lowerStore.includes("rei")) {
        return `https://rei.sjv.io/c/${affiliateId}/123456/7890?u=${encodeURIComponent(cleanUrl)}`;
    }
    return cleanUrl;
}
// Trigger daily at 11:30 PM America/New_York (EST)
exports.midnightDealsSync = (0, scheduler_1.onSchedule)({
    schedule: "30 23 * * *",
    timeZone: "America/New_York",
    secrets: [kimiApiKey, tavilyApiKey],
    memory: "256MiB",
    timeoutSeconds: 300
}, async (event) => {
    const apiKey = kimiApiKey.value();
    if (!apiKey) {
        console.error("KIMI_API_KEY secret is not populated or defined!");
        return;
    }
    // Since this runs at 11:30 PM EST, we fetch and cache deals for tomorrow (adding 1 day)
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const { year, monthZeroIndexed, mmDd, yyyyMmDd } = getNewYorkDateComponents(tomorrow);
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
        const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        // 1. Process Deals
        const dealCacheId = `deal-${slug}-${yyyyMmDd}`;
        const dealDocRef = db.collection("holiday_deals").doc(dealCacheId);
        try {
            const dealSnap = await dealDocRef.get();
            if (!dealSnap.exists) {
                // First tier: Check curated fallbacks
                const curatedList = getCuratedDeals()[slug];
                let parsedDeals = [];
                if (curatedList && Array.isArray(curatedList) && curatedList.length > 0) {
                    console.log(`Found curated deals for holiday "${holidayName}" (slug: ${slug})`);
                    parsedDeals = curatedList.map((d) => ({
                        ...d,
                        link: wrapAffiliateLink(d.link, d.store)
                    }));
                }
                else {
                    // Second tier: Live search and LLM extraction
                    const searchApiKey = tavilyApiKey.value();
                    let searchResults = "";
                    if (searchApiKey) {
                        try {
                            searchResults = await searchActiveDealsOnWeb(holidayName, yyyyMmDd, searchApiKey);
                        }
                        catch (err) {
                            console.error(`Error searching Tavily for "${holidayName}":`, err.message);
                        }
                    }
                    else {
                        console.warn("Tavily API key is not set. Skipping search grounding step.");
                    }
                    const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to extract, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}) using the provided search results below.

SEARCH RESULTS (REAL-WORLD SEARCH GROUNDING):
${searchResults || "No search results available."}

REQUIRED OUTPUT SIZE:
- Generate between 4 and 8 high-quality specific deals (including 1-2 Amazon recommendations).

STRICT CONSTRAINTS ON ACCURACY & FABRICATION:
1. NO FABRICATION: You are STRICTLY forbidden from fabricating, guessing, or making up coupon codes, deals, or websites.
2. SOURCE GROUNDING: Base your deals strictly on the real-world search results provided above. If the search results do not contain any valid promotions or discounts for this specific holiday, you must NOT invent fake brand deals (do not make up promotions for unrelated brands like Dunkin', Domino's, Burger King, etc.). Under no circumstances should you generate a deal for a brand that is not explicitly verified in the search results. If no specific promotions exist, you must ONLY output the 1-2 Amazon product recommendations and leave other deals out.
3. CODE STRICTNESS: Only output a specific promo code (e.g. "BOGO", "TREAT15") if it is explicitly verified in the search results or official brand announcements. If no specific code is verified, you MUST output "No code needed" or "Claim in App" for the code field. Do NOT invent codes.
4. EXCLUSIONS: Do NOT include generic placeholder deals, random advertisements, or non-themed promotions. Every deal must be directly relevant to the theme of "${holidayName}".
5. AMAZON PRODUCT RECOMMENDATIONS: You MUST include 1-2 highly relevant Amazon product recommendations (such as themed ingredients, baking mixes, tools, gear, gift baskets, books, or decorations) that users can purchase to celebrate this day. Use 'Amazon' as the store name, a direct Amazon search query URL (e.g. https://www.amazon.com/s?k=peanut+butter+cookie+mix), 'No code needed' for the code, and a descriptive offer title (e.g. 'Shop Peanut Butter Cookie Mixes & Supplies' or 'Gourmet Beef Jerky Gift Boxes & Samplers').

DATA FORMAT REQUIREMENT:
- For each deal, you MUST provide:
  * store: The real brand or merchant name.
  * offer: A descriptive, exciting title of the deal/discount (e.g., "BOGO Pizza", "20% Off all activewear").
  * link: The merchant's main official homepage URL (e.g. https://www.guitarcenter.com) or a highly verified permanent deal page. Avoid deep, custom promotion paths that might cause 404 errors. If in doubt, use the root domain.
  * code: The active coupon/promo code or "No code needed".
  * expiration: Specific expiration details (e.g., "Expires tonight at 11:59 PM").

Return your response strictly as a JSON array of objects conforming to the schema. Do not wrap in markdown code blocks or add any additional explanation.`;
                    const maxAttempts = 4; // 1 initial + 3 retries
                    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
                        try {
                            console.log(`Querying Kimi API (${modelName}) for deals on holiday: "${holidayName}" (Attempt ${attempt}/${maxAttempts})`);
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
                                const isRetryable = response.status === 429 || (response.status >= 500 && response.status < 600);
                                if (isRetryable && attempt < maxAttempts) {
                                    const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
                                    console.warn(`Kimi API returned status ${response.status}: ${errText}. Retrying in ${Math.round(delay)}ms...`);
                                    await new Promise(resolve => setTimeout(resolve, delay));
                                    continue;
                                }
                                throw new Error(`Kimi API returned status ${response.status}: ${errText}`);
                            }
                            const responseData = await response.json();
                            let textResult = responseData.choices?.[0]?.message?.content || "[]";
                            // Clean markdown code blocks if present
                            textResult = textResult.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
                            parsedDeals = JSON.parse(textResult);
                            if (!Array.isArray(parsedDeals)) {
                                parsedDeals = [];
                            }
                            break; // Success! Break out of retry loop.
                        }
                        catch (err) {
                            console.error(`Kimi API call error on attempt ${attempt}/${maxAttempts}:`, err.message);
                            if (attempt < maxAttempts) {
                                const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
                                console.log(`Retrying in ${Math.round(delay)}ms...`);
                                await new Promise(resolve => setTimeout(resolve, delay));
                            }
                            else {
                                throw err; // Re-throw if it was the last attempt
                            }
                        }
                    }
                    // Enforce the 8 limit explicitly
                    parsedDeals = parsedDeals.slice(0, 8);
                    // Wrap affiliate links for generated deals
                    parsedDeals = parsedDeals.map((d) => ({
                        ...d,
                        link: wrapAffiliateLink(d.link, d.store)
                    }));
                }
                // Verify and resolve links to avoid 404s in parallel
                await Promise.all(parsedDeals.map(async (deal) => {
                    if (deal.link) {
                        deal.link = await verifyAndResolveLink(deal.link);
                    }
                }));
                // Sort Amazon deals to the top
                parsedDeals.sort((a, b) => {
                    const aIsAmazon = (a.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                    const bIsAmazon = (b.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                    return bIsAmazon - aIsAmazon;
                });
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
/**
 * Serves dynamic metadata (Open Graph and Twitter Cards) for holiday details and hub pages.
 * Caches the response on the Firebase CDN for optimal per/**
 * Safe markdown parser for static SEO rendering
 */
function markdownToHtml(md) {
    if (!md)
        return "";
    return md
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .split('\n\n')
        .map(p => {
        p = p.trim();
        if (!p)
            return "";
        if (p.startsWith('## ')) {
            return `<h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 24px 0 12px 0;">${p.substring(3)}</h2>`;
        }
        if (p.startsWith('### ')) {
            return `<h3 style="font-size: 16px; font-weight: 800; color: #1e293b; margin: 20px 0 8px 0; text-transform: uppercase; letter-spacing: 0.05em;">${p.substring(4)}</h3>`;
        }
        if (p.startsWith('- ')) {
            const items = p.split('\n').map(li => `<li style="margin-bottom: 6px;">${li.substring(2)}</li>`).join('');
            return `<ul style="padding-left: 20px; margin-bottom: 16px; list-style-type: disc;">${items}</ul>`;
        }
        return `<p style="margin-bottom: 16px; font-size: 15px; font-weight: 500; color: #334155; line-height: 1.6;">${p}</p>`;
    })
        .join('\n')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}
/**
 * Normalizes a URL for deals links
 */
function normalizeUrl(url) {
    if (!url)
        return '';
    let trimmed = url.trim();
    if (trimmed.includes('example.com'))
        return 'https://nationaldayquest.com';
    if (!/^https?:\/\//i.test(trimmed))
        trimmed = `https://${trimmed}`;
    return trimmed;
}
/**
 * Fetches facts, history, and deals for SEO injection
 */
async function getHolidayContentForSEO(slug, holidayName, targetDate, description) {
    // 1. Fetch fact
    let fact = "";
    try {
        const factSnap = await db.collection("holiday_facts").doc(`fact-${slug}`).get();
        if (factSnap.exists) {
            fact = factSnap.data()?.text || "";
        }
    }
    catch (err) {
        console.warn(`Failed to fetch fact for ${slug}:`, err.message);
    }
    if (!fact) {
        const localData = getHolidayContent()[slug];
        fact = localData?.fact || `"${holidayName}" is a widely observed celebration with deep cultural roots.`;
    }
    // 2. Fetch history
    let history = "";
    try {
        const histSnap = await db.collection("holiday_history").doc(`history-${slug}`).get();
        if (histSnap.exists) {
            history = histSnap.data()?.text || "";
        }
    }
    catch (err) {
        console.warn(`Failed to fetch history for ${slug}:`, err.message);
    }
    if (!history) {
        const localData = getHolidayContent()[slug];
        history = localData?.history || "";
    }
    if (!history) {
        const [, monthStr, dayStr] = targetDate.split("-");
        history = `## Historical Significance of ${holidayName}\n\nThe commemoration of **${holidayName}** represents a key cultural and social milestone. Traditionally celebrated on ${monthStr}/${dayStr} each year, this day honors the core values of community, awareness, and shared celebration. Over the years, it has served as an important touchstone for bringing together individuals, families, and organizations to recognize and propagate the positive impact associated with this observance.\n\n## Evolution and Modern Commemoration\n\nSince its establishment, the observance of **${holidayName}** has evolved alongside changing cultural landscapes. Initially marked by localized events and regional participation, the celebration has expanded to national and global recognition. Today, modern technology, online networks, and social organizations have amplified its reach, allowing participants to share stories, coordinate initiatives, and support related causes globally.\n\n## Facts & General Observations\n\n- **Annual Focus:** Emphasizes continuous learning, community cooperation, and thematic appreciation.\n- **Engagement:** Attracts participation across educational institutions, community groups, and digital media channels.\n- **Legacy:** Serves as a recurring calendar milestone dedicated to keeping foundational traditions vibrant and accessible for future generations.\n\n${description ? `## Overview\n${description.replace(/Tap details to learn more!/gi, '').trim()}` : ''}`;
    }
    // 3. Fetch deals
    let deals = [];
    try {
        const dealDocId = `deal-${slug}-${targetDate}`;
        const dealSnap = await db.collection("holiday_deals").doc(dealDocId).get();
        if (dealSnap.exists) {
            deals = dealSnap.data()?.deals || [];
        }
    }
    catch (err) {
        console.warn(`Failed to fetch deals for ${slug} on ${targetDate}:`, err.message);
    }
    // Check curated deals first as a solid fallback
    if (deals.length === 0) {
        const curatedList = getCuratedDeals()[slug];
        if (curatedList && Array.isArray(curatedList)) {
            deals = curatedList.map((d) => ({
                ...d,
                link: wrapAffiliateLink(d.link, d.store)
            }));
        }
    }
    // Fallbacks for specific hardcoded deals if Firestore fails or is empty
    if (deals.length === 0) {
        const lowerName = holidayName.toLowerCase();
        if (lowerName.includes("hamburger") && targetDate === "2026-05-28") {
            deals = [
                { store: "Burger King", offer: "Royal Perks members get a free hamburger with any $3+ purchase.", code: "Claim in App", expiration: "May 28, 2026", link: "https://www.bk.com" },
                { store: "Shake Shack", offer: "Free ShackBurger with $10+ purchase.", code: "FREEBURGER", expiration: "Through May 31", link: "https://www.shakeshack.com" },
                { store: "Checkers & Rally’s", offer: "Buy One, Get One Free Classic Burgers.", code: "No code needed", expiration: "May 27–28", link: "https://www.checkers.com" }
            ];
        }
        else if (lowerName.includes("macaroon") && targetDate === "2026-05-31") {
            deals = [
                { store: "Mrs. Fields", offer: "Get 15% off all cookies and coconut macaroons with promo code SWEET15.", code: "SWEET15", expiration: "May 31, 2026", link: "https://www.mrsfields.com" },
                { store: "Crumbl Cookies", offer: "Loyalty members get a free macaroon-inspired cookie with any 4-pack purchase.", code: "Claim in App", expiration: "Through June 2", link: "https://www.crumblcookies.com" }
            ];
        }
        else if ((lowerName.includes("donut") || lowerName.includes("doughnut")) && targetDate === "2026-06-05") {
            deals = [
                { store: "Krispy Kreme", offer: "Free Dozen Donuts on National Donut Day.", code: "No code needed", expiration: "June 5, 2026", link: "https://www.krispykreme.com" },
                { store: "Dunkin'", offer: "Free Donut with any purchase.", code: "No code needed", expiration: "June 5, 2026", link: "https://www.dunkindonuts.com" }
            ];
        }
    }
    // Normalize links
    deals = deals.map(d => ({
        ...d,
        link: normalizeUrl(d.link)
    }));
    return { fact, history, deals };
}
/**
 * Serves dynamic metadata (Open Graph and Twitter Cards) and rich static content
 * for holiday details and hub pages inside the raw HTML.
 */
exports.serveDynamicMeta = (0, https_1.onRequest)({
    memory: "256MiB",
    cpu: 1,
    minInstances: 0
}, async (req, res) => {
    try {
        const filePath = path.join(__dirname, "../index.html");
        if (!fs.existsSync(filePath)) {
            res.status(404).send("index.html template not found in functions directory.");
            return;
        }
        let html = fs.readFileSync(filePath, "utf8");
        const urlPath = req.path;
        let targetDate = "";
        let targetSlug = "";
        // Matches: /what-national-day-is-today-YYYY-MM-DD or /YYYY-MM-DD
        const hubRegex = /^\/(?:what-national-day-is-today-)?(\d{4}-\d{2}-\d{2})\/?$/i;
        // Matches: /what-national-day-is-today-YYYY-MM-DD/holiday-slug or /YYYY-MM-DD/holiday-slug
        const holidayRegex = /^\/(?:what-national-day-is-today-)?(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)\/?$/i;
        const hubMatch = urlPath.match(hubRegex);
        const holidayMatch = urlPath.match(holidayRegex);
        if (hubMatch) {
            targetDate = hubMatch[1];
        }
        else if (holidayMatch) {
            targetDate = holidayMatch[1];
            targetSlug = holidayMatch[2];
        }
        if (targetDate) {
            const [year, monthStr, dayStr] = targetDate.split("-");
            const monthInt = parseInt(monthStr, 10) - 1;
            const dayInt = parseInt(dayStr, 10);
            let title = `What national day is today? ${monthStr}/${dayStr}/${year}`;
            let description = `Discover today's national holidays, special events, and fun history for ${monthStr}/${dayStr}/${year}. Join our interactive daily quest, test your trivia knowledge, and earn badges!`;
            const pageUrl = `https://nationaldayquest.com${urlPath}`;
            let schemaData = null;
            let holidaysForDay = [];
            // Load enriched calendar details from Firestore
            try {
                const cacheId = `calendar-${year}-${monthStr}`;
                const cacheDoc = await db.collection("holiday_calendars").doc(cacheId).get();
                if (cacheDoc.exists) {
                    const data = cacheDoc.data();
                    const allHolidays = data?.holidays || [];
                    holidaysForDay = allHolidays.filter((h) => h.date === targetDate);
                }
            }
            catch (dbErr) {
                console.warn("Firestore calendar fetch failed, using local registries:", dbErr.message);
            }
            // Fallback to local registries
            if (holidaysForDay.length === 0) {
                const mmDd = `${monthStr}-${dayStr}`;
                if (nationalRegistry_1.nationalRegistry[mmDd]) {
                    nationalRegistry_1.nationalRegistry[mmDd].forEach(name => {
                        holidaysForDay.push({
                            name,
                            date: targetDate,
                            categories: ["National Day"],
                            description: `${name} is observed on ${monthStr}/${dayStr} every year.`
                        });
                    });
                }
                const yearFloats = floatingHolidays_1.floatingHolidays[parseInt(year, 10)] || [];
                yearFloats.forEach(h => {
                    if (h.month === monthInt && h.dayOfMonth === dayInt) {
                        holidaysForDay.push({
                            name: h.name,
                            date: targetDate,
                            categories: ["Holiday"],
                            description: `${h.name} is a holiday observed in ${year}.`
                        });
                    }
                });
            }
            let ogImage = 'https://nationaldayquest.com/og-banner.jpg';
            let staticBody = "";
            if (targetSlug) {
                // Find specific holiday matching slug
                const holiday = holidaysForDay.find(h => {
                    const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
                    return slug === targetSlug;
                });
                if (holiday) {
                    title = `${holiday.name} | ${monthStr}/${dayStr}/${year} | National Day Quest`;
                    description = holiday.description || `Celebrate ${holiday.name} on ${monthStr}/${dayStr}/${year}. Complete daily trivia, explore live discounts, and form alliances to earn XP!`;
                    // 1. Try to fetch custom image from Firestore holiday_images
                    try {
                        const imageDoc = await db.collection("holiday_images").doc(`image-${targetSlug}`).get();
                        if (imageDoc.exists) {
                            const imgData = imageDoc.data();
                            if (imgData && imgData.imageUrl) {
                                ogImage = imgData.imageUrl;
                            }
                        }
                    }
                    catch (dbErr) {
                        console.warn("Firestore holiday image fetch failed, using fallbacks:", dbErr.message);
                    }
                    // 2. Fallbacks
                    if (ogImage === 'https://nationaldayquest.com/og-banner.jpg') {
                        const localData = getHolidayContent()[targetSlug] || {};
                        const hasGeneratedImage = localData.hasImage === true || holiday.hasImage === true;
                        if (hasGeneratedImage) {
                            const imgFilename = targetSlug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : targetSlug;
                            const imgExt = localData.imageFormat === 'webp' ? 'webp' : 'jpg';
                            ogImage = `https://nationaldayquest.com/holiday-images/${imgFilename}.${imgExt}`;
                        }
                        else if (targetSlug.includes('hamburger')) {
                            ogImage = "https://nationaldayquest.com/hamburger-day-og.jpg";
                        }
                        else if (targetSlug.includes('brisket')) {
                            ogImage = "https://nationaldayquest.com/brisket-day-og.jpg";
                        }
                        else if (targetSlug.includes('amnesty')) {
                            ogImage = "https://nationaldayquest.com/amnesty-day-og.jpg";
                        }
                    }
                    if (ogImage !== 'https://nationaldayquest.com/og-banner.jpg' && holiday.name) {
                        ogImage = `https://nationaldayquest.com/api/og-image?bg=${encodeURIComponent(ogImage)}&text=${encodeURIComponent(holiday.name)}&v=4`;
                    }
                    // Fetch facts, history, and deals for rich static HTML injection
                    const { fact, history, deals } = await getHolidayContentForSEO(targetSlug, holiday.name, targetDate, holiday.description || "");
                    const historyHtml = markdownToHtml(history);
                    let dealsHtml = "";
                    const activeDeals = deals.filter(d => !d.isPlaceholder);
                    if (activeDeals.length > 0) {
                        dealsHtml = `
              <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 32px 0 16px 0;">Active Deals & Discounts</h2>
              <p style="font-size: 10px; color: #64748b; font-style: italic; margin: 0 0 16px 0; line-height: 1.4;">
                Disclaimer: Deals, products, and promo codes are AI-generated or curated from public sources. Some links in this section are affiliate links, meaning we may earn a commission if you make a purchase at no extra cost to you. National Day Quest is not responsible for expired offers or incorrect promo codes. Please verify all offers directly with the merchant.
              </p>
              <div style="display: grid; grid-template-columns: 1fr; gap: 16px; margin-top: 16px;">
                ${activeDeals.map(d => `
                  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; font-family: sans-serif;">
                    <h3 style="font-size: 16px; font-weight: 800; color: #0f172a; margin: 0 0 4px 0;">${d.store}</h3>
                    <p style="font-size: 14px; font-weight: 500; color: #334155; margin: 0 0 12px 0;">${d.offer}</p>
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                      <span style="font-size: 12px; font-weight: 700; background-color: #f1f5f9; color: #475569; padding: 4px 8px; border-radius: 6px;">Code: ${d.code || "None"}</span>
                      <span style="font-size: 11px; font-weight: 600; color: #64748b;">Expires: ${d.expiration || "N/A"}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            `;
                    }
                    staticBody = `
            <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
              <div style="margin-bottom: 32px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">
                <span style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #4f46e5; letter-spacing: 0.1em;">${holiday.categories?.join(', ') || 'National Day'}</span>
                <h1 style="font-size: 36px; font-weight: 900; color: #0f172a; margin: 8px 0 4px 0;">${holiday.name}</h1>
                <p style="font-size: 14px; font-weight: 600; color: #64748b; margin: 0;">Celebrated on ${monthStr}/${dayStr}/${year}</p>
              </div>
              
              <div style="background-color: #eef2ff; border: 1px solid #e0e7ff; border-radius: 24px; padding: 24px; margin-bottom: 32px;">
                <h2 style="font-size: 16px; font-weight: 800; color: #4338ca; text-transform: uppercase; letter-spacing: 0.05em; margin: 0 0 8px 0;">Quick Fact</h2>
                <p style="font-size: 16px; font-weight: 600; color: #312e81; margin: 0; line-height: 1.5;">${fact}</p>
              </div>

              <div style="font-size: 15px; color: #334155;">
                ${historyHtml}
              </div>

              ${dealsHtml}
              
              <div style="margin-top: 48px; padding-top: 24px; border-top: 1px solid #e2e8f0; text-align: center;">
                <p style="font-size: 13px; color: #94a3b8; font-weight: 600;">Explore more celebrations, trivia, and quests on <a href="https://nationaldayquest.com" style="color: #4f46e5; text-decoration: none;">National Day Quest</a>.</p>
              </div>
            </div>
          `;
                    schemaData = {
                        "@context": "https://schema.org",
                        "@graph": [
                            {
                                "@type": "WebApplication",
                                "@id": "https://nationaldayquest.com/#app",
                                "name": "National Day Quest",
                                "url": "https://nationaldayquest.com/",
                                "applicationCategory": "EducationalGame, CalendarApplication",
                                "operatingSystem": "All",
                                "offers": {
                                    "@type": "Offer",
                                    "price": "0",
                                    "priceCurrency": "USD"
                                }
                            },
                            {
                                "@type": "Event",
                                "@id": `${pageUrl}#event`,
                                "name": holiday.name,
                                "startDate": targetDate,
                                "endDate": targetDate,
                                "description": description,
                                "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
                                "eventStatus": "https://schema.org/EventScheduled",
                                "location": {
                                    "@type": "VirtualLocation",
                                    "url": pageUrl
                                },
                                "about": {
                                    "@type": "Thing",
                                    "name": "National Celebration"
                                }
                            }
                        ]
                    };
                }
            }
            else {
                // Date Hub URL
                const holidayNames = holidaysForDay.map(h => h.name).join(", ");
                if (holidayNames) {
                    description = `What national day is today? ${monthStr}/${dayStr}/${year} is: ${holidayNames}. Discover daily trivia, scan active deals, and join the quest!`;
                }
                staticBody = `
          <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
            <div style="margin-bottom: 32px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">
              <span style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #4f46e5; letter-spacing: 0.1em;">Daily Archive Hub</span>
              <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin: 8px 0 4px 0;">National Days on ${monthStr}/${dayStr}/${year}</h1>
              <p style="font-size: 15px; font-weight: 600; color: #475569; margin: 8px 0 0 0;">Today we celebrate: ${holidayNames || "observances across the country"}.</p>
            </div>

            <div style="display: grid; grid-template-columns: 1fr; gap: 24px;">
              ${holidaysForDay.map(h => {
                    const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
                    const path = `/${targetDate}/${slug}`;
                    return `
                  <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
                    <span style="font-size: 10px; font-weight: 800; text-transform: uppercase; color: #4f46e5; letter-spacing: 0.05em;">${h.categories?.join(', ') || 'Observance'}</span>
                    <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; margin: 4px 0 8px 0;">
                      <a href="${path}" style="color: #0f172a; text-decoration: none;">${h.name}</a>
                    </h2>
                    <p style="font-size: 14px; font-weight: 500; color: #475569; margin: 0 0 16px 0;">${h.description}</p>
                    <a href="${path}" style="font-size: 13px; font-weight: 700; color: #4f46e5; text-decoration: none; display: inline-flex; align-items: center; gap: 4px;">
                      Read History & Fact →
                    </a>
                  </div>
                `;
                }).join('')}
            </div>
            
            <div style="margin-top: 48px; padding-top: 24px; border-top: 1px solid #e2e8f0; text-align: center;">
              <p style="font-size: 13px; color: #94a3b8; font-weight: 600;">Discover daily trivia, custom reminders, and interactive seeker status on <a href="https://nationaldayquest.com" style="color: #4f46e5; text-decoration: none;">National Day Quest</a>.</p>
            </div>
          </div>
        `;
                schemaData = {
                    "@context": "https://schema.org",
                    "@graph": [
                        {
                            "@type": "WebApplication",
                            "@id": "https://nationaldayquest.com/#app",
                            "name": "National Day Quest",
                            "url": "https://nationaldayquest.com/",
                            "applicationCategory": "EducationalGame, CalendarApplication",
                            "operatingSystem": "All",
                            "offers": {
                                "@type": "Offer",
                                "price": "0",
                                "priceCurrency": "USD"
                            }
                        },
                        {
                            "@type": "FAQPage",
                            "mainEntity": [{
                                    "@type": "Question",
                                    "name": "What national day is today?",
                                    "acceptedAnswer": {
                                        "@type": "Answer",
                                        "text": `${monthStr}/${dayStr}/${year} is ${holidayNames || 'not populated yet'}. Join the quest to solve trivia and claim discounts!`
                                    }
                                }]
                        }
                    ]
                };
            }
            // Inject updated metadata into HTML string
            html = html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`);
            html = html.replace(/<meta name="description" content="[^"]*"/i, `<meta name="description" content="${description}"`);
            html = html.replace(/<meta property="og:title" content="[^"]*"/i, `<meta property="og:title" content="${title}"`);
            html = html.replace(/<meta property="og:description" content="[^"]*"/i, `<meta property="og:description" content="${description}"`);
            html = html.replace(/<meta property="og:url" content="[^"]*"/i, `<meta property="og:url" content="${pageUrl}"`);
            html = html.replace(/<link rel="canonical" href="[^"]*"/i, `<link rel="canonical" href="${pageUrl}"`);
            html = html.replace(/<meta name="twitter:title" content="[^"]*"/i, `<meta name="twitter:title" content="${title}"`);
            html = html.replace(/<meta name="twitter:description" content="[^"]*"/i, `<meta name="twitter:description" content="${description}"`);
            if (ogImage === 'https://nationaldayquest.com/logo_transparent.png') {
                // Remove default og:image and twitter:image tags so social platforms don't fallback to the generic logo
                html = html.replace(/<meta property="og:image"[^>]*>/i, "");
                html = html.replace(/<meta name="twitter:image"[^>]*>/i, "");
                html = html.replace(/<meta property="og:image:width"[^>]*>/i, "");
                html = html.replace(/<meta property="og:image:height"[^>]*>/i, "");
                html = html.replace(/<meta property="og:image:type"[^>]*>/i, "");
            }
            else {
                html = html.replace(/<meta property="og:image" content="[^"]*"/i, `<meta property="og:image" content="${ogImage}"`);
                html = html.replace(/<meta name="twitter:image" content="[^"]*"/i, `<meta name="twitter:image" content="${ogImage}"`);
                // Inject/update image dimensions and type for full social media compliance
                const ogImgType = ogImage.endsWith('.webp') ? 'image/webp' : ogImage.endsWith('.png') ? 'image/png' : 'image/jpeg';
                const ogImgWidth = ogImage.endsWith('.webp') ? '800' : '1200';
                const ogImgHeight = ogImage.endsWith('.webp') ? '450' : '630';
                if (html.includes('property="og:image:width"')) {
                    html = html.replace(/<meta property="og:image:width" content="[^"]*"/i, `<meta property="og:image:width" content="${ogImgWidth}"`);
                    html = html.replace(/<meta property="og:image:height" content="[^"]*"/i, `<meta property="og:image:height" content="${ogImgHeight}"`);
                    html = html.replace(/<meta property="og:image:type" content="[^"]*"/i, `<meta property="og:image:type" content="${ogImgType}"`);
                }
                else {
                    // Insert after og:image:alt
                    html = html.replace(/<meta property="og:image:alt" content="[^"]*"\s*\/>/i, `<meta property="og:image:alt" content="National Day Quest" />\n    <meta property="og:image:width" content="${ogImgWidth}" />\n    <meta property="og:image:height" content="${ogImgHeight}" />\n    <meta property="og:image:type" content="${ogImgType}" />`);
                }
                // Update alt tag for the image to match the holiday name
                const holidayName = (targetSlug && holidaysForDay.find((h) => {
                    const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
                    return slug === targetSlug;
                })?.name) || "National Day Quest";
                html = html.replace(/<meta property="og:image:alt" content="[^"]*"/i, `<meta property="og:image:alt" content="${holidayName}"`);
                // Also update twitter:image:alt if present, or insert it
                if (html.includes('name="twitter:image:alt"')) {
                    html = html.replace(/<meta name="twitter:image:alt" content="[^"]*"/i, `<meta name="twitter:image:alt" content="${holidayName}"`);
                }
                else {
                    html = html.replace(/<meta name="twitter:image" content="[^"]*"\s*\/>/i, `<meta name="twitter:image" content="${ogImage}" />\n    <meta name="twitter:image:alt" content="${holidayName}" />`);
                }
            }
            if (schemaData) {
                const schemaTag = `<script id="seo-schema" type="application/ld+json">${JSON.stringify(schemaData)}</script>`;
                html = html.replace('</head>', `${schemaTag}\n</head>`);
            }
            if (staticBody) {
                // Use split-based replacement to avoid greedy regex consuming closing </body></html> tags
                const rootOpenTag = '<div id="root">';
                const rootStart = html.indexOf(rootOpenTag);
                if (rootStart !== -1) {
                    // Find the matching closing </div> by tracking nesting depth
                    let depth = 1;
                    let i = rootStart + rootOpenTag.length;
                    while (i < html.length && depth > 0) {
                        if (html.startsWith('<div', i))
                            depth++;
                        else if (html.startsWith('</div>', i)) {
                            depth--;
                            if (depth === 0)
                                break;
                        }
                        i++;
                    }
                    const rootEnd = html.indexOf('</div>', i) + '</div>'.length;
                    html = html.slice(0, rootStart) + `${rootOpenTag}${staticBody}</div>` + html.slice(rootEnd);
                }
            }
            // Remove static home H1 tag to enforce a single H1 per page on subpages
            html = html.replace(/<h1 id="static-seo-h1"[\s\S]*?<\/h1>/i, "");
        }
        // Set dynamic CDN caching headers: Cache for 24h, revalidate in background after 10 mins
        res.set("Cache-Control", "public, max-age=600, s-maxage=86400, stale-while-revalidate=1800");
        res.status(200).send(html);
    }
    catch (err) {
        console.error("Error serving dynamic meta tags in Cloud Function:", err);
        res.status(500).send("Internal Server Error");
    }
});
exports.forceSyncDeals = (0, https_1.onRequest)({
    secrets: [kimiApiKey, tavilyApiKey],
    memory: "256MiB",
    timeoutSeconds: 300
}, async (req, res) => {
    const apiKey = kimiApiKey.value();
    if (!apiKey) {
        res.status(500).send("KIMI_API_KEY secret is not defined!");
        return;
    }
    const dateParam = req.query.date;
    if (!dateParam) {
        res.status(400).send("Missing date parameter. Use ?date=YYYY-MM-DD");
        return;
    }
    try {
        const [y, m, d] = dateParam.split("-").map(Number);
        const targetDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        const { year, monthZeroIndexed, mmDd, yyyyMmDd } = getNewYorkDateComponents(targetDate);
        const activeHolidays = [];
        if (nationalRegistry_1.nationalRegistry[mmDd]) {
            activeHolidays.push(...nationalRegistry_1.nationalRegistry[mmDd]);
        }
        const yearFloats = floatingHolidays_1.floatingHolidays[year] || [];
        yearFloats.forEach(h => {
            if (h.month === monthZeroIndexed && h.dayOfMonth === d) {
                activeHolidays.push(h.name);
            }
        });
        if (activeHolidays.length === 0) {
            res.status(200).send(`No holidays found for ${yyyyMmDd}`);
            return;
        }
        console.log(`Force-syncing deals for: ${activeHolidays.join(", ")} on date ${yyyyMmDd}`);
        const modelName = process.env.KIMI_MODEL_NAME || "moonshot-v1-8k";
        const resultsSummary = [];
        for (const holidayName of activeHolidays) {
            const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
            const dealCacheId = `deal-${slug}-${yyyyMmDd}`;
            const dealDocRef = db.collection("holiday_deals").doc(dealCacheId);
            const curatedList = getCuratedDeals()[slug];
            let parsedDeals = [];
            if (curatedList && Array.isArray(curatedList) && curatedList.length > 0) {
                parsedDeals = curatedList.map((d) => ({
                    ...d,
                    link: wrapAffiliateLink(d.link, d.store)
                }));
            }
            else {
                const searchApiKey = tavilyApiKey.value();
                let searchResults = "";
                if (searchApiKey) {
                    searchResults = await searchActiveDealsOnWeb(holidayName, yyyyMmDd, searchApiKey);
                }
                const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to extract, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}) using the provided search results below.

SEARCH RESULTS (REAL-WORLD SEARCH GROUNDING):
${searchResults || "No search results available."}

REQUIRED OUTPUT SIZE:
- Generate between 4 and 8 high-quality specific deals (including 1-2 Amazon recommendations).

STRICT CONSTRAINTS ON ACCURACY & FABRICATION:
1. NO FABRICATION: You are STRICTLY forbidden from fabricating, guessing, or making up coupon codes, deals, or websites.
2. SOURCE GROUNDING: Base your deals on the real-world search results provided above. If the search results do not contain valid deals, return only deals from well-known national brands (such as Dunkin', Domino's, Mrs. Fields, target/retail brands) that are known to run recurring promotions for this national day.
3. CODE STRICTNESS: Only output a specific promo code (e.g. "BOGO", "TREAT15") if it is explicitly verified in the search results or official brand announcements. If no specific code is verified, you MUST output "No code needed" or "Claim in App" for the code field. Do NOT invent codes.
4. EXCLUSIONS: Do NOT include generic placeholder deals, random advertisements, or non-themed promotions. Every deal must be directly relevant to the theme of "${holidayName}".
5. AMAZON PRODUCT RECOMMENDATIONS: You MUST include 1-2 highly relevant Amazon product recommendations (such as themed ingredients, baking mixes, tools, gear, gift baskets, books, or decorations) that users can purchase to celebrate this day. Use 'Amazon' as the store name, a direct Amazon search query URL (e.g. https://www.amazon.com/s?k=peanut+butter+cookie+mix), 'No code needed' for the code, and a descriptive offer title (e.g. 'Shop Peanut Butter Cookie Mixes & Supplies' or 'Gourmet Beef Jerky Gift Boxes & Samplers').

DATA FORMAT REQUIREMENT:
- For each deal, you MUST provide:
  * store: The real brand or merchant name.
  * offer: A descriptive, exciting title of the deal/discount.
  * link: The merchant's main official homepage URL.
  * code: The active coupon/promo code or "No code needed".
  * expiration: Specific expiration details.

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
                            { role: "system", content: "You are an expert QA and SEO automation assistant. You must respond with a raw JSON array matching the requested schema." },
                            { role: "user", content: prompt }
                        ],
                        temperature: 1
                    })
                });
                if (!response.ok) {
                    throw new Error(`Kimi API returned status ${response.status}: ${await response.text()}`);
                }
                const responseData = await response.json();
                let textResult = responseData.choices?.[0]?.message?.content || "[]";
                textResult = textResult.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
                parsedDeals = JSON.parse(textResult);
                parsedDeals = parsedDeals.slice(0, 8).map((d) => ({
                    ...d,
                    link: wrapAffiliateLink(d.link, d.store)
                }));
            }
            await Promise.all(parsedDeals.map(async (deal) => {
                if (deal.link) {
                    deal.link = await verifyAndResolveLink(deal.link);
                }
            }));
            // Sort Amazon deals to the top
            parsedDeals.sort((a, b) => {
                const aIsAmazon = (a.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                const bIsAmazon = (b.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                return bIsAmazon - aIsAmazon;
            });
            if (parsedDeals.length > 0) {
                await dealDocRef.set({
                    deals: parsedDeals,
                    holidayName,
                    date: yyyyMmDd,
                    updatedAt: firestore_1.FieldValue.serverTimestamp()
                });
                resultsSummary.push(`Synced ${parsedDeals.length} deals for ${holidayName}`);
            }
            else {
                resultsSummary.push(`No deals found for ${holidayName}`);
            }
        }
        res.status(200).send({
            message: "Sync completed successfully",
            summary: resultsSummary
        });
    }
    catch (err) {
        console.error("Force sync failed:", err);
        res.status(500).send("Force sync failed: " + err.message);
    }
});
exports.generateBanner = (0, https_1.onRequest)({
    secrets: [hfApiKey],
    memory: "512MiB",
    timeoutSeconds: 120,
    cors: true,
    invoker: "public"
}, async (req, res) => {
    const { holidayName, scenePrompt, aspectRatio, exportFormat, exportQuality, userId } = req.body;
    if (!userId) {
        res.status(400).json({ error: "Missing userId" });
        return;
    }
    try {
        const userRef = db.collection("users").doc(userId);
        const userSnap = await userRef.get();
        if (!userSnap.exists) {
            res.status(404).json({ error: "User not found" });
            return;
        }
        const userData = userSnap.data() || {};
        const isAdmin = userData.role === 'admin' || userData.email?.toLowerCase() === 'hparsonsmoney@gmail.com';
        const generationsCount = userData.bannerGenerationsCount || 0;
        const currentCoins = userData.coins !== undefined ? userData.coins : 100;
        const isFree = isAdmin || generationsCount < 3;
        const cost = 20;
        if (!isFree && currentCoins < cost) {
            res.status(403).json({ error: "Insufficient coins", code: "INSUFFICIENT_COINS" });
            return;
        }
        // ─── Call HF FLUX ────────────────────────────────────────────────────────
        const keyVal = hfApiKey.value()?.trim();
        if (!keyVal) {
            res.status(500).json({ error: "HF API Key not configured on server" });
            return;
        }
        // Generate size based on aspect ratio
        const width = aspectRatio === '9:16' ? 576 : 1024;
        const height = aspectRatio === '9:16' ? 1024 : 576;
        const orientationDesc = aspectRatio === '9:16'
            ? 'portrait orientation, vertical composition'
            : 'landscape orientation, horizontal composition';
        const cleanSubject = holidayName
            .replace(/national/gi, '')
            .replace(/day/gi, '')
            .replace(/eve/gi, '')
            .replace(/month/gi, '')
            .trim();
        // Construct prompt
        const visualPrompt = scenePrompt
            ? `${scenePrompt}.`
            : `A professional scene representing the theme of ${cleanSubject}.`;
        // Do NOT ask FLUX to generate text, and explicitly command it not to output lettering/typography
        const prompt = `Cinematic professional photograph, 3d render, ${orientationDesc}. ${visualPrompt} Clean and modern composition, studio lighting, highly detailed. Absolutely no text, no lettering, no typography, no words, no signatures, no watermarks, no writing, no labels, no logos.`;
        // Call Hugging Face
        const hfResult = await new Promise((resolve, reject) => {
            const seed = Math.floor(Math.random() * 1000000);
            const postData = JSON.stringify({
                inputs: prompt,
                parameters: { width, height, seed }
            });
            const options = {
                hostname: 'router.huggingface.co',
                port: 443,
                path: '/hf-inference/models/black-forest-labs/FLUX.1-schnell',
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${keyVal}`,
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData),
                    'X-Use-Cache': 'false'
                },
                timeout: 90000
            };
            const hfReq = https.request(options, (hfRes) => {
                if (hfRes.statusCode !== 200) {
                    let body = '';
                    hfRes.on('data', chunk => body += chunk);
                    hfRes.on('end', () => reject(new Error(`HF status ${hfRes.statusCode}: ${body}`)));
                    return;
                }
                const chunks = [];
                hfRes.on('data', chunk => chunks.push(chunk));
                hfRes.on('end', () => resolve(Buffer.concat(chunks)));
            });
            hfReq.on('error', err => reject(err));
            hfReq.write(postData);
            hfReq.end();
        });
        // Optimize image format and quality using Sharp
        const sharp = require("sharp");
        // Process and crop/resize the background image to the exact requested aspect ratio
        const bgBuffer = await sharp(hfResult)
            .resize(width, height, { fit: 'cover' })
            .toBuffer();
        let sharpObj = sharp(bgBuffer);
        let optimizedBuffer;
        if (exportFormat === 'jpeg') {
            const quality = Math.round((exportQuality || 0.8) * 100);
            optimizedBuffer = await sharpObj.jpeg({ quality }).toBuffer();
        }
        else {
            optimizedBuffer = await sharpObj.png().toBuffer();
        }
        // Deduct coins & increment count in Firestore
        const updateData = {
            bannerGenerationsCount: firestore_1.FieldValue.increment(1)
        };
        if (!isFree) {
            updateData.coins = firestore_1.FieldValue.increment(-cost);
        }
        await userRef.update(updateData);
        const mimeType = exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
        res.json({
            success: true,
            base64: optimizedBuffer.toString('base64'),
            mimeType,
            newCoins: isFree ? currentCoins : currentCoins - cost,
            newGenerationsCount: generationsCount + 1
        });
    }
    catch (err) {
        console.error("Banner generation error:", err);
        res.status(500).json({ error: err.message || "Failed to generate banner" });
    }
});
exports.generateOgImage = (0, https_1.onRequest)({
    memory: "512MiB",
    timeoutSeconds: 30,
    cors: true,
    invoker: "public"
}, async (req, res) => {
    const bgUrl = req.query.bg;
    const text = req.query.text;
    if (!bgUrl || !text) {
        res.status(400).send("Missing bg or text query parameters");
        return;
    }
    try {
        const sharp = require("sharp");
        // Fetch background image
        const bgRes = await fetch(bgUrl);
        if (!bgRes.ok) {
            throw new Error(`Failed to fetch background image: ${bgRes.statusText}`);
        }
        const bgBuffer = await bgRes.arrayBuffer();
        // Standard OG size
        const width = 1200;
        const height = 630;
        // Safely escape text for SVG
        const safeText = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        // Calculate a dynamic font size to prevent text overflow for long holiday names
        // 1100px safe width / (~0.8 width-to-height char ratio for bold Arial). Max 80px, Min 35px.
        const fontSize = Math.max(35, Math.min(80, Math.floor(1100 / (safeText.length * 0.8))));
        // Add text exactly in the center with a very strong, clean drop shadow to make it pop
        const svgOverlay = `
      <svg width="${width}" height="${height}">
        <style>
          .title {
            fill: #ffffff;
            font-size: ${fontSize}px;
            font-family: 'Arial', sans-serif;
            font-weight: 900;
            text-anchor: middle;
            text-shadow: 0px 4px 12px rgba(0,0,0,0.9), 0px 2px 4px rgba(0,0,0,0.7), 0px 8px 24px rgba(0,0,0,0.5);
            letter-spacing: 2px;
          }
        </style>
        <!-- Optional: A very subtle dark overlay over the entire image to ensure white text always pops -->
        <rect width="${width}" height="${height}" fill="rgba(0,0,0,0.2)" />
        <text x="50%" y="55%" class="title">${safeText.toUpperCase()}</text>
      </svg>
    `;
        // Composite using sharp
        const resultBuffer = await sharp(Buffer.from(bgBuffer))
            .resize(width, height, { fit: 'cover', position: 'centre' })
            .composite([{
                input: Buffer.from(svgOverlay),
                blend: 'over'
            }])
            .jpeg({ quality: 85 })
            .toBuffer();
        res.set('Content-Type', 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=86400, s-maxage=86400');
        res.send(resultBuffer);
    }
    catch (err) {
        console.error("OG Image generation error:", err);
        res.status(500).send("Error generating image: " + err.message);
    }
});
exports.sendTestPushNotification = (0, https_1.onRequest)({
    memory: "256MiB",
    invoker: "public",
    cors: true
}, async (req, res) => {
    const { token, title, body } = req.body;
    if (!token || !title || !body) {
        res.status(400).send("Missing token, title, or body parameters");
        return;
    }
    try {
        const message = {
            token,
            notification: {
                title,
                body
            },
            webpush: {
                notification: {
                    icon: 'https://nationaldayquest.com/logo_transparent_mobile.png'
                }
            }
        };
        const response = await (0, messaging_1.getMessaging)().send(message);
        console.log("Successfully sent test push message:", response);
        res.status(200).send({ success: true, response });
    }
    catch (err) {
        console.error("Error sending test push notification:", err);
        res.status(500).send("Error sending test push: " + err.message);
    }
});
//# sourceMappingURL=index.js.map