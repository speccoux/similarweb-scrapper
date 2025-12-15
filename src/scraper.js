const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { createObjectCsvWriter } = require('csv-writer');
const CONFIG = require('./config');
const { getToday, getThreeMonthsAgo, formatDate, sleep } = require('./utils');
const { parseData } = require('./parser');

// ============================================================================
// NETWORK INTERCEPTOR
// ============================================================================

const setupNetworkInterceptor = (page) => {
  const capturedResponses = new Map();

  const responseHandler = async (response) => {
    const url = response.url();
    if (url.includes('widgetApi') || url.includes('api/WebsiteOverview/getsimilarsites')) {
      try {
        const status = response.status();
        if (status >= 200 && status < 300) {
          const contentType = response.headers()['content-type'] || '';
          if (contentType.includes('application/json')) {
            const json = await response.json();

            if (json.error || json.message) {
              console.log(`    ⚠️  Error: ${JSON.stringify(json.error || json.message)}`);
            }

            capturedResponses.set(url, json);

            const endpointName = url.includes('widgetApi/')
              ? url.split('widgetApi/')[1]?.split('?')[0]
              : url.includes('api/')
                ? url.split('api/')[1]?.split('?')[0]
                : url.split('/').pop();
            console.log(`    ✓ ${endpointName}`);
          }
        } else if (status === 429) {
          console.log(`    ⚠️  Rate limit (429)`);
        }
      } catch (e) {
        // Ignore non-JSON errors
      }
    }
  };

  page.on('response', responseHandler);

  return {
    capturedResponses,
    cleanup: () => page.off('response', responseHandler),
  };
};

// ============================================================================
// LOGIN
// ============================================================================

const loginToSimilarWeb = async (page) => {
  const readline = require('readline');
  
  try {
    console.log('🔐 Checking session...');
    
    // Navigate to SimilarWeb ONCE at the start (only if on about:blank or empty)
    try {
      const currentUrl = page.url();
      if (!currentUrl || currentUrl === 'about:blank' || !currentUrl.includes('similarweb.com')) {
        console.log('🌐 Navigating to SimilarWeb...');
        await page.goto(CONFIG.similarWebUrl, {
          waitUntil: 'domcontentloaded',
          timeout: 60000,
        });
        await sleep(2000);
      }
    } catch (error) {
      console.log('⚠️  Error during initial navigation, continuing...');
      await sleep(2000);
    }
    
    // Check if already logged in
    try {
      const currentUrl = page.url();
      if (currentUrl && !currentUrl.includes('/login') && !currentUrl.includes('/sign-in') && currentUrl.includes('similarweb.com')) {
        try {
          const hasDashboard = await page.evaluate(() => {
            return document.body.innerText.includes('Dashboard') || 
                   document.body.innerText.includes('Website Analysis') ||
                   window.location.href.includes('#/');
          });
          if (hasDashboard) {
            console.log('✅ Active session, already logged in');
            return true;
          }
        } catch (e) {
          // Continue to manual login
        }
      }
    } catch (e) {
      // Continue to manual login
    }
  } catch (error) {
    console.log('⚠️  Error during session check:', error.message);
    // Continue to manual login
  }
  
  // Need to login - wait for manual login
  try {
    console.log('\n🔑 Login required');
    console.log('   📌 Browser is open on SimilarWeb');
    console.log('   📌 Log in manually (including 2FA if necessary)');
    console.log('   📌 DO NOT CLOSE the browser');
    console.log('   📌 The script will NOT interfere with your navigation\n');
    
    // STOP all navigation - user navigates manually from here
    
    // Wait for user to press Enter to confirm they're logged in
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    
    return new Promise((resolve) => {
      rl.question('   ✅ Press ENTER once you are logged in and ready to start scraping...\n', async () => {
        rl.close();
        
        // Verify login after user confirms
        console.log('\n   🔍 Verifying connection...');
        await sleep(1000);
        
        try {
          const url = page.url();
          const pageContent = await page.evaluate(() => {
            try {
              return {
                url: window.location.href,
                hasDashboard: document.body.innerText.includes('Dashboard') || 
                              document.body.innerText.includes('Website Analysis') ||
                              window.location.href.includes('#/'),
              };
            } catch (e) {
              return { url: window.location.href, hasDashboard: false };
            }
          });
          
          // Check if logged in
          if (!url.includes('/login') && !url.includes('/sign-in')) {
            if (pageContent.hasDashboard || (url.includes('pro.similarweb.com') && !url.includes('login'))) {
              console.log('   ✅ Connection confirmed!');
              await sleep(1000);
              resolve(true);
              return;
            }
          }
          
          console.log('   ⚠️  Connection not detected, but continuing...');
          console.log('   💡 If you are not logged in, scraping may fail');
          resolve(false);
        } catch (error) {
          console.log('   ⚠️  Error during verification:', error.message);
          console.log('   💡 Continuing with scraping...');
          resolve(false);
        }
      });
    });
  } catch (error) {
    console.log('⚠️  Error during login procedure:', error.message);
    console.log('💡 Browser remains open - you can log in manually');
    return false;
  }
};

// ============================================================================
// MAIN SCRAPER
// ============================================================================

