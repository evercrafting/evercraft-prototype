// Mandatory isolated release-date journey: reminder persistence, live release-day refresh and exact viewer state.
require("../support/unified-card-viewer-cases.cjs")("release-date").catch(error=>{console.error(error);process.exitCode=1});
