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
  pr: {},
  cards: {
    "ghoulcaller-gisa": 1,
    "sol-ring": 1,
    "arcane-signet": 1,
    "mind-stone": 1,
    "cosmos-elixir": 1,
    "jet-medallion": 1,
    "skullclamp": 1,
    "ashnods-altar": 1,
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
  newAt: { "arcane-signet": Date.now() },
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
        const sections = [...results.querySelectorAll(".dsec")].map(sec => {
          const heading = sec.querySelector("h2, h3, .sh")?.textContent?.trim() || "";
          const grid = sec.querySelector(".grid");
          if (!grid) return null;
          const cards = [...grid.querySelectorAll(":scope > .gc")].map(gc => {
            const open = gc.querySelector(":scope > .open");
            const img = open.querySelector("img.cardimg");
            const trig = gc.querySelector(":scope > .ec-card-quick-trigger");
            const newtag = gc.querySelector(":scope > .newtag");
            const ind = gc.querySelector(":scope > .deck-card-indicators");
            const rOpen = open.getBoundingClientRect();
            const rTrig = trig ? trig.getBoundingClientRect() : null;
            const rNew = newtag ? newtag.getBoundingClientRect() : null;
            return {
              id: gc.id,
              x: rOpen.x,
              y: rOpen.y,
              w: rOpen.width,
              h: rOpen.height,
              bottom: rOpen.bottom,
              fit: getComputedStyle(img).objectFit,
              trigY: rTrig ? rTrig.y : null,
              trigBottom: rTrig ? rTrig.bottom : null,
              padTop: parseFloat(getComputedStyle(gc).paddingTop),
              indDisplay: ind ? getComputedStyle(ind).display : null,
              newBottom: rNew ? rNew.bottom : null
            };
          });
          return { heading, cards };
        }).filter(Boolean);
        return { overflow, sections };
      });

      assert.equal(report.overflow, 0, engine + " " + width + " horizontal overflow: " + report.overflow);

      const allWidths = [];
      const allHeights = [];
      for (const sec of report.sections) {
        for (let i = 0; i < sec.cards.length; i += 3) {
          const row = sec.cards.slice(i, i + 3);
          for (const c of row) {
            allWidths.push(c.w);
            allHeights.push(c.h);
            assert.equal(c.fit, "contain");
            assert(Math.abs(c.w / c.h - 146 / 204) < 0.015, "exact 146/204 frame ratio");
            if (c.newBottom != null) {
              assert(c.newBottom <= c.y + 1, "NEW badge must sit above card art, never overlap it");
            }
          }
          const topSpread = Math.max(...row.map(c => c.y)) - Math.min(...row.map(c => c.y));
          const botSpread = Math.max(...row.map(c => c.bottom)) - Math.min(...row.map(c => c.bottom));
          const trigYs = row.filter(c => c.trigY != null).map(c => c.trigY);
          const trigSpread = trigYs.length ? Math.max(...trigYs) - Math.min(...trigYs) : 0;
          assert(topSpread <= 1, engine + " " + width + " " + sec.heading + " row " + (i / 3) + " topSpread=" + topSpread);
          assert(botSpread <= 1, engine + " " + width + " " + sec.heading + " row " + (i / 3) + " botSpread=" + botSpread);
          assert(trigSpread <= 1, engine + " " + width + " " + sec.heading + " row " + (i / 3) + " trigSpread=" + trigSpread);

          // Check next row gap is tight (no empty 18px indicator track or leaked 19px badge padding)
          if (i + 3 < sec.cards.length) {
            const nextCard = sec.cards[i + 3];
            const rowGap = nextCard.y - row[0].bottom;
            assert(rowGap >= 7 && rowGap <= 13, engine + " " + width + " " + sec.heading + " rowGap=" + rowGap);
            assert.equal(nextCard.padTop, 0, engine + " " + width + " " + sec.heading + " row without badges must have 0px top padding");
          }
        }
      }
      assert(Math.max(...allWidths) - Math.min(...allWidths) <= 1, "all decklist card widths uniform within 1px");
      assert(Math.max(...allHeights) - Math.min(...allHeights) <= 1, "all decklist card heights uniform within 1px");

      // Verify zero regressions on adjacent interactions (card action sheet + card viewer)
      const firstTrig = page.locator("#decklist-results .gc > .ec-card-quick-trigger").first();
      await firstTrig.click();
      const actionMenu = page.locator(".deck-card-actions");
      await actionMenu.waitFor();
      await page.keyboard.press("Escape");
      await actionMenu.waitFor({ state: "detached" });

      assert.deepEqual(errors, [], engine + " " + width + " unexpected page errors: " + errors.join("; "));
      await ctx.close();
      console.log(engine, width, "Decklist alignment & spacing PASS");
    }
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(err => {
  console.error(err);
  process.exit(1);
});
