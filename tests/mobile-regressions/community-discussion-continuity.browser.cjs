// Run the existing full admitted-client fixture in the protected mobile shard.
process.argv[2]=process.env.EVERCRAFT_QA_ENGINE||'chromium';
require('../community-decks-ui.browser.cjs');
