const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";
const isWebKit = engine === "webkit";

const deck = {
  id: "align-qa",
  name: "Alignment QA",
  kind: "built",
  cmd: ["ghoulcaller-gisa"],
  pr: {
    "arcane-signet": { id: "foil-signet", set: "slp", set_name: "Secret Lair", cn: "1492", finish: "foil" },
    "ghoulcaller-gisa": { id: "foil-gisa", set: "fdc", set_name: "Foundations Commander", cn: "6", finish: "foil" }
  },
  cards: {
    "ghoulcaller-gisa": 1,
    "sol-ring": 1,
    "arcane-signet": 1,
    "mind-stone": 1,
    "cosmos-elixir": 1,
    "jet-medallion": 1,
    "skullclamp": 1,
    "ashnods-altar": 1,
    "wayfarers-bauble": 1,
    "charcoal-diamond": 1,
    "gray-merchant-of-asphodel": 1,
    "cryptbreaker": 1,
    "gravecrawler": 1,
    "relentless-dead": 1,
    "undead-warchief": 1,
    "swamp": 30
  },
  status: "active",
  runs: [],
  notes: [],
  tests: [],
  newAt: { "mind-stone": Date.now(), "relentless-dead": Date.now() },
  visibility: "private"
};

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (isWebKit
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const width of [320, 390, 430, 1440]) {
      const mobile = width < 768;
      const ctx = await browser.newContext({
        ...(mobile ? devices[isWebKit ? "iPhone 13" : "Pixel 7"] : {}),
        viewport: { width, height: mobile ? 844 : 900 },
        hasTouch: mobile,
        serviceWorkers: "block",
        reducedMotion: "reduce"
      });
      await useLocalLibrary(ctx, "Align QA", { decks: { "align-qa": deck } });
      await ctx.route(u => u.origin !== new URL(host.base).origin, route => {
        const url = new URL(route.request().url());
        if (url.hostname === "cards.scryfall.io") {
          return route.fulfill({ path: path.join(__dirname, "../img/sol-ring-lg.webp"), contentType: "image/webp" });
        }
        return route.abort();
      });

      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", err => errors.push(err.message));
      page.setDefaultTimeout(15000);
      await page.goto(host.base + "#/list/align-qa", { waitUntil: "domcontentloaded" });
      await page.locator("#decklist-results .gc").first().waitFor();

      // Inject mixed intrinsic aspect ratios to verify frame uniformity is invariant to art dimensions
      await page.locator("#decklist-results .gc > .open > .cardimg").evaluateAll(async images => {
        for (const [i, img] of images.entries()) {
          const w = [488, 480, 672, 430][i % 4];
          const h = [680, 640, 936, 720][i % 4];
          img.removeAttribute("srcset");
          img.removeAttribute("sizes");
          img.src = "data:image/svg+xml," + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '"><rect width="100%" height="100%" fill="#2a2d31"/></svg>'
          );
          await img.decode();
        }
      });

      const report = await page.evaluate(() => {
        const results = document.getElementById("decklist-results");
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const visibleSparkles = [...results.querySelectorAll(".gc .ec-card-print-sparkle")].filter(el => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && getComputedStyle(el).display !== "none";
        }).length;
        const sections = [...results.querySelectorAll(".dsec")].map(sec => {
          const heading = sec.querySelector("h2, h3, .sh")?.textContent?.trim() || "";
          const grid = sec.querySelector(".grid");
          if (!grid) return null;
          const cards = [...grid.querySelectorAll(":scope > .gc")].map(gc => {
            const open = gc.querySelector(":scope > .open");
            const img = open.querySelector("img.cardimg");
            const trig = gc.querySelector(":scope > .ec-card-quick-trigger");
            const newtag = gc.querySelector(":scope > .newtag");
            const qb = gc.querySelector(":scope > .qb");
            const rGc = gc.getBoundingClientRect();
            const rOpen = open.getBoundingClientRect();
            const rTrig = trig ? trig.getBoundingClientRect() : null;
            const rNew = newtag ? newtag.getBoundingClientRect() : null;
            const rQb = qb ? qb.getBoundingClientRect() : null;
            return {
              id: gc.id,
              gcH: rGc.height,
              x: rOpen.x,
              y: rOpen.y,
              w: rOpen.width,
              h: rOpen.height,
              right: rOpen.right,
              bottom: rOpen.bottom,
              fit: getComputedStyle(img).objectFit,
              trigX: rTrig ? rTrig.x : null,
              trigY: rTrig ? rTrig.y : null,
              padTop: parseFloat(getComputedStyle(gc).paddingTop),
              newRect: rNew ? { x: rNew.x, y: rNew.y, right: rNew.right, bottom: rNew.bottom } : null,
              qbRect: rQb ? { x: rQb.x, y: rQb.y, right: rQb.right, bottom: rQb.bottom } : null
            };
          });
          return { heading, cards };
        }).filter(Boolean);
        return { overflow, visibleSparkles, sections };
      });

      assert.equal(report.overflow, 0, engine + " " + width + " horizontal overflow: " + report.overflow);
      assert.equal(report.visibleSparkles, 0, engine + " " + width + " zero foil sparkles may render on Decklist grid");

      const allWidths = [];
      const allHeights = [];
      const allRowGaps = [];
      const allColGaps = [];
      for (const sec of report.sections) {
        for (let i = 0; i < sec.cards.length; i += 3) {
          const row = sec.cards.slice(i, i + 3);
          for (const c of row) {
            allWidths.push(c.w);
            allHeights.push(c.h);
            assert.equal(c.fit, "contain");
            assert.equal(c.padTop, 0, "Decklist tile must have 0px top padding");
            assert(Math.abs(c.gcH - c.h) <= 1, "Decklist tile height must equal exact card frame height");
            assert(Math.abs(c.w / c.h - 146 / 204) < 0.015, "exact 146/204 frame ratio");
            if (c.qbRect) {
              assert(c.qbRect.y >= c.y && c.qbRect.right <= c.right + 1, "quantity/land count badge must sit inside card top-right");
              assert(c.qbRect.x >= c.x + c.w * 0.5 && c.qbRect.bottom <= c.y + c.h * 0.35, "quantity/land count badge must sit in top-right quadrant");
            }
            if (c.newRect) {
              assert(c.newRect.x >= c.x && c.newRect.bottom <= c.bottom, "NEW badge must sit inside card frame");
              assert(c.newRect.y >= c.y + c.h * 0.65, "NEW badge must sit in bottom-left quadrant");
              if (c.trigX != null) {
                assert(c.newRect.right <= c.trigX + 10, "NEW badge must not collide with ... button");
              }
            }
          }
          const topSpread = Math.max(...row.map(c => c.y)) - Math.min(...row.map(c => c.y));
          const botSpread = Math.max(...row.map(c => c.bottom)) - Math.min(...row.map(c => c.bottom));
          const trigYs = row.filter(c => c.trigY != null).map(c => c.trigY);
          const trigSpread = trigYs.length ? Math.max(...trigYs) - Math.min(...trigYs) : 0;
          assert(topSpread <= 1, engine + " " + width + " " + sec.heading + " topSpread=" + topSpread);
          assert(botSpread <= 1, engine + " " + width + " " + sec.heading + " botSpread=" + botSpread);
          assert(trigSpread <= 1, engine + " " + width + " " + sec.heading + " trigSpread=" + trigSpread);
          if (row.length >= 2) allColGaps.push(row[1].x - row[0].right);
          if (i + 3 < sec.cards.length) {
            allRowGaps.push(sec.cards[i + 3].y - row[0].bottom);
          }
        }
      }
      assert(Math.max(...allWidths) - Math.min(...allWidths) <= 1, "all decklist card widths uniform within 1px");
      assert(Math.max(...allHeights) - Math.min(...allHeights) <= 1, "all decklist card heights uniform within 1px");
      assert(allRowGaps.length >= 2, "expected multiple row gaps to compare");
      assert(Math.max(...allRowGaps) - Math.min(...allRowGaps) <= 1, "ALL row gaps (plain, NEW, foil, qty) must be identical within 1px: " + JSON.stringify(allRowGaps));
      assert(Math.abs(allRowGaps[0] - allColGaps[0]) <= 1, "row gap must equal column gap within 1px: row=" + allRowGaps[0] + " col=" + allColGaps[0]);

      // Verify Card Viewer shows foil sparkle inside Change printing row next to Foil
      await page.locator("#g-ghoulcaller-gisa > .open").click();
      const vprint = page.locator("#vprint");
      await vprint.waitFor();
      const sparkleCount = await vprint.locator('.card-panel-finish [data-card-viewer-finish="foil"]').count();
      assert.equal(sparkleCount, 1, engine + " " + width + " Card Viewer Change printing row must show foil sparkle");
      assert.match(await vprint.textContent(), /Foil/);
      await page.keyboard.press("Escape");

      assert.deepEqual(errors, [], engine + " " + width + " unexpected page errors: " + errors.join("; "));
      await ctx.close();
      console.log(engine, width, "Uniform grid + bottom-left NEW + Viewer foil sparkle PASS (rowGap=" + allRowGaps[0].toFixed(1) + " colGap=" + allColGaps[0].toFixed(1) + ")");
    }
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
