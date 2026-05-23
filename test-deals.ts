import dotenv from "dotenv";
dotenv.config();

// Mock window to simulate browser environment if needed, or rely on process.env.NODE_ENV !== 'production'
// set NODE_ENV to production to test fallback, then development to test bypass.
process.env.NODE_ENV = "development";

import { fetchRealTimeDeals } from "./src/services/geminiService";

async function testCase(name: string, holidayName: string, date: string, categories: string[], isFood: boolean, isRetail: boolean) {
  console.log(`\n========================================`);
  console.log(`TEST CASE: ${name}`);
  console.log(`Holiday: "${holidayName}" | Date: ${date} | Categories: ${JSON.stringify(categories)} | isFood: ${isFood} | isRetail: ${isRetail}`);
  console.log(`========================================`);
  
  try {
    const deals = await fetchRealTimeDeals(holidayName, date, categories, isFood, isRetail);
    console.log(`Deals Returned (${deals.length}):`);
    deals.slice(0, 3).forEach((d, idx) => {
      console.log(`  [${idx + 1}] ${d.store}: ${d.offer} (Code: ${d.code || 'None'}, Expiration: ${d.expiration})`);
    });
    if (deals.length > 3) {
      console.log(`  ... and ${deals.length - 3} more deals.`);
    }

    // Assertions / Verifications
    const storesList = deals.map(d => d.store.toLowerCase());
    
    // Check if we hit any food delivery for non-food
    const hasFoodDelivery = storesList.some(s => s.includes("uber eats") || s.includes("doordash") || s.includes("grubhub"));
    console.log(`Verification:`);
    console.log(`  - Has food delivery apps: ${hasFoodDelivery ? "YES" : "NO"}`);
    
    // Check if it matches expected category stores
    const firstStore = deals[0]?.store || "";
    console.log(`  - First store resolved: ${firstStore}`);
  } catch (err) {
    console.error(`  - Failed with error:`, err);
  }
}

async function runTests() {
  // Test Case 0: Today's Holiday (should hit Firestore cache)
  await testCase(
    "Today's Solitaire Day (Firestore hit)",
    "National Solitaire Day",
    "2026-05-22",
    ["Activity"],
    false,
    false
  );

  // Test Case 1: National Pizza Day (Food Category)
  await testCase(
    "Pizza Day", 
    "National Pizza Day", 
    "2026-05-09", 
    ["Food"], 
    true, 
    false
  );

  // Test Case 2: National Gardening Day (Activity Category)
  await testCase(
    "Gardening Day", 
    "National Gardening Day", 
    "2026-05-10", 
    ["Activity"], 
    false, 
    false
  );

  // Test Case 3: National Tech Day (Learning/Tech Category)
  await testCase(
    "Tech Day", 
    "National Tech Day", 
    "2026-05-11", 
    ["Learning"], 
    false, 
    false
  );

  // Test Case 4: National Mini Golf Day (Activity/Golf Category)
  await testCase(
    "Mini Golf Day", 
    "National Mini Golf Day", 
    "2026-05-12", 
    ["Activity"], 
    false, 
    false
  );

  // Test Case 5: Generic Non-Food Day (e.g. National Sleep Over Day, Social Category)
  await testCase(
    "Generic Social Day", 
    "National Sleep Over Day", 
    "2026-05-25", 
    ["Social"], 
    false, 
    false
  );

  // Test Case 6: Custom Food Day (fallback to food delivery)
  await testCase(
    "Custom Food Day", 
    "Unknown Food Celebration", 
    "2026-05-21", 
    ["Food"], 
    true, 
    false
  );

  // Test Case 7: Custom General Day (No food delivery, fallback to retail default)
  await testCase(
    "Custom Retail/General Day", 
    "Unknown General Celebration", 
    "2026-05-21", 
    ["General"], 
    false, 
    false
  );
  
  process.exit(0);
}

runTests();
