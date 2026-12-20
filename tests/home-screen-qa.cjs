const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { serveHomeScreen } = require("./support/local-home-screen.cjs");

const root = path.resolve(__dirname, "..");
const unit = ["batch2-lands.test.cjs", "commander-legality.test.cjs", "mechanic-tokens.test.cjs",
  "new-printing-dates.test.cjs", "deck-new-badge.test.cjs", "deck-save-rebase.test.cjs", "deck-library-navigation.test.cjs", "rules-interactions.test.cjs", "shell-assets.test.cjs", "adaptive-greeting.test.cjs", "sw-card-art.cjs", "sw-launch-cache.cjs", "sw-security.cjs"];
const checks = {
  consistency: "cross-system-integrity", provider: "provider-resilience", updateCoherence: "update-coherence", firstUse: "home-screen-first-use", diagnostics: "home-screen-diagnostics", operations: "recommendation-cache-operations", capacity: "deck-library-capacity", creation: "build-from-scratch", deckCreationSheet: "deck-creation-sheet", deckSheetNotificationsParity: "deck-sheet-notifications-parity", sharedSheetClose: "shared-sheet-close", profileSheetDismissal: "profile-sheet-dismissal", storage: "local-library-persistence", newBadge: "deck-new-badge", removal: "decklist-removal", landHeadings: "decklist-land-token-headings", printings: "card-data-integrity",
  directoryFilterActions: "directory-filter-actions", deckNeutralActions: "deck-neutral-actions", deckEditSwipeScroll: "deck-edit-swipe-scroll", exact: "exact-printing", printingHold: "printing-hold", printingPickerLayout: "printing-picker-layout", printingPickerVisual: "printing-picker-visual", deckDestinationViewport: "deck-destination-viewport", exportConfirmation: "export-confirmation", artwork: "decklist-printing-warm", navigation: "card-directory-interruptions", routeVisits: "route-visits", libraryNavigation: "deck-library-navigation", libraryResponsive: "library-responsive", homeResponsive: "home-responsive", releaseResponsive: "new-releases-responsive", directoryResponsive: "directory-responsive", forgeResponsive: "forge-responsive", analysisResponsive: "analysis-responsive", upgradesResponsive: "upgrades-responsive", overviewResponsive: "overview-responsive", deckQuickAdd: "decklist-quick-add", deckCategoryRail: "decklist-jump-rail", iconography: "premium-iconography", adaptiveGreeting: "adaptive-greeting",
  gestures: "sheet-swipe", analysis: "analysis-snapshot", comboDisclosure: "analysis-combo-disclosure", recommendations: "upgrade-filters",
  scanner: "scanner-confidence", scanDeck: "scan-new-deck", rules: "rules-sources", stack: "stack-touch", guidedStack: "guided-stack",
  accessibility: "home-screen-accessibility", offline: "install-update", viewport: "mobile-viewport", installedDockViewport: "installed-dock-viewport", installedWindowBottom: "installed-window-bottom", installedIosCanvas: "installed-ios-canvas", forgeSharedCheckActions: "forge-shared-check-actions",
  polish: "local-visual-polish", performance: "home-screen-performance", reliability: "home-screen-reliability",
  network: "home-screen-network", resources: "home-screen-resources", inbox: "release-reminder-preference", inboxCalendar: "release-reminder-calendar",
  artworkRelaunch: "home-art-relaunch", launchRecoveryAction: "launch-recovery-action", installHelpAction: "install-help-action", artworkRecovery: "upgrade-art-recovery", upgradeSwipeRecovery: "upgrade-swipe-recovery", enlargedSwipe: "enlarged-card-swipe",
  security: "home-screen-security", importDeck: "deck-import", motion: "text-motion", tokenSearch: "playtest-token-search", playtest: "playtest-workspace", playtestSharedActions: "playtest-actions", playtestTrialPrinting: "playtest-trial-printing", analysisFeedbackAction: "analysis-feedback-action", profileCropActions: "profile-crop-actions", releaseWindows: "release-windows", interactions: "mobile-interactions", synergies: "synergy-viewer", synergyDetails: "key-synergies", cardFacts: "stable-card-facts", sharedCardGrid: "shared-card-grid", sharedTileCaptions: "shared-tile-captions", sharedMatchedCaptions: "shared-matched-captions", previewGridSurface: "preview-grid-surface", newPrintingTileAudit: "new-printing-tile-audit",
};
const smoke = ["node", "creation", "storage", "printings", "navigation", "gestures", "accessibility", "security"];

