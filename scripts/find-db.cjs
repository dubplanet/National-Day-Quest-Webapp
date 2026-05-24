const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

admin.initializeApp({
  projectId: 'my-project-1491456266657'
});

const dbs = {
  'default': getFirestore(),
  'ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a': getFirestore('ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a'),
  'ai-studio-8e93b2c5-2428-403a-9533-41d763f5face': getFirestore('ai-studio-8e93b2c5-2428-403a-9533-41d763f5face')
};

async function checkAll() {
  for (const [dbName, dbInstance] of Object.entries(dbs)) {
    try {
      const docRef = dbInstance.collection('holiday_deals').doc('deal-world-turtle-day-2026-05-23');
      const snap = await docRef.get();
      if (snap.exists) {
        console.log(`✅ FOUND in database "${dbName}":`);
        console.log(`   Updated at: ${snap.updateTime.toDate()}`);
        console.log(`   Deals count: ${snap.data().deals?.length}`);
      } else {
        console.log(`❌ Not found in database "${dbName}"`);
      }
    } catch (err) {
      console.error(`⚠️ Error checking database "${dbName}":`, err.message);
    }
  }
  process.exit(0);
}

checkAll();
