import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import admin from "firebase-admin";
import { getFirestore } from "firebase-admin/firestore";
import { format, addDays } from "date-fns";
import dotenv from "dotenv";
import https from "https";
import sharp from "sharp";
import { nationalRegistry } from "./src/data/nationalRegistry";
import { floatingHolidays } from "./src/data/floatingHolidays";
import holidayContent from "./src/data/holidayContent.json";

dotenv.config();

// Helper to generate slug for quest URLs
const getSlug = (name: string) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
};

let db: any = null;

function getDb() {
  if (!db) {
    if (!admin.apps.length) {
      try {
        admin.initializeApp();
      } catch (err) {
        console.error("Failed to initialize Firebase Admin:", err);
      }
    }
    db = getFirestore('ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a');
  }
  return db;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Sitemap Generation Route
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const siteDomain = `${req.protocol}://${req.get('host')}`;
      const urls: string[] = [];
      
      // Start date: Jan 1st of the current year (2026)
      let currentDate = new Date(2026, 0, 1);
      const endDate = new Date(2026, 11, 31);

      // Fetch all holidays once for efficiency
      // Using a try-catch for the DB specifically to handle potential missing collections
      let allHolidays: any[] = [];
      try {
        const firestore = getDb();
        const holidaysSnapshot = await firestore.collection('holidays').get();
        allHolidays = holidaysSnapshot.docs.map(doc => doc.data());
      } catch (dbErr) {
        console.warn("Database error fetching holidays for sitemap, continuing with empty list:", dbErr);
      }

      while (currentDate <= endDate) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        
        // Hub URL for the day
        urls.push(`
  <url>
    <loc>${siteDomain}/what-national-day-is-today-${dateStr}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`);

        // Quest URLs for each specific event on this day
        const dayHolidays = allHolidays.filter(h => h.date === dateStr);
        for (const holiday of dayHolidays) {
          if (holiday.name) {
            const slug = getSlug(holiday.name);
            urls.push(`
  <url>
    <loc>${siteDomain}/quest/${slug}</loc>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>`);
          }
        }

        currentDate = addDays(currentDate, 1);
      }

      const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteDomain}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${siteDomain}/llms.txt</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${siteDomain}/llms-full.txt</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>${urls.join('')}
