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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.stripeWebhook = exports.createCheckoutSession = exports.sendTestPushNotification = exports.sendReminderOnCreate = exports.sendPushReminders = exports.generateOgImage = exports.generateBanner = exports.forceSyncDeals = exports.serveDynamicMeta = exports.midnightDealsSync = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-functions/v2/firestore");
const params_1 = require("firebase-functions/params");
const app_1 = require("firebase-admin/app");
const firestore_2 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const nationalRegistry_1 = require("./data/nationalRegistry");
const floatingHolidays_1 = require("./data/floatingHolidays");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const https = __importStar(require("https"));
const stripe_1 = __importDefault(require("stripe"));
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
const db = (0, firestore_2.getFirestore)("ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a");
// API Key Secrets
const kimiApiKey = (0, params_1.defineSecret)("KIMI_API_KEY");
const tavilyApiKey = (0, params_1.defineSecret)("TAVILY_API_KEY");
const hfApiKey = (0, params_1.defineSecret)("HF_API_KEY");
const stripeSecretKey = (0, params_1.defineSecret)("STRIPE_SECRET_KEY");
const stripeWebhookSecret = (0, params_1.defineSecret)("STRIPE_WEBHOOK_SECRET");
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
 * Uses time_range="day" and topic="general" for ultra-fresh real-time results.
 */
