const fs = require('fs');
const path = require('path');

function getSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

function parseNationalRegistry() {
  const filePath = path.join(__dirname, 'src', 'data', 'nationalRegistry.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  const registry = {};

  const lines = content.split('\n');
  const regex = /^\s*"(\d{2}-\d{2})":\s*(\[.*?\])/;

  for (const line of lines) {
    const match = line.match(regex);
    if (match) {
      const dateStr = match[1];
      try {
        // Safe evaluation of the array string
        const holidaysArray = eval(match[2]);
        registry[dateStr] = holidaysArray;
      } catch (e) {
        console.error(`Error parsing line: ${line}`, e);
      }
    }
  }
  return registry;
}

function parseFloatingHolidays() {
  const filePath = path.join(__dirname, 'src', 'data', 'floatingHolidays.ts');
  const content = fs.readFileSync(filePath, 'utf8');
  
  // Extract the block for 2026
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

function generateSitemap() {
  const urls = [];

  // 1. Core static URLs
  urls.push({ loc: 'https://nationaldayquest.com/', lastmod: '2026-05-17', changefreq: 'daily', priority: '1.0' });
  urls.push({ loc: 'https://nationaldayquest.com/llms.txt', lastmod: '2026-05-31', changefreq: 'weekly', priority: '0.8' });
  urls.push({ loc: 'https://nationaldayquest.com/llms-full.txt', lastmod: '2026-05-31', changefreq: 'weekly', priority: '0.8' });
  urls.push({ loc: 'https://nationaldayquest.com/profile', lastmod: '2026-05-17', changefreq: 'weekly', priority: '0.8' });
  urls.push({ loc: 'https://nationaldayquest.com/privacy', lastmod: '2026-05-17', changefreq: 'monthly', priority: '0.3' });
  urls.push({ loc: 'https://nationaldayquest.com/terms', lastmod: '2026-05-17', changefreq: 'monthly', priority: '0.3' });

  // 2. Parse database datasets
  const registry = parseNationalRegistry();
  const floating = parseFloatingHolidays();

  // Map floating holidays by key (MM-DD) for 2026
  const floatingMap = {};
  for (const h of floating) {
    const monthStr = String(h.month + 1).padStart(2, '0');
    const dayStr = String(h.day).padStart(2, '0');
    const key = `${monthStr}-${dayStr}`;
    if (!floatingMap[key]) floatingMap[key] = [];
    floatingMap[key].push(h.name);
  }

  // 3. Generate daily calendar and holiday deep links
  const startDate = new Date('2026-01-01T00:00:00Z');
  const endDate = new Date('2026-12-31T00:00:00Z');

  let current = new Date(startDate);
  while (current <= endDate) {
    const year = current.getUTCFullYear();
    const month = String(current.getUTCMonth() + 1).padStart(2, '0');
    const day = String(current.getUTCDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    const mdKey = `${month}-${day}`;

    // Add main daily calendar page
    urls.push({
      loc: `https://nationaldayquest.com/${dateStr}`,
      lastmod: dateStr,
      changefreq: 'daily',
      priority: '0.7'
    });

    // Gather holidays for this day
    const dayHolidays = [];
    if (registry[mdKey]) {
      dayHolidays.push(...registry[mdKey]);
    }
    if (floatingMap[mdKey]) {
      dayHolidays.push(...floatingMap[mdKey]);
    }

    // Add deep link pages for each holiday
    for (const hName of dayHolidays) {
      const slug = getSlug(hName);
      urls.push({
        loc: `https://nationaldayquest.com/${dateStr}/${slug}`,
        lastmod: dateStr,
        changefreq: 'weekly',
        priority: '0.6'
      });
    }

    // Advance 1 day
    current.setUTCDate(current.getUTCDate() + 1);
  }

  // Compile XML content
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  for (const url of urls) {
    xml += '  <url>\n';
    xml += `    <loc>${url.loc}</loc>\n`;
    xml += `    <lastmod>${url.lastmod}</lastmod>\n`;
    xml += `    <changefreq>${url.changefreq}</changefreq>\n`;
    xml += `    <priority>${url.priority}</priority>\n`;
    xml += '  </url>\n';
  }

  xml += '</urlset>\n';

  const outputPath = path.join(__dirname, 'public', 'sitemap.xml');
  fs.writeFileSync(outputPath, xml, 'utf8');
  console.log(`Successfully generated sitemap with ${urls.length} URLs at: ${outputPath}`);
}

generateSitemap();
