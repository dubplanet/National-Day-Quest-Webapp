/**
 * regenerate-og-images.cjs
 * 
 * Regenerates the 3 legacy OG JPG images at the correct 1200×630 OG spec
 * using the same HF FLUX.1-schnell + sharp pipeline as generate-holiday-images.cjs
 * 
 * Output: public/hamburger-day-og.jpg, public/brisket-day-og.jpg, public/amnesty-day-og.jpg
 * 
 * Usage: node scripts/regenerate-og-images.cjs
 */

const fs      = require('fs');
const path    = require('path');
const dotenv  = require('dotenv');
const https   = require('https');
const sharp   = require('sharp');

dotenv.config();

// ─── Config ──────────────────────────────────────────────────────────────────
const hfApiKey       = process.env.HF_API_KEY || process.env.HF_TOKEN;
const deepseekApiKey = process.env.DEEPSEEK_API_KEY;
const deepseekBase   = (process.env.DEEPSEEK_API_BASE_URL || 'https://api.deepseek.com/v1').replace(/\/$/, '');

const OG_WIDTH   = 1200;  // exact OG spec
const OG_HEIGHT  = 630;   // exact OG spec
const JPEG_QUALITY = 92;  // high quality JPEG for social sharing

if (!hfApiKey) {
  console.error('❌  HF_API_KEY not found in .env — cannot generate images.');
  process.exit(1);
}

// ─── Targets ─────────────────────────────────────────────────────────────────
const OG_TARGETS = [
  {
    name:     'National Hamburger Day',
    outFile:  'public/hamburger-day-og.jpg',
    prompt:   'A mouthwatering gourmet cheeseburger stacked high with fresh lettuce, ripe tomatoes, melted cheddar, and a sesame seed bun, served on a wooden cutting board with golden crispy fries, dramatic studio lighting, shallow depth of field, food photography, rich warm tones.',
  },
  {
    name:     'National Brisket Day',
    outFile:  'public/brisket-day-og.jpg',
    prompt:   'Perfectly smoked beef brisket sliced and fanned out on a rustic wooden board, glistening with a dark bark crust, tender pink smoke ring visible, surrounded by pickles and white bread, dramatic warm backlit restaurant lighting, professional food photography.',
  },
  {
    name:     'Amnesty International Day',
    outFile:  'public/amnesty-day-og.jpg',
    prompt:   'A single glowing candle wrapped in barbed wire, symbolizing hope and freedom in darkness, set against a deep midnight blue background, soft warm candlelight illuminating the metal wire, dramatic chiaroscuro lighting, minimalist powerful composition.',
  },
];

// ─── HF FLUX Request ─────────────────────────────────────────────────────────
function hfRequestHttps(prompt) {
  return new Promise((resolve, reject) => {
    // HF generates natively at 1024×576; we upscale with sharp to 1200×630
    const postData = JSON.stringify({
      inputs: prompt,
      parameters: { width: 1024, height: 576 }
    });

    const options = {
      hostname: 'router.huggingface.co',
      port: 443,
      path: '/hf-inference/models/black-forest-labs/FLUX.1-schnell',
      method: 'POST',
      headers: {
        'Authorization':  `Bearer ${hfApiKey}`,
        'Content-Type':   'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
      timeout: 120000,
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
        res.on('end', () => reject(new Error(`HF API ${res.statusCode}: ${body.slice(0, 200)}`)));
        return;
      }
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => resolve({ statusCode: 200, buffer: Buffer.concat(chunks) }));
    });

    req.on('error', err => reject(err));
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out after 120s')); });
    req.write(postData);
    req.end();
  });
}

