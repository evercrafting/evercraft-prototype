const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";

function makeCard(index, name, colorIdentity, set = "clb") {
  const id = "card-uuid-" + index;
  const oracleId = "oracle-uuid-" + index;
  return {
    object: "card",
    id,
    oracle_id: oracleId,
    name,
    mana_cost: colorIdentity.length ? "{" + colorIdentity.join("}{") + "}" : "{2}",
    cmc: Math.max(1, colorIdentity.length),
    type_line: "Creature — Human Cleric",
    oracle_text: "Whenever another creature enters, you gain 1 life.",
    colors: colorIdentity,
    color_identity: colorIdentity,
    keywords: [],
    legalities: { commander: "legal" },
    games: ["paper"],
    digital: false,
    promo: false,
    border_color: "black",
    frame: "2015",
    full_art: false,
    textless: false,
    variation: false,
    set,
    set_name: "Commander Legends: Battle for Baldur's Gate",
    set_type: "draft_innovation",
    collector_number: String(100 + index),
    rarity: "uncommon",
    released_at: "2022-06-10",
    edhrec_rank: 50 + index,
    finishes: ["nonfoil", "foil"],
    prices: { usd: String((0.5 + index * 0.1).toFixed(2)), usd_foil: "1.50" },
    image_uris: {
      normal: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='146' height='204'%3E%3Crect width='146' height='204' fill='%23181b1f'/%3E%3C/svg%3E",
      large: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='146' height='204'%3E%3Crect width='146' height='204' fill='%23181b1f'/%3E%3C/svg%3E",
    },
  };
}

