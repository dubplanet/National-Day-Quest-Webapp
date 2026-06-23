const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const DEFAULT_URL = "https://my-project-1491456266657.web.app";
const targetUrl = process.argv[2] || DEFAULT_URL;

console.log(`\n🔍 [Deploy Verification] Fetching and verifying target URL: ${targetUrl}...`);

async function run() {
  try {
    const response = await fetch(targetUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch page: Status ${response.status} ${response.statusText}`);
    }
    
    const html = await response.text();
    let failed = false;
    const reports = [];

    function check(name, passed, details) {
      reports.push({ name, status: passed ? '✅ PASS' : '❌ FAIL', details });
      if (!passed) failed = true;
    }

    // 1. Bing Webmaster Verification
    const bingTag = 'name="msvalidate.01" content="A43F4F1E772BEDEDCA1B0FFCCFE25EF9"';
    check(
      "Bing Webmaster Verification",
      html.includes(bingTag),
      `Checks for the msvalidate.01 meta tag.`
    );

    // 2. Core SEO Tags
    check(
      "Title Tag",
      /<title>.*<\/title>/i.test(html),
      `Checks for the presence of a <title> tag.`
    );
    check(
      "Meta Description",
      /<meta\s+name="description"\s+content="[^"]*"/i.test(html) || /<meta\s+content="[^"]*"\s+name="description"/i.test(html),
      `Checks for description metadata.`
    );
    check(
      "Canonical Link",
      /<link\s+rel="canonical"\s+href="https:\/\/nationaldayquest.com\/?"/i.test(html) || /<link\s+href="https:\/\/nationaldayquest.com\/?"\s+rel="canonical"/i.test(html),
      `Checks for canonical link pointing to nationaldayquest.com.`
    );
    check(
      "OpenGraph Title",
      /property="og:title"/i.test(html) || /name="og:title"/i.test(html),
      `Checks for og:title tag.`
    );
    check(
      "OpenGraph Description",
      /property="og:description"/i.test(html) || /name="og:description"/i.test(html),
      `Checks for og:description tag.`
    );
    check(
      "OpenGraph Image",
      /property="og:image"/i.test(html) || /name="og:image"/i.test(html),
      `Checks for og:image tag.`
    );

    // 3. Performance Elements
    check(
      "Preconnect Links",
      html.includes('rel="preconnect"') || html.includes("rel='preconnect'"),
      `Checks for resource preconnect tags.`
    );
    check(
      "Image Preloads",
      html.includes('rel="preload"') && html.includes('as="image"'),
      `Checks for logo image preload optimization.`
    );
    check(
      "Google Fonts Preload/Stylesheet loading",
      html.includes('rel="preload"') && html.includes('as="style"'),
      `Checks for anti-render-blocking font stylesheet loading.`
    );

    // Print report
    console.log(`\n================================================================================`);
    console.log(`                          DEPLOYMENT VERIFICATION REPORT                        `);
    console.log(`================================================================================\n`);
    console.log(`STATUS: ${failed ? '❌ FAILED' : '✅ PASSED'}\n`);
    
    console.table(reports);
    
    console.log(`\n================================================================================\n`);

    if (failed) {
      setTimeout(() => process.exit(1), 100);
    } else {
      console.log("🎉 All core verification checks passed successfully!");
      setTimeout(() => process.exit(0), 100);
    }
  } catch (err) {
    console.error(`\n❌ Verification failed: ${err.message}`);
    setTimeout(() => process.exit(1), 100);
  }
}

run();
