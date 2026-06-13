/**
 * One-time script: converts all existing .jpg files in public/holiday-images/
 * to optimized .webp files and updates holidayContent.json accordingly.
 * Run once with: node scripts/convert-existing-to-webp.cjs
 */
const fs   = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMAGE_WIDTH  = 800;
const IMAGE_HEIGHT = 450;
const WEBP_QUALITY = 82;

const imageDir   = path.join(__dirname, '..', 'public', 'holiday-images');
const outputPath = path.join(__dirname, '..', 'src', 'data', 'holidayContent.json');

let contentCache = {};
try { contentCache = JSON.parse(fs.readFileSync(outputPath, 'utf8')); } catch {}

async function run() {
  const jpgFiles = fs.readdirSync(imageDir).filter(f => f.endsWith('.jpg'));
  console.log(`Found ${jpgFiles.length} .jpg files to convert.\n`);

  let converted = 0;
  for (const file of jpgFiles) {
    const slug     = file.replace('.jpg', '');
    const jpgPath  = path.join(imageDir, file);
    const webpPath = path.join(imageDir, `${slug}.webp`);

    if (fs.existsSync(webpPath)) {
      console.log(`  ⏭  Skipping (webp exists): ${slug}`);
      continue;
    }

    try {
      const rawBuffer = fs.readFileSync(jpgPath);
      const optimized = await sharp(rawBuffer)
        .resize(IMAGE_WIDTH, IMAGE_HEIGHT, { fit: 'cover', position: 'centre' })
        .webp({ quality: WEBP_QUALITY, effort: 4 })
        .toBuffer();

      fs.writeFileSync(webpPath, optimized);
      console.log(`  ✅ ${file} → ${slug}.webp  (${(rawBuffer.length/1024).toFixed(0)}KB → ${(optimized.length/1024).toFixed(0)}KB)`);

      // Update cache entry
      if (contentCache[slug]) {
        contentCache[slug].imageFormat = 'webp';
      }
      converted++;
    } catch (err) {
      console.error(`  ❌ Failed ${file}: ${err.message}`);
    }
  }

  // Save updated cache
  fs.writeFileSync(outputPath, JSON.stringify(contentCache, null, 2), 'utf8');
  console.log(`\n✅ Converted ${converted}/${jpgFiles.length} images. holidayContent.json updated.`);
}

run().catch(console.error);
