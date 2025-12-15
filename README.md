# SimilarWeb Scraper

A clean, modular Playwright-based scraper to extract website analytics data from SimilarWeb Pro.

## 📋 Features

- ✅ Accepts CSV input with domain list
- ✅ Validates domains (format, duplicates)
- ✅ Scrapes SimilarWeb via Playwright
- ✅ Outputs **raw JSON** (source of truth)
- ✅ Outputs **structured CSV** (ready for BigQuery)
- ✅ Modular, maintainable codebase

## 🚀 Quick Start

### Installation

```bash
npm install
npx playwright install chromium
```

### Usage

1. Place your CSV file in the `inputs/` directory
2. Run the scraper:

```bash
npm start -- --csv leads.csv
```

Or directly:

```bash
node src/cli.js --csv leads.csv
```

## 📁 Project Structure

```
similarweb-scrapper/
├── src/
│   ├── cli.js          # Main entry point (CLI)
│   ├── scraper.js      # Playwright scraping logic
│   ├── parser.js       # Data parsing and transformation
│   ├── reprocess.js    # Reprocess raw JSON files to CSV
│   ├── utils.js        # Validation, CSV parsing, helpers
│   └── config.js       # Configuration settings
├── inputs/              # Input CSV files
├── output/              # Generated JSON and CSV files
├── docs/                # Documentation (BigQuery schema)
├── .browserdata/        # Playwright session (auto-created)
├── package.json
├── .gitignore
└── README.md
```

## 📥 Input Format

**File:** `inputs/leads.csv`

Minimum structure (requires `domain` column):

```csv
domain
google.com
facebook.com
github.com
```

You can include additional columns (they will be ignored):

```csv
domain,company_name,email
google.com,Google,contact@google.com
facebook.com,Facebook,info@facebook.com
```

**Validation:**
- Valid domain format (e.g., `domain.com`, `sub.domain.com`)
- Duplicates automatically removed
- Empty lines ignored
- Case-insensitive (converted to lowercase)

## 📤 Output

### 1. Raw JSON: `similarweb_raw_YYYY-MM-DDTHH-MM-SS.json`

Original API responses from SimilarWeb (source of truth):

```json
[
  {
    "domain": "google.com",
    "endpoint": "WebsiteOverview/getsimilarsites",
    "url": "https://pro.similarweb.com/api/WebsiteOverview/getsimilarsites?...",
    "timestamp": "2025-12-14T16:43:00.123Z",
    "status": 200,
    "response": { ... raw API data ... }
  }
]
```

**Use case:** Re-parsing if needed, debugging, archiving.

You can reprocess any raw JSON file with updated parser rules using the reprocess tool (see below).

### 2. Structured CSV: `similarweb_data_YYYY-MM-DDTHH-MM-SS.csv`

Parsed, readable data (ready for BigQuery):

```csv
domain,last_sync_date,engagement_visits,engagement_change_pct,bounce_rate,...
google.com,2025-12-14T16:43:00.000Z,1544.39,-0.41,32.53,...
```

#### CSV Columns

**Core:**
- `domain` - Scraped domain
- `last_sync_date` - Scrape timestamp (ISO 8601)

**Engagement:**
- `engagement_visits` - Total visits
- `engagement_change_pct` - Change % (vs previous month)
- `bounce_rate` - Bounce rate (%)
- `avg_monthly_visits` - Average visits/month
- `avg_visit_duration_sec` - Average visit duration (seconds)
- `pages_per_visit` - Pages per visit
- `total_page_views` - Total page views

**Rankings:**
- `global_rank` - Global SimilarWeb rank
- `country_rank` - Country rank
- `category_rank` - Category rank
- `category` - Site category
- `country_code` - Country code (numeric)

**Traffic Split:**
- `desktop_visits` - Desktop visits
- `mobile_web_visits` - Mobile web visits

**Traffic Sources (with % of total):**
- `organic_search_traffic` / `organic_search_traffic_pct`
- `paid_search_traffic` / `paid_search_traffic_pct`
- `social_traffic` / `social_traffic_pct`
- `email_traffic` / `email_traffic_pct`
- `paid_referrals_traffic` / `paid_referrals_traffic_pct`
- `direct_traffic` / `direct_traffic_pct`
- `referral_traffic` / `referral_traffic_pct`
- `total_traffic` - Total traffic

**Note:** Display Ads are not included as they are only available in Marketing Overview endpoints, not Traffic Sources Overview.

**Similar Sites:**
- `similar_sites` - Similar domains separated by `|` (e.g., "domain1.com|domain2.com|...")

