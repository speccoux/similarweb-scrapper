const fs = require('fs');
const path = require('path');
const { createObjectCsvWriter } = require('csv-writer');
const { parseData } = require('./parser');
const CONFIG = require('./config');

// ============================================================================
// REPROCESS RAW JSON TO CSV
// ============================================================================

const reprocessJsonToCsv = (jsonFilePath, outputPath = null) => {
  console.log(`📂 Reading JSON file: ${jsonFilePath}`);
  
  // Read JSON file
  if (!fs.existsSync(jsonFilePath)) {
    throw new Error(`❌ JSON file not found: ${jsonFilePath}`);
  }

  const rawData = JSON.parse(fs.readFileSync(jsonFilePath, 'utf-8'));
  
  if (!Array.isArray(rawData)) {
    throw new Error('❌ Invalid JSON format: expected an array');
  }

  console.log(`✅ Loaded ${rawData.length} API responses\n`);

  // Group responses by domain
  const responsesByDomain = new Map();
  
  for (const item of rawData) {
    const domain = item.domain;
    if (!domain) {
      console.warn(`⚠️  Skipping item without domain field`);
      continue;
    }

    if (!responsesByDomain.has(domain)) {
      responsesByDomain.set(domain, new Map());
    }

    // Store response data keyed by URL (as parseData expects)
    const url = item.url;
    const responseData = item.response;
    responsesByDomain.get(domain).set(url, responseData);
  }

  console.log(`📊 Processing ${responsesByDomain.size} unique domains...\n`);

  // Parse each domain's data
  const allResults = [];
  for (const [domain, capturedResponses] of responsesByDomain.entries()) {
    try {
      const parsed = parseData(domain, capturedResponses);
      allResults.push(parsed);
      console.log(`✅ ${domain} processed`);
    } catch (error) {
      console.error(`❌ Error processing ${domain}: ${error.message}`);
      // Still add a basic entry with domain
      allResults.push({
        domain,
        last_sync_date: new Date().toISOString(),
      });
    }
  }

  // Generate output path if not provided
  if (!outputPath) {
    const jsonDir = path.dirname(jsonFilePath);
    const jsonBasename = path.basename(jsonFilePath, '.json');
    outputPath = path.join(jsonDir, `${jsonBasename}_reprocessed.csv`);
  }

  // Ensure output directory exists
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Define CSV headers (same as scraper.js)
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

  // Write CSV
  const writer = createObjectCsvWriter({
    path: outputPath,
    header: csvHeaders.map(col => ({ id: col, title: col })),
  });

  return writer.writeRecords(allResults).then(() => {
    console.log(`\n✅ CSV generated: ${outputPath}`);
    console.log(`📊 ${allResults.length} domains processed`);
    return outputPath;
  });
};

// ============================================================================
// CLI
// ============================================================================

const main = () => {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] !== '--json') {
    console.log('❌ Usage: node src/reprocess.js --json <json-file> [output-csv]');
    console.log('\nExample:');
    console.log('  node src/reprocess.js --json output/leads\\ prio1.json');
    console.log('  node src/reprocess.js --json output/leads\\ prio1.json output/reprocessed.csv');
    console.log(`\nJSON files should be in: ${CONFIG.outputDir}`);
    process.exit(1);
  }

  const jsonFile = args[1];
  const outputFile = args[2] || null;

  if (!jsonFile) {
    throw new Error('❌ Usage: --json <json-file> [output-csv]');
  }

  // Resolve path relative to project root or use absolute path
  const jsonPath = path.isAbsolute(jsonFile) 
    ? jsonFile 
    : path.join(process.cwd(), jsonFile);

  reprocessJsonToCsv(jsonPath, outputFile).catch(error => {
    console.error('💥 Error:', error.message);
    process.exit(1);
  });
};

if (require.main === module) {
  main();
}

module.exports = { reprocessJsonToCsv };

