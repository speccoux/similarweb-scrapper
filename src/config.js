const path = require('path');

const CONFIG = {
  // Delay between sites: random between 1-3 seconds (in milliseconds)
  delayBetweenSitesMin: 1000,
  delayBetweenSitesMax: 3000,
  // Wait after page load: 3 seconds base + random additional delay
  waitAfterPageLoadBase: 3000,
  waitAfterPageLoadRandomMax: 2000, // Additional random delay (0-2s)
  browserDataDir: path.join(__dirname, '..', '.browserdata'),
  inputsDir: path.join(__dirname, '..', 'inputs'),
  outputDir: path.join(__dirname, '..', 'output'),
  similarWebUrl: 'https://pro.similarweb.com',
  dateRangeMonths: 3,
};

module.exports = CONFIG;