## ⚙️ Configuration

Edit `src/config.js` to adjust settings:

```javascript
const CONFIG = {
  delayBetweenSitesMin: 1000,   // Minimum delay between domains (ms)
  delayBetweenSitesMax: 3000,   // Maximum delay between domains (ms)
  waitAfterPageLoadBase: 3000,  // Base wait after page load (ms)
  waitAfterPageLoadRandomMax: 2000, // Additional random delay (0-2000ms)
  dateRangeMonths: 3,            // Date range for data (months)
  // ... other settings
};
```

If you encounter rate limits, increase `delayBetweenSitesMax`.

## 🔑 Authentication

The scraper opens a browser window. On first run:

1. The browser will open on SimilarWeb
2. Log in manually (including 2FA if required)
3. Press ENTER in the terminal when ready to start scraping
4. Session is automatically saved
5. Subsequent runs reuse the session (no re-login needed, but you still need to press ENTER)

**Session stored in:** `.browserdata/`

To force a new login, delete the `.browserdata/` directory.

## 🗄️ BigQuery Integration

### Upload CSV

```sql
-- BigQuery Console
LOAD DATA INTO `project.dataset.similarweb_data`
FROM FILES (
  format = 'CSV',
  uris = ['gs://my-bucket/similarweb_data_2025-12-14.csv']
);
```

Or via `bq` CLI:

```bash
bq load \
  --source_format=CSV \
  project.dataset.similarweb_data \
  gs://my-bucket/similarweb_data_2025-12-14.csv \
  schema.json
```

### BigQuery Schema

See `docs/bigquery-schema.json` for the complete schema definition.

### Query Example

```sql
SELECT 
  l.lead_id,
  l.email,
  l.domain,
  sw.engagement_visits,
  sw.global_rank,
  sw.category,
  SPLIT(sw.similar_sites, '|') as similar_sites,
  sw.last_sync_date
FROM `project.dataset.leads` l
LEFT JOIN `project.dataset.similarweb_data` sw 
  ON LOWER(l.domain) = LOWER(sw.domain)
ORDER BY sw.engagement_visits DESC NULLS LAST;
```

## 🔄 Reprocessing Raw JSON Files

If you have old raw JSON files and want to regenerate CSV with updated parser rules, use the reprocess tool:

```bash
node src/reprocess.js --json output/leads\ prio1.json
```

Or with npm:

```bash
npm run reprocess -- --json output/leads\ prio1.json
```

**Custom output path:**
```bash
node src/reprocess.js --json output/leads\ prio1.json output/reprocessed.csv
```

This tool:
- Reads the raw JSON file (same format as scraper output)
- Groups all API responses by domain
- Applies current parsing rules from `parser.js`
- Generates a new CSV file with the same structure as scraper output

**Use case:** When parser logic is updated, you can reprocess old JSON files without re-scraping.

## 📊 Performance

- **Per domain:** ~8-10 seconds (scrape + parse)
- **100 domains:** ~15-20 minutes
- **Limitation:** SimilarWeb rate limits (adjust delays if needed)

## 🐛 Troubleshooting

### "File not found"

```bash
# ❌ WRONG
node src/cli.js --csv /path/to/leads.csv

# ✅ RIGHT - Place file in inputs/
mv /path/to/leads.csv inputs/
node src/cli.js --csv leads.csv
```

### "Column 'domain' not found"

Ensure your CSV has a column named exactly `domain`:

```csv
domain          # ✓ OK
Domain          # ✗ NOK (uppercase)
website         # ✗ NOK (different name)
```

### Scraper stops / timeout

- Increase `waitAfterPageLoadBase` to 5000ms
- Increase `delayBetweenSitesMax` to 5000ms
- Check internet connection

### "No data" / empty columns

- Verify SimilarWeb session is active
- Delete `.browserdata/` and restart (force re-login)
- Check for rate limits (wait a few hours)

## 📝 Development

### Module Overview

- **`src/cli.js`** - Command-line interface and argument parsing
- **`src/scraper.js`** - Playwright browser automation and network interception
- **`src/parser.js`** - Data extraction and transformation from API responses
- **`src/reprocess.js`** - Reprocess raw JSON files to CSV with current parser rules
- **`src/utils.js`** - Domain validation, CSV parsing, date utilities
- **`src/config.js`** - Centralized configuration

### Adding New Data Fields

1. Update `src/parser.js` to extract the new field
2. Add the field to the CSV headers in `src/scraper.js`
3. Update the BigQuery schema if needed

## 📄 License

MIT

---

**Version:** 1.0.0  
**Last updated:** December 2025
