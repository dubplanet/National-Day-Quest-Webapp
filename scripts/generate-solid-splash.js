import sharp from 'sharp';
import path from 'path';
import fs from 'fs';

const DARK_BLUE = { r: 10, g: 22, b: 40, alpha: 1 }; // #0A1628

const resDir = './android/app/src/main/res';

// Splash dimensions for each density bucket
const splashSizes = {
  'drawable': { w: 480, h: 800 },
  'drawable-port-ldpi': { w: 320, h: 426 },
  'drawable-port-mdpi': { w: 480, h: 800 },
  'drawable-port-hdpi': { w: 720, h: 1280 },
  'drawable-port-xhdpi': { w: 960, h: 1600 },
  'drawable-port-xxhdpi': { w: 1440, h: 2560 },
  'drawable-port-xxxhdpi': { w: 1920, h: 3200 },
  'drawable-land-ldpi': { w: 426, h: 320 },
  'drawable-land-mdpi': { w: 800, h: 480 },
  'drawable-land-hdpi': { w: 1280, h: 720 },
  'drawable-land-xhdpi': { w: 1600, h: 960 },
  'drawable-land-xxhdpi': { w: 2560, h: 1440 },
  'drawable-land-xxxhdpi': { w: 3200, h: 1920 },
};

async function run() {
  for (const [dir, size] of Object.entries(splashSizes)) {
    const destPath = path.join(resDir, dir, 'splash.png');
    if (!fs.existsSync(path.join(resDir, dir))) {
      console.log(`Skipping ${dir} - directory doesn't exist`);
      continue;
    }
    
    await sharp({
      create: {
        width: size.w,
        height: size.h,
        channels: 4,
        background: DARK_BLUE
      }
    })
    .png()
    .toFile(destPath);
    
    console.log(`Created ${destPath} (${size.w}x${size.h})`);
  }
  console.log('\nDone! All splash screens replaced with solid dark blue.');
}

run();
