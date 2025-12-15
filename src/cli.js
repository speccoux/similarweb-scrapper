const { parseCSVInput } = require('./utils');
const { runScraper } = require('./scraper');
const CONFIG = require('./config');

const main = async () => {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] !== '--csv') {
    console.log('❌ Usage: node src/cli.js --csv <filename>');
    console.log('\nExample:');
    console.log('  node src/cli.js --csv leads.csv');
    console.log(`\nCSV files must be in the directory: ${CONFIG.inputsDir}`);
    process.exit(1);
  }

  const filename = args[1];

  if (!filename) {
    throw new Error('❌ Usage: --csv <filename>');
  }

  console.log(`📂 Reading CSV: inputs/${filename}`);
  const domains = parseCSVInput(filename);
  console.log(`✅ ${domains.length} domains validated\n`);

  await runScraper(domains);
};

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});

