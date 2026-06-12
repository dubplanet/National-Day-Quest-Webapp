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

const modelName = process.env.KIMI_MODEL_NAME || "kimi-k2.6";
const holidayName = "National Peanut Butter Cookie Day";
const yyyyMmDd = "2026-06-12";

const prompt = `You are a high-performance Real-Time Deals & Discounts Research Engine for National Day Quest (nationaldayquest.com).
Your task is to find, verify, and return the absolute best deals, promotions, specials, and freebies for the holiday "${holidayName}" (date: ${yyyyMmDd}).

REQUIRED OUTPUT SIZE:
- Generate 1-2 deals for dry-run testing.

Return your response strictly as a JSON array of objects conforming to the schema. Do not wrap in markdown code blocks or add any additional explanation.`;

async function fetchDealsWithRetry() {
  let parsedDeals = [];
  const maxAttempts = 4;
  let success = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      console.log(`Querying Kimi API (${modelName}) for deals on holiday: "${holidayName}" (Attempt ${attempt}/${maxAttempts})`);
      
      // Simulate a 429 Overloaded Error on Attempt 1 and 2 to verify retry logic
      if (attempt <= 2) {
        console.warn(`[SIMULATION] Simulating transient Kimi API 429 Overloaded Error on Attempt ${attempt}`);
        const responseMock = {
          ok: false,
          status: 429,
          text: async () => JSON.stringify({ error: { message: "The engine is currently overloaded, please try again later", type: "engine_overloaded_error" } })
        };

        if (!responseMock.ok) {
          const errText = await responseMock.text();
          const isRetryable = responseMock.status === 429 || (responseMock.status >= 500 && responseMock.status < 600);
          
          if (isRetryable && attempt < maxAttempts) {
            const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
            console.warn(`Kimi API returned status ${responseMock.status}: ${errText}. Retrying in ${Math.round(delay)}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
          }
          throw new Error(`Kimi API returned status ${responseMock.status}: ${errText}`);
        }
      }

      // Actual fetch call for attempt 3+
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
      
      textResult = textResult.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
      parsedDeals = JSON.parse(textResult);
      
      if (!Array.isArray(parsedDeals)) {
        parsedDeals = [];
      }
      success = true;
      break;
    } catch (err) {
      console.error(`Kimi API call error on attempt ${attempt}/${maxAttempts}:`, err.message);
      if (attempt < maxAttempts) {
        const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
        console.log(`Retrying in ${Math.round(delay)}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      } else {
        throw err;
      }
    }
  }

  console.log(`\n🎉 Test Completed! Success: ${success}`);
  console.log(`Deals generated (${parsedDeals.length}):`);
  console.log(JSON.stringify(parsedDeals, null, 2));
}

fetchDealsWithRetry().catch(err => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
