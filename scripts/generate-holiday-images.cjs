const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const https = require('https');
const sharp = require('sharp');

dotenv.config();

// ─── API Configuration ────────────────────────────────────────────────────────
const hfApiKey    = process.env.HF_API_KEY || process.env.HF_TOKEN;
const deepseekApiKey  = process.env.DEEPSEEK_API_KEY;
const deepseekApiBase = process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1';

if (!hfApiKey) {
  console.error('❌ HF_API_KEY not found in .env — cannot generate images.');
  process.exit(1);
}

// ─── Image Output Config ──────────────────────────────────────────────────────
const IMAGE_WIDTH   = 800;   // px — good for cards + detail hero
const IMAGE_HEIGHT  = 450;   // px — 16:9 ratio
const WEBP_QUALITY  = 80;    // WebP quality (80 = optimized visual / great size ratio)

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function parseNationalRegistry() {
  const filePath = path.join(__dirname, '..', 'src', 'data', 'nationalRegistry.ts');
  const content  = fs.readFileSync(filePath, 'utf8');
  const registry = {};
  const lines    = content.split('\n');
  const regex    = /^\s*"(\d{2}-\d{2})":\s*(\[.*?\])/;
  for (const line of lines) {
    const match = line.match(regex);
    if (match) {
      try { registry[match[1]] = eval(match[2]); } catch (e) {}
    }
  }
  return registry;
}

function parseFloatingHolidays() {
  const filePath = path.join(__dirname, '..', 'src', 'data', 'floatingHolidays.ts');
  if (!fs.existsSync(filePath)) return [];
  const content  = fs.readFileSync(filePath, 'utf8');
  const startIdx = content.indexOf('2026: [');
  const endIdx   = content.indexOf('],', startIdx);
  if (startIdx === -1 || endIdx === -1) return [];
  const block    = content.substring(startIdx, endIdx + 2);
  const holidays = [];
  const regex    = /\{\s*name:\s*"([^"]+)",\s*month:\s*(\d+),\s*dayOfMonth:\s*(\d+)\s*\}/g;
  let match;
  while ((match = regex.exec(block)) !== null) {
    holidays.push({ name: match[1], month: parseInt(match[2], 10), day: parseInt(match[3], 10) });
  }
  return holidays;
}

// ─── Content Cache ────────────────────────────────────────────────────────────
const outputPath = path.resolve(__dirname, '../src/data/holidayContent.json');
let contentCache = {};
if (fs.existsSync(outputPath)) {
  try { contentCache = JSON.parse(fs.readFileSync(outputPath, 'utf8')); }
  catch (e) { console.warn('⚠️  Failed to parse holidayContent.json, starting fresh.'); }
}

// ─── HF FLUX Image Generation ────────────────────────────────────────────────
function hfRequestHttps(prompt, apiKey) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      inputs: prompt,
      parameters: {
        width:  1024,
        height: 576   // HF generates at full res; we downscale with sharp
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
      timeout: 90000
    };

    const req = https.request(options, (res) => {
      if (res.statusCode === 503) {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve({ statusCode: 503, estimated_time: parsed.estimated_time || 20 });
          } catch {
            resolve({ statusCode: 503, estimated_time: 20 });
          }
        });
        return;
      }
      if (res.statusCode !== 200) {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => reject(new Error(`HF API status ${res.statusCode}: ${body}`)));
        return;
      }
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ statusCode: 200, buffer: Buffer.concat(chunks) }));
    });
    req.on('error', err => reject(err));
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.write(postData);
    req.end();
  });
}

