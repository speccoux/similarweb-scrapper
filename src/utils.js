const fs = require('fs');
const path = require('path');
const csv = require('csv-parse/sync');
const CONFIG = require('./config');

// ============================================================================
// VALIDATION
// ============================================================================

const validateDomains = (domains) => {
  if (!Array.isArray(domains) || domains.length === 0) {
    throw new Error('❌ Invalid input: empty domain array');
  }

  const validDomains = domains
    .map(d => (typeof d === 'string' ? d.trim().toLowerCase() : null))
    .filter(d => d !== null && d !== '');

  const uniqueDomains = [...new Set(validDomains)];

  const filtered = uniqueDomains.filter(domain => {
    const domainRegex = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
    if (!domainRegex.test(domain)) {
      console.warn(`⚠️  Ignored (invalid format): ${domain}`);
      return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    throw new Error('❌ No valid domains after validation');
  }

  const removed = domains.length - filtered.length;
  if (removed > 0) {
    console.log(`⚠️  ${removed} domain(s) ignored (duplicates or invalid format)\n`);
  }

  return filtered;
};

// ============================================================================
// CSV PARSING
// ============================================================================

const parseCSVInput = (filename) => {
  const csvPath = path.join(CONFIG.inputsDir, filename);

  if (!fs.existsSync(csvPath)) {
    throw new Error(`❌ CSV file not found: ${csvPath}`);
  }

  const fileContent = fs.readFileSync(csvPath, 'utf-8');

  try {
    const records = csv.parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    if (records.length === 0) {
      throw new Error('❌ Empty CSV');
    }

    if (!records[0].hasOwnProperty('domain')) {
      const availableColumns = Object.keys(records[0]);
      throw new Error(
        `❌ Column 'domain' not found.\nAvailable columns: ${availableColumns.join(', ')}`
      );
    }

    const domains = records
      .map(row => row.domain)
      .filter(domain => domain && domain.trim() !== '');

    return validateDomains(domains);
  } catch (error) {
    if (error.message.startsWith('❌')) {
      throw error;
    }
    throw new Error(`❌ CSV parsing error: ${error.message}`);
  }
};

// ============================================================================
// DATE UTILITIES
// ============================================================================

const getToday = () => new Date();

const getThreeMonthsAgo = () => {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() - CONFIG.dateRangeMonths, 1);
};

const formatDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}%7C${month}%7C${day}`;
};

// ============================================================================
// HELPERS
// ============================================================================

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const safeRound = (value, decimals = 2) => {
  if (value === null || value === undefined) return null;
  return Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals);
};

module.exports = {
  validateDomains,
  parseCSVInput,
  getToday,
  getThreeMonthsAgo,
  formatDate,
  sleep,
  safeRound,
};

