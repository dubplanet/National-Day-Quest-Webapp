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
const db = (0, firestore_1.getFirestore)();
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
 * Verifies a URL by making a GET request. If it returns 404, falls back to the origin/domain.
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
        const id = setTimeout(() => controller.abort(), 3000); // 3 seconds timeout
        console.log(`Checking link availability: ${cleanUrl}`);
        const response = await fetch(cleanUrl, {
            method: "GET",
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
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
 * Helper to query Kimi K2.6 API with system and user messages.
 */
async function queryKimi(apiKey, systemMessage, userPrompt) {
    const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: "kimi-k2.6",
            messages: [
                { role: "system", content: systemMessage },
                { role: "user", content: userPrompt }
            ],
            temperature: 1
        })
    });
    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Kimi API returned status ${response.status}: ${errText}`);
    }
    const data = await response.json();
    return data.choices?.[0]?.message?.content || "";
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
    // Generate and cache daily trivia question for the primary holiday of the day
    const mainHolidayName = activeHolidays[0];
    const triviaDocRef = db.collection("daily_trivia").doc(yyyyMmDd);
    try {
        const triviaSnap = await triviaDocRef.get();
        if (!triviaSnap.exists) {
            console.log(`Querying Kimi K2.6 API to generate daily trivia for: "${mainHolidayName}"`);
            const triviaPrompt = `Role: Expert Quizmaster & Historian.
Objective: Generate a multiple-choice trivia question about the holiday "${mainHolidayName}" (date: ${yyyyMmDd}).

The question must have exactly 3 options. One of the options must be correct, and the other two must be incorrect but highly plausible.
Ensure the question is fun, informative, and focuses on historical origins or interesting facts about "${mainHolidayName}".

