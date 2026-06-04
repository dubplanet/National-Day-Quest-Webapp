const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const dotenv = require('dotenv');
const path = require('path');
const os = require('os');
const fs = require('fs');

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const apiKey = process.env.KIMI_API_KEY;
if (!apiKey) {
  console.error("❌ Error: KIMI_API_KEY is not defined in your .env file!");
  process.exit(1);
}

// Load refresh token from Firebase CLI's local configstore
const firebaseConfigPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
let credential;
try {
  const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
  const tokens = firebaseConfig.tokens;
  if (!tokens || !tokens.refresh_token) {
    throw new Error('No refresh_token found in firebase-tools.json. Please run: npx firebase-tools login');
  }
  credential = admin.credential.refreshToken({
    type: 'authorized_user',
    client_id: tokens.client_id || '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com',
    client_secret: tokens.client_secret || 'j9iVZfS8vu8GGpaJeim9gLZ9',
    refresh_token: tokens.refresh_token
  });
  console.log('✓ Loaded Firebase CLI credentials from configstore.');
} catch (e) {
  console.error('❌ Failed to load Firebase CLI credentials:', e.message);
  process.exit(1);
}

// Initialize Firebase Admin pointing to production database
admin.initializeApp({
  credential,
  projectId: 'my-project-1491456266657'
});

const db = getFirestore('ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a');
const yyyyMmDd = "2026-05-24";
const holidays = [
  "National Scavenger Hunt Day",
  "National Brother's Day",
  "National Escargot Day"
];

async function verifyAndResolveLink(url) {
  if (!url) return "https://nationaldayquest.com";
  let cleanUrl = url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    cleanUrl = `https://${cleanUrl}`;
  }
  
  let origin = "";
  try {
    const parsed = new URL(cleanUrl);
    origin = parsed.origin;
  } catch (e) {
    return "https://nationaldayquest.com";
  }

  try {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), 3000); // 3 seconds timeout
    
    console.log(`Checking link availability: ${cleanUrl}`);
    const response = await fetch(cleanUrl, {
      method: "HEAD",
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
  } catch (err) {
    console.warn(`⚠️ Network check failed for ${cleanUrl} (${err.message}). Keeping original.`);
    return cleanUrl;
  }
}

async function generateDealForHoliday(holidayName) {
  const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}).

REQUIRED OUTPUT SIZE:
- Generate between 4 and 12 high-quality specific deals. If the holiday is a major national day with many food franchises or retail brands, aim for 12 deals. Otherwise, 4 to 8 deals is sufficient.

THEMATIC RELEVANCE IS MANDATORY:
- Every single deal MUST be directly relevant to the theme of "${holidayName}".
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
    throw new Error("Parsed result is not an array");
  }

  // Enforce the 12 limit explicitly
  const limitedDeals = parsedDeals.slice(0, 12);

  // Verify all links IN PARALLEL — 4s max regardless of number of URLs
  await Promise.all(limitedDeals.map(async (deal) => {
    if (deal.link) deal.link = await verifyAndResolveLink(deal.link);
  }));

  return limitedDeals;
}

async function run() {
  console.log(`🚀 Starting generation & sync of deals for ${yyyyMmDd}...`);
  for (const h of holidays) {
    console.log(`\nGenerating deals for "${h}"...`);
    try {
      const deals = await generateDealForHoliday(h);
      console.log(`✓ Generated ${deals.length} deals for "${h}"`);
      
      const cacheId = `deal-${h.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${yyyyMmDd}`;
      console.log(`Writing to Firestore doc: ${cacheId}...`);
      
      const docRef = db.collection('holiday_deals').doc(cacheId);
      await docRef.set({
        deals: deals,
        holidayName: h,
        date: yyyyMmDd,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log(`✓ Successfully wrote deals to production for "${h}"`);
    } catch (err) {
      console.error(`❌ Failed for "${h}":`, err.message);
    }
  }
  
  console.log("\nAll operations complete!");
  process.exit(0);
}

run();
