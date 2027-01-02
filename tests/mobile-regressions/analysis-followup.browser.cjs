"use strict";
// Permanent regression guard for the Analysis follow-up to the redesign:
// 1. fresh analysis with the protected Commander policy unavailable still shows the
//    engine-computed orange Game Changers count (guest Gandalf: 4);
// 2. the Bracket tile shows the computed bracket ("Bracket 4" / "Optimized"), and a
//    run saved earlier with null bracket/Game Changers is repaired on reload;
// 3. the fresh-analysis score reveal is the short sequence (about 2-3 s), and the
//    tiles fade in at 180 ms with the Strategy tile staggered by 80 ms;
// 4. Score breakdown bars are neutral except the single weakest "Improve first" row.
const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");

const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

async function openAnalysis(page, base, id) {
  await page.goto(base + "#/analysis/" + id, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  await page.evaluate(id => { location.hash = "#/analysis/" + id; }, id);
}

async function facts(page) {
  return page.evaluate(() => {
    const hero = document.querySelector(".analysis-hero");
    const count = hero?.querySelector(".analysis-gc-count");
    const tile = document.querySelector(".analysis-bracket-tile");
    const rows = [...document.querySelectorAll(".analysis-compact-score-row")].map(row => ({
      attention: row.classList.contains("analysis-attention"),
      label: row.textContent.trim().replace(/\s+/g, " "),
    }));
    return {
      gcText: count?.textContent.trim() || "",
      gcColor: count ? getComputedStyle(count).color : "",
      bracketEyebrow: tile?.querySelector(".analysis-bracket-eyebrow")?.textContent.trim().replace(/\s+/g, " ") || "",
      bracketTitle: tile?.querySelector(".analysis-tile-title")?.textContent.trim() || "",
      eyebrowTransform: tile ? getComputedStyle(tile.querySelector(".analysis-bracket-eyebrow")).textTransform : "",
      price: hero?.querySelector("#deck-overview-price")?.textContent.trim() || "",
      fixFirst: document.querySelector(".analysis-compact-fix, .analysis-fix-first-card")?.textContent.trim() || "",
      rows,
      run: (() => { const d = JSON.parse(localStorage.ec5).decks[location.hash.split("/").pop()]; const r = d?.runs?.filter(x => x.manual).at(-1); return r ? { bracket: r.bracket, gc: r.engine?.gcCount, names: r.engine?.gameChangers } : null; })(),
    };
  });
}

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  let browser;
  try {
    browser = engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
    const device = devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"];

    // Fresh analysis, protected policy unavailable (external requests aborted).
    const ctx = await browser.newContext({ ...device, viewport: { width: 402, height: 874 }, deviceScaleFactor: 1, serviceWorkers: "block", reducedMotion: "no-preference" });
    let savedState;
    try {
      await useLocalLibrary(ctx, "Analysis Follow-up QA");
      await ctx.route(u => u.origin !== new URL(host.base).origin, r => r.abort());
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      await openAnalysis(page, host.base, "gandalf");
      const analyze = page.locator("#ovan[data-a='analyze']");
      await analyze.waitFor({ timeout: 30000 });
      await page.evaluate(() => {
        window.__revealMarks = [];
        const mark = (kind, value) => window.__revealMarks.push([kind, value, performance.now()]);
        const watch = () => {
          const tiles = document.querySelector(".analysis-reveal-tiles");
          if (tiles && !tiles.__watched) {
            tiles.__watched = true;
            mark("tiles", tiles.dataset.revealState);
            new MutationObserver(() => mark("tiles", tiles.dataset.revealState)).observe(tiles, { attributes: true, attributeFilter: ["data-reveal-state"] });
          }
          const score = document.querySelector("#anrating");
          if (score && !score.__watched) {
            score.__watched = true;
            mark("score", score.textContent.trim());
            new MutationObserver(() => {
              const value = score.textContent.trim();
              const last = window.__revealMarks.filter(m => m[0] === "score").at(-1);
              if (!last || last[1] !== value) mark("score", value);
            }).observe(score, { childList: true, characterData: true, subtree: true });
          }
        };
        new MutationObserver(watch).observe(document, { childList: true, subtree: true });
      });
      await analyze.click();
      await page.waitForFunction(() => window.__revealMarks.some(m => m[0] === "tiles" && m[1] === "settled"), null, { timeout: 30000 });
      const marks = await page.evaluate(() => window.__revealMarks);
      const tileMarks = marks.filter(m => m[0] === "tiles");
      const scoreMarks = marks.filter(m => m[0] === "score");
      const revealStart = tileMarks[0][2];
      const revealMs = tileMarks.at(-1)[2] - revealStart;
      assert.equal(tileMarks[0][1], "pending", "fresh analysis holds tiles until the ring finishes");
      assert.ok(scoreMarks.length > 5, "score counts up through intermediate values");
      const countUpMs = scoreMarks.at(-1)[2] - scoreMarks[0][2];
      assert.ok(countUpMs >= 1200, "ring fill and count-up run for the reveal, took " + Math.round(countUpMs) + "ms");
      assert.ok(revealMs >= 1500 revealMs >= 1800 && revealMs <= 3200revealMs >= 1800 && revealMs <= 3200 revealMs <= 6000, "short reveal finishes in about 2-3 seconds, took " + Math.round(revealMs) + "ms");
      const timing = await page.evaluate(() => {
        const b = getComputedStyle(document.querySelector(".analysis-bracket-tile .analysis-tile-art img"));
        const s = getComputedStyle(document.querySelector(".analysis-strategy-tile .analysis-tile-art img"));
        return { bDur: b.transitionDuration, bDelay: b.transitionDelay, sDur: s.transitionDuration, sDelay: s.transitionDelay };
      });
      assert.equal(timing.bDur, "0.18s", "Bracket tile fades in over 180ms");
      assert.equal(timing.sDelay, "0.08s", "Strategy tile is staggered by 80ms");

      await page.waitForTimeout(2500);
      const g = await facts(page);
      assert.equal(g.gcText, "4", "guest Gandalf Game Changers chip shows 4, got " + JSON.stringify(g.gcText));
      assert.equal(g.gcColor, "rgb(244, 91, 36)", "Game Changers count is orange");
      assert.deepEqual([...(g.run?.names || [])].sort(), ["Drannith Magistrate", "Enlightened Tutor", "Teferi's Protection", "The One Ring"].sort());
      assert.equal(g.bracketEyebrow, "Bracket 4", "Bracket eyebrow shows the computed bracket");
      assert.equal(g.eyebrowTransform, "uppercase", "Bracket eyebrow renders in small caps style");
      assert.equal(g.bracketTitle, "Optimized", "Bracket tile title is the bracket name");
      assert.match(g.price, /^\$[\d,]+\.\d{2}$/, "price is a plain dollar amount");
      const barRows = page.locator(".analysis-compact-score-row");
      const barCount = await barRows.count();
      for (let i = 0; i < barCount; i++) {
        const row = barRows.nth(i);
        await row.scrollIntoViewIfNeeded();
        const attentionRow = ((await row.getAttribute("class")) || "").includes("analysis-attention");
        const buf = await row.locator("meter").screenshot();
        const pixel = await page.evaluate(async b64 => {
          const img = new Image();
          img.src = "data:image/png;base64," + b64;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = img.width; c.height = img.height;
          const g2 = c.getContext("2d");
          g2.drawImage(img, 0, 0);
          return [...g2.getImageData(Math.floor(c.width * 0.15), Math.floor(c.height / 2), 1, 1).data].slice(0, 3);
        }, buf.toString("base64"));
        const orange = pixel[0] > 200 && pixel[1] < 140 && pixel[2] < 90;
        const neutral = Math.min(...pixel) > 170 && Math.max(...pixel) - Math.min(...pixel) < 40;
        if (attentionRow) assert.ok(orange, "weakest Improve first bar is orange, got " + pixel);
        else assert.ok(neutral, "other Score breakdown bars are neutral light gray, got " + pixel);
      }
      const attention = g.rows.filter(r => r.attention);
      assert.equal(attention.length, 1, "exactly one weakest category is marked Improve first");
      assert.ok(g.rows.length >= 5, "score breakdown rows rendered");
      const bodyText = await page.locator("main.analysis-screen").innerText();
      assert.match(bodyText, /What to fix first/, "What to fix first is present");
      assert.doesNotMatch(bodyText, /Unverified/, "no Unverified bracket on a computed analysis");

      // Saved run whose stored bracket and Game Changers were nulled is repaired on reload.
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.ec5);
        for (const r of s.decks.gandalf.runs) { r.bracket = null; if (r.engine) { r.engine.bracket = null; r.engine.gcCount = null; r.engine.gameChangers = []; } }
        localStorage.ec5 = JSON.stringify(s);
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator(".analysis-bracket-tile").waitFor({ timeout: 30000 });
      await page.waitForFunction(() => document.querySelector(".analysis-bracket-tile")?.innerText.includes("BRACKET 4"), null, { timeout: 20000 });
      const saved = await facts(page);
      assert.equal(saved.gcText, "4", "saved run with nulled Game Changers shows the computed count");
      assert.equal(saved.bracketTitle, "Optimized");
      await page.locator(".analysis-bracket-tile").click();
      const dialog = page.locator("[role=dialog]");
      await dialog.waitFor({ timeout: 10000 });
      const dialogText = (await dialog.innerText()).replace(/\s+/g, " ");
      assert.match(dialogText, /Bracket 4 · Optimized · 4 Game Changers/, "Bracket details shows the computed bracket, got " + dialogText.slice(0, 160));
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 10000 }).catch(() => {});
      assert.equal(await page.locator(".analysis-reveal-tiles").getAttribute("data-reveal-state"), "settled", "reload does not replay the reveal");

      // Second deck: the tile shows that deck's own computed bracket.
      await openAnalysis(page, host.base, "kaalia");
      const kAnalyze = page.locator("#ovan[data-a='analyze']");
      if (await kAnalyze.count()) {
        await kAnalyze.click();
        await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor({ timeout: 40000 });
      }
      await page.waitForTimeout(1500);
      const k = await facts(page);
      assert.match(k.bracketEyebrow, /^Bracket [1-5]$/, "Kaalia shows a computed bracket, got " + k.bracketEyebrow);
      assert.notEqual(k.bracketTitle, "Unverified");
      assert.match(k.gcText, /^\d+$/, "Kaalia Game Changers chip shows a count");
      console.log("kaalia", k.bracketEyebrow, k.bracketTitle, "gc", k.gcText);
      assert.deepEqual(errors, [], "zero page errors");
    } finally {
      await ctx.close();
    }

    // Bar colors, checked by screenshot pixels in Chromium and WebKit alike.
    console.log("PASS analysis-followup (" + engine + ")");
  } finally {
    await browser?.close();
    await host.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
