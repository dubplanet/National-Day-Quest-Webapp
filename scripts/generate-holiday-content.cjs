const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const apiKey = process.env.DEEPSEEK_API_KEY;
const apiBase = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1';

if (!apiKey) {
  console.error("Error: DEEPSEEK_API_KEY is not defined in your .env file!");
  process.exit(1);
}

function getSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function parseNationalRegistry() {
  const filePath = path.join(__dirname, '..', 'src', 'data', 'nationalRegistry.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  const registry = {};

  const lines = content.split('\n');
  const regex = /^\s*"(\d{2}-\d{2})":\s*(\[.*?\])/;

  for (const line of lines) {
    const match = line.match(regex);
    if (match) {
      const dateStr = match[1];
      try {
        const holidaysArray = eval(match[2]);
        registry[dateStr] = holidaysArray;
      } catch (e) {
        console.error(`Error parsing registry line: ${line}`, e);
      }
    }
  }
  return registry;
}

function parseFloatingHolidays() {
  const filePath = path.join(__dirname, '..', 'src', 'data', 'floatingHolidays.ts');
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  
  const startIdx = content.indexOf('2026: [');
  const endIdx = content.indexOf('],', startIdx);
  if (startIdx === -1 || endIdx === -1) return [];
  const block = content.substring(startIdx, endIdx + 2);
  
  const holidays = [];
  const regex = /\{\s*name:\s*"([^"]+)",\s*month:\s*(\d+),\s*dayOfMonth:\s*(\d+)\s*\}/g;
  let match;
  while ((match = regex.exec(block)) !== null) {
    holidays.push({
      name: match[1],
      month: parseInt(match[2], 10),
      day: parseInt(match[3], 10)
    });
  }
  return holidays;
}

// Load existing content cache
const outputPath = path.resolve(__dirname, '../src/data/holidayContent.json');
let contentCache = {};
if (fs.existsSync(outputPath)) {
  try {
    contentCache = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    console.log(`Loaded ${Object.keys(contentCache).length} existing holiday descriptions from cache.`);
  } catch (e) {
    console.warn("⚠️ Failed to parse existing holidayContent.json, starting fresh.");
  }
}

async function generateContentForHoliday(holidayName) {
  const prompt = `You are a high-performance content engine for National Day Quest.
Your task is to write a unique facts paragraph and a detailed historical significance text for the holiday: "${holidayName}".

Return your response strictly as a JSON object with the following fields:
- "fact": A 2-3 sentence engaging fun fact about the holiday.
- "history": A markdown-formatted detailed history of the holiday. It MUST contain exactly these three sections (as headers):
  ## Origins and Establishment of ${holidayName}
  (Write 1-2 paragraphs detailing when, why, and by whom it was started)

  ## Evolution and Modern Commemoration
  (Write 1-2 paragraphs on how it has changed over time and how it is celebrated today)

  ## Facts & General Observations
  (Include 3 bullet points with interesting statistics or facts)

Do not add any additional explanation, markdown packaging, or text outside the JSON object.`;

  const url = `${apiBase.replace(/\/$/, '')}/chat/completions`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: 'deepseek-chat',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that outputs clean JSON matching the requested schema. You must ensure that all string values are properly escaped (especially double quotes as \\" and newlines as \\n) so that the output is 100% valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`API returned status ${response.status}: ${errText}`);
  }

  const responseData = await response.json();
  const textResult = responseData.choices?.[0]?.message?.content || '{}';
  return JSON.parse(textResult.trim());
}

async function generateContentWithRetry(holidayName, retries = 2) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await generateContentForHoliday(holidayName);
    } catch (err) {
      if (attempt === retries) throw err;
      console.warn(`⚠️ JSON parse failed for "${holidayName}" (Attempt ${attempt}/${retries}). Retrying... Error: ${err.message}`);
      await new Promise(resolve => setTimeout(resolve, 1500 * attempt));
    }
  }
}

async function run() {
  const registry = parseNationalRegistry();
  const floating = parseFloatingHolidays();

  // Gather all unique holidays
  const allHolidaysSet = new Set();
  Object.values(registry).forEach(list => list.forEach(h => allHolidaysSet.add(h)));
  floating.forEach(h => allHolidaysSet.add(h.name));

  const allHolidays = Array.from(allHolidaysSet);
  console.log(`Found ${allHolidays.length} unique holidays to process.`);

  // Parse arguments for limits/testing
  const args = process.argv.slice(2);
  const limitArg = args.find(arg => arg.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;

  // Filter out holidays that are already successfully cached
  const queue = allHolidays.filter(holiday => {
    const slug = getSlug(holiday);
    return !(contentCache[slug] && contentCache[slug].fact && contentCache[slug].history);
  });

  console.log(`Filtered out cached items. ${queue.length} holidays remaining to generate.`);

  let successCount = 0;
  const CONCURRENCY = 10;

  async function worker() {
    while (queue.length > 0) {
      if (limit && successCount >= limit) {
        break;
      }
      const holiday = queue.shift();
      if (!holiday) continue;

      const slug = getSlug(holiday);
      console.log(`Generating content for "${holiday}" (${slug})...`);

      try {
        const result = await generateContentWithRetry(holiday);
        
        if (result.fact && result.history) {
          contentCache[slug] = {
            fact: result.fact,
            history: result.history,
            generatedAt: new Date().toISOString()
          };
          successCount++;

          // Progressively save to disk
          fs.mkdirSync(path.dirname(outputPath), { recursive: true });
          fs.writeFileSync(outputPath, JSON.stringify(contentCache, null, 2), 'utf8');
          console.log(`✓ Saved "${holiday}" [${successCount} generated in this run]`);
        } else {
          console.warn(`⚠️ Received invalid JSON structure for "${holiday}":`, result);
        }
      } catch (err) {
        console.error(`❌ Failed for "${holiday}":`, err.message);
      }

      // Small delay between requests to be nice to rate limits
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  // Start workers
  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);

  console.log(`\nAll done! Successfully generated ${successCount} new items. Total cache contains ${Object.keys(contentCache).length} items.`);
}

run().catch(err => {
  console.error("Critical run error:", err);
  process.exit(1);
});