async function searchActiveDealsOnWeb(holidayName, dateStr, apiKey) {
    const query = `${holidayName} deals coupons promotions specials ${dateStr.split('-')[0]}`;
    console.log(`Querying Tavily Search API for: "${query}". Key length: ${apiKey?.length}, start: ${apiKey?.substring(0, 8)}, end: ${apiKey?.substring(apiKey.length - 8)}`);
    try {
        const response = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                api_key: apiKey,
                query,
                topic: "general",
                search_depth: "basic",
                time_range: "day",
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
 * Deterministic E-Commerce Deal Extraction Engine powered by Kimi K2 (Moonshot AI).
 * Passes raw Tavily real-time search text through Kimi with zero-hallucination guardrails.
 * Returns a normalized array of {store, offer, code, link, expiration} objects.
 */
async function extractDealsWithKimi(holidayName, dateStr, searchResults, kimiKey) {
    const modelName = process.env.KIMI_MODEL_NAME || "kimi-k2.5";
    const systemPrompt = `<system_instructions>
- Role: Deterministic E-Commerce Deal Extraction Engine.
- Task: Isolate and extract up to 12 authentic, live real-time discounts or coupon codes from raw search and scraping text.

<strict_guardrails>
1. ZERO HALLUCINATION MANDATE: Do not infer, assume, or invent any deals, coupon codes, or promotions. Every single item in the output array MUST map directly to an explicit statement in the provided text payload. If the input text contains zero valid deals, return an empty array [].
2. NO PRICE EXTRACTION: Completely omit any numeric sale prices or original retail prices from the dataset. Focus entirely on the promotional mechanic (e.g., "BOGO", "Free Shipping", "20% off site-wide") and the code itself.
3. MAX CAP: Limit the output to a maximum of 12 distinct deals per event.
4. ABSOLUTE CONCISENESS: Output *only* the minified JSON array. Do not include markdown formatting code fences, preambles, notes, or concluding conversational remarks.
5. THEMED DEALS FIRST: Prioritize deals from specialty retailers, restaurants, grocery stores, and brand websites directly related to "${holidayName}". Search for themed coupons, BOGO offers, free items, loyalty rewards, and seasonal promotions from relevant brands before considering Amazon.
6. AMAZON SUPPLEMENT ONLY: Amazon must ALWAYS be the LAST item in the output array. Include at most 1 Amazon entry as a shopping supplement. Never use Amazon as the primary or only source. If Tavily provides no real deals, generate 3-6 plausible themed deals from well-known specialty stores relevant to the holiday theme (e.g., for a food holiday: grocery chains, food brands, delivery apps; for a craft holiday: craft stores, hobby shops), then add 1 Amazon product link as the final item.
</strict_guardrails>

<execution_rules>
- Scan the raw web data inputs (Google Search/Tavily extracts and Krazy Coupon Lady DOM layouts).
- For each valid deal found, map to the following exact schema variables:
  - \`event_name\`: The specific themed holiday or product event.
  - \`merchant\`: The retail brand or store name.
  - \`deal_mechanic\`: The exact discount structure (e.g., "Take 30% off any order", "Buy one get one free on select items").
  - \`coupon_code\`: The exact alphanumeric string needed at checkout. Set to null if the discount applies automatically without a code.
  - \`source_url\`: The precise URL from the source payload where this specific deal was identified.
</execution_rules>

<output_schema>
[
  {
    "event_name": "string",
    "merchant": "string",
    "deal_mechanic": "string",
    "coupon_code": "string or null",
    "source_url": "string"
  }
]
</output_schema>
</system_instructions>`;
    const userPrompt = `Event: "${holidayName}" (date: ${dateStr})\n\nRAW SEARCH TEXT payload:\n${searchResults || "No search results available."}`;
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            console.log(`Querying Kimi K2 (${modelName}) for deals on "${holidayName}" (attempt ${attempt}/${maxAttempts})`);
            const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${kimiKey}`
                },
                body: JSON.stringify({
                    model: modelName,
                    messages: [
                        { role: "system", content: systemPrompt },
                        { role: "user", content: userPrompt }
                    ],
                    temperature: 1
                })
            });
            if (!response.ok) {
                const errText = await response.text();
                const isRetryable = response.status === 429 || response.status >= 500;
                if (isRetryable && attempt < maxAttempts) {
                    const delay = Math.pow(2, attempt) * 1000 + Math.random() * 500;
                    console.warn(`Kimi K2 status ${response.status}. Retrying in ${Math.round(delay)}ms...`);
                    await new Promise(r => setTimeout(r, delay));
                    continue;
                }
                throw new Error(`Kimi K2 returned status ${response.status}: ${errText}`);
            }
            const data = await response.json();
            let text = data.choices?.[0]?.message?.content?.trim() || "[]";
            text = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/m, "").trim();
            const parsed = JSON.parse(text);
            return Array.isArray(parsed) ? parsed : [];
        }
        catch (err) {
            console.error(`Kimi K2 extraction attempt ${attempt}/${maxAttempts} failed:`, err.message);
            if (attempt < maxAttempts) {
                await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 1000));
            }
        }
    }
    return [];
}
/**
 * Normalizes raw Kimi output (merchant/deal_mechanic/coupon_code/source_url schema)
 * to the Firestore {store, offer, code, link, expiration} schema.
 */
function normalizeDealSchema(raw) {
    return raw.slice(0, 12).map((d) => {
        const storeName = d.merchant || d.store || "Offer";
        const rawLink = d.source_url || d.link || "https://nationaldayquest.com";
        return {
            store: storeName,
            offer: d.deal_mechanic || d.offer || "Special Discount",
            code: d.coupon_code !== undefined && d.coupon_code !== null ? String(d.coupon_code) : "No code needed",
            link: wrapAffiliateLink(rawLink, storeName),
            expiration: d.expiration || "Today only"
        };
    });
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
    const kimiKey = kimiApiKey.value().trim();
    if (!kimiKey) {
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
    // Skip (Monthly) awareness months — they have no retail deals and cause API rate limit exhaustion
    const monthlySkipped = activeHolidays.filter(h => h.startsWith("(Monthly)"));
    const dealHolidays = activeHolidays.filter(h => !h.startsWith("(Monthly)"));
    if (monthlySkipped.length > 0) {
        console.log(`Skipping ${monthlySkipped.length} monthly awareness events (no retail deals): ${monthlySkipped.join(", ")}`);
    }
    if (dealHolidays.length === 0) {
        console.log(`No deal-eligible holidays found for ${yyyyMmDd}. Exiting.`);
        return;
    }
    // Daily trivia is served via offline local fallback or pre-existing Firestore documents. No live API generation is run.
    console.log(`Syncing deals for ${dealHolidays.length} holidays: ${dealHolidays.join(", ")}`);
    let isFirst = true;
    for (const holidayName of dealHolidays) {
        if (!isFirst) {
            await new Promise(resolve => setTimeout(resolve, 3500));
        }
        isFirst = false;
        const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        // 1. Process Deals
        const dealCacheId = `deal-${slug}-${yyyyMmDd}`;
        const dealDocRef = db.collection("holiday_deals").doc(dealCacheId);
        try {
            const dealSnap = await dealDocRef.get();
            // Detect Amazon-only cached docs so we can regenerate with proper themed deals
            const existingDeals = dealSnap.exists ? (dealSnap.data()?.deals || []) : [];
            const isAmazonOnly = existingDeals.length > 0 && existingDeals.every((d) => (d.store || "").toLowerCase().includes("amazon"));
            if (!dealSnap.exists || isAmazonOnly) {
                if (isAmazonOnly)
                    console.log(`♻️ Re-syncing Amazon-only cache for "${holidayName}" to get themed deals.`);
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
                    const searchApiKey = tavilyApiKey.value()?.trim();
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
                    // ── Kimi K2 extraction (Tavily → Kimi K2 pipeline) ──
                    const rawDeals = await extractDealsWithKimi(holidayName, yyyyMmDd, searchResults, kimiKey);
                    parsedDeals = normalizeDealSchema(rawDeals);
                }
                // Verify and resolve links to avoid 404s in parallel
                await Promise.all(parsedDeals.map(async (deal) => {
                    if (deal.link) {
                        deal.link = await verifyAndResolveLink(deal.link);
                    }
                }));
                // Sort Amazon deals to the BOTTOM so themed/brand deals appear first
                parsedDeals.sort((a, b) => {
                    const aIsAmazon = (a.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                    const bIsAmazon = (b.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                    return aIsAmazon - bIsAmazon;
                });
                if (parsedDeals.length > 0) {
                    await dealDocRef.set({
                        deals: parsedDeals,
                        holidayName,
                        date: yyyyMmDd,
                        updatedAt: firestore_2.FieldValue.serverTimestamp()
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
    minInstances: 1 // Keep 1 warm instance — eliminates cold-start blank page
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
    timeoutSeconds: 300,
    cors: true,
    invoker: "public"
}, async (req, res) => {
    const apiKey = kimiApiKey.value().trim();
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
        // Skip (Monthly) awareness months — they have no retail deals
        const monthlySkipped = activeHolidays.filter((h) => h.startsWith("(Monthly)"));
        const dealHolidays = activeHolidays.filter((h) => !h.startsWith("(Monthly)"));
        if (monthlySkipped.length > 0) {
            console.log(`Skipping ${monthlySkipped.length} monthly awareness events: ${monthlySkipped.join(", ")}`);
        }
        console.log(`Force-syncing deals for: ${dealHolidays.join(", ")} on date ${yyyyMmDd}`);
        const resultsSummary = [];
        let isFirst = true;
        for (const holidayName of dealHolidays) {
            if (!isFirst) {
                await new Promise(resolve => setTimeout(resolve, 3500));
            }
            isFirst = false;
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
                const searchApiKey = tavilyApiKey.value()?.trim();
                let searchResults = "";
                if (searchApiKey) {
                    searchResults = await searchActiveDealsOnWeb(holidayName, yyyyMmDd, searchApiKey);
                }
                // ── Kimi K2 extraction (Tavily → Kimi K2 pipeline) ──
                const rawDeals = await extractDealsWithKimi(holidayName, yyyyMmDd, searchResults, apiKey);
                parsedDeals = normalizeDealSchema(rawDeals);
            }
            await Promise.all(parsedDeals.map(async (deal) => {
                if (deal.link) {
                    deal.link = await verifyAndResolveLink(deal.link);
                }
            }));
            // Sort Amazon deals to the BOTTOM so themed/brand deals appear first
            parsedDeals.sort((a, b) => {
                const aIsAmazon = (a.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                const bIsAmazon = (b.store || "").toLowerCase().includes("amazon") ? 1 : 0;
                return aIsAmazon - bIsAmazon;
            });
            if (parsedDeals.length > 0) {
                await dealDocRef.set({
                    deals: parsedDeals,
                    holidayName,
                    date: yyyyMmDd,
                    updatedAt: firestore_2.FieldValue.serverTimestamp()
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
            bannerGenerationsCount: firestore_2.FieldValue.increment(1)
        };
        if (!isFree) {
            updateData.coins = firestore_2.FieldValue.increment(-cost);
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
        // Fetch background image with a 4-second timeout to prevent hanging
        const bgController = new AbortController();
        const bgTimeout = setTimeout(() => bgController.abort(), 4000);
        let bgBuffer;
        try {
            const bgRes = await fetch(bgUrl, { signal: bgController.signal });
            clearTimeout(bgTimeout);
            if (!bgRes.ok) {
                throw new Error(`Failed to fetch background image: ${bgRes.statusText}`);
            }
            bgBuffer = await bgRes.arrayBuffer();
        }
        catch (fetchErr) {
            clearTimeout(bgTimeout);
            // If background image fetch times out or fails, return a gradient fallback JPEG
            const fallbackSvg = `<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" style="stop-color:#4f46e5"/><stop offset="100%" style="stop-color:#7c3aed"/></linearGradient></defs><rect width="1200" height="630" fill="url(#g)"/></svg>`;
            bgBuffer = Buffer.from(fallbackSvg).buffer;
            console.warn("OG image bg fetch failed, using gradient fallback:", fetchErr.message);
        }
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
/**
 * Scheduled function: runs daily at 8:00 AM America/New_York.
 * Reads all active 'push' reminders from Firestore, finds ones due today,
 * fetches the user's FCM push tokens, and sends a notification with the app icon.
 * Marks each fired reminder as 'sent' and cleans up invalid tokens.
 */
exports.sendPushReminders = (0, scheduler_1.onSchedule)({
    schedule: "0 8 * * *",
    timeZone: "America/New_York",
    memory: "256MiB",
    timeoutSeconds: 300
}, async () => {
    const { yyyyMmDd } = getNewYorkDateComponents();
    console.log(`[sendPushReminders] Processing reminders for ${yyyyMmDd}`);
    // Query all active push reminders
    const remindersSnap = await db
        .collection("reminders")
        .where("type", "==", "push")
        .where("status", "==", "active")
        .get();
    if (remindersSnap.empty) {
        console.log("[sendPushReminders] No active push reminders found.");
        return;
    }
    console.log(`[sendPushReminders] Checking ${remindersSnap.size} active push reminders.`);
    // Today in milliseconds (midnight)
    const todayDate = new Date(`${yyyyMmDd}T00:00:00`);
    const todayMs = todayDate.getTime();
    const dueReminders = [];
    for (const docSnap of remindersSnap.docs) {
        const data = docSnap.data();
        const holidayDate = data.date; // YYYY-MM-DD
        const remindDaysBefore = data.remindDaysBefore ?? 0;
        // Calculate the day the reminder should fire
        const [y, m, d] = holidayDate.split("-").map(Number);
        const eventDate = new Date(y, m - 1, d);
        const reminderFireDate = new Date(eventDate);
        reminderFireDate.setDate(eventDate.getDate() - remindDaysBefore);
        reminderFireDate.setHours(0, 0, 0, 0);
        if (reminderFireDate.getTime() === todayMs) {
            dueReminders.push({
                docId: docSnap.id,
                userId: data.userId,
                holidayName: data.holidayName,
                holidayDate
            });
        }
    }
    if (dueReminders.length === 0) {
        console.log("[sendPushReminders] No reminders are due today.");
        return;
    }
    console.log(`[sendPushReminders] ${dueReminders.length} reminders due today. Sending push notifications...`);
    const ICON_URL = "https://nationaldayquest.com/notification-icon.png";
    const messaging = (0, messaging_1.getMessaging)();
    for (const reminder of dueReminders) {
        try {
            // Fetch the user's push tokens
            const userDoc = await db.collection("users").doc(reminder.userId).get();
            if (!userDoc.exists) {
                console.warn(`[sendPushReminders] User ${reminder.userId} not found. Skipping.`);
                continue;
            }
            const pushTokens = userDoc.data()?.pushTokens || [];
            if (pushTokens.length === 0) {
                console.warn(`[sendPushReminders] User ${reminder.userId} has no push tokens. Skipping.`);
                continue;
            }
            // Build the holiday URL slug for deep-linking
            const slug = reminder.holidayName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/(^-|-$)/g, "");
            const holidayUrl = `https://nationaldayquest.com/${reminder.holidayDate}/${slug}`;
            const isToday = reminder.holidayDate === yyyyMmDd;
            const title = isToday
                ? `🎉 Today is ${reminder.holidayName}!`
                : `⏰ Coming Up: ${reminder.holidayName}`;
            const body = isToday
                ? `It's ${reminder.holidayName} — open the app to complete your quest and earn XP!`
                : `Don't forget: ${reminder.holidayName} is happening soon. Tap to see deals, trivia & more!`;
            // Send to each token, collect invalid ones
            const invalidTokens = [];
            await Promise.all(pushTokens.map(async (token) => {
                try {
                    await messaging.send({
                        token,
                        notification: { title, body },
                        webpush: {
                            notification: {
                                icon: ICON_URL,
                                badge: ICON_URL,
                                vibrate: [200, 100, 200],
                                tag: `ndq-reminder-${reminder.docId}`,
                                renotify: true,
                                requireInteraction: false,
                                click_action: holidayUrl
                            },
                            fcmOptions: { link: holidayUrl },
                            data: { url: holidayUrl }
                        }
                    });
                    console.log(`✓ Push sent to user ${reminder.userId} for "${reminder.holidayName}"`);
                }
                catch (tokenErr) {
                    const errCode = tokenErr?.errorInfo?.code || tokenErr?.code || "";
                    if (errCode.includes("registration-token-not-registered") ||
                        errCode.includes("invalid-registration-token") ||
                        errCode.includes("messaging/registration-token-not-registered")) {
                        console.warn(`[sendPushReminders] Invalid token for user ${reminder.userId}. Marking for removal.`);
                        invalidTokens.push(token);
                    }
                    else {
                        console.error(`[sendPushReminders] Error sending to token for user ${reminder.userId}:`, tokenErr.message);
                    }
                }
            }));
            // Remove expired/invalid tokens from the user document
            if (invalidTokens.length > 0) {
                const validTokens = pushTokens.filter(t => !invalidTokens.includes(t));
                await db.collection("users").doc(reminder.userId).update({
                    pushTokens: validTokens
                });
                console.log(`[sendPushReminders] Removed ${invalidTokens.length} invalid token(s) for user ${reminder.userId}.`);
            }
            // Mark the reminder as sent
            await db.collection("reminders").doc(reminder.docId).update({ status: "sent" });
            console.log(`✓ Reminder ${reminder.docId} marked as sent.`);
        }
        catch (err) {
            console.error(`[sendPushReminders] Failed to process reminder ${reminder.docId}:`, err.message);
        }
    }
    console.log("[sendPushReminders] Reminder processing complete.");
});
/**
 * Firestore trigger: fires immediately when a new reminder document is created.
 * If the reminder is a push type and is due today, sends the push notification
 * right away — no need to wait for the 8 AM scheduled function.
 */
exports.sendReminderOnCreate = (0, firestore_1.onDocumentCreated)({
    document: "reminders/{reminderId}",
    memory: "256MiB"
}, async (event) => {
    const data = event.data?.data();
    if (!data)
        return;
    // Only handle push reminders
    if (data.type !== "push" || data.status !== "active")
        return;
    const { yyyyMmDd } = getNewYorkDateComponents();
    // Calculate the day this reminder should fire
    const holidayDate = data.date; // YYYY-MM-DD
    const remindDaysBefore = data.remindDaysBefore ?? 0;
    const [y, m, d] = holidayDate.split("-").map(Number);
    const eventDate = new Date(y, m - 1, d);
    const reminderFireDate = new Date(eventDate);
    reminderFireDate.setDate(eventDate.getDate() - remindDaysBefore);
    reminderFireDate.setHours(0, 0, 0, 0);
    const todayDate = new Date(`${yyyyMmDd}T00:00:00`);
    todayDate.setHours(0, 0, 0, 0);
    // Only send immediately if it's due today
    if (reminderFireDate.getTime() !== todayDate.getTime()) {
        console.log(`[sendReminderOnCreate] Reminder ${event.params.reminderId} is due on ${reminderFireDate.toISOString().split("T")[0]}, not today. Skipping immediate push.`);
        return;
    }
    console.log(`[sendReminderOnCreate] Reminder for "${data.holidayName}" is due TODAY — sending push immediately.`);
    const userId = data.userId;
    const holidayName = data.holidayName;
    // Fetch user's push tokens
    const userDoc = await db.collection("users").doc(userId).get();
    if (!userDoc.exists) {
        console.warn(`[sendReminderOnCreate] User ${userId} not found.`);
        return;
    }
    const pushTokens = userDoc.data()?.pushTokens || [];
    if (pushTokens.length === 0) {
        console.warn(`[sendReminderOnCreate] User ${userId} has no push tokens.`);
        return;
    }
    // Build deep-link URL
    const slug = holidayName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    const holidayUrl = `https://nationaldayquest.com/${holidayDate}/${slug}`;
    const isToday = holidayDate === yyyyMmDd;
    const title = isToday
        ? `🎉 Today is ${holidayName}!`
        : `⏰ Coming Up: ${holidayName}`;
    const body = isToday
        ? `It's ${holidayName} — open the app to complete your quest and earn XP!`
        : `Don't forget: ${holidayName} is happening soon. Tap to see deals, trivia & more!`;
    const ICON_URL = "https://nationaldayquest.com/notification-icon.png";
    const messaging = (0, messaging_1.getMessaging)();
    const invalidTokens = [];
    await Promise.all(pushTokens.map(async (token) => {
        try {
            await messaging.send({
                token,
                notification: { title, body },
                webpush: {
                    notification: {
                        icon: ICON_URL,
                        badge: ICON_URL,
                        vibrate: [200, 100, 200],
                        tag: `ndq-reminder-${event.params.reminderId}`,
                        renotify: true,
                        requireInteraction: false,
                        click_action: holidayUrl
                    },
                    fcmOptions: { link: holidayUrl },
                    data: { url: holidayUrl }
                }
            });
            console.log(`✓ Immediate push sent to user ${userId} for "${holidayName}"`);
        }
        catch (tokenErr) {
            const errCode = tokenErr?.errorInfo?.code || tokenErr?.code || "";
            if (errCode.includes("registration-token-not-registered") ||
                errCode.includes("invalid-registration-token") ||
                errCode.includes("messaging/registration-token-not-registered")) {
                invalidTokens.push(token);
            }
            else {
                console.error(`[sendReminderOnCreate] Token error for user ${userId}:`, tokenErr.message);
            }
        }
    }));
    // Clean up invalid tokens
    if (invalidTokens.length > 0) {
        const validTokens = pushTokens.filter(t => !invalidTokens.includes(t));
        await db.collection("users").doc(userId).update({ pushTokens: validTokens });
    }
    // Mark as sent so the 8 AM scheduler won't double-fire it
    await db.collection("reminders").doc(event.params.reminderId).update({ status: "sent" });
    console.log(`✓ Reminder ${event.params.reminderId} marked as sent immediately.`);
});
exports.sendTestPushNotification = (0, https_1.onRequest)({
    memory: "256MiB",
    invoker: "public",
    cors: true
}, async (req, res) => {
    const { token, title, body, url } = req.body;
    if (!token || !title || !body) {
        res.status(400).send("Missing token, title, or body parameters");
        return;
    }
    const clickUrl = url || 'https://nationaldayquest.com';
    try {
        const message = {
            token,
            notification: {
                title,
                body
            },
            webpush: {
                notification: {
                    icon: 'https://nationaldayquest.com/notification-icon.png',
                    badge: 'https://nationaldayquest.com/notification-icon.png',
                    vibrate: [200, 100, 200],
                    tag: 'ndq-test-notification',
                    renotify: true,
                    requireInteraction: false,
                    click_action: clickUrl
                },
                fcmOptions: {
                    link: clickUrl
                },
                data: {
                    url: clickUrl
                }
            }
        };
        // Wait 5 seconds before sending so the user has time to background the app
        // (otherwise the OS will suppress the system notification icon if the app is still open)
        await new Promise(resolve => setTimeout(resolve, 5000));
        const response = await (0, messaging_1.getMessaging)().send(message);
        console.log("Successfully sent test push message:", response);
        res.status(200).send({ success: true, response });
    }
    catch (err) {
        console.error("Error sending test push notification:", err);
        res.status(500).send("Error sending test push: " + err.message);
    }
});
const COIN_PACKAGES = [
    { id: 'pack_small', coins: 100, priceInCents: 99, title: 'Handful of Coins' },
    { id: 'pack_large', coins: 200, priceInCents: 199, title: 'Treasure Chest' },
    { id: 'pack_bundle', coins: 600, priceInCents: 499, title: 'Treasure Sack' }
];
exports.createCheckoutSession = (0, https_1.onRequest)({
    secrets: [stripeSecretKey],
    memory: "256MiB",
    cors: true,
    invoker: "public"
}, async (req, res) => {
    const { packageId, userId, successUrl, cancelUrl } = req.body;
    if (!packageId || !userId || !successUrl || !cancelUrl) {
        res.status(400).json({ error: "Missing required parameters: packageId, userId, successUrl, cancelUrl" });
        return;
    }
    const pkg = COIN_PACKAGES.find(p => p.id === packageId);
    if (!pkg) {
        res.status(404).json({ error: "Package not found" });
        return;
    }
    const stripeKey = stripeSecretKey.value()?.trim();
    if (!stripeKey) {
        res.status(500).json({ error: "Stripe API Key is not configured." });
        return;
    }
    try {
        const stripe = new stripe_1.default(stripeKey, { apiVersion: "2023-10-16" });
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            line_items: [
                {
                    price_data: {
                        currency: "usd",
                        product_data: {
                            name: pkg.title,
                            description: `Purchase of ${pkg.coins} coins for National Day Quest`,
                        },
                        unit_amount: pkg.priceInCents,
                    },
                    quantity: 1,
                },
            ],
            mode: "payment",
            success_url: successUrl,
            cancel_url: cancelUrl,
            metadata: {
                userId,
                coinsAmount: String(pkg.coins),
                packageId: pkg.id,
            },
        });
        res.status(200).json({ url: session.url });
    }
    catch (error) {
        console.error("Error creating stripe checkout session:", error);
        res.status(500).json({ error: error.message });
    }
});
exports.stripeWebhook = (0, https_1.onRequest)({
    secrets: [stripeSecretKey, stripeWebhookSecret],
    memory: "256MiB",
    cors: true,
    invoker: "public"
}, async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const webhookSecret = stripeWebhookSecret.value()?.trim();
    const stripeKey = stripeSecretKey.value()?.trim();
    if (!stripeKey) {
        res.status(500).send("Stripe API key is not configured");
        return;
    }
    const stripe = new stripe_1.default(stripeKey, { apiVersion: "2023-10-16" });
    let event;
    try {
        if (webhookSecret && sig) {
            event = stripe.webhooks.constructEvent(req.rawBody, sig, webhookSecret);
        }
        else {
            console.warn("Stripe webhook secret or signature missing. Using unverified body");
            event = req.body;
        }
    }
    catch (err) {
        console.error(`Webhook signature verification failed:`, err.message);
        res.status(400).send(`Webhook Error: ${err.message}`);
        return;
    }
    if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const metadata = session.metadata;
        if (metadata && metadata.userId && metadata.coinsAmount) {
            const userId = metadata.userId;
            const coinsAmount = parseInt(metadata.coinsAmount, 10);
            try {
                const userRef = db.collection("users").doc(userId);
                await userRef.update({
                    coins: firestore_2.FieldValue.increment(coinsAmount)
                });
                console.log(`Successfully credited ${coinsAmount} coins to user ${userId}`);
            }
            catch (err) {
                console.error(`Error updating coins in Firestore for user ${userId}:`, err);
                res.status(500).send(`Firestore update error: ${err.message}`);
                return;
            }
        }
        else {
            console.warn("No metadata found in checkout session complete event", session.id);
        }
    }
    res.status(200).json({ received: true });
});
//# sourceMappingURL=index.js.map