// ─── Prompt Generation (DeepSeek) ────────────────────────────────────────────
async function getVisualPrompt(holidayName) {
  if (!deepseekApiKey) return getFallbackPrompt(holidayName);

  const isFood = /food|cookie|cake|pie|pizza|burger|brisket|donut|chocolate|beer|wine|cheese|toast|julep|macaroon|vin|taco|sandwich|sushi|pasta|bread|soup|salad|coffee|tea|candy|sweets/i.test(holidayName);

  try {
    const userPrompt = `Write a concise visual image prompt (1–2 sentences) for a cinematic, photorealistic background image that represents the celebration or main theme of "${holidayName}".

STRICT RULES:
1. Describe ONLY visual elements: subjects, setting, colors, lighting, composition.
2. ABSOLUTELY NO TEXT, WORDS, LETTERS, SIGNS, BANNERS, LABELS, OR TYPOGRAPHY of any kind in the scene.
3. NO people holding signs. NO text on objects. NO written words anywhere.
4. ${isFood ? 'Focus on the food/drink: beautiful plating, appetizing textures, dramatic lighting.' : 'Show the core theme through action, objects, or atmosphere.'}
5. Keep it simple, specific, and visually rich.

Return ONLY the prompt text, nothing else.`;

    const response = await fetch(`${deepseekApiBase.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${deepseekApiKey}` },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: 'You write concise image generation prompts. No markdown. No quotes. Output only the prompt.' },
          { role: 'user', content: userPrompt }
        ],
        temperature: 0.65
      })
    });

    if (!response.ok) throw new Error(`DeepSeek ${response.status}`);
    const data = await response.json();
    const visualPrompt = data.choices?.[0]?.message?.content?.trim();
    if (visualPrompt) {
      console.log(`  ✨ Prompt: "${visualPrompt.substring(0, 90)}..."`);
      return visualPrompt;
    }
  } catch (err) {
    console.warn(`  ⚠️  DeepSeek failed (${err.message}), using fallback prompt.`);
  }
  return getFallbackPrompt(holidayName);
}

function getFallbackPrompt(holidayName) {
  const isFood = /food|cookie|cake|pie|pizza|burger|brisket|donut|chocolate|beer|wine|cheese|toast|julep|macaroon|vin|taco|sandwich|sushi|pasta|bread|soup|salad|coffee|tea|candy|sweets/i.test(holidayName);
  if (isFood) {
    return `Stunning professional food photography of ${holidayName.replace(/national|day/gi, '').trim()} on a beautiful surface, dramatic studio lighting, rich textures, shallow depth of field, appetizing colors.`;
  }
  return `Cinematic photorealistic scene representing the theme of ${holidayName.replace(/national|day/gi, '').trim()}, dramatic lighting, beautiful composition, vibrant colors, atmospheric mood.`;
}

// ─── Raw Image Generation ─────────────────────────────────────────────────────
async function generateRawImage(holidayName) {
  const visualPrompt = await getVisualPrompt(holidayName);

  // Strong no-text suffix for FLUX
  const prompt = `${visualPrompt} Pure visual scene only. Absolutely no text, no words, no letters, no numbers, no captions, no signs, no labels, no typography, no writing of any kind anywhere in the image.`;

  let attempts = 0;
  const maxAttempts = 6;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const result = await hfRequestHttps(prompt, hfApiKey);
      if (result.statusCode === 200) return result.buffer;
      if (result.statusCode === 503) {
        const wait = Math.min(Math.ceil(result.estimated_time || 20), 30);
        console.log(`  ⏳ Model loading, waiting ${wait}s... (attempt ${attempts}/${maxAttempts})`);
        await new Promise(r => setTimeout(r, wait * 1000));
      }
    } catch (err) {
      if (attempts >= maxAttempts) throw err;
      console.warn(`  ⚠️  Attempt ${attempts} failed: ${err.message}. Retrying in 5s...`);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
  throw new Error(`Failed after ${maxAttempts} attempts.`);
}

// ─── Image Optimization with Sharp ───────────────────────────────────────────
async function optimizeImage(rawBuffer) {
  return sharp(rawBuffer)
    .resize(IMAGE_WIDTH, IMAGE_HEIGHT, {
      fit: 'cover',
      position: 'centre'
    })
    .webp({ quality: WEBP_QUALITY, effort: 4 })  // effort 4 = good compression speed balance
    .toBuffer();
}

