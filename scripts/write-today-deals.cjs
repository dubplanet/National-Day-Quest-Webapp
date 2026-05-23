const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Initialize Firebase Admin pointing to the correct production database
admin.initializeApp({
  projectId: 'my-project-1491456266657',
  databaseId: 'ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a'
});

const db = admin.firestore();
const yyyyMmDd = "2026-05-22";

async function writeDeals() {
  const filePath = path.resolve(__dirname, '../scratch/today-deals.json');
  if (!fs.existsSync(filePath)) {
    console.error("❌ Error: today-deals.json does not exist. Run generate-today-deals first!");
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  for (const [holidayName, deals] of Object.entries(data)) {
    const cacheId = `deal-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${yyyyMmDd}`;
    console.log(`Writing deals for "${holidayName}" to document: ${cacheId}...`);
    
    try {
      const docRef = db.collection('holiday_deals').doc(cacheId);
      await docRef.set({
        deals: deals,
        holidayName: holidayName,
        date: yyyyMmDd,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      });
      console.log(`✓ Successfully wrote ${deals.length} deals to production for "${holidayName}"`);
    } catch (err) {
      console.error(`❌ Failed to write deals for "${holidayName}":`, err.message);
    }
  }

  console.log("\nAll operations complete!");
}

writeDeals();
