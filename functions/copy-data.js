const fs = require('fs');
const path = require('path');

const sourceDir = path.resolve(__dirname, '../src/data');
const destDir = path.resolve(__dirname, './src/data');

try {
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }

  const files = ['nationalRegistry.ts', 'floatingHolidays.ts', 'holidayContent.json', 'curatedDeals.json'];
  for (const file of files) {
    const srcPath = path.join(sourceDir, file);
    const destPath = path.join(destDir, file);
    
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, destPath);
      console.log(`✓ Copied ${file} to functions data store`);
    } else {
      console.warn(`⚠ Source file not found: ${srcPath}`);
    }
  }
} catch (err) {
  console.error("Failed to copy holiday registries:", err.message);
  process.exit(1);
}
