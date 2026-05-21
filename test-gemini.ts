import dotenv from "dotenv";

dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;

async function testModel(modelName: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${API_KEY}`;
  
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Referer": "https://nationaldayquest.com/"
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Hello" }] }]
      })
    });
    
    const data = await response.json();
    console.log(`--- Model: ${modelName} ---`);
    console.log("Status:", response.status);
    if (response.ok) {
      console.log("Response text:", data.candidates?.[0]?.content?.parts?.[0]?.text);
    } else {
      console.log("Error response:", JSON.stringify(data));
    }
  } catch (err) {
    console.error(`Fetch error for ${modelName}:`, err);
  }
}

async function run() {
  await testModel("gemini-3-flash-preview");
  await testModel("gemini-2.5-flash");
  await testModel("gemini-2.0-flash");
  await testModel("gemini-1.5-flash");
}

run();
