const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from the root .env file
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const apiKey = process.env.KIMI_API_KEY;
if (!apiKey) {
  console.error("❌ Error: KIMI_API_KEY is not defined in your .env file!");
  process.exit(1);
}

const holidayName = "National Pizza Day";
const yyyyMmDd = "2026-05-22";

console.log(`\n🚀 [Kimi Deals Test] Triggering test run for "${holidayName}" (${yyyyMmDd})...`);
console.log(`Using Model: ${process.env.KIMI_MODEL_NAME || "kimi-k2.6"}`);

async function testKimiDeals() {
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
  * link: A direct HTTP/HTTPS URL to the merchant's promotion page or official site.
  * code: The active coupon/promo code (e.g. "FREESHIP", "BOGO") or "No code needed".
  * expiration: Specific expiration details (e.g., "Expires tonight at 11:59 PM").

Return your response strictly as a JSON array of objects conforming to the schema. Do not wrap in markdown code blocks or add any additional explanation.`;

  try {
    const response = await fetch("https://api.moonshot.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.KIMI_MODEL_NAME || "kimi-k2.6",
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
    
    console.log(`\n--- Raw API Response Received ---`);
    console.log(textResult);
    console.log(`---------------------------------\n`);

    // Clean markdown code blocks if present
    textResult = textResult.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    let parsedDeals = JSON.parse(textResult);
    
    if (!Array.isArray(parsedDeals)) {
      throw new Error("Parsed result is not an array");
    }

    // Limit to 4
    const limitedDeals = parsedDeals.slice(0, 4);

    console.log(`✅ Success! Generated ${limitedDeals.length} Deals (limited to 4):`);
    limitedDeals.forEach((deal, idx) => {
      console.log(`\n  [Deal ${idx + 1}]`);
      console.log(`    Store:      ${deal.store}`);
      console.log(`    Offer:      ${deal.offer}`);
      console.log(`    Link:       ${deal.link}`);
      console.log(`    Code:       ${deal.code || "No code needed"}`);
      console.log(`    Expiration: ${deal.expiration}`);
    });
    
    console.log(`\n========================================`);
    console.log(`Token usage reported by Moonshot API:`);
    console.log(`  Prompt tokens:     ${responseData.usage?.prompt_tokens}`);
    console.log(`  Completion tokens: ${responseData.usage?.completion_tokens}`);
    console.log(`  Total tokens:      ${responseData.usage?.total_tokens}`);
    console.log(`========================================\n`);

  } catch (err) {
    console.error(`❌ Test failed:`, err.message);
  }
}

testKimiDeals();