const WHITE_LIFEGAIN_P1 = Array.from({ length: 28 }, (_, i) =>
  makeCard(i + 1, i === 0 ? "Soul Warden" : i === 1 ? "Authority of the Consuls" : "Mono White Lifegain " + (i + 1), ["W"])
);
// Intentionally include an overlapping duplicate (card #28) on page 2 to verify cross-page dedupe!
const WHITE_LIFEGAIN_P2 = [
  WHITE_LIFEGAIN_P1[27],
  ...Array.from({ length: 12 }, (_, i) => makeCard(29 + i, "Mono White Lifegain " + (29 + i), ["W"])),
];
const ORZHOV_EXACT = [
  makeCard(101, "Elas il-Kor, Sadistic Pilgrim", ["W", "B"]),
  makeCard(102, "Cruel Celebrant", ["W", "B"]),
];
const ORZHOV_WITHIN = [
  makeCard(103, "Soul Warden", ["W"]),
  makeCard(104, "Blood Artist", ["B"]),
  makeCard(101, "Elas il-Kor, Sadistic Pilgrim", ["W", "B"]),
];

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (wk
    ? webkit.launch({ executablePath: process.env.EC_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));

  try {
    const viewports = [
      { label: "mobile-390", device: devices[wk ? "iPhone 13" : "Pixel 7"], viewport: { width: 390, height: 844 } },
      { label: "mobile-320", device: devices[wk ? "iPhone 13" : "Pixel 7"], viewport: { width: 320, height: 568 } },
      { label: "desktop-1440", device: {}, viewport: { width: 1440, height: 900 } },
    ];

    for (const vp of viewports) {
      const ctx = await browser.newContext({
        ...vp.device,
        viewport: vp.viewport,
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      try {
        await useLocalLibrary(ctx, "MME184 QA");
        const requests = [];
        const errors = [];

        await ctx.route(url => url.origin !== new URL(host.base).origin, route => {
          const url = new URL(route.request().url());
          assert.ok(!url.hostname.includes("edhrec"), "ZERO requests to edhrec.com allowed");
          if (url.hostname === "api.scryfall.com" && url.pathname === "/cards/search") {
            const q = url.searchParams.get("q") || "";
            const order = url.searchParams.get("order") || "";
            const dir = url.searchParams.get("dir") || "";
            const page = Number(url.searchParams.get("page") || "1");
            requests.push({ q, order, dir, page });

            if (q.includes("id=wb")) {
              return route.fulfill({ json: { object: "list", data: ORZHOV_EXACT, total_cards: ORZHOV_EXACT.length, has_more: false }, headers: { "access-control-allow-origin": "*" } });
            }
            if (q.includes("id<=wb")) {
              return route.fulfill({ json: { object: "list", data: ORZHOV_WITHIN, total_cards: ORZHOV_WITHIN.length, has_more: false }, headers: { "access-control-allow-origin": "*" } });
            }
            if (q.includes("id=w") && q.includes("otag:lifegain")) {
              const data = page === 1 ? WHITE_LIFEGAIN_P1 : WHITE_LIFEGAIN_P2;
              return route.fulfill({ json: { object: "list", data, total_cards: 40, has_more: page === 1 }, headers: { "access-control-allow-origin": "*" } });
            }
            return route.fulfill({ json: { object: "list", data: WHITE_LIFEGAIN_P1.slice(0, 6), total_cards: 6, has_more: false }, headers: { "access-control-allow-origin": "*" } });
          }
          return route.abort();
        });

        const page = await ctx.newPage();
        page.on("pageerror", err => errors.push(err.message));
        page.on("console", msg => {
          if (msg.type() === "error" && !/Failed to (load resource|preconnect)/i.test(msg.text())) errors.push(msg.text());
        });

        await page.goto(host.base + "#/cards");
        await page.locator(".directory-tabs").waitFor();

        // 1. Open Advanced filters, pick White + Lifegain (default Exact + Most Popular + Commander Legal)
        await page.getByRole("button", { name: /Advanced filters/ }).click();
        const form = page.locator(".directory-filter-form");
        await form.waitFor();

        // Verify UI sort label is "Most Popular" and never "EDHREC"
        const sortText = await form.locator('select[name="sort"]').textContent();
        assert.ok(sortText.includes("Most Popular"), "Sort must be labeled Most Popular");
        assert.ok(!/edhrec/i.test(sortText), "Sort must never say EDHREC");

        await form.locator('input[name="colorPip"][value="W"]').check({ force: true });
        await form.locator('input[name="effect"][value="lifegain"]').check({ force: true });
        await form.getByRole("button", { name: "Apply filters" }).click();
        await form.waitFor({ state: "hidden" });

        // Wait for initial 24 cards
        await page.waitForFunction(() => document.querySelectorAll("[data-release-group=directory-search] > li").length === 24);
        const wReq = requests.find(r => r.q.includes("id=w") && r.q.includes("otag:lifegain"));
        assert.ok(wReq, "White + Lifegain must send id=w and otag:lifegain");
        assert.equal(wReq.order, "edhrec", "Default sort uses Scryfall order=edhrec");
        assert.equal(wReq.dir, "asc", "Default sort uses dir=asc");
        assert.ok(wReq.q.includes("f:commander"), "Commander Legal is ON by default");

        // Verify active filter chips appear below search bar
        await page.locator(".directory-active-chips").waitFor();
        const chipText = await page.locator(".directory-active-chips").innerText();
        assert.ok(chipText.includes("White") && chipText.includes("Lifegain"), "Active chips must show White and Lifegain");

        // Verify NO horizontal overflow
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(overflow <= 1, vp.label + " horizontal overflow: " + overflow);

        // 2. Seamless infinite scroll: scroll down without clicking any button -> loads > 24 cards with ZERO duplicates
        await page.evaluate(() => {
          const scroller = document.querySelector(".directory-page");
          scroller.scrollTop = scroller.scrollHeight;
        });
        await page.waitForFunction(() => document.querySelectorAll("[data-release-group=directory-search] > li").length >= 28, { timeout: 6000 });
        await page.evaluate(() => {
          const scroller = document.querySelector(".directory-page");
          scroller.scrollTop = scroller.scrollHeight;
        });
        await page.waitForFunction(() => document.querySelectorAll("[data-release-group=directory-search] > li").length === 40, { timeout: 6000 });
        const loadedIds = await page.locator("[data-release-group=directory-search] [data-directory-exact]").evaluateAll(els => els.map(e => e.dataset.directoryExact));
        assert.equal(loadedIds.length, 40, "All 40 unique cards loaded via infinite scroll");
        assert.equal(new Set(loadedIds).size, 40, "ZERO duplicate cards across infinite-scroll pages");

        // 3. Test White + Black Exact (id=wb) vs Within colors (id<=wb)
        await page.getByRole("button", { name: /Advanced filters/ }).click();
        await form.waitFor();
        await form.locator('input[name="colorPip"][value="B"]').check({ force: true });
        await form.getByRole("button", { name: "Apply filters" }).click();
        await form.waitFor({ state: "hidden" });
        await page.waitForFunction(() => document.querySelectorAll("[data-release-group=directory-search] > li").length === 2);
        assert.ok(requests.some(r => r.q.includes("id=wb")), "W+B exact must query id=wb");

        await page.getByRole("button", { name: /Advanced filters/ }).click();
        await form.waitFor();
        await form.locator('input[name="colorMode"][value="within"]').check({ force: true });
        await form.getByRole("button", { name: "Apply filters" }).click();
        await form.waitFor({ state: "hidden" });
        await page.waitForFunction(() => document.querySelectorAll("[data-release-group=directory-search] > li").length === 3);
        assert.ok(requests.some(r => r.q.includes("id<=wb")), "W+B within must query id<=wb");

        assert.deepEqual(errors, [], vp.label + " must have zero console/page errors");
        console.log(wk ? "webkit" : "chromium", vp.label, "Card Directory filters, exact/within colors, Most Popular, infinite scroll PASS");
      } finally {
        await ctx.close();
      }
    }
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
