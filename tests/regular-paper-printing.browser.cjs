const assert = require("node:assert/strict");
const { chromium } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

const GRAZILAXX_ORACLE = "d22ff377-d282-4a28-9dce-96f25913dc96";
const makeCard = (overrides) => ({
  object: "card",
  oracle_id: GRAZILAXX_ORACLE,
  name: "Grazilaxx, Illithid Scholar",
  mana_cost: "{1}{U}{U}",
  cmc: 3,
  type_line: "Legendary Creature — Horror",
  oracle_text: "Whenever a creature you control becomes blocked, you may return it to its owner's hand.\nWhenever one or more creatures you control deal combat damage to a player, draw a card.",
  power: "3",
  toughness: "2",
  colors: ["U"],
  color_identity: ["U"],
  keywords: [],
  legalities: { commander: "legal" },
  layout: "normal",
  rarity: "rare",
  artist: "Alexander Mokhov",
  prices: { usd: "0.75", usd_foil: "1.50" },
  scryfall_uri: "https://scryfall.com/card/" + overrides.set + "/" + overrides.collector_number + "/grazilaxx-illithid-scholar",
  image_uris: {
    small: "https://cards.scryfall.io/small/front/" + overrides.id[0] + "/" + overrides.id[1] + "/" + overrides.id + ".jpg",
    normal: "https://cards.scryfall.io/normal/front/" + overrides.id[0] + "/" + overrides.id[1] + "/" + overrides.id + ".jpg",
    large: "https://cards.scryfall.io/large/front/" + overrides.id[0] + "/" + overrides.id[1] + "/" + overrides.id + ".jpg",
    art_crop: "https://cards.scryfall.io/art_crop/front/" + overrides.id[0] + "/" + overrides.id[1] + "/" + overrides.id + ".jpg",
  },
  ...overrides,
});

const GRAZILAXX_PRM = makeCard({
  id: "5a74b068-c5f6-438f-9a33-a074674b6725",
  set: "prm",
  set_name: "Magic Online Promos",
  set_type: "promo",
  collector_number: "92664",
  games: ["mtgo"],
  digital: true,
  promo: true,
  border_color: "black",
  frame: "2015",
  frame_effects: ["legendary"],
  released_at: "2026-11-28",
  lang: "en",
  finishes: ["nonfoil", "foil"],
});

const GRAZILAXX_SLD = makeCard({
  id: "4dc6ed00-45d3-4c5c-8d19-57334023879f",
  set: "sld",
  set_name: "Secret Lair Drop",
  set_type: "box",
  collector_number: "1928",
  games: ["paper"],
  digital: false,
  promo: false,
  border_color: "borderless",
  frame: "2015",
  frame_effects: ["legendary", "inverted"],
  released_at: "2025-03-24",
  lang: "en",
  finishes: ["nonfoil", "foil"],
});

const GRAZILAXX_EXT = makeCard({
  id: "5480d92e-5c03-49b8-8bdd-fbcce80de998",
  set: "afr",
  set_name: "Adventures in the Forgotten Realms",
  set_type: "expansion",
  collector_number: "367",
  games: ["paper", "mtgo"],
  digital: false,
  promo: false,
  promo_types: ["boosterfun"],
  border_color: "black",
  frame: "2015",
  frame_effects: ["legendary", "extendedart"],
  released_at: "2021-07-23",
  lang: "en",
  finishes: ["nonfoil", "foil"],
});

const GRAZILAXX_CLB = makeCard({
  id: "3de11222-c2fa-4544-a501-a02b31797259",
  set: "clb",
  set_name: "Commander Legends: Battle for Baldur's Gate",
  set_type: "draft_innovation",
  collector_number: "723",
  games: ["paper"],
  digital: false,
  promo: false,
  border_color: "black",
  frame: "2015",
  frame_effects: ["legendary"],
  released_at: "2022-06-10",
  lang: "en",
  finishes: ["nonfoil"],
});

const GRAZILAXX_AFR = makeCard({
  id: "98cca453-4611-4f3d-85d8-d74d260c7598",
  set: "afr",
  set_name: "Adventures in the Forgotten Realms",
  set_type: "expansion",
  collector_number: "60",
  games: ["arena", "paper", "mtgo"],
  digital: false,
  promo: false,
  border_color: "black",
  frame: "2015",
  frame_effects: ["legendary"],
  released_at: "2021-07-23",
  lang: "en",
  finishes: ["nonfoil", "foil"],
});