</urlset>`;

      res.header('Content-Type', 'application/xml');
      res.send(sitemap);
    } catch (error) {
      console.error("Critical sitemap generation error:", error);
      res.status(500).send("Error generating sitemap");
    }
  });

  // Sitemap JSON Route (Alternative format for launch verification/tools)
  app.get("/sitemap.json", async (req, res) => {
    try {
      const siteDomain = `${req.protocol}://${req.get('host')}`;
      const urls: any[] = [];
      
      let currentDate = new Date(2026, 0, 1);
      const endDate = new Date(2026, 11, 31);

      let allHolidays: any[] = [];
      try {
        const firestore = getDb();
        const holidaysSnapshot = await firestore.collection('holidays').get();
        allHolidays = holidaysSnapshot.docs.map(doc => doc.data());
      } catch (dbErr) {
        console.warn("Database error fetching holidays for sitemap.json:", dbErr);
      }

      // Add home
      urls.push({
        loc: `${siteDomain}/`,
        changefreq: 'daily',
        priority: 1.0
      });
      urls.push({
        loc: `${siteDomain}/llms.txt`,
        changefreq: 'weekly',
        priority: 0.8
      });
      urls.push({
        loc: `${siteDomain}/llms-full.txt`,
        changefreq: 'weekly',
        priority: 0.8
      });

      while (currentDate <= endDate) {
        const dateStr = format(currentDate, 'yyyy-MM-dd');
        
        urls.push({
          loc: `${siteDomain}/what-national-day-is-today-${dateStr}`,
          changefreq: 'daily',
          priority: 0.8
        });

        const dayHolidays = allHolidays.filter(h => h.date === dateStr);
        for (const holiday of dayHolidays) {
          if (holiday.name) {
            const slug = getSlug(holiday.name);
            urls.push({
              loc: `${siteDomain}/quest/${slug}`,
              changefreq: 'monthly',
              priority: 0.6,
              name: holiday.name
            });
          }
        }

        currentDate = addDays(currentDate, 1);
      }

      res.json({ urls });
    } catch (error) {
      console.error("Critical sitemap.json generation error:", error);
      res.status(500).json({ error: "Error generating sitemap.json" });
    }
  });

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", message: "National Day Quest API is online" });
  });

  app.post("/api/generate-banner", async (req, res) => {
    const { userId, holidayName, scenePrompt, fontStyle, aspectRatio, exportFormat, exportQuality } = req.body;

    if (!userId) {
      return res.status(400).json({ error: "Missing userId" });
    }

    try {
      const firestore = getDb();
      const userRef = firestore.collection("users").doc(userId);
      const userSnap = await userRef.get();

      if (!userSnap.exists) {
        return res.status(404).json({ error: "User not found" });
      }

      const userData = userSnap.data() || {};
      const generationsCount = userData.bannerGenerationsCount || 0;
      const currentCoins = userData.coins !== undefined ? userData.coins : 100;
      const isFree = generationsCount < 3;
      const cost = 20;

      if (!isFree && currentCoins < cost) {
        return res.status(403).json({ error: "Insufficient coins", code: "INSUFFICIENT_COINS" });
      }

      // ─── Call HF FLUX ────────────────────────────────────────────────────────
      const hfApiKey = process.env.HF_API_KEY || process.env.HF_TOKEN;
      if (!hfApiKey) {
        return res.status(500).json({ error: "HF API Key not configured on server" });
      }

      // Generate size based on aspect ratio
      const width = aspectRatio === '9:16' ? 576 : 1024;
      const height = aspectRatio === '9:16' ? 1024 : 576;

      // Construct a very clear visual prompt combining everything and emphasizing correct spelling
      const visualPrompt = scenePrompt 
        ? `${scenePrompt}.` 
        : `A festive and atmospheric celebration background inspired by "${holidayName}".`;
      
      const themeText = holidayName.trim()
        ? `The words "${holidayName.toUpperCase()}" are written in a stylish ${fontStyle || 'Modern'} typography design, centered on the image. It is critical that the text is spelled exactly "${holidayName.toUpperCase()}" with no spelling errors, typos, or duplicate letters.`
        : '';

      const prompt = `Cinematic professional photograph, 3d render. ${visualPrompt} ${themeText} Clean and modern composition, studio lighting, highly detailed.`;

      // Call Hugging Face
      const hfResult: any = await new Promise((resolve, reject) => {
        const postData = JSON.stringify({
          inputs: prompt,
          parameters: { width, height }
        });
        const options = {
          hostname: 'router.huggingface.co',
          port: 443,
          path: '/hf-inference/models/black-forest-labs/FLUX.1-schnell',
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${hfApiKey}`,
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
          },
          timeout: 90000
        };

        const hfReq = https.request(options, (hfRes) => {
          if (hfRes.statusCode !== 200) {
            let body = '';
            hfRes.on('data', chunk => body += chunk);
            hfRes.on('end', () => reject(new Error(`HF status ${hfRes.statusCode}: ${body}`)));
            return;
          }
          const chunks: any[] = [];
          hfRes.on('data', chunk => chunks.push(chunk));
          hfRes.on('end', () => resolve(Buffer.concat(chunks)));
        });
        hfReq.on('error', err => reject(err));
        hfReq.write(postData);
        hfReq.end();
      });

      // Optimize image format and quality using Sharp
      let optimizedBuffer = hfResult;
      const resizeWidth = aspectRatio === '9:16' ? 450 : 800;
      const resizeHeight = aspectRatio === '9:16' ? 800 : 450;
      
      const sharpObj = sharp(hfResult).resize(resizeWidth, resizeHeight, { fit: 'cover', position: 'centre' });

      if (exportFormat === 'jpeg') {
        const quality = Math.round((exportQuality || 0.8) * 100);
        optimizedBuffer = await sharpObj.jpeg({ quality }).toBuffer();
      } else {
        optimizedBuffer = await sharpObj.png().toBuffer();
      }

      // Deduct coins & increment count in Firestore
      const updateData: any = {
        bannerGenerationsCount: admin.firestore.FieldValue.increment(1)
      };
      if (!isFree) {
        updateData.coins = admin.firestore.FieldValue.increment(-cost);
      }
      await userRef.update(updateData);

      const mimeType = exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      res.json({
        success: true,
        base64: optimizedBuffer.toString('base64'),
        mimeType,
        newCoins: isFree ? currentCoins : currentCoins - cost,
        newGenerationsCount: generationsCount + 1
      });

    } catch (err: any) {
      console.error("Banner generation error:", err);
      res.status(500).json({ error: err.message || "Failed to generate banner" });
    }
  });

  app.get("/api/config", (req, res) => {
    res.json({
      appName: "National Day Quest",
      features: {
        chat: true,
        community: true,
        calendar: true
      },
      apiVersion: "1.0.0"
    });
  });

  app.post("/api/feedback", (req, res) => {
    const { userId, message } = req.body;
    console.log(`Received feedback from ${userId}: ${message}`);
    // In a real app, save to DB
    res.json({ success: true, message: "Feedback received!" });
  });

  app.get("/api/stats", (req, res) => {
    // This would normally count from Firestore
    res.json({
      totalUsers: 142,
      activeCelebrations: 12,
      communityPosts: 45
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    // Serve static assets, but do not serve index.html automatically on root request
    app.use(express.static(distPath, { index: false }));
    
    app.get('*', async (req, res) => {
      try {
        const filePath = path.join(distPath, 'index.html');
        if (!fs.existsSync(filePath)) {
          return res.status(404).send("index.html not found");
        }
        
        let html = fs.readFileSync(filePath, 'utf8');
        
        // Parse url path to check if it matches holiday or date hub patterns
        const urlPath = req.path;
        let targetDate = "";
        let targetSlug = "";
        
        // Matches: /what-national-day-is-today-YYYY-MM-DD or /YYYY-MM-DD
        const hubRegex = /^\/(?:what-national-day-is-today-)?(\d{4}-\d{2}-\d{2})\/?$/i;
        // Matches: /what-national-day-is-today-YYYY-MM-DD/holiday-slug or /YYYY-MM-DD/holiday-slug
        const holidayRegex = /^\/(?:what-national-day-is-today-)?(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)\/?$/i;
        
        const hubMatch = urlPath.match(hubRegex);
        const holidayMatch = urlPath.match(holidayRegex);
        
        if (hubMatch) {
          targetDate = hubMatch[1];
        } else if (holidayMatch) {
          targetDate = holidayMatch[1];
          targetSlug = holidayMatch[2];
        }
        
        if (targetDate) {
          const [year, monthStr, dayStr] = targetDate.split("-");
          const monthInt = parseInt(monthStr, 10) - 1;
          const dayInt = parseInt(dayStr, 10);
          
          let title = `What national day is today? ${monthStr}/${dayStr}/${year}`;
          let description = `Discover today's national holidays, special events, and fun history for ${monthStr}/${dayStr}/${year}. Join our interactive daily quest, test your trivia knowledge, and earn badges!`;
          const pageUrl = `https://nationaldayquest.com${urlPath}`;
          let schemaData: any = null;
          
          let holidaysForDay: any[] = [];
          
          // Load enriched calendar details from Firestore
          try {
            const cacheId = `calendar-${year}-${monthStr}`;
            const firestore = getDb();
            const cacheDoc = await firestore.collection("holiday_calendars").doc(cacheId).get();
            if (cacheDoc.exists) {
              const data = cacheDoc.data();
              const allHolidays = data?.holidays || [];
              holidaysForDay = allHolidays.filter((h: any) => h.date === targetDate);
            }
          } catch (dbErr) {
            console.warn("Firestore calendar fetch failed, using local registries:", dbErr);
          }
          
          // Fallback to local registries
          if (holidaysForDay.length === 0) {
            const mmDd = `${monthStr}-${dayStr}`;
            if (nationalRegistry[mmDd]) {
              nationalRegistry[mmDd].forEach(name => {
                holidaysForDay.push({
                  name,
                  date: targetDate,
                  categories: ["National Day"],
                  description: `${name} is observed on ${monthStr}/${dayStr} every year.`
                });
              });
            }
            const yearFloats = floatingHolidays[parseInt(year, 10)] || [];
            yearFloats.forEach(h => {
              if (h.month === monthInt && h.dayOfMonth === dayInt) {
                holidaysForDay.push({
                  name: h.name,
                  date: targetDate,
                  categories: ["Holiday"],
                  description: `${h.name} is a holiday observed in ${year}.`
                });
              }
            });
          }
          
          let ogImage = 'https://nationaldayquest.com/og-banner.jpg';

          if (targetSlug) {
            // Find specific holiday matching slug
            const holiday = holidaysForDay.find(h => {
              const slug = h.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
              return slug === targetSlug;
            });
            
            if (holiday) {
              title = `${holiday.name} | ${monthStr}/${dayStr}/${year} | National Day Quest`;
              description = holiday.description || `Celebrate ${holiday.name} on ${monthStr}/${dayStr}/${year}. Complete daily trivia, explore live discounts, and form alliances to earn XP!`;
              
              // 1. Try to fetch custom image from Firestore holiday_images
              try {
                const firestore = getDb();
                if (firestore) {
                  const imageDoc = await firestore.collection("holiday_images").doc(`image-${targetSlug}`).get();
                  if (imageDoc.exists) {
                    const imgData = imageDoc.data();
                    if (imgData && imgData.imageUrl) {
                      ogImage = imgData.imageUrl;
                    }
                  }
                }
              } catch (dbErr) {
                console.warn("Firestore holiday image fetch failed, using fallbacks:", dbErr);
              }
              
              // 2. Fallbacks
              if (ogImage === 'https://nationaldayquest.com/og-banner.jpg') {
                const localData = (holidayContent as any)[targetSlug] || {};
                const hasGeneratedImage = localData.hasImage === true || holiday.hasImage === true;
                
                if (hasGeneratedImage) {
                  const imgFilename = targetSlug === 'national-paperclip-day' ? 'national-paperclip-day-v2' : targetSlug;
                  const imgExt = localData.imageFormat === 'webp' ? 'webp' : 'jpg';
                  ogImage = `https://nationaldayquest.com/holiday-images/${imgFilename}.${imgExt}`;
                } else if (targetSlug.includes('hamburger')) {
                  ogImage = "https://nationaldayquest.com/hamburger-day-og.jpg";
                } else if (targetSlug.includes('brisket')) {
                  ogImage = "https://nationaldayquest.com/brisket-day-og.jpg";
                } else if (targetSlug.includes('amnesty')) {
                  ogImage = "https://nationaldayquest.com/amnesty-day-og.jpg";
                }
              }
              
              if (ogImage !== 'https://nationaldayquest.com/og-banner.jpg' && holiday.name) {
                ogImage = `https://nationaldayquest.com/api/og-image?bg=${encodeURIComponent(ogImage)}&text=${encodeURIComponent(holiday.name)}&v=4`;
              }
              
              schemaData = {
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
                    "name": holiday.name,
                    "startDate": targetDate,
                    "endDate": targetDate,
                    "description": description,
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
            }
          } else {
            // Date Hub URL
            const holidayNames = holidaysForDay.map(h => h.name).join(", ");
            if (holidayNames) {
              description = `What national day is today? ${monthStr}/${dayStr}/${year} is: ${holidayNames}. Discover daily trivia, scan active deals, and join the quest!`;
            }
            
            schemaData = {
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
                      "text": `${monthStr}/${dayStr}/${year} is ${holidayNames || 'not populated yet'}. Join the quest to solve trivia and claim discounts!`
                    }
                  }]
                }
              ]
            };
          }
          
          // Inject updated metadata into HTML string
          html = html.replace(/<title>[^<]*<\/title>/i, `<title>${title}</title>`);
          html = html.replace(/<meta name="description" content="[^"]*"/i, `<meta name="description" content="${description}"`);
          html = html.replace(/<meta property="og:title" content="[^"]*"/i, `<meta property="og:title" content="${title}"`);
          html = html.replace(/<meta property="og:description" content="[^"]*"/i, `<meta property="og:description" content="${description}"`);
          html = html.replace(/<meta property="og:url" content="[^"]*"/i, `<meta property="og:url" content="${pageUrl}"`);
          html = html.replace(/<meta name="twitter:title" content="[^"]*"/i, `<meta name="twitter:title" content="${title}"`);
          html = html.replace(/<meta name="twitter:description" content="[^"]*"/i, `<meta name="twitter:description" content="${description}"`);
          if (ogImage === 'https://nationaldayquest.com/logo_transparent.png') {
            // Remove default og:image and twitter:image tags so social platforms don't fallback to the generic logo
            html = html.replace(/<meta property="og:image"[^>]*>/i, "");
            html = html.replace(/<meta name="twitter:image"[^>]*>/i, "");
            html = html.replace(/<meta property="og:image:width"[^>]*>/i, "");
            html = html.replace(/<meta property="og:image:height"[^>]*>/i, "");
            html = html.replace(/<meta property="og:image:type"[^>]*>/i, "");
          } else {
            html = html.replace(/<meta property="og:image" content="[^"]*"/i, `<meta property="og:image" content="${ogImage}"`);
            html = html.replace(/<meta name="twitter:image" content="[^"]*"/i, `<meta name="twitter:image" content="${ogImage}"`);
            // Inject/update image dimensions and type for full social media compliance
            const ogImgType   = ogImage.endsWith('.webp') ? 'image/webp' : ogImage.endsWith('.png') ? 'image/png' : 'image/jpeg';
            // WebP holiday images are 800×450; the OG-specific JPGs are 1200×630
            const ogImgWidth  = ogImage.endsWith('.webp') ? '800'  : '1200';
            const ogImgHeight = ogImage.endsWith('.webp') ? '450'  : '630';
            if (html.includes('property="og:image:width"')) {
              html = html.replace(/<meta property="og:image:width" content="[^"]*"/i, `<meta property="og:image:width" content="${ogImgWidth}"`);
              html = html.replace(/<meta property="og:image:height" content="[^"]*"/i, `<meta property="og:image:height" content="${ogImgHeight}"`);
              html = html.replace(/<meta property="og:image:type" content="[^"]*"/i, `<meta property="og:image:type" content="${ogImgType}"`);
            } else {
              // Insert after og:image:alt
              html = html.replace(
                /<meta property="og:image:alt" content="[^"]*"\s*\/>/i,
                `<meta property="og:image:alt" content="National Day Quest" />\n    <meta property="og:image:width" content="${ogImgWidth}" />\n    <meta property="og:image:height" content="${ogImgHeight}" />\n    <meta property="og:image:type" content="${ogImgType}" />`
              );
            }
          }
          
          if (schemaData) {
            const schemaTag = `<script id="seo-schema" type="application/ld+json">${JSON.stringify(schemaData)}</script>`;
            html = html.replace('</head>', `${schemaTag}\n</head>`);
          }
        }
        
        res.send(html);
      } catch (err) {
        console.error("Error generating dynamic tags in wildcard route:", err);
        res.sendFile(path.join(distPath, 'index.html'));
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});
