const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");
const source = require("./fixtures/card-source-quality.json")[0];

const engine = process.env.EVERCRAFT_QA_ENGINE || "webkit";
const makeCard = (n, name, extra = {}) => ({
  ...source,
  id: "77f00000-3471-4369-9d68-b264cc0274" + String(n).padStart(2, "0"),
  oracle_id: "88f00000-3471-4369-9d68-b264cc0274" + String(n).padStart(2, "0"),
  name,
  object: "card",
  set: "tqa",
  set_name: "Test catalog",
  collector_number: String(100 + n),
  legalities: { commander: "legal" },
  color_identity: ["W"],
  lang: "en",
  layout: "normal",
  type_line: "Instant",
  games: ["paper"],
  digital: false,
  cmc: 1,
  mana_cost: "{W}",
  oracle_text: "",
  finishes: ["nonfoil"],
  prices: { usd: "0.50" },
  released_at: "2020-01-01",
  ...extra
});

const remotePool = [
  makeCard(1, "Orim's Cure"),
  makeCard(2, "Orim's Touch"),
  makeCard(3, "Orim's Chant"),
  makeCard(4, "Orim's Thunder", { color_identity: ["R", "W"] }),
  makeCard(5, "Orim, Samite Healer"),
  makeCard(6, "Demonic Tutor", { color_identity: ["B"] }),
  makeCard(7, "Delay", { color_identity: ["U"] }),
  makeCard(8, "Banned Test Card", { legalities: { commander: "banned" }, color_identity: ["W"] })
];