function run(args, env, timeout = 300000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(process.execPath, args, { cwd: root, env, detached: true });
    let output = "", expired = false;
    for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { output += chunk; });
    const timer = setTimeout(() => {
      expired = true;
      try { process.kill(-child.pid, "SIGKILL"); } catch (error) {
        if (error.code !== "ESRCH") reject(error);
      }
    }, timeout);
    child.on("error", error => { clearTimeout(timer); reject(error); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, output, elapsed: Date.now() - start, expired });
    });
  });
}

async function negativeChecks(env) {
  const mutations = [
    ["wrong Oracle printing", "printings", "row?.oracle_id===oracle", "row?.oracle_id!=null", /AssertionError.*wrong Oracle cache row must never reach the picker/],
    ["lost focus after dismissal", "accessibility", "state.trigger.focus({preventScroll:true});", "void state.trigger;", /coverRestored/],
  ];
  for (const [name, suite, original, replacement, diagnostic] of mutations) {
    const server = await serveHomeScreen(() => root, { transform(filename, bytes) {
      if (filename !== "/app.js") return bytes;
      const source = bytes.toString("utf8");
      assert.equal(source.split(original).length, 2, "mutation marker must occur exactly once");
      return source.replace(original, replacement);
    } });
    try {
      const result = await run(["tests/" + checks[suite] + ".browser.cjs"],
        { ...env, EVERCRAFT_TEST_URL: server.base }, 60000);
      assert(result.code === 1 && !result.expired && diagnostic.test(result.output),
        name + " must fail its intended assertion\n" + result.output);
      console.log("DETECTED " + name);
    } finally { await server.close(); }
  }
}

async function main() {
  const requested = process.argv.slice(2);
  if (requested[0] === "--list") {
    console.log(["smoke", "full", "negative", "node", ...Object.keys(checks)].join("\n"));
    return;
  }
  const suites = [...new Set((requested.length ? requested : ["smoke"]).flatMap(name =>
    name === "smoke" ? smoke : name === "full" ? ["node", ...Object.keys(checks)] : [name]))];
  for (const name of suites) assert(name === "node" || name === "negative" || Object.hasOwn(checks, name), "Unknown suite " + name);
  const env = { ...process.env };
  for (const name of Object.keys(env)) {
    if (/^EVERCRAFT_.*_BASELINE(?:_BUILD)?$/.test(name) ||
        ["EVERCRAFT_FIXED_BUILD", "EVERCRAFT_PERF_ROOT", "EVERCRAFT_RELIABILITY_SLOW_ONLY"].includes(name)) delete env[name];
  }
  if (suites.some(name => name !== "node")) {
    require.resolve(env.EVERCRAFT_PLAYWRIGHT || "playwright");
    const systemBrowser = spawnSync("which", ["chromium"], { encoding: "utf8" });
    if (!env.EVERCRAFT_QA_CHROMIUM && systemBrowser.status === 0) env.EVERCRAFT_QA_CHROMIUM = systemBrowser.stdout.trim();
  }
  let archive, server, failed = false;
  try {
    if (suites.includes("offline") && !env.EVERCRAFT_PREVIOUS_BUILD) {
      archive = await fs.mkdtemp(path.join(os.tmpdir(), "evercraft-qa-previous-"));
      const tar = path.join(archive, "previous.tar");
      const ref = env.EVERCRAFT_QA_PREVIOUS_REF || "8835fcd7256861ca8a614e10f421b7b21b2935a6";
      assert.equal(spawnSync("git", ["archive", "--format=tar", "-o", tar, ref], { cwd: root, stdio: "inherit" }).status, 0);
      assert.equal(spawnSync("tar", ["-xf", tar, "-C", archive], { stdio: "inherit" }).status, 0);
      await fs.rm(tar);
      env.EVERCRAFT_PREVIOUS_BUILD = archive;
    }
    if (suites.some(name => Object.hasOwn(checks, name))) {
      server = await serveHomeScreen(() => root);
      env.EVERCRAFT_TEST_URL = server.base;
    }
    for (const name of suites) {
      if (name === "negative") { await negativeChecks(env); continue; }
      const args = name === "node" ? ["--test", ...unit.map(file => "tests/" + file)] : ["tests/" + checks[name] + ".browser.cjs"];
      const result = await run(args, env);
      console.log((result.code === 0 ? "PASS " : "FAIL ") + name + " (" + (result.elapsed / 1000).toFixed(1) + "s)");
      if (result.code === 0) continue;
      failed = true;
      if (result.expired) console.error("Suite exceeded its five-minute limit and was stopped.");
      console.error(result.output || result.signal || result.code);
    }
  } finally {
    await server?.close();
    if (archive) await fs.rm(archive, { recursive: true, force: true });
  }
  if (failed) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