const runScraper = async (domains) => {
  console.log(`\n📊 Scraping SimilarWeb for ${domains.length} domains`);
  console.log(`📅 Period: ${getThreeMonthsAgo().toLocaleDateString()} to ${getToday().toLocaleDateString()}\n`);

  const browser = await chromium.launchPersistentContext(
    CONFIG.browserDataDir,
    {
      headless: false,
      args: ['--disable-blink-features=AutomationControlled'],
    }
  );

  const page = browser.pages()[0] || await browser.newPage();
  const allResults = [];
  const allRawResponses = [];

  try {
    // Init & Login
    console.log('🌐 Opening SimilarWeb...');
    let loggedIn = false;
    
    try {
      loggedIn = await loginToSimilarWeb(page);
    } catch (loginError) {
      console.log('⚠️  Error during connection check:', loginError.message);
      console.log('💡 Browser remains open - you can log in manually');
      console.log('💡 Waiting 30 seconds to allow you to log in...');
      await sleep(30000);
      // Try to check again
      try {
        const currentUrl = page.url();
        if (!currentUrl.includes('/login') && !currentUrl.includes('/sign-in')) {
          loggedIn = true;
          console.log('✅ Connection detected after wait!');
        }
      } catch (e) {
        // Continue anyway
      }
    }
    
    if (!loggedIn) {
      console.log('⚠️  Connection not confirmed, but continuing with scraping...');
      console.log('💡 If you are not logged in, scraping may fail');
    } else {
      console.log('✅ Ready to scrape\n');
    }

    // Domain loop
    for (let i = 0; i < domains.length; i++) {
      const domain = domains[i];
      console.log(`🔍 [${i + 1}/${domains.length}] ${domain}`);

      const interceptor = setupNetworkInterceptor(page);

      const fromDate = formatDate(getThreeMonthsAgo());
      const toDate = formatDate(getToday());
      const domainUrl = `${CONFIG.similarWebUrl}/#/digitalsuite/websiteanalysis/overview/website-performance/*/999/1m?webSource=Total&key=${domain}`;

      try {
        await page.goto(domainUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        console.log(`  ⏳ Waiting for requests...`);
        // Base wait + random additional delay
        await sleep(CONFIG.waitAfterPageLoadBase);
        const randomAdditional = Math.floor(Math.random() * (CONFIG.waitAfterPageLoadRandomMax + 1));
        if (randomAdditional > 0) {
          await sleep(randomAdditional);
        }
      } catch (error) {
        console.log(`  ⚠️  Navigation error: ${error.message}`);
        await sleep(5000);
      }

      // Store raw responses
      const responsesForParsing = new Map();
      for (const [url, responseData] of interceptor.capturedResponses.entries()) {
        responsesForParsing.set(url, responseData);

        const endpointName = url.includes('widgetApi/')
          ? url.split('widgetApi/')[1]?.split('?')[0]
          : url.includes('api/')
            ? url.split('api/')[1]?.split('?')[0]
            : url.split('/').pop();

        allRawResponses.push({
          domain,
          endpoint: endpointName || url,
          url: url,
          timestamp: new Date().toISOString(),
          status: 200,
          response: responseData,
        });
      }

      // Parse
      const parsed = parseData(domain, responsesForParsing);
      allResults.push(parsed);
      interceptor.cleanup();

      console.log(`✅ ${domain} completed`);

      if (i < domains.length - 1) {
        // Random delay between 1-3 seconds
        const delayMs = Math.floor(Math.random() * (CONFIG.delayBetweenSitesMax - CONFIG.delayBetweenSitesMin + 1)) + CONFIG.delayBetweenSitesMin;
        const delaySec = (delayMs / 1000).toFixed(1);
        console.log(`  ⏸️  Pause ${delaySec}s...`);
        await sleep(delayMs);
      }
    }

    // ========================================================================
    // EXPORT RESULTS
    // ========================================================================

    if (!fs.existsSync(CONFIG.outputDir)) {
      fs.mkdirSync(CONFIG.outputDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    // JSON raw (source of truth)
    const rawJsonPath = path.join(CONFIG.outputDir, `similarweb_raw_${timestamp}.json`);
    fs.writeFileSync(rawJsonPath, JSON.stringify(allRawResponses, null, 2));
    console.log(`\n✅ Raw JSON: ${rawJsonPath}`);

    // CSV parsed (for BigQuery)
    const csvPath = path.join(CONFIG.outputDir, `similarweb_data_${timestamp}.csv`);
    
    // Define columns for CSV
    const csvHeaders = [
      'domain',
      'last_sync_date',
      'engagement_visits',
      'engagement_change_pct',
      'bounce_rate',
      'avg_monthly_visits',
      'avg_visit_duration_sec',
      'pages_per_visit',
      'total_page_views',
      'global_rank',
      'country_rank',
      'category_rank',
      'category',
      'country_code',
      'desktop_visits',
      'mobile_web_visits',
      'organic_search_traffic',
      'organic_search_traffic_pct',
      'paid_search_traffic',
      'paid_search_traffic_pct',
      'social_traffic',
      'social_traffic_pct',
      'email_traffic',
      'email_traffic_pct',
      'paid_referrals_traffic',
      'paid_referrals_traffic_pct',
      'direct_traffic',
      'direct_traffic_pct',
      'referral_traffic',
      'referral_traffic_pct',
      'total_traffic',
      'similar_sites',
    ];

    const writer = createObjectCsvWriter({
      path: csvPath,
      header: csvHeaders.map(col => ({ id: col, title: col })),
    });

    await writer.writeRecords(allResults);
    console.log(`✅ Parsed CSV: ${csvPath}`);

    console.log(`\n🎉 Scraping completed! ${allResults.length} domains processed`);
    console.log(`📂 Outputs in: ${CONFIG.outputDir}`);

    return { results: allResults, rawPath: rawJsonPath, csvPath: csvPath };
  } catch (error) {
    console.error('💥 Error:', error);
    throw error;
  } finally {
    await browser.close();
  }
};

module.exports = { runScraper };

