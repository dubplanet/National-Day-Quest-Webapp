const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');

admin.initializeApp({
  projectId: 'my-project-1491456266657'
});

const db = getFirestore('ai-studio-2b83eb33-5329-463e-a541-11b7bca1367a');

async function testRead() {
  const docRef = db.collection('holiday_deals').doc('deal-world-turtle-day-2026-05-23');
  const snap = await docRef.get();
  if (snap.exists) {
    console.log("Document exists!");
    console.log(snap.data());
  } else {
    console.log("Document does not exist!");
  }
}
testRead();