(async () => {
  const live = process.env.EVERCRAFT_TEST_URL;
  if (live) assert(["https://joinevercraft.com/", "https://evercrafting.github.io/evercraft-prototype/"].includes(live));
  const host = live ? { base: live, close: async () => {} } : await serveHomeScreen(() => process.cwd());
  const browser = await (engine === "webkit"
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));

  try {
    const ctx = await browser.newContext({
      ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
      reducedMotion: "reduce"
    });
    const deck = {
      id: "hero-of-the-light",
      name: "Hero of the Light",
      kind: "built",
      cmd: ["gandalf-the-white"],
      pr: {},
      cards: { "gandalf-the-white": 1, plains: 98 },
      status: "draft",
      runs: [],
      notes: [],
      tests: [],
      newAt: {},
      visibility: "private"
    };
    await useLocalLibrary(ctx, "QA", { decks: { "hero-of-the-light": deck } });
    await ctx.route("**/*", async route => {
      const req = route.request();
      const url = new URL(req.url()), origin = new URL(host.base);
      if (url.origin === origin.origin && url.pathname.startsWith(origin.pathname)) return route.continue();
      if (url.hostname === "api.scryfall.com" && url.pathname === "/cards/search") {
        const q = (url.searchParams.get("q") || "").toLowerCase().replace(/ game:paper.*/, "").trim();
        const matches = remotePool.filter(c => c.name.toLowerCase().replace(/'/g, "").includes(q.replace(/'/g, "")));
        return route.fulfill({ json: { object: "list", total_cards: matches.length, has_more: false, data: matches }, headers: { "access-control-allow-origin": "*" } });
      }
      if (url.hostname === "api.scryfall.com" && url.pathname === "/cards/autocomplete") {
        return route.fulfill({ json: { object: "catalog", data: [] }, headers: { "access-control-allow-origin": "*" } });
      }
      if (url.hostname === "cards.scryfall.io") {
        return route.fulfill({ path: path.join(__dirname, "../img/sol-ring-lg.webp"), contentType: "image/webp" });
      }
      return route.abort();
    });

    const page = await ctx.newPage();
    page.setDefaultTimeout(14000);
    await page.goto(host.base + "#/list/hero-of-the-light");
    const input = page.getByRole("searchbox", { name: "Quick add cards" });
    const panel = page.locator("#deck-quick-results");
    await input.waitFor();
    assert.equal(await page.locator("#subtotal").textContent(), "99");

    const measure = () => page.evaluate(() => {
      const r = sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, height: b.height, width: b.width };
      };
      const panelEl = document.querySelector("#deck-quick-results");
      return {
        header: r("#listchrome"),
        field: r("#deck-quick-query"),
        jump: r("#decklist-jumpbar"),
        panel: r("#deck-quick-results"),
        panelHidden: panelEl.hidden,
        panelPosition: getComputedStyle(panelEl).position,
        scrollTop: document.querySelector("#listmain").scrollTop
      };
    });

    const anchor = await measure();
    const assertAnchored = (snap, label) => {
      assert(Math.abs(snap.header.top - anchor.header.top) <= 1, label + " header shifted: " + JSON.stringify({ anchor: anchor.header, snap: snap.header }));
      assert(Math.abs(snap.field.top - anchor.field.top) <= 1, label + " search bar shifted: " + JSON.stringify({ anchor: anchor.field, snap: snap.field }));
      assert(Math.abs(snap.jump.top - anchor.jump.top) <= 1, label + " decklist jumpbar shifted: " + JSON.stringify({ anchor: anchor.jump, snap: snap.jump }));
      assert(Math.abs(snap.scrollTop - anchor.scrollTop) <= 1, label + " scrollTop shifted");
    };

    // Bug 2: typing orim -> orims -> orim -> de -> clear causes <= 1px shift and concise overlay sizing
    await input.fill("orim");
    await page.getByRole("button", { name: "Quick add Orim's Cure", exact: true }).waitFor();
    const snapOrim = await measure();
    assertAnchored(snapOrim, "orim");
    assert.equal(snapOrim.panelPosition, "absolute");
    assert(snapOrim.panel.height <= 370, "orim panel capped <= 370");

    await input.fill("orims");
    await page.getByRole("button", { name: "Quick add Orim's Cure", exact: true }).waitFor();
    assertAnchored(await measure(), "orims");

    await input.fill("orim");
    await page.getByRole("button", { name: "Quick add Orim, Samite Healer", exact: true }).waitFor();
    assertAnchored(await measure(), "orim-again");

    // Bug 1: Deafening Silence (matched from data5.js, NOT in Scryfall mock response for "de") is directly addable
    await input.fill("de");
    const deafeningBtn = page.getByRole("button", { name: "Quick add Deafening Silence", exact: true });
    await deafeningBtn.waitFor();
    assert.equal(await deafeningBtn.isDisabled(), false, "Deafening Silence must NOT be blocked by verified printing error");
    assert.equal(await panel.getByText("Choose a verified printing in Advanced search").count(), 0);
    assertAnchored(await measure(), "de");

    // Add Deafening Silence -> count 99 -> 100 and search bar stays anchored
    await deafeningBtn.tap();
    await page.waitForFunction(() => document.querySelector("#subtotal")?.textContent === "100");
    assertAnchored(await measure(), "after-add-deafening");

    // Off-color card ("Delay") is still properly rejected
    await input.fill("delay");
    const delayBtn = page.getByRole("button", { name: "Quick add Delay", exact: true });
    await delayBtn.waitFor();
    assert.equal(await delayBtn.isDisabled(), true);
    assert.equal(await panel.getByText("Outside commander color identity", { exact: true }).count(), 1);
    assertAnchored(await measure(), "delay");

    // Bug 1: Charismatic Conqueror (matched from data5.js, NOT in Scryfall mock) is directly addable and concise overlay shrinks for 1 result
    await input.fill("charismatic");
    const charismaticBtn = page.getByRole("button", { name: "Quick add Charismatic Conqueror", exact: true });
    await charismaticBtn.waitFor();
    assert.equal(await charismaticBtn.isDisabled(), false, "Charismatic Conqueror must NOT be blocked");
    const snapChar = await measure();
    assertAnchored(snapChar, "charismatic");
    assert(snapChar.panel.height < 180, "1-result overlay should be concise (<180px), got " + snapChar.panel.height);

    // Banned card still rejected
    await input.fill("banned test");
    const bannedBtn = page.getByRole("button", { name: "Quick add Banned Test Card", exact: true });
    await bannedBtn.waitFor();
    assert.equal(await bannedBtn.isDisabled(), true);
    assertAnchored(await measure(), "banned");

    // Clear search -> panel vanishes cleanly, page stays anchored
    await input.fill("");
    assert.equal(await panel.isHidden(), true);
    assertAnchored(await measure(), "cleared");

    console.log(engine + " 390x844: Bug 1 (Deafening Silence, Charismatic Conqueror, off-color/banned) & Bug 2 (0px header/bar shift, concise overlay) PASS");
    await ctx.close();
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
