import sharp from 'sharp';
import path from 'path';

const srcImage = 'C:/Users/dubpl/.gemini/antigravity-ide/brain/a8721673-75dc-4bd0-a1b4-9779a947d7de/media__1779840963366.jpg';
const destDir = './assets';
const destImage = path.join(destDir, 'splash.png');

async function run() {
  try {
    await sharp(srcImage)
      .resize(2732, 2732)
      .png()
      .toFile(destImage);

    console.log('Successfully converted and saved splash screen to assets/splash.png');
  } catch (error) {
    console.error('Error converting splash:', error);
  }
}

run();