// ─── Main Run Loop ────────────────────────────────────────────────────────────
async function run() {
  const registry  = parseNationalRegistry();
  const floating  = parseFloatingHolidays();

  // Build full holiday list
  const allHolidaysSet = new Set();
  Object.values(registry).forEach(list => list.forEach(h => allHolidaysSet.add(h)));
  floating.forEach(h => allHolidaysSet.add(h.name));
  const allHolidays = Array.from(allHolidaysSet);

  console.log(`\n🗂  Found ${allHolidays.length} total national days.\n`);

  // Parse CLI args
  const args     = process.argv.slice(2);
  const force    = args.includes('--force');
  const dateArg  = args.find(a => a.startsWith('--date='));
  const limitArg = args.find(a => a.startsWith('--limit='));
  const nameArg  = args.find(a => a.startsWith('--name='));
  const limit    = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;

  let targetHolidays = allHolidays;

  if (nameArg) {
    const targetName = nameArg.split('=')[1];
    targetHolidays = allHolidays.filter(h => h.toLowerCase() === targetName.toLowerCase() || h.toLowerCase().includes(targetName.toLowerCase()));
    console.log(`🔍 Filtered to name "${targetName}": ${targetHolidays.length} holidays.\n`);
  } else if (dateArg) {
    const targetDate = dateArg.split('=')[1];
    const onDate = registry[targetDate] || [];
    const floatOnDate = floating.filter(h => {
      const m = String(h.month + 1).padStart(2, '0');
      const d = String(h.day).padStart(2, '0');
      return `${m}-${d}` === targetDate;
    }).map(h => h.name);
    targetHolidays = [...new Set([...onDate, ...floatOnDate])];
    console.log(`📅 Filtered to date ${targetDate}: ${targetHolidays.length} holidays.\n`);
  }

  const imageDir = path.join(__dirname, '..', 'public', 'holiday-images');
  fs.mkdirSync(imageDir, { recursive: true });

  // Count how many still need images
  const needsImage = targetHolidays.filter(holiday => {
    const slug = getSlug(holiday);
    const webpPath = path.join(imageDir, `${slug}.webp`);
    const jpgPath  = path.join(imageDir, `${slug}.jpg`);
    const cached   = contentCache[slug];
    if (!force && (fs.existsSync(webpPath) || fs.existsSync(jpgPath)) && cached?.hasImage) return false;
    return true;
  });

  console.log(`📊 Status: ${targetHolidays.length - needsImage.length} done, ${needsImage.length} remaining.\n`);
  if (limit) console.log(`🔢 Limit: processing up to ${limit} images this run.\n`);

  let processedCount = 0;
  let errorCount     = 0;

  for (const holiday of needsImage) {
    if (limit && processedCount >= limit) {
      console.log(`\n⏹  Reached limit of ${limit}. Run again to continue.`);
      break;
    }

    const slug    = getSlug(holiday);
    const webpOut = path.join(imageDir, `${slug}.webp`);
    const total   = Math.min(limit || needsImage.length, needsImage.length);
    const current = processedCount + 1;

    console.log(`\n[${current}/${total}] 🎨 Generating: "${holiday}"`);

    try {
      // 1. Generate raw image from HF FLUX
      const rawBuffer = await generateRawImage(holiday);
      console.log(`  ✅ Raw image received (${(rawBuffer.length / 1024).toFixed(0)} KB)`);

      // 2. Optimize with sharp → WebP
      const optimizedBuffer = await optimizeImage(rawBuffer);
      console.log(`  🗜  Optimized: ${(rawBuffer.length / 1024).toFixed(0)} KB → ${(optimizedBuffer.length / 1024).toFixed(0)} KB WebP (${IMAGE_WIDTH}×${IMAGE_HEIGHT})`);

      // 3. Save
      fs.writeFileSync(webpOut, optimizedBuffer);
      console.log(`  💾 Saved: public/holiday-images/${slug}.webp`);

      // 4. Update content cache
      if (!contentCache[slug]) {
        contentCache[slug] = {
          fact: `"${holiday}" is a widely observed celebration.`,
          history: `## Historical Significance of ${holiday}\n\nInformation coming soon.`
        };
      }
      contentCache[slug].hasImage      = true;
      contentCache[slug].imageFormat   = 'webp';
      contentCache[slug].imageGenAt    = new Date().toISOString();
      fs.writeFileSync(outputPath, JSON.stringify(contentCache, null, 2), 'utf8');

      processedCount++;

      // Brief cooldown to be polite to the HF API
      if (processedCount < total) {
        await new Promise(r => setTimeout(r, 2000));
      }

    } catch (err) {
      console.error(`  ❌ Failed: ${err.message}`);
      errorCount++;
    }
  }

  console.log(`\n✅ Done! Generated: ${processedCount} | Errors: ${errorCount}`);
  console.log(`📁 Images saved to: public/holiday-images/ (WebP, ${IMAGE_WIDTH}×${IMAGE_HEIGHT}, quality ${WEBP_QUALITY})`);
}

run().catch(err => {
  console.error('Critical error:', err);
  process.exit(1);
});
