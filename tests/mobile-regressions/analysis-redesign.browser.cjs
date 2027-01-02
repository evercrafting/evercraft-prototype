"use strict";
// Permanent regression guard for the redesigned EverCraft Analysis tab:
// Overview-style hero, modern filled chips (no "legal" word, orange GC count),
// unchanged flame ring size, stacked full-art Bracket and Strategy tiles,
// graphite Analyze vs Reanalyze + Playtest buttons with copper arc, no duplicated
// combos/GC/Fix-first below, reduced-motion final state, zero CLS during reveal,
// and zero clipped text or overflow across 320/375/390/402/430 and desktop.
const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const { commanderBrowserFixture } = require("../support/commander-policy-browser.cjs");

const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const policy = await commanderBrowserFixture();
  let browser;
  try {
    browser = engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });

    // 1. Reduced-motion + full structure + responsive widths (320, 375, 390, 402, 430, 1280)
    const ctx = await browser.newContext({
      ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
      viewport: { width: 402, height: 874 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    try {
      await useLocalLibrary(ctx, "Analysis Redesign QA");
      await ctx.route("**/*", async route => {
        const url = new URL(route.request().url());
        if (url.origin === new URL(host.base).origin) return route.continue();
        const payload = policy.routes.get(url.href);
        if (payload) {
          return route.fulfill({
            body: payload,
            contentType: url.pathname.endsWith("/index.html") ? "text/html" : "application/json",
            headers: { "access-control-allow-origin": "*" },
          });
        }
        return route.abort();
      });

      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));

      // Pre-analysis locked screen: graphite Analyze button with open copper arc
      await page.goto(host.base + "#/analysis/gandalf", { waitUntil: "domcontentloaded" });
      const analyzeBtn = page.locator("#ovan[data-a='analyze']");
      await analyzeBtn.waitFor();
      const preCheck = await analyzeBtn.evaluate(el => ({
        hasClass: el.classList.contains("analysis-action-analyze"),
        hasCopperArc: !!el.querySelector("svg.analysis-copper-arc"),
        pathCount: el.querySelectorAll("svg.analysis-copper-arc path").length,
      }));
      assert.equal(preCheck.hasClass, true, "pre-analysis button uses graphite Analyze class");
      assert.equal(preCheck.hasCopperArc, true, "pre-analysis button has copper arc icon");
      assert.equal(preCheck.pathCount, 1, "pre-analysis copper arc is open (no return arrow)");

      // Run analysis
      await analyzeBtn.click();
      await page.locator("#analysis-rerun:not([disabled])").waitFor({ timeout: 30000 });

      // Reduced-motion immediately settles reveal tiles
      assert.equal(
        await page.locator(".analysis-reveal-tiles").getAttribute("data-reveal-state"),
        "settled",
        "prefers-reduced-motion shows final reveal state immediately"
      );

      // Hero structure, chips, ring, tiles, buttons, below-the-fold checks
      const audit = await page.evaluate(() => {
        const main = document.querySelector("main.analysis-screen");
        const hero = main.querySelector(".analysis-hero");
        const card = hero.querySelector(".analysis-hero-card.lay-card");
        const credit = hero.querySelector(".analysis-hero-credit");
        const leg = hero.querySelector(".analysis-hero-legality");
        const gc = hero.querySelector(".analysis-gc-count");
        const combo = hero.querySelector(".infinite-combo-chip");
        const price = hero.querySelector("#deck-overview-price");
        const rerun = main.querySelector("#analysis-rerun");
        const play = main.querySelector("[data-analysis-playtest]");
        const bTile = main.querySelector(".analysis-bracket-tile");
        const sTile = main.querySelector(".analysis-strategy-tile");
        return {
          hasHeroArt: !!hero.querySelector(".lay-art img"),
          cardTransform: card ? getComputedStyle(card).transform : "",
          creditText: credit?.textContent.trim() || "",
          creditBg: credit ? getComputedStyle(credit).backgroundColor : "",
          hasDeckCoverBtn: !!hero.querySelector("[data-a='deckcover']"),
          eyebrow: hero.querySelector(".analysis-hero-eyebrow")?.textContent.trim() || "",
          title: hero.querySelector(".analysis-hero-title")?.textContent.trim() || "",
          sub: hero.querySelector(".analysis-hero-sub")?.textContent.trim() || "",
          legText: leg?.textContent.trim() || "",
          legAria: leg?.getAttribute("aria-label") || "",
          hasLegalCheck: !!leg?.querySelector("svg.analysis-legal-check"),
          gcColor: gc ? getComputedStyle(gc).color : "",
          comboText: combo?.textContent.trim() || "",
          priceText: price?.textContent.trim() || "",
          bracketEyebrow: bTile?.querySelector(".analysis-bracket-eyebrow")?.textContent.trim() || "",
          bracketTitle: bTile?.querySelector(".analysis-tile-title")?.textContent.trim() || "",
          strategyEyebrow: sTile?.querySelector(".analysis-strategy-eyebrow")?.textContent.trim() || "",
          strategyTitle: sTile?.querySelector(".analysis-tile-title")?.textContent.trim() || "",
          rerunArcPaths: rerun?.querySelectorAll("svg.analysis-copper-arc path").length || 0,
          playTri: !!play?.querySelector("svg.analysis-play-tri"),
          metaText: main.querySelector(".analysis-compact-meta")?.textContent.trim() || "",
          oldRerunPill: main.querySelectorAll(".analysis-compact-rerun").length,
          oldBracketPill: main.querySelectorAll(".analysis-compact-pill").length,
          fixFirstTag: main.querySelectorAll(".analysis-fix-first").length,
          belowComboRows: main.querySelectorAll("#analysis-plan .infinite-combo-chip, .analysis-live-synergy").length,
          gcCountTotal: main.querySelectorAll(".deck-workspace-game-changers").length,
          playtestTotal: main.querySelectorAll("[data-analysis-playtest]").length,
          hasManaSymbols: !!main.querySelector(".analysis-live-pips"),
          hasDetectedThemes: !!main.querySelector(".analysis-live-themes"),
        };
      });

      assert.equal(audit.hasHeroArt, true, "hero has zoomed-out commander art");
      assert.notEqual(audit.cardTransform, "none", "commander card keeps floating tilt transform");
      assert.match(audit.creditText, /^Art by /i, "plain Art by credit present");
      assert.equal(audit.creditBg, "rgba(0, 0, 0, 0)", "Art by credit has no dark pill background");
      assert.equal(audit.hasDeckCoverBtn, false, "no Deck cover button in hero");
      assert.match(audit.eyebrow, /Commander ·/i);
      assert.match(audit.title, /Gandalf/i);
      assert.equal(audit.hasLegalCheck, true, "green circled check on legality chip");
      assert.equal(audit.legText, "100 / 100", "legality chip omits visible 'legal' word");
      assert.match(audit.legAria, /Legal/i, "legality chip preserves accessible Legal label");
      assert.equal(audit.gcColor, "rgb(244, 91, 36)", "Game Changers count is EverCraft orange");
      assert.match(audit.comboText, /Infinite combos/i);
      assert.match(audit.priceText, /^\$[\d,]+\.\d{2}$/, "plain dollar price without qualifiers");
      assert.match(audit.bracketEyebrow, /^Bracket/i);
      assert.ok(audit.bracketTitle.length > 0);
      assert.match(audit.strategyEyebrow, /^Strategy$/i);
      assert.ok(audit.strategyTitle.length > 0);
      assert.equal(audit.rerunArcPaths, 2, "Reanalyze copper arc has return arrow tip");
      assert.equal(audit.playTri, true, "Playtest has silver play triangle outline");
      assert.match(audit.metaText, /^100 cards · Analyzed /);
      assert.equal(audit.oldRerunPill, 0, "old tiny top-right Reanalyze pill removed");
      assert.equal(audit.oldBracketPill, 0, "old bracket/strategy pill removed");
      assert.equal(audit.fixFirstTag, 0, "redundant Fix first tag removed");
      assert.equal(audit.belowComboRows, 0, "combos not duplicated below hero");
      assert.equal(audit.gcCountTotal, 1, "Game Changers shown once (in hero chip)");
      assert.equal(audit.playtestTotal, 1, "Playtest shown once (primary button)");
      assert.equal(audit.hasManaSymbols, true, "Mana symbols rendered below");
      assert.equal(audit.hasDetectedThemes, true, "Detected themes rendered below");

      // Responsive layout check across 320, 375, 390, 402, 430 and desktop 1280
      for (const [w, h] of [[320, 740], [375, 812], [390, 844], [402, 874], [430, 932], [1280, 900]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        const geom = await page.evaluate(() => {
          const main = document.querySelector("main.analysis-screen");
          const dial = main.querySelector(".analysis-dial").getBoundingClientRect();
          const rerun = main.querySelector("#analysis-rerun").getBoundingClientRect();
          const play = main.querySelector("[data-analysis-playtest]").getBoundingClientRect();
          const bTile = main.querySelector(".analysis-bracket-tile").getBoundingClientRect();
          const sTile = main.querySelector(".analysis-strategy-tile").getBoundingClientRect();
          return {
            overflow: main.scrollWidth > main.clientWidth + 1,
            dialW: dial.width,
            dialH: dial.height,
            btnHeightOk: rerun.height >= 47.5 && play.height >= 47.5,
            btnEqualW: Math.abs(rerun.width - play.width) <= 2,
            btnSameRow: Math.abs(rerun.top - play.top) <= 2,
            tilesStacked: sTile.top >= bTile.bottom + 8,
            tilesContained: bTile.right <= innerWidth + 1 && sTile.right <= innerWidth + 1,
          };
        });
        const minDial = Math.min(232, Math.max(156, w * 0.46));
        assert.equal(geom.overflow, false, `no horizontal overflow at ${w}x${h}`);
        assert.ok(geom.dialW >= minDial - 1 && Math.abs(geom.dialW - geom.dialH) <= 1, `ring size unchanged at ${w}x${h}`);
        assert.equal(geom.btnHeightOk, true, `48px buttons at ${w}x${h}`);
        assert.equal(geom.btnEqualW, true, `equal-width buttons at ${w}x${h}`);
        assert.equal(geom.btnSameRow, true, `buttons side-by-side at ${w}x${h}`);
        assert.equal(geom.tilesStacked, true, `tiles stacked vertically at ${w}x${h}`);
        assert.equal(geom.tilesContained, true, `tiles contained at ${w}x${h}`);
      }

      assert.deepEqual(errors, [], "zero page errors");
    } finally {
      await ctx.close();
    }

    // 2. Zero CLS during reveal with motion enabled
    const motionCtx = await browser.newContext({
      ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
      viewport: { width: 402, height: 874 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      reducedMotion: "no-preference",
    });
    try {
      await useLocalLibrary(motionCtx, "Analysis Reveal QA");
      await motionCtx.route(u => u.origin !== new URL(host.base).origin, r => r.abort());
      const page = await motionCtx.newPage();
      await page.goto(host.base + "#/analysis/gandalf", { waitUntil: "domcontentloaded" });
      await page.locator("#ovan").click();
      await page.locator(".analysis-reveal-tiles").waitFor({ timeout: 30000 });
      const beforeRect = await page.locator(".analysis-reveal-tiles").evaluate(el => el.getBoundingClientRect().toJSON());
      await page.waitForFunction(() => document.querySelector(".analysis-reveal-tiles")?.dataset.revealState === "settled", { timeout: 20000 });
      const afterRect = await page.locator(".analysis-reveal-tiles").evaluate(el => el.getBoundingClientRect().toJSON());
      assert.ok(Math.abs(beforeRect.height - afterRect.height) <= 1, "zero vertical layout shift during reveal");
      assert.ok(Math.abs(beforeRect.top - afterRect.top) <= 1, "tiles stay in final position during reveal");
    } finally {
      await motionCtx.close();
    }

    console.log("PASS analysis-redesign (" + engine + ")");
  } finally {
    await browser?.close();
    await host.close();
  }
})();
