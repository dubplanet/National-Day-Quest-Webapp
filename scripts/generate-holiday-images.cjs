const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const https = require('https');

dotenv.config();

// Get API configuration
const hfApiKey = process.env.HF_API_KEY || process.env.HF_TOKEN;
const togetherApiKey = process.env.TOGETHER_API_KEY;
const falApiKey = process.env.FAL_KEY || process.env.FAL_API_KEY;
const deepseekApiKey = process.env.DEEPSEEK_API_KEY;
const deepseekApiBase = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1';

// Check if at least one API key is available
if (!hfApiKey && !togetherApiKey && !falApiKey) {
  console.warn("⚠️ Warning: No image generation API keys found in .env!");
  console.warn("Please add HF_API_KEY, TOGETHER_API_KEY, or FAL_KEY to your .env file to generate images.");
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
  } catch (e) {
    console.warn("⚠️ Failed to parse existing holidayContent.json, starting fresh.");
  }
}

// Robust HTTPS request to Hugging Face
function hfRequestHttps(prompt, apiKey) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({ 
      inputs: prompt,
      parameters: {
        width: 1024,
        height: 576 // 16:9 aspect ratio
      }
    });
    const options = {
      hostname: 'router.huggingface.co',
      port: 443,
      path: '/hf-inference/models/black-forest-labs/FLUX.1-schnell',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
      },
      timeout: 90000 // 90 seconds timeout
    };

    const req = https.request(options, (res) => {
      if (res.statusCode === 503) {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve({ statusCode: 503, error: parsed.error, estimated_time: parsed.estimated_time || 20 });
          } catch {
            resolve({ statusCode: 503, error: 'Model loading', estimated_time: 20 });
          }
        });
        return;
      }

      if (res.statusCode !== 200) {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          reject(new Error(`Hugging Face API returned status ${res.statusCode}: ${body}`));
        });
        return;
      }

      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        resolve({ statusCode: 200, buffer: Buffer.concat(chunks) });
      });
    });

    req.on('error', err => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out'));
    });

    req.write(postData);
    req.end();
  });
}