// ─── Optional DeepSeek prompt refinement ────────────────────────────────────
async function refinePrompt(holidayName, basePrompt) {
  if (!deepseekApiKey) {
    console.log('  ℹ️  No DEEPSEEK_API_KEY — using curated base prompt.');
    return basePrompt;
  }

  try {
    const res = await fetch(`${deepseekBase}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${deepseekApiKey}` },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          { role: 'system', content: 'You refine image generation prompts. Output ONLY the improved prompt text, no markdown, no quotes.' },
          { role: 'user', content: `Refine this prompt for "${holidayName}" to be more vivid and cinematic (keep no text/words rule): ${basePrompt}` }
        ],
        temperature: 0.5,
      }),
    });
    if (!res.ok) throw new Error(`DeepSeek ${res.status}`);
    const data = await res.json();
    const refined = data.choices?.[0]?.message?.content?.trim();
    if (refined) {
      console.log(`  ✨ Refined prompt: "${refined.substring(0, 100)}..."`);
      return refined;
    }
  } catch (err) {
    console.warn(`  ⚠️  DeepSeek refinement failed (${err.message}), using base prompt.`);
  }
  return basePrompt;
}

// ─── Generate + Save One OG Image ─────────────────────────────────────────────
async function generateOgImage(target) {
  const outPath = path.resolve(process.cwd(), target.outFile);

  console.log(`\n🎨  Generating: "${target.name}"`);
  console.log(`    Output   : ${target.outFile} (${OG_WIDTH}×${OG_HEIGHT} JPEG)`);

  // Optionally refine prompt via DeepSeek
  const finalPrompt = await refinePrompt(target.name, target.prompt);

  // No-text suffix (same as main pipeline)
  const fluxPrompt = `${finalPrompt} Pure visual scene only. Absolutely no text, no words, no letters, no numbers, no captions, no signs, no labels, no typography, no writing of any kind anywhere in the image.`;

  let attempts = 0;
  const maxAttempts = 6;
  let rawBuffer = null;

  while (attempts < maxAttempts) {
    attempts++;
    try {
      const result = await hfRequestHttps(fluxPrompt);
      if (result.statusCode === 200) {
        rawBuffer = result.buffer;
        console.log(`  ✅ Raw image received (${(rawBuffer.length / 1024).toFixed(0)} KB) on attempt ${attempts}`);
        break;
      }
      if (result.statusCode === 503) {
        const wait = Math.min(Math.ceil(result.estimated_time || 20), 40);
        console.log(`  ⏳ Model loading, waiting ${wait}s... (attempt ${attempts}/${maxAttempts})`);
        await new Promise(r => setTimeout(r, wait * 1000));
      }
    } catch (err) {
      if (attempts >= maxAttempts) throw err;
      console.warn(`  ⚠️  Attempt ${attempts} failed: ${err.message}. Retrying in 5s...`);
      await new Promise(r => setTimeout(r, 5000));
    }
  }

  if (!rawBuffer) throw new Error(`No image received after ${maxAttempts} attempts.`);

  // Resize to exact 1200×630 JPEG
  await sharp(rawBuffer)
    .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: JPEG_QUALITY, progressive: true })
    .toFile(outPath);

  const stat = fs.statSync(outPath);
  console.log(`  💾 Saved: ${target.outFile} (${(stat.size / 1024).toFixed(0)} KB, ${OG_WIDTH}×${OG_HEIGHT})`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function run() {
  console.log('\n🖼  OG Image Regeneration — HF FLUX.1-schnell');
  console.log(`    Target size : ${OG_WIDTH}×${OG_HEIGHT} JPEG (exact OG spec)`);
  console.log(`    Images      : ${OG_TARGETS.length}`);
  console.log('─'.repeat(55));

  let success = 0;
  let errors  = 0;

  for (const target of OG_TARGETS) {
    try {
      await generateOgImage(target);
      success++;
      // 2 second cooldown between requests
      if (success < OG_TARGETS.length) {
        await new Promise(r => setTimeout(r, 2000));
      }
    } catch (err) {
      console.error(`\n  ❌ Failed to generate "${target.name}": ${err.message}`);
      errors++;
    }
  }

  console.log('\n' + '─'.repeat(55));
  console.log(`✅ Done! Success: ${success} | Errors: ${errors}`);
  if (success > 0) {
    console.log('\n📋 Next steps:');
    console.log('   1. Verify images look good in public/');
    console.log('   2. Run: npm run build && firebase deploy');
    console.log('   3. Test OG tags: https://developers.facebook.com/tools/debug/');
    console.log('   4. Test Twitter: https://cards-dev.twitter.com/validator');
  }
}

run().catch(err => {
  console.error('Critical error:', err);
  process.exit(1);
});
