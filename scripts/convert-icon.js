import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const srcImage = 'C:/Users/dubpl/.gemini/antigravity-ide/brain/a8721673-75dc-4bd0-a1b4-9779a947d7de/media__1779817864224.jpg';
const destDir = './assets';
const destImage = path.join(destDir, 'icon-only.png');

async function run() {
  try {
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
      console.log('Created assets/ directory');
    }

    await sharp(srcImage)
      .resize({
        width: 640,
        height: 640,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .extend({
        top: 192,
        bottom: 192,
        left: 192,
        right: 192,
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .png()
      .toFile(destImage);

    console.log('Successfully converted and saved icon to assets/icon-only.png');
  } catch (error) {
    console.error('Error converting icon:', error);
  }
}

run();
