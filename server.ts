import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import admin from "firebase-admin";
import { format, addDays } from "date-fns";
import dotenv from "dotenv";

dotenv.config();

// Helper to generate slug for quest URLs
const getSlug = (name: string) => {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
};

let db: admin.firestore.Firestore | null = null;

function getDb() {
  if (!db) {
    if (!admin.apps.length) {
      try {
        admin.initializeApp();
      } catch (err) {
        console.error("Failed to initialize Firebase Admin:", err);
      }
    }
    db = admin.firestore();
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
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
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