(async () => {
  const site = await serveHomeScreen(() => process.cwd());
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  try {
    for (const vp of [
      { name: "mobile-390", width: 390, height: 844 },
      { name: "mobile-320", width: 320, height: 568 },
      { name: "desktop-1440", width: 1440, height: 900 },
    ]) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await useLocalLibrary(context);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", err => errors.push("pageerror: " + err.message));
      page.on("console", msg => {
        if (msg.type() === "error") errors.push("console.error: " + msg.text());
      });

      await context.route("https://cards.scryfall.io/**", route =>
        route.fulfill({ status: 200, contentType: "image/png", body: PNG_1X1 })
      );
      await context.route("https://raw.githubusercontent.com/**", route =>
        route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
      );
      await context.route("https://api.scryfall.com/**", route => {
        const url = new URL(route.request().url());
        const q = url.searchParams.get("q") || "";
        if (url.pathname === "/cards/autocomplete") {
          return route.fulfill({ json: { object: "catalog", data: ["Grazilaxx, Illithid Scholar"] } });
        }
        if (url.pathname === "/cards/named") {
          return route.fulfill({ json: GRAZILAXX_SLD });
        }
        if (url.pathname === "/cards/search" && q.includes("oracleid:" + GRAZILAXX_ORACLE)) {
          return route.fulfill({
            json: {
              object: "list",
              total_cards: 5,
              has_more: false,
              data: [GRAZILAXX_PRM, GRAZILAXX_SLD, GRAZILAXX_CLB, GRAZILAXX_EXT, GRAZILAXX_AFR],
            },
          });
        }
        if (url.pathname === "/cards/search") {
          return route.fulfill({
            json: {
              object: "list",
              total_cards: 2,
              has_more: false,
              data: [GRAZILAXX_PRM, GRAZILAXX_SLD],
            },
          });
        }
        return route.fulfill({ status: 200, json: { object: "list", data: [] } });
      });

      await page.goto(site.base + "#/home", { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "Home", exact: true }).waitFor({ timeout: 15000 });
      await page.locator('a[href="#/cards"]').first().click();
      await page.waitForSelector(".directory-page", { timeout: 15000 });

      // 1. Check New Printings tab has no PRM / Grazilaxx digital entry
      const printingsTab = page.locator('[data-a="cxv"][data-v="printings"]');
      if (await printingsTab.count()) {
        await printingsTab.click();
        await page.waitForTimeout(300);
        const bodyText = await page.locator(".directory-page").innerText();
        assert.equal(/PRM\s*#?92664/i.test(bodyText), false, vp.name + ": New Printings must not show PRM #92664");
      }

      // 2. Search for Grazilaxx and open Card Detail
      const searchInput = page.locator('#cxq, .directory-search input[type="search"]').first();
      await searchInput.fill("Grazilaxx, Illithid Scholar");
      const grazBtn = page.locator('.directory-results li button', { hasText: 'Grazilaxx, Illithid Scholar' }).first();
      await grazBtn.waitFor({ timeout: 10000 });
      await grazBtn.click();
      await page.waitForSelector("#cdset", { timeout: 10000 });

      await page.waitForFunction(() => {
        const el = document.getElementById("cdset");
        return el && /CLB #723/i.test(el.textContent || "");
      }, { timeout: 10000 });

      const selectedSet = await page.locator("#cdset").innerText();
      assert.match(selectedSet, /CLB #723/i, vp.name + ": Card Detail must default to regular paper CLB #723, got " + selectedSet);

      const stripHtml = await page.locator("#cdstrip").innerHTML();
      assert.equal(stripHtml.includes("5a74b068-c5f6-438f-9a33-a074674b6725"), false, vp.name + ": Printings strip must exclude digital PRM");
      assert.equal(stripHtml.includes("4dc6ed00-45d3-4c5c-8d19-57334023879f"), true, vp.name + ": Printings strip must still offer alternate paper SLD");
      assert.equal(stripHtml.includes("98cca453-4611-4f3d-85d8-d74d260c7598"), true, vp.name + ": Printings strip must still offer regular paper AFR #60");

      assert.deepEqual(errors, [], vp.name + ": expected zero console/page errors");
      console.log("PASS", vp.name, "-> defaulted to:", selectedSet);
      await context.close();
    }
  } finally {
    await browser.close();
    await site.close();
  }
})();