async function getVisualPrompt(holidayName, isFood) {
  if (!deepseekApiKey) {
    console.warn("⚠️ DEEPSEEK_API_KEY not found. Using fallback prompt template.");
    return getFallbackPrompt(holidayName, isFood);
  }
  try {
    const userPrompt = `Describe a simple, literal, and highly specific scene representing the active celebration or main subject of the holiday '${holidayName}' for a text-to-image generator (Flux).
Guidelines:
1. Describe only visual elements (colors, objects, style, composition, lighting).
2. Do NOT mention the name of the holiday, any letters, words, captions, or text. The description must be completely text-free.
3. The prompt must be very specific, clear, and direct. Keep it simple and not overly complex.
   - Example: For 'National Water a Flower Day', describe someone watering a garden of lilies and roses with a watering can.
   - Example: For 'National Paperclip Day', describe a simple sculpture made entirely of paperclips.
4. Keep the description to 1-2 sentences.
5. If it's a food holiday, describe the appetizing dish/meal. If it's a non-food holiday, describe a high-quality photo or clean digital illustration of the action/objects.
Return only the prompt itself, without any introduction, quotes, or packaging.`;

    const response = await fetch(`${deepseekApiBase.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${deepseekApiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: 'You are an expert at writing visual prompts for text-to-image AI generators. You output only the prompt, with no markdown formatting, no quotes, and no commentary.'
          },
          {
            role: 'user',
            content: userPrompt
          }
        ],
        temperature: 0.7
      })
    });

    if (!response.ok) {
      throw new Error(`DeepSeek API returned status ${response.status}`);
    }
    const data = await response.json();
    const visualPrompt = data.choices?.[0]?.message?.content?.trim();
    if (visualPrompt) {
      console.log(`✨ Generated Visual Prompt for "${holidayName}": "${visualPrompt}"`);
      return visualPrompt;
    }
  } catch (err) {
    console.warn(`⚠️ Failed to generate visual prompt via DeepSeek: ${err.message}. Using fallback template.`);
  }
  return getFallbackPrompt(holidayName, isFood);
}

function getFallbackPrompt(holidayName, isFood) {
  if (isFood) {
    return `A gourmet, appetizing, close-up photograph of ${holidayName} food items, served fresh on a beautiful plate, professional food photography, dramatic lighting, detailed texture, rich colors, shallow depth of field, 8k resolution.`;
  } else {
    return `A vibrant, high-quality, professional digital art illustration depicting the elements and theme of ${holidayName}, atmospheric lighting, modern design, clean vector-influenced elements, highly detailed, beautiful storytelling composition, 8k resolution.`;
  }
}

// Generate image using available API
async function generateImage(holidayName) {
  const isFood = holidayName.toLowerCase().includes('food') || 
                 holidayName.toLowerCase().includes('day') && (
                   holidayName.toLowerCase().includes('burger') || 
                   holidayName.toLowerCase().includes('brisket') || 
                   holidayName.toLowerCase().includes('pizza') || 
                   holidayName.toLowerCase().includes('pie') || 
                   holidayName.toLowerCase().includes('cookie') || 
                   holidayName.toLowerCase().includes('cake') ||
                   holidayName.toLowerCase().includes('donut') ||
                   holidayName.toLowerCase().includes('chocolate') ||
                   holidayName.toLowerCase().includes('beer') ||
                   holidayName.toLowerCase().includes('wine') ||
                   holidayName.toLowerCase().includes('cheese') ||
                   holidayName.toLowerCase().includes('toast') ||
                   holidayName.toLowerCase().includes('julep') ||
                   holidayName.toLowerCase().includes('macaroon') ||
                   holidayName.toLowerCase().includes('vin')
                 );

  const basePrompt = await getVisualPrompt(holidayName, isFood);
  const prompt = `${basePrompt} No text, no words, no letters, no typography, no labels, no banners, no captions, no writing.`;

  // 1. Try Hugging Face Inference API (Free Tier with robust retries)
  if (hfApiKey) {
    let attempts = 0;
    const maxHfAttempts = 6;

    while (attempts < maxHfAttempts) {
      attempts++;
      try {
        const result = await hfRequestHttps(prompt, hfApiKey);
        if (result.statusCode === 200) {
          return result.buffer;
        }
        if (result.statusCode === 503) {
          const waitTime = Math.min(Math.ceil(result.estimated_time || 20), 30);
          console.log(`⏳ Model is currently loading on Hugging Face. Waiting ${waitTime} seconds before retrying (Attempt ${attempts}/${maxHfAttempts})...`);
          await new Promise(resolve => setTimeout(resolve, waitTime * 1000));
          continue;
        }
      } catch (err) {
        if (attempts === maxHfAttempts) throw err;
        console.warn(`⚠️ Attempt ${attempts} failed: ${err.message}. Retrying in 5 seconds...`);
        await new Promise(resolve => setTimeout(resolve, 5000));
      }
    }
    throw new Error(`Failed to generate image after ${maxHfAttempts} attempts.`);
  }

  // 2. Try Together AI API (Paid or Free Credits)
  if (togetherApiKey) {
    console.log(`[Together AI API] Calling FLUX.1-schnell for "${holidayName}"...`);
    const response = await fetch(
      "https://api.together.xyz/v1/images/generations",
      {
        headers: {
          Authorization: `Bearer ${togetherApiKey}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        body: JSON.stringify({
          model: "black-forest-labs/FLUX.1-schnell",
          prompt: prompt,
          width: 1024,
          height: 576, // 16:9 aspect ratio
          steps: 4,
          n: 1,
          response_format: "b64_json"
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Together AI API returned ${response.status}: ${text}`);
    }

    const json = await response.json();
    if (!json.data || !json.data[0] || !json.data[0].b64_json) {
      throw new Error(`Together AI API returned invalid data format.`);
    }

    return Buffer.from(json.data[0].b64_json, 'base64');
  }

  // 3. Try Fal.ai API (Paid or Free Credits)
  if (falApiKey) {
    console.log(`[Fal.ai API] Calling FLUX.1-schnell for "${holidayName}"...`);
    const response = await fetch(
      "https://queue.fal.run/fal-ai/flux/schnell",
      {
        headers: {
          Authorization: `Key ${falApiKey}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        body: JSON.stringify({
          prompt: prompt,
          image_size: "landscape_16_9", // 16:9 aspect ratio
          sync_mode: true
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Fal.ai API returned ${response.status}: ${text}`);
    }

    const json = await response.json();
    if (!json.images || !json.images[0] || !json.images[0].url) {
      throw new Error(`Fal.ai API returned invalid data format.`);
    }

    const imgUrl = json.images[0].url;
    const imgResponse = await fetch(imgUrl);
    if (!imgResponse.ok) {
      throw new Error(`Failed to download generated image from Fal CDN.`);
    }
    const arrayBuffer = await imgResponse.arrayBuffer();
    return Buffer.from(arrayBuffer);
  }

  throw new Error("No API key configured to execute generateImage.");
}

async function run() {
  const registry = parseNationalRegistry();
  const floating = parseFloatingHolidays();

  // Find all holidays
  const allHolidaysSet = new Set();
  Object.values(registry).forEach(list => list.forEach(h => allHolidaysSet.add(h)));
  floating.forEach(h => allHolidaysSet.add(h.name));

  const allHolidays = Array.from(allHolidaysSet);
  console.log(`Found ${allHolidays.length} total holidays in system.`);

  // Parse arguments for limits/testing/specific date
  const args = process.argv.slice(2);
  
  // Specific Date Mode, e.g. --date=05-28
  const dateArg = args.find(arg => arg.startsWith('--date='));
  let targetHolidays = allHolidays;

  if (dateArg) {
    const targetDate = dateArg.split('=')[1]; // e.g. "05-28"
    const holidaysOnDate = registry[targetDate] || [];
    
    // Add floating holidays falling on this date if any
    const floatingForDate = floating.filter(h => {
      const m = String(h.month + 1).padStart(2, '0');
      const d = String(h.day).padStart(2, '0');
      return `${m}-${d}` === targetDate;
    }).map(h => h.name);
    
    targetHolidays = [...new Set([...holidaysOnDate, ...floatingForDate])];
    console.log(`Filtering for date ${targetDate}: found ${targetHolidays.length} holidays.`);
  }

  const force = args.includes('--force');

  const limitArg = args.find(arg => arg.startsWith('--limit='));
  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;

  const imageDir = path.join(__dirname, '..', 'public', 'holiday-images');
  fs.mkdirSync(imageDir, { recursive: true });

  let processedCount = 0;
  for (const holiday of targetHolidays) {
    if (limit && processedCount >= limit) {
      console.log(`Reached limit of ${limit} generations.`);
      break;
    }

    const slug = getSlug(holiday);
    const imagePath = path.join(imageDir, `${slug}.jpg`);

    // Check if image exists already (skip if exists unless --force is passed)
    if (!force && fs.existsSync(imagePath) && contentCache[slug] && contentCache[slug].hasImage) {
      console.log(`Image already exists for "${holiday}" (${slug}.jpg). Skipping.`);
      continue;
    }

    console.log(`\nGenerating image for "${holiday}"...`);

    try {
      const buffer = await generateImage(holiday);
      fs.writeFileSync(imagePath, buffer);
      console.log(`✓ Saved image to public/holiday-images/${slug}.jpg`);

      // Ensure cache entry exists
      if (!contentCache[slug]) {
        contentCache[slug] = {
          fact: `"${holiday}" is a widely observed celebration with deep cultural roots.`,
          history: `## Historical Significance of ${holiday}\n\nInformation coming soon.`
        };
      }
      contentCache[slug].hasImage = true;
      contentCache[slug].imageGeneratedAt = new Date().toISOString();

      // Write updated content cache
      fs.writeFileSync(outputPath, JSON.stringify(contentCache, null, 2), 'utf8');
      console.log(`✓ Updated holidayContent.json for "${holiday}"`);

      processedCount++;

      // Small cooldown between requests
      await new Promise(resolve => setTimeout(resolve, 2000));
    } catch (err) {
      console.error(`❌ Failed to generate image for "${holiday}":`, err.message);
    }
  }

  console.log(`\nDone! Processed ${processedCount} images.`);
}

run().catch(err => {
  console.error("Critical run error:", err);
  process.exit(1);
});
