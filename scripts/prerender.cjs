const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const os = require('os');
const { execSync } = require('child_process');

// Load environment variables
dotenv.config();

// Load local static content cache if available
let localHolidayContent = {};
try {
  localHolidayContent = require('../src/data/holidayContent.json');
} catch (e) {
  console.log("No local holidayContent.json found, will fallback to boilerplate defaults.");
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

function markdownToHtml(md) {
  if (!md) return "";
  return md
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .split('\n\n')
    .map(p => {
      p = p.trim();
      if (!p) return "";
      if (p.startsWith('## ')) {
        return `<h3 style="font-size: 16px; font-weight: 800; color: #0f172a; margin: 20px 0 8px 0; text-transform: uppercase; letter-spacing: 0.05em;">${p.substring(3)}</h3>`;
      }
      if (p.startsWith('- ')) {
        const items = p.split('\n').map(li => `<li style="margin-bottom: 6px;">${li.substring(2)}</li>`).join('');
        return `<ul style="padding-left: 20px; margin-bottom: 16px; list-style-type: disc;">${items}</ul>`;
      }
      return `<p style="margin-bottom: 16px; font-size: 14px; font-weight: 500; color: #334155;">${p}</p>`;
    })
    .join('\n')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

// Global caching structures for Firestore data
const factsMap = {};
const historyMap = {};
const dealsMap = {};
const calendarsMap = {};
const holidayImagesMap = {};

const projectId = 'my-project-1491456266657';
const databaseId = 'ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a';
const baseRestUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/${databaseId}/documents`;

// Load Firebase API Key for REST authentication fallback
let apiKey = '';
try {
  const firebaseConfig = require('../firebase-applet-config.json');
  apiKey = firebaseConfig.apiKey || '';
} catch (e) {
  console.log("No firebase-applet-config.json found.");
}

let accessToken = '';

async function getAccessToken() {
  const firebaseConfigPath = path.join(os.homedir(), '.config', 'configstore', 'firebase-tools.json');
  try {
    if (!fs.existsSync(firebaseConfigPath)) return null;
    const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
    const tokens = firebaseConfig.tokens;
    if (!tokens) return null;

    // Use existing access token if it's still valid
    if (tokens.access_token && tokens.expires_at && tokens.expires_at > Date.now() + 60000) {
      console.log("✓ Using valid Firestore access token from Firebase CLI session.");
      return tokens.access_token;
    }

    // Try to trigger a CLI action to refresh the token automatically
    console.log("Firestore access token expired. Triggering CLI token refresh...");
    try {
      execSync('npx firebase projects:list', { stdio: 'ignore' });
      // Re-read file
      firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
      tokens = firebaseConfig.tokens;
      if (tokens && tokens.access_token && tokens.expires_at && tokens.expires_at > Date.now() + 60000) {
        console.log("✓ Successfully refreshed token using Firebase CLI.");
        return tokens.access_token;
      }
    } catch (cliErr) {
      console.warn("⚠️ CLI auto-refresh failed:", cliErr.message);
    }

    if (!tokens.refresh_token) return null;
    
    console.log("Exchanging Firebase CLI refresh token for Firestore access token...");
    const clientId = tokens.client_id || '563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com';
    
    const params = {
      client_id: clientId,
      grant_type: 'refresh_token',
      refresh_token: tokens.refresh_token
    };
    if (tokens.client_secret) {
      params.client_secret = tokens.client_secret;
    }
    
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    });
    
    if (!res.ok) {
      throw new Error(`Token exchange status ${res.status}`);
    }
    
    const data = await res.json();
    return data.access_token;
  } catch (e) {
    console.log('ℹ CLI authentication exchange bypassed/failed:', e.message);
    return null;
  }
}

function unwrapValue(val) {
  if (!val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return parseInt(val.integerValue, 10);
  if ('doubleValue' in val) return val.doubleValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const values = val.arrayValue.values || [];
    return values.map(unwrapValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue.fields || {};
    const obj = {};
    for (const [k, v] of Object.entries(fields)) {
      obj[k] = unwrapValue(v);
    }
    return obj;
  }
  if ('nullValue' in val) return null;
  return val;
}

function unwrapDocument(doc) {
  const fields = doc.fields || {};
  const obj = {};
  for (const [k, v] of Object.entries(fields)) {
    obj[k] = unwrapValue(v);
  }
  return obj;
}

async function fetchCollectionRest(collectionId) {
  let documents = [];
  let pageToken = '';
  do {
    const url = `${baseRestUrl}/${collectionId}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`;
    const headers = {
      "Referer": "https://nationaldayquest.com",
      "Origin": "https://nationaldayquest.com"
    };
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    } else if (apiKey) {
      headers["x-goog-api-key"] = apiKey;
    }
    
    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`REST fetch failed for ${collectionId}: ${res.status} ${res.statusText}`);
    }
    const data = await res.json();
    if (data.documents) {
      documents.push(...data.documents);
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return documents;
}

async function loadFirestoreData() {
  try {
    accessToken = await getAccessToken();
    console.log("Initializing REST Firestore sync...");

    console.log("Fetching holiday calendars...");
    const calendarDocs = await fetchCollectionRest('holiday_calendars');
    calendarDocs.forEach(doc => {
      const data = unwrapDocument(doc);
      if (data && Array.isArray(data.holidays)) {
        data.holidays.forEach(h => {
          const slug = getSlug(h.name);
          calendarsMap[`${h.date}-${slug}`] = h;
        });
      }
    });
    console.log(`✓ Preloaded ${Object.keys(calendarsMap).length} calendar items from holiday_calendars.`);

    console.log("Preloading all holiday facts...");
    const factsDocs = await fetchCollectionRest('holiday_facts');
    factsDocs.forEach(doc => {
      const docId = doc.name.split('/').pop();
      const data = unwrapDocument(doc);
      factsMap[docId] = data.text;
    });
    console.log(`✓ Preloaded ${Object.keys(factsMap).length} facts.`);

    console.log("Preloading all holiday histories...");
    const historyDocs = await fetchCollectionRest('holiday_history');
    historyDocs.forEach(doc => {
      const docId = doc.name.split('/').pop();
      const data = unwrapDocument(doc);
      historyMap[docId] = data.text;
    });
    console.log(`✓ Preloaded ${Object.keys(historyMap).length} histories.`);

    console.log("Preloading all holiday deals...");
    const dealsDocs = await fetchCollectionRest('holiday_deals');
    dealsDocs.forEach(doc => {
      const docId = doc.name.split('/').pop();
      const data = unwrapDocument(doc);
      dealsMap[docId] = data.deals || [];
    });
    console.log(`✓ Preloaded ${Object.keys(dealsMap).length} deals.`);

    console.log("Preloading all custom holiday images...");
    try {
      const imagesDocs = await fetchCollectionRest('holiday_images');
      imagesDocs.forEach(doc => {
        const docId = doc.name.split('/').pop();
        const data = unwrapDocument(doc);
        holidayImagesMap[docId] = data;
      });
      console.log(`✓ Preloaded ${Object.keys(holidayImagesMap).length} holiday images.`);
    } catch (imageErr) {
      console.warn("⚠️ Failed to preload holiday_images, continuing without custom images:", imageErr.message);
    }

  } catch (err) {
    console.warn("⚠️ Firestore REST fetch failed. Pre-rendering will use default fallback templates.", err.message);
  }
}

async function run() {
  const distDir = path.join(__dirname, '..', 'dist');
  const templatePath = path.join(distDir, 'index.html');

  if (!fs.existsSync(templatePath)) {
    console.error(`❌ Error: Vite build template not found at ${templatePath}. Make sure to build Vite assets first.`);
    process.exit(1);
  }

  const templateHtml = fs.readFileSync(templatePath, 'utf8');

  // Load Firestore data
  await loadFirestoreData();

  // Parse local datasets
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

  // Define dates to process (Year 2026)
  const startDate = new Date('2026-01-01T00:00:00Z');
  const endDate = new Date('2026-12-31T00:00:00Z');

  let current = new Date(startDate);
  let totalDirectories = 0;
  let totalFiles = 0;

  console.log("\n🚀 Starting static pre-rendering (SSG)...");

  while (current <= endDate) {
    const year = current.getUTCFullYear();
    const monthVal = current.getUTCMonth() + 1;
    const dayVal = current.getUTCDate();
    const monthStr = String(monthVal).padStart(2, '0');
    const dayStr = String(dayVal).padStart(2, '0');
    const dateStr = `${year}-${monthStr}-${dayStr}`;
    const mdKey = `${monthStr}-${dayStr}`;

    // 1. Gather all holidays on this day
    const dayHolidays = [];
    if (registry[mdKey]) dayHolidays.push(...registry[mdKey]);
    if (floatingMap[mdKey]) dayHolidays.push(...floatingMap[mdKey]);

    const formattedDate = `${monthStr}/${dayStr}/${year}`;

    // 2. Pre-render Date Hub Page: /YYYY-MM-DD
    if (dayHolidays.length > 0) {
      const dayDir = path.join(distDir, dateStr);
      fs.mkdirSync(dayDir, { recursive: true });
      totalDirectories++;

      const pageTitle = `What national day is today? ${formattedDate} | National Day Quest`;
      const holidaysListStr = dayHolidays.join(", ");
      const pageDescription = `Discover what national day is today! ${formattedDate} celebrations: ${holidaysListStr}. Complete daily quests, solve trivia, and find active deals!`;
      const pageUrl = `https://nationaldayquest.com/${dateStr}`;

      // Build JSON-LD FAQ schema
      const schemaData = {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "WebApplication",
            "@id": "https://nationaldayquest.com/#app",
            "name": "National Day Quest",
            "url": "https://nationaldayquest.com/",
            "applicationCategory": "EducationalGame, CalendarApplication",
            "operatingSystem": "All",
            "offers": {
              "@type": "Offer",
              "price": "0",
              "priceCurrency": "USD"
            }
          },
          {
            "@type": "FAQPage",
            "mainEntity": [{
              "@type": "Question",
              "name": "What national day is today?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": `${formattedDate} is ${holidaysListStr}. Complete interactive daily quests and trivia to celebrate!`
              }
            }]
          }
        ]
      };

      // Build Crawler-friendly HTML Body
      const bodyContent = `
  <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
    <header style="margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">
      <p style="font-size: 12px; font-weight: 800; text-transform: uppercase; color: #4f46e5; margin: 0; letter-spacing: 0.1em;">Daily Calendar Archive</p>
      <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin: 8px 0 0 0;">What national day is today? ${formattedDate}</h1>
    </header>
    <main>
      <p style="font-size: 16px; font-weight: 500; color: #334155; margin-bottom: 24px;">
        Discover today's national holidays and special events for ${formattedDate}. Complete interactive daily quests and trivia to celebrate!
      </p>
      <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px; margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Holidays Celebrated Today:</h2>
      <ul style="list-style-type: none; padding: 0; margin: 0;">
        ${dayHolidays.map(hName => {
          const hSlug = getSlug(hName);
          const hKey = `${dateStr}-${hSlug}`;
          const hInfo = calendarsMap[hKey] || {};
          const desc = hInfo.description || `${hName} is celebrated on this day.`;
          return `
          <li style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 18px; margin-bottom: 12px; display: block;">
            <h3 style="font-size: 18px; font-weight: 900; margin: 0 0 6px 0; color: #0f172a; text-transform: uppercase; letter-spacing: -0.02em;">
              <a href="https://nationaldayquest.com/${dateStr}/${hSlug}" style="color: #4f46e5; text-decoration: none;">${hName}</a>
            </h3>
            <p style="margin: 0; font-size: 14px; font-weight: 500; color: #475569;">${desc}</p>
          </li>`;
        }).join('\n')}
      </ul>
    </main>
  </div>
`;

      let html = templateHtml;
      html = html.replace(/<title>[^<]*<\/title>/i, `<title>${pageTitle}</title>`);
      html = html.replace(/<meta name="description" content="[^"]*"/i, `<meta name="description" content="${pageDescription}"`);
      html = html.replace(/<link rel="canonical" href="[^"]*"/i, `<link rel="canonical" href="${pageUrl}"`);
      html = html.replace(/<meta property="og:title" content="[^"]*"/i, `<meta property="og:title" content="${pageTitle}"`);
      html = html.replace(/<meta property="og:description" content="[^"]*"/i, `<meta property="og:description" content="${pageDescription}"`);
      html = html.replace(/<meta property="og:url" content="[^"]*"/i, `<meta property="og:url" content="${pageUrl}"`);
      html = html.replace(/<meta name="twitter:title" content="[^"]*"/i, `<meta name="twitter:title" content="${pageTitle}"`);
      html = html.replace(/<meta name="twitter:description" content="[^"]*"/i, `<meta name="twitter:description" content="${pageDescription}"`);

      const schemaTag = `<script id="seo-schema" type="application/ld+json">${JSON.stringify(schemaData)}</script>`;
      html = html.replace('</head>', `${schemaTag}\n</head>`);
      html = html.replace('<div id="root"></div>', `<div id="root">${bodyContent}</div>`);

      fs.writeFileSync(path.join(dayDir, 'index.html'), html, 'utf8');
      totalFiles++;

      // 3. Pre-render Holiday Page: /YYYY-MM-DD/holiday-slug
      for (const hName of dayHolidays) {
        const slug = getSlug(hName);
        const hDir = path.join(dayDir, slug);
        fs.mkdirSync(hDir, { recursive: true });
        totalDirectories++;

        // Load enriched content
        const hKey = `${dateStr}-${slug}`;
        const enriched = calendarsMap[hKey] || {};
        
        const description = enriched.description || `${hName} is a national celebration observed on ${formattedDate}. Complete interactive quests to learn more.`;
        const category = enriched.category || 'National Day';
        const pageTitle = `${hName} | ${formattedDate} | National Day Quest`;
        const pageDescription = description;
        const pageUrl = `https://nationaldayquest.com/${dateStr}/${slug}`;

        // Get Firestore details or Fallbacks
        const factKey = `fact-${slug}`;
        const historyKey = `history-${slug}`;
        const dealKey = `deal-${slug}-${dateStr}`;

        const localData = localHolidayContent[slug] || {};

        const factText = factsMap[factKey] || localData.fact || `"${hName}" is a widely observed celebration with deep cultural roots. This day typically focuses on community themes, historical remembrance, and brings people together through shared traditions.`;
        
        const historyText = historyMap[historyKey] || localData.history || `## Historical Significance of ${hName}

The commemoration of **${hName}** represents a key cultural and social milestone. Traditionally celebrated on ${monthStr}/${dayStr} each year, this day honors the core values of community, awareness, and shared celebration. Over the years, it has served as an important touchstone for bringing together individuals, families, and organizations to recognize and propagate the positive impact associated with this observance.

## Evolution and Modern Commemoration

Since its establishment, the observance of **${hName}** has evolved alongside changing cultural landscapes. Initially marked by localized events and regional participation, the celebration has expanded to national and global recognition. Today, modern technology, online networks, and social organizations have amplified its reach, allowing participants to share stories, coordinate initiatives, and support related causes globally.

## Facts & General Observations

- **Annual Focus:** Emphasizes continuous learning, community cooperation, and thematic appreciation.
- **Engagement:** Attracts participation across educational institutions, community groups, and digital media channels.
- **Legacy:** Serves as a recurring calendar milestone dedicated to keeping foundational traditions vibrant and accessible for future generations.`;

        const deals = dealsMap[dealKey] || [
          { store: "Target", offer: "Save 10% on celebration supplies", link: "https://www.target.com", code: "No code needed" },
          { store: "DoorDash", offer: "$10 Off celebratory delivery of $15+", link: "https://www.doordash.com", code: "FESTIVAL10" },
          { store: "Grubhub", offer: "Free delivery on orders over $15", link: "https://www.grubhub.com", code: "DELISHFREE" }
        ];

        // Format history markdown to HTML
        const historyHtml = markdownToHtml(historyText);

        // Format deals list to HTML
        const dealsHtml = deals.map(deal => `
          <li style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; margin-bottom: 12px;">
            <strong style="color: #0f172a; display: block; font-size: 16px;">${deal.store}</strong>
            <span style="color: #475569; display: block; font-size: 14px; margin-top: 4px;">${deal.offer}</span>
            ${deal.code && deal.code !== 'No code needed' ? `<code style="background: #e2e8f0; border-radius: 4px; padding: 2px 6px; font-size: 12px; font-weight: 700; margin-top: 8px; display: inline-block; color: #0f172a;">Code: ${deal.code}</code>` : ''}
            <a href="${deal.link || 'https://nationaldayquest.com'}" target="_blank" rel="noopener noreferrer" style="color: #4f46e5; text-decoration: none; font-size: 13px; font-weight: 700; display: block; margin-top: 8px; text-transform: uppercase; letter-spacing: 0.05em;">Grab Deal →</a>
          </li>`).join('\n');

        // Build Schema Event object
        const schemaData = {
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "WebApplication",
              "@id": "https://nationaldayquest.com/#app",
              "name": "National Day Quest",
              "url": "https://nationaldayquest.com/",
              "applicationCategory": "EducationalGame, CalendarApplication",
              "operatingSystem": "All",
              "offers": {
                "@type": "Offer",
                "price": "0",
                "priceCurrency": "USD"
              }
            },
            {
              "@type": "Event",
              "@id": `${pageUrl}#event`,
              "name": hName,
              "startDate": dateStr,
              "endDate": dateStr,
              "description": pageDescription,
              "eventAttendanceMode": "https://schema.org/OnlineEventAttendanceMode",
              "eventStatus": "https://schema.org/EventScheduled",
              "location": {
                "@type": "VirtualLocation",
                "url": pageUrl
              },
              "about": {
                "@type": "Thing",
                "name": "National Celebration"
              }
            }
          ]
        };

        let imageHtml = '';
        let ogImage = 'https://nationaldayquest.com/logo_transparent.png';
        const hasGeneratedImage = (localHolidayContent[slug] && localHolidayContent[slug].hasImage === true) || (enriched && enriched.hasImage === true);

        const imageDocKey = `image-${slug}`;
        const customImgData = holidayImagesMap[imageDocKey];

        if (customImgData && customImgData.imageUrl) {
          ogImage = customImgData.imageUrl;
          const imagePosition = customImgData.imagePosition || '50% 50%';
          imageHtml = `
    <div style="margin-bottom: 32px; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0;">
      <img src="${customImgData.imageUrl}" alt="${hName} Celebration" style="width: 100%; height: 320px; display: block; object-fit: cover; object-position: ${imagePosition};" />
    </div>`;
        } else if (hasGeneratedImage) {
          const imgFilename = slug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : slug;
          ogImage = `https://nationaldayquest.com/holiday-images/${imgFilename}.jpg?v=2`;
          imageHtml = `
    <div style="margin-bottom: 32px; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0;">
      <img src="/holiday-images/${imgFilename}.jpg?v=2" alt="${hName} Celebration" style="width: 100%; height: auto; display: block; max-height: 400px; object-fit: cover;" />
    </div>`;
        } else if (slug === 'national-hamburger-day') {
          ogImage = 'https://nationaldayquest.com/hamburger-day-og.jpg';
          imageHtml = `
    <div style="margin-bottom: 32px; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0;">
      <img src="/hamburger-day-og.jpg" alt="National Hamburger Day Celebration" style="width: 100%; height: auto; display: block; max-height: 400px; object-fit: cover;" />
    </div>`;
        } else if (slug === 'national-brisket-day') {
          ogImage = 'https://nationaldayquest.com/brisket-day-og.jpg';
          imageHtml = `
    <div style="margin-bottom: 32px; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0;">
      <img src="/brisket-day-og.jpg" alt="National Brisket Day Celebration" style="width: 100%; height: auto; display: block; max-height: 400px; object-fit: cover;" />
    </div>`;
        } else if (slug.includes('amnesty')) {
          ogImage = 'https://nationaldayquest.com/amnesty-day-og.jpg';
          imageHtml = `
    <div style="margin-bottom: 32px; border-radius: 24px; overflow: hidden; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); border: 1px solid #e2e8f0;">
      <img src="/amnesty-day-og.jpg" alt="National Amnesty Day Celebration" style="width: 100%; height: auto; display: block; max-height: 400px; object-fit: cover;" />
    </div>`;
        }

        const bodyContent = `
  <article class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
    <header style="margin-bottom: 32px; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px;">
      <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 12px;">
        <span style="background: #e0e7ff; color: #4338ca; padding: 4px 10px; border-radius: 9999px; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em;">${category}</span>
        <time style="color: #94a3b8; font-size: 12px; font-weight: 700;">${formattedDate}</time>
      </div>
      <h1 style="font-size: 36px; font-weight: 900; color: #0f172a; margin: 0 0 12px 0; text-transform: uppercase; letter-spacing: -0.02em;">${hName}</h1>
      <p style="font-size: 18px; font-weight: 600; color: #475569; line-height: 1.5; margin: 0;">${description}</p>
    </header>
    
    ${imageHtml}
    
    <section style="margin-bottom: 40px;">
      <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; border-left: 4px solid #4f46e5; padding-left: 12px; margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.05em;">Interesting Facts</h2>
      <p style="font-size: 15px; color: #334155;">${factText}</p>
    </section>

    <section style="margin-bottom: 40px;">
      <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; border-left: 4px solid #4f46e5; padding-left: 12px; margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.05em;">Statistical & Historical Archive</h2>
      <div style="font-size: 15px; color: #334155;">
        ${historyHtml}
      </div>
    </section>

    <section style="margin-bottom: 40px;">
      <h2 style="font-size: 20px; font-weight: 800; color: #0f172a; border-left: 4px solid #4f46e5; padding-left: 12px; margin-bottom: 16px; text-transform: uppercase; letter-spacing: 0.05em;">Active Deals & Discounts</h2>
      <ul style="list-style-type: none; padding: 0; margin: 0;">
        ${dealsHtml}
      </ul>
    </section>
  </article>
`;

        let html = templateHtml;
        html = html.replace(/<title>[^<]*<\/title>/i, `<title>${pageTitle}</title>`);
        html = html.replace(/<meta name="description" content="[^"]*"/i, `<meta name="description" content="${pageDescription}"`);
        html = html.replace(/<link rel="canonical" href="[^"]*"/i, `<link rel="canonical" href="${pageUrl}"`);
        html = html.replace(/<meta property="og:title" content="[^"]*"/i, `<meta property="og:title" content="${pageTitle}"`);
        html = html.replace(/<meta property="og:description" content="[^"]*"/i, `<meta property="og:description" content="${pageDescription}"`);
        html = html.replace(/<meta property="og:url" content="[^"]*"/i, `<meta property="og:url" content="${pageUrl}"`);
        html = html.replace(/<meta name="twitter:title" content="[^"]*"/i, `<meta name="twitter:title" content="${pageTitle}"`);
        html = html.replace(/<meta name="twitter:description" content="[^"]*"/i, `<meta name="twitter:description" content="${pageDescription}"`);
        html = html.replace(/<meta property="og:image" content="[^"]*"/i, `<meta property="og:image" content="${ogImage}"`);
        html = html.replace(/<meta name="twitter:image" content="[^"]*"/i, `<meta name="twitter:image" content="${ogImage}"`);

        const schemaTag = `<script id="seo-schema" type="application/ld+json">${JSON.stringify(schemaData)}</script>`;
        html = html.replace('</head>', `${schemaTag}\n</head>`);
        html = html.replace('<div id="root"></div>', `<div id="root">${bodyContent}</div>`);

        fs.writeFileSync(path.join(hDir, 'index.html'), html, 'utf8');
        totalFiles++;
      }
    }

    // Advance 1 day
    current.setUTCDate(current.getUTCDate() + 1);
  }

  // 4. Pre-render Standard Informational & Legal Pages
  const staticPages = [
    {
      dir: 'about',
      title: 'About Us | National Day Quest',
      description: 'Learn about our mission at National Day Quest: connecting people globally through daily interactive quests, celebrations, and historic milestones.',
      body: `
        <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
          <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">About Us</h1>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Our Mission</h2>
          <p style="font-size: 15px; color: #334155;">At National Day Quest, we believe that every day brings a reason to celebrate. Our mission is to connect people around the world by discovering, tracking, and celebrating unique national days, cultural observances, and fun historic milestones. We want to bring joy, learning, and curiosity into your daily routine.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Gamified Discovery</h2>
          <p style="font-size: 15px; color: #334155;">We've turned celebration into a game! Earn XP, level up your Seeker status, solve daily trivia challenges, set custom event alerts, and form alliances to earn badges. Celebration is better together, and our interactive quests are designed to be fun for all ages.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Join the Alliance</h2>
          <p style="font-size: 15px; color: #334155;">Whether you are here to scan daily deals, test your knowledge, or share celebration journals in the community, you are part of a global league of adventurers. Start exploring today and build your ultimate streak!</p>
        </div>
      `
    },
    {
      dir: 'contact',
      title: 'Contact Us | National Day Quest',
      description: 'Have feedback, questions about our quests, or interest in partnership deals? Send us a message and our team will get back to you.',
      body: `
        <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
          <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">Contact Us</h1>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Get in Touch</h2>
          <p style="font-size: 15px; color: #334155;">Have feedback, questions about our quests, or interest in partnership deals? Send us a message and our team will get back to you within 24 hours.</p>
          <h3 style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 24px;">Email Support</h3>
          <p style="font-size: 15px; color: #334155;"><a href="mailto:support@nationaldayquest.com" style="color: #4f46e5; text-decoration: none; font-weight: 750;">support@nationaldayquest.com</a></p>
        </div>
      `
    },
    {
      dir: 'privacy',
      title: 'Privacy Policy | National Day Quest',
      description: 'Read the Privacy Policy for National Day Quest to understand how we collect, use, and safeguard your personal information.',
      body: `
        <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
          <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">Privacy Policy</h1>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Information We Collect</h2>
          <p style="font-size: 15px; color: #334155;">We collect information you provide directly to us, such as when you create an account, participate in our community features, or contact our support team. This may include your name, email address, profile picture, and holiday preferences.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">How We Use Your Data</h2>
          <p style="font-size: 15px; color: #334155;">Your data is used to personalize your National Day Quest experience, including holiday suggestions, community interactions, and celebration reminders. We do not sell your personal information to third parties.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Cookies & Tracking</h2>
          <p style="font-size: 15px; color: #334155;">We use cookies to enhance navigation, study site usage, and assist in our marketing efforts. You can manage your cookie preferences through our cookie banner or your browser settings.</p>
        </div>
      `
    },
    {
      dir: 'terms',
      title: 'Terms of Service | National Day Quest',
      description: 'Read the Terms of Service for using National Day Quest. Understand user responsibilities, governing laws, and limitations.',
      body: `
        <div class="static-seo-container" style="max-w: 800px; margin: 40px auto; padding: 20px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6;">
          <h1 style="font-size: 32px; font-weight: 900; color: #0f172a; margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px;">Terms of Service</h1>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Acceptance of Terms</h2>
          <p style="font-size: 15px; color: #334155;">By accessing or using National Day Quest, you agree to be bound by these Terms of Service. If you do not agree to all of these terms, do not use the our services.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">User Responsibilities</h2>
          <p style="font-size: 15px; color: #334155;">Users are responsible for maintaining the confidentiality of their accounts and for all activities that occur under their account. You agree to use the platform for lawful celebration and community sharing purposes only.</p>
          <h2 style="font-size: 20px; font-weight: 800; color: #1e293b; margin-top: 32px;">Limitation of Liability</h2>
          <p style="font-size: 15px; color: #334155;">National Day Quest provides information about national days for entertainment purposes. We are not liable for any inaccuracies or the outcome of any celebration activities suggested by the platform.</p>
        </div>
      `
    }
  ];

  for (const page of staticPages) {
    const pageDir = path.join(distDir, page.dir);
    fs.mkdirSync(pageDir, { recursive: true });
    totalDirectories++;

    const pageUrl = `https://nationaldayquest.com/${page.dir}`;

    const schemaData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebApplication",
          "@id": "https://nationaldayquest.com/#app",
          "name": "National Day Quest",
          "url": "https://nationaldayquest.com/",
          "applicationCategory": "EducationalGame, CalendarApplication",
          "operatingSystem": "All",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          }
        }
      ]
    };

    let html = templateHtml;
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${page.title}</title>`);
    html = html.replace(/<meta name="description" content="[^"]*"/i, `<meta name="description" content="${page.description}"`);
    html = html.replace(/<link rel="canonical" href="[^"]*"/i, `<link rel="canonical" href="${pageUrl}"`);
    html = html.replace(/<meta property="og:title" content="[^"]*"/i, `<meta property="og:title" content="${page.title}"`);
    html = html.replace(/<meta property="og:description" content="[^"]*"/i, `<meta property="og:description" content="${page.description}"`);
    html = html.replace(/<meta property="og:url" content="[^"]*"/i, `<meta property="og:url" content="${pageUrl}"`);
    html = html.replace(/<meta name="twitter:title" content="[^"]*"/i, `<meta name="twitter:title" content="${page.title}"`);
    html = html.replace(/<meta name="twitter:description" content="[^"]*"/i, `<meta name="twitter:description" content="${page.description}"`);

    const schemaTag = `<script id="seo-schema" type="application/ld+json">${JSON.stringify(schemaData)}</script>`;
    html = html.replace('</head>', `${schemaTag}\n</head>`);
    html = html.replace('<div id="root"></div>', `<div id="root">${page.body}</div>`);

    fs.writeFileSync(path.join(pageDir, 'index.html'), html, 'utf8');
    totalFiles++;
  }

  console.log(`\n🎉 Static Pre-Rendering Successful!`);
  console.log(`- Created directories: ${totalDirectories}`);
  console.log(`- Created index.html files: ${totalFiles}\n`);
}

run().catch(err => {
  console.error("❌ Critical error running pre-render:", err);
  process.exit(1);
});
