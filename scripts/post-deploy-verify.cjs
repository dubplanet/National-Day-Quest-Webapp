const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env
dotenv.config();

// Default target URL
const DEFAULT_URL = "https://my-project-1491456266657.web.app";
const targetUrl = process.argv[2] || DEFAULT_URL;

console.log(`\n🔍 [Deploy Verification] Fetching target URL: ${targetUrl}...`);

async function run() {
  try {
    const response = await fetch(targetUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch page: Status ${response.status} ${response.statusText}`);
    }
    
    const html = await response.text();
    
    // Extract head content
    const headStart = html.indexOf('<head>');
    const headEnd = html.indexOf('</head>');
    let headContent = '';
    
    if (headStart !== -1 && headEnd !== -1) {
      headContent = html.substring(headStart + 6, headEnd).trim();
    } else {
      console.warn("⚠️ Warning: Could not locate <head> or </head> tags in the response HTML.");
      headContent = html.substring(0, 5000); // fallback to first 5000 chars
    }

    // Determine which API to use
    const kimiKey = process.env.KIMI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (kimiKey) {
      const baseUrl = process.env.KIMI_API_BASE_URL || "https://api.moonshot.ai/v1";
      const model = process.env.KIMI_MODEL_NAME || "kimi-k2.6";
      
      console.log(`🤖 [Deploy Verification] Using Kimi API (Model: ${model}) at ${baseUrl}`);
      await runKimiVerification(baseUrl, kimiKey, model, headContent);
    } else if (geminiKey) {
      const model = process.env.GEMINI_MODEL_NAME || "gemini-2.5-flash";
      
      console.log(`🤖 [Deploy Verification] Fallback: Using Gemini API (Model: ${model})`);
      await runGeminiVerification(geminiKey, model, headContent);
    } else {
      console.error("\n❌ Error: Neither KIMI_API_KEY nor GEMINI_API_KEY was found in environment variables.");
      console.error("Please add one of these keys to your .env file to enable automated verification.");
      process.exit(1);
    }
    
  } catch (err) {
    console.error(`\n❌ Verification failed: ${err.message}`);
    process.exit(1);
  }
}

async function runKimiVerification(baseUrl, apiKey, model, headContent) {
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const prompt = buildPrompt(headContent);
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model,
      messages: [
        {
          role: "system",
          content: "You are an expert QA and SEO automation assistant. Your task is to analyze HTML elements, metadata, and scripts to verify that deployments are correct and conform to specifications."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 1
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Kimi API returned error: ${JSON.stringify(data)}`);
  }

  const report = data.choices?.[0]?.message?.content;
  if (!report) {
    throw new Error("Kimi API response was empty or did not contain choices.");
  }

  printReport("KIMI K2.6 DEPLOYMENT REPORT", report);
}

async function runGeminiVerification(apiKey, model, headContent) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const prompt = buildPrompt(headContent);
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Referer": "https://nationaldayquest.com/"
    },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: prompt }]
      }]
    })
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Gemini API returned error: ${JSON.stringify(data)}`);
  }

  const report = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!report) {
    throw new Error("Gemini API response was empty or did not contain text.");
  }

  printReport("GEMINI DEPLOYMENT REPORT", report);
}

function buildPrompt(headContent) {
  return `You are analyzing the HTML <head> section of a recently deployed website.
Please review the head content below and perform the following checks:

1. **Bing Webmaster Verification**: Specifically check if the exact meta tag exists:
   <meta name="msvalidate.01" content="A43F4F1E772BEDEDCA1B0FFCCFE25EF9" />
2. **Analytics & Advertising**: Verify that the Google Tag (gtag.js) for G-ZFFDVFY9M4 and Google AdSense script for ca-pub-7944168692021452 are set up or deferred correctly.
3. **Core SEO Tags**: Ensure title, description, canonical link (pointing to nationaldayquest.com), and OpenGraph metadata (og:title, og:description, etc.) are present and properly formatted.
4. **Performance Elements**: Verify preconnect links, preload tags, and custom stylesheet loading mechanisms.

HTML Head Content:
\`\`\`html
${headContent}
\`\`\`

Provide a clean, structured Markdown report. Begin with a clear **STATUS: PASSED** or **STATUS: FAILED** based on whether the Bing verification and essential SEO elements are present and formatted correctly. Explain any warnings or missing elements clearly.`;
}

function printReport(title, content) {
  console.log(`\n================================================================================`);
  console.log(`                     ${title}                      `);
  console.log(`================================================================================\n`);
  console.log(content);
  console.log(`\n================================================================================\n`);
}

run();
