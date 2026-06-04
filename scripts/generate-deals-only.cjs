const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const apiKey = process.env.KIMI_API_KEY;
if (!apiKey) {
  console.error("KIMI_API_KEY not set");
  process.exit(1);
}

const yyyyMmDd = "2026-05-24";
const holidays = [
  "National Scavenger Hunt Day",
  "National Brother's Day",
  "National Escargot Day"
];

async function verifyAndResolveLink(url) {
  if (!url) return "https://nationaldayquest.com";
  let cleanUrl = url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = `https://${cleanUrl}`;
  let origin = "";
  try { origin = new URL(cleanUrl).origin; } catch { return "https://nationaldayquest.com"; }
  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 4000);
    const response = await fetch(cleanUrl, {
      method: "HEAD", // Use HEAD — no body download, much faster
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
      signal: controller.signal
    });
    clearTimeout(id);
    if (response.status === 404) {
      process.stderr.write(`  ⚠️  404 detected: ${cleanUrl} → falling back to ${origin}\n`);
      return origin;
    }
    return cleanUrl;
  } catch {
    // Timeout or network error — keep original rather than lose the link
    return cleanUrl;
  }
}

async function generateDeals(holidayName) {
  const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}).

REQUIRED OUTPUT SIZE: Generate between 4 and 12 high-quality specific deals. If the holiday is a major national day with many food franchises or retail brands, aim for 12 deals. Otherwise, 4 to 8 deals is sufficient.

THEMATIC RELEVANCE IS MANDATORY: Every single deal MUST be directly relevant to the theme of "${holidayName}". NEVER return generic, unrelated ads.

DATA FORMAT REQUIREMENT - For each deal provide:
  * store: The real brand or merchant name.
  * offer: A descriptive, exciting title of the deal/discount.
  * link: The merchant's main official homepage URL. Use root domain if unsure.
  * code: The active coupon/promo code or "No code needed".
  * expiration: Specific expiration details.

Return your response strictly as a JSON array. Do not wrap in markdown code blocks.`;

  const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "kimi-k2.6",
      messages: [
        { role: "system", content: "You are an expert deals researcher. Respond with a raw JSON array only." },
        { role: "user", content: prompt }
      ],
      temperature: 1
    })
  });

  if (!response.ok) throw new Error(`API error ${response.status}: ${await response.text()}`);
  const data = await response.json();
  let text = (data.choices?.[0]?.message?.content || "[]").replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  let deals = JSON.parse(text);
  if (!Array.isArray(deals)) deals = [];
  deals = deals.slice(0, 12);
  // Verify all links IN PARALLEL — 4s max regardless of number of URLs
  await Promise.all(deals.map(async (d) => {
    if (d.link) d.link = await verifyAndResolveLink(d.link);
  }));
  return deals;
}

async function main() {
  const results = {};
  for (const h of holidays) {
    process.stderr.write(`Generating deals for "${h}"...\n`);
    try {
      const deals = await generateDeals(h);
      process.stderr.write(`✓ Got ${deals.length} deals for "${h}"\n`);
      results[h] = deals;
    } catch (e) {
      process.stderr.write(`❌ Failed for "${h}": ${e.message}\n`);
      results[h] = [];
    }
  }
  // Output clean JSON to stdout for capture
  console.log(JSON.stringify(results, null, 2));
}

main();