Return your response strictly as a JSON object matching the following schema. Do not wrap in markdown code blocks or add additional text:
{
  "question": "Trivia question text?",
  "options": ["Option A", "Option B", "Option C"],
  "correctIndex": 0
}`;
            const triviaResponse = await fetch("https://api.moonshot.ai/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: "kimi-k2.6",
                    messages: [
                        {
                            role: "system",
                            content: "You are an expert QA and SEO automation assistant. You must respond with a raw JSON object matching the requested schema."
                        },
                        {
                            role: "user",
                            content: triviaPrompt
                        }
                    ],
                    temperature: 1
                })
            });
            if (triviaResponse.ok) {
                const triviaData = await triviaResponse.json();
                let triviaText = triviaData.choices?.[0]?.message?.content || "{}";
                triviaText = triviaText.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
                const parsedTrivia = JSON.parse(triviaText);
                if (parsedTrivia.question && Array.isArray(parsedTrivia.options) && parsedTrivia.options.length === 3 && typeof parsedTrivia.correctIndex === 'number') {
                    await triviaDocRef.set({
                        question: parsedTrivia.question,
                        options: parsedTrivia.options,
                        correctIndex: parsedTrivia.correctIndex,
                        holidayName: mainHolidayName,
                        date: yyyyMmDd,
                        updatedAt: firestore_1.FieldValue.serverTimestamp()
                    });
                    console.log(`✓ Successfully generated and cached daily trivia for "${mainHolidayName}".`);
                }
                else {
                    console.warn("⚠ Generated trivia did not match required schema.");
                }
            }
            else {
                const errText = await triviaResponse.text();
                console.warn(`❌ Kimi API trivia request failed with status ${triviaResponse.status}: ${errText}`);
            }
        }
        else {
            console.log(`Daily trivia for ${yyyyMmDd} already cached. Skipping.`);
        }
    }
    catch (triviaErr) {
        console.error("❌ Failed to generate daily trivia:", triviaErr.message);
    }
    console.log(`Syncing content for ${activeHolidays.length} active holidays: ${activeHolidays.join(", ")}`);
    for (const holidayName of activeHolidays) {
        const slug = holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        // 1. Process Deals
        const dealCacheId = `deal-${slug}-${yyyyMmDd}`;
        const dealDocRef = db.collection("holiday_deals").doc(dealCacheId);
        try {
            const dealSnap = await dealDocRef.get();
            if (!dealSnap.exists) {
                console.log(`Querying Kimi K2.6 API for deals on holiday: "${holidayName}"`);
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
                        model: "kimi-k2.6",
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
                // Verify and resolve links to avoid 404s
                for (const deal of parsedDeals) {
                    if (deal.link) {
                        deal.link = await verifyAndResolveLink(deal.link);
                    }
                }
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
        // 2. Process Facts
        const factCacheId = `fact-${slug}`;
        const factDocRef = db.collection("holiday_facts").doc(factCacheId);
        try {
            const factSnap = await factDocRef.get();
            if (!factSnap.exists) {
                console.log(`Querying Kimi K2.6 API to generate fact for: "${holidayName}"`);
                const systemMessage = "You are an expert QA and SEO automation assistant. You must respond with a professional and factual explanation of the holiday.";
                const userPrompt = `Provide 2-3 strictly factual sentences explaining "${holidayName}". Focus on its history and origin. Do not use markdown like ## or **. Keep it clear and professional. Just the facts.`;
                const factText = (await queryKimi(apiKey, systemMessage, userPrompt)).trim();
                if (factText) {
                    await factDocRef.set({
                        text: factText,
                        holiday: holidayName,
                        updatedAt: firestore_1.FieldValue.serverTimestamp()
                    });
                    console.log(`✓ Successfully generated and cached fact for "${holidayName}".`);
                }
            }
            else {
                console.log(`Fact for "${holidayName}" already cached. Skipping.`);
            }
        }
        catch (factErr) {
            console.error(`❌ Failed to sync fact for "${holidayName}":`, factErr.message);
        }
        // 3. Process History
        const historyCacheId = `history-${slug}`;
        const historyDocRef = db.collection("holiday_history").doc(historyCacheId);
        try {
            const historySnap = await historyDocRef.get();
            if (!historySnap.exists) {
                console.log(`Querying Kimi K2.6 API to generate history for: "${holidayName}"`);
                const systemMessage = "You are an expert Research Historian & Technical SEO Writer. You must respond with a raw markdown text structured using ONLY H2 tags (##) for logical hierarchy. Do not use H1, and do not use Quest or Seeker terminology.";
                const userPrompt = `Role: Expert Research Historian & Technical SEO Writer.
Objective: Generate 300+ words of strictly factual, high-authority content for "${holidayName}" history.

1. Structural Requirements
- Target Word Count: 300–350 words.
- Headings: Use ONLY H2 tags (##) for logical data hierarchy. Do NOT use H1.
- Tone: Objective, scholarly, and encyclopedic. 
- Constraint: NO "Quest" terminology, NO "Seeker" greetings, and NO instructional "how-to" advice. Focus entirely on history, data, and established facts.

2. Content Breakdown
- Origins & Founding: Detail the history of how "${holidayName}" was established. Include names, proclamations, the year, and location of the first observance.
- Historical Development: Trace evolution to present. Note legal recognition, changes in classification, and milestones.
- Contemporary Observance & Data: Factual info on modern recognition, statistics, and organizational participation.

3. SEO Rules
- Primary Keywords: Integrate "${holidayName} History", "${holidayName} Facts", and "${yyyyMmDd} National Day" naturally in the first 50 words.
- LSI Keywords: Use "Observance," "Commemoration," "Tradition," "Establishment".
- Formatting: Use short, dense paragraphs. Clean text for minimalist UI.`;
                let historyText = await queryKimi(apiKey, systemMessage, userPrompt);
                historyText = historyText.trim();
                if (historyText.startsWith("```markdown")) {
                    historyText = historyText.substring(11);
                }
                else if (historyText.startsWith("```")) {
                    historyText = historyText.substring(3);
                }
                if (historyText.endsWith("```")) {
                    historyText = historyText.substring(0, historyText.length - 3);
                }
                historyText = historyText.trim();
                if (historyText) {
                    await historyDocRef.set({
                        text: historyText,
                        holiday: holidayName,
                        updatedAt: firestore_1.FieldValue.serverTimestamp()
                    });
                    console.log(`✓ Successfully generated and cached history for "${holidayName}".`);
                }
            }
            else {
                console.log(`History for "${holidayName}" already cached. Skipping.`);
            }
        }
        catch (historyErr) {
            console.error(`❌ Failed to sync history for "${holidayName}":`, historyErr.message);
        }
    }
    console.log("Midnight sync task successfully completed.");
});
//# sourceMappingURL=index.js.map