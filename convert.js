import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const LOGO_PATHS = [
  'public/logo_transparent.png',
  'public/assets/logo_green.png',
  'public/assets/logo_red.png',
  'public/assets/logo_royal.png',
  'public/assets/logo_sunset.png'
];

async function convertAll() {
  console.log("Starting WebP and AVIF conversion...");
  for (const relativePath of LOGO_PATHS) {
    const fullPath = path.resolve(process.cwd(), relativePath);
    if (!fs.existsSync(fullPath)) {
      console.warn(`File not found: ${relativePath}`);
      continue;
    }

    console.log(`Processing: ${relativePath}`);
    
    // WebP paths
    const webpPath = fullPath.replace('.png', '.webp');
    const webpMobilePath = fullPath.replace('.png', '_mobile.webp');
    
    // AVIF paths
    const avifPath = fullPath.replace('.png', '.avif');
    const avifMobilePath = fullPath.replace('.png', '_mobile.avif');

    try {
      // 1. Desktop WebP (full size, e.g. 256px)
      await sharp(fullPath)
        .webp({ quality: 85 })
        .toFile(webpPath);
      console.log(`  Saved: ${relativePath.replace('.png', '.webp')}`);

      // 2. Mobile WebP (resized specifically to max-width: 128px for performance)
      await sharp(fullPath)
        .resize(128, 128)
        .webp({ quality: 80 })
        .toFile(webpMobilePath);
      console.log(`  Saved: ${relativePath.replace('.png', '_mobile.webp')}`);

      // 3. Desktop AVIF (full size)
      await sharp(fullPath)
        .avif({ quality: 75 })
        .toFile(avifPath);
      console.log(`  Saved: ${relativePath.replace('.png', '.avif')}`);

      // 4. Mobile AVIF (resized specifically to max-width: 128px for performance)
      await sharp(fullPath)
        .resize(128, 128)
        .avif({ quality: 70 })
        .toFile(avifMobilePath);
      console.log(`  Saved: ${relativePath.replace('.png', '_mobile.avif')}`);

    } catch (err) {
      console.error(`Failed to process ${relativePath}:`, err);
    }
  }
  console.log("Conversion complete!");
}

convertAll();
