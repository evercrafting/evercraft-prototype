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
  makeCard(4, "Orim's Thunder", { color_identity: ["R", "W"], mana_cost: "{2}{W}" }),
  makeCard(5, "Orim, Samite Healer", { type_line: "Legendary Creature — Human Cleric", mana_cost: "{1}{W}{W}" }),
  makeCard(6, "Demonic Tutor", { color_identity: ["B"], type_line: "Sorcery", mana_cost: "{1}{B}" }),
  makeCard(7, "Delay", { color_identity: ["U"], mana_cost: "{1}{U}" }),
  makeCard(8, "Banned Test Card", { legalities: { commander: "banned" }, color_identity: ["W"] }),
  // Smart sorting + DFC uniform row height fixtures (off-color Sephiroths ahead of legal Sephara in raw order)
  makeCard(9, "Sephiroth, Fabled SOLDIER // Sephiroth, One-Winged Angel", {
    color_identity: ["B"],
    layout: "transform",
    type_line: "Legendary Creature — Human Avatar Soldier // Legendary Creature — Angel Nightmare Avatar",
    mana_cost: "{2}{B}",
    card_faces: [
      { name: "Sephiroth, Fabled SOLDIER", type_line: "Legendary Creature — Human Avatar Soldier", mana_cost: "{2}{B}", oracle_text: "" },
      { name: "Sephiroth, One-Winged Angel", type_line: "Legendary Creature — Angel Nightmare Avatar", mana_cost: "", oracle_text: "" }
    ]
  }),
  makeCard(10, "Sephiroth, Fallen Hero", { color_identity: ["R", "W"], type_line: "Legendary Creature — Human Avatar Soldier", mana_cost: "{3}{R}{W}" }),
  makeCard(11, "Sephiroth, Planet's Heir", { color_identity: ["U", "B"], type_line: "Legendary Creature — Human Avatar Soldier", mana_cost: "{4}{U}{B}" }),
  makeCard(12, "Sephara, Sky's Blade", { color_identity: ["W"], type_line: "Legendary Creature — Angel", mana_cost: "{4}{W}{W}{W}" }),
  makeCard(13, "Sephara's Incredibly Long-Named Sanctum of the Endless Dawn", {
    color_identity: ["W"],
    type_line: "Legendary Enchantment — Aura Saga",
    mana_cost: "{3}{W}{W}"
  })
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
      cards: { "gandalf-the-white": 1, plains: 97, "orims-touch": 1 },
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

    const measure = () => page.evaluate(() => {
      const r = sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height), width: Math.round(b.width) };
      };
      const main = document.querySelector("#listmain");
      const panelEl = document.querySelector("#deck-quick-results");
      return {
        scrollTop: main ? main.scrollTop : 0,
        header: r("#decklist-head-stack"),
        field: r(".decklist-find"),
        panel: r("#deck-quick-results"),
        panelPos: panelEl ? getComputedStyle(panelEl).position : null,
        overflow: document.documentElement.scrollWidth > window.innerWidth
      };
    });

    const baseline = await measure();
    const assertAnchored = (snap, label) => {
      assert.equal(snap.header.top, baseline.header.top, label + ": header top shifted");
      assert.equal(snap.header.height, baseline.header.height, label + ": header height shifted");
      assert.equal(snap.field.top, baseline.field.top, label + ": search field top shifted");
      assert.equal(snap.scrollTop, baseline.scrollTop, label + ": #listmain scrolled");
      assert.equal(snap.overflow, false, label + ": horizontal overflow");
      if (snap.panel && snap.panel.height > 0) {
        assert.equal(snap.panelPos, "absolute", label + ": overlay must be position:absolute");
        assert(Math.abs(snap.panel.top - (snap.field.bottom + 5)) <= 2, label + ": panel not anchored below field");
      }
    };

    // Smart sorting + Uniform 56px row height + DFC front-face & flip icon + query match highlighting
    await input.tap();
    await input.fill("sep");
    await page.getByRole("button", { name: "Add Sephara, Sky's Blade", exact: true }).waitFor();
    assertAnchored(await measure(), "sep");

    const sepInspection = await panel.evaluate(el => {
      const items = [...el.querySelectorAll("li")];
      return {
        plusCount: el.querySelectorAll(".deck-quick-plus").length,
        rows: items.map(li => {
          const rect = li.getBoundingClientRect();
          const nameEl = li.querySelector(".deck-quick-name");
          const manaEl = li.querySelector(".deck-quick-mana");
          const line2El = li.querySelector(".deck-quick-line2");
          const thumbEl = li.querySelector(".deck-quick-thumb");
          const imgEl = thumbEl.querySelector("img");
          const nameRect = nameEl.getBoundingClientRect();
          const manaRect = manaEl ? manaEl.getBoundingClientRect() : null;
          return {
            state: li.dataset.quickState,
            height: rect.height,
            nameText: nameEl.textContent,
            nameHeight: nameRect.height,
            hasDfcIcon: !!li.querySelector(".deck-quick-dfc svg"),
            hasMatchMark: !!li.querySelector("mark.deck-quick-match"),
            sameLineAsMana: manaRect ? Math.abs(nameRect.top - manaRect.top) <= 4 : true,
            manaRightOfName: manaRect ? manaRect.left >= nameRect.right - 2 : true,
            line2Text: line2El.textContent,
            line2Height: line2El.getBoundingClientRect().height,
            thumbW: thumbEl.getBoundingClientRect().width,
            thumbH: thumbEl.getBoundingClientRect().height,
            imgW: imgEl.getBoundingClientRect().width,
            imgH: imgEl.getBoundingClientRect().height
          };
        })
      };
    });

    assert.equal(sepInspection.plusCount, 0, "Bulky + buttons must be removed");
    assert(sepInspection.rows.length >= 4, "Expected Sephara + Sephiroths");
    // Smart sorting: legal in-color Sephara cards MUST rank ahead of off-color Sephiroths
    assert.equal(sepInspection.rows[0].nameText, "Sephara, Sky's Blade");
    assert.equal(sepInspection.rows[0].state, "addable");
    assert.equal(sepInspection.rows[0].line2Text, "Legendary Creature — Angel");
    assert.equal(sepInspection.rows[1].state, "addable");
    // Off-color DFC Sephiroth must be below addable cards, show front face only + DFC SVG icon + "Off-color"
    const dfcRow = sepInspection.rows.find(r => r.nameText === "Sephiroth, Fabled SOLDIER");
    assert(dfcRow, "DFC must show front face name only, got: " + JSON.stringify(sepInspection.rows.map(r => r.nameText)));
    assert.equal(dfcRow.hasDfcIcon, true, "DFC must render inline SVG flip icon");
    assert.equal(dfcRow.state, "off-color");
    assert.equal(dfcRow.line2Text, "Off-color");
    // Uniform row height within <= 1 CSS px & single-line name + right-aligned mana on every row
    const heights = sepInspection.rows.map(r => r.height);
    assert(Math.max(...heights) - Math.min(...heights) <= 1, "Row heights must be identical within 1px: " + JSON.stringify(heights));
    for (const r of sepInspection.rows) {
      assert(r.nameHeight <= 24, "Card name must stay single-line: " + r.nameText + " (" + r.nameHeight + "px)");
      assert(r.line2Height <= 20, "Line 2 must stay single-line: " + r.line2Text + " (" + r.line2Height + "px)");
      assert.equal(r.sameLineAsMana, true, "Mana must be on Line 1 for " + r.nameText);
      assert.equal(r.manaRightOfName, true, "Mana must be right-aligned for " + r.nameText);
      assert.equal(r.hasMatchMark, true, "Query match highlight missing for " + r.nameText);
      assert(r.thumbW >= 44 && r.thumbH >= 44, "Thumbnail touch target must be >=44px");
      assert.equal(r.imgW, 36);
      assert.equal(r.imgH, 50);
    }

    // Thumbnail tap opens preview WITHOUT adding and keeps query intact
    await page.getByRole("button", { name: "Preview Sephara, Sky's Blade", exact: true }).tap();
    await page.locator(".lb").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".lb").waitFor({ state: "detached" });
    assert.equal(await input.inputValue(), "sep");
    assert.equal(await page.locator("#subtotal").textContent(), "99");

    // Non-addable (Off-color) row tap opens preview cleanly without adding
    await page.getByRole("button", { name: /Preview Sephiroth, Fabled SOLDIER/, exact: false }).first().tap();
    await page.locator(".lb").waitFor();
    await page.keyboard.press("Escape");
    await page.locator(".lb").waitFor({ state: "detached" });
    assert.equal(await page.locator("#subtotal").textContent(), "99");

    // Stability across orim <-> orims <-> orim (including In deck + Off-color + Addable uniform height)
    await input.fill("orim");
    await page.getByRole("button", { name: "Add Orim's Cure", exact: true }).waitFor();
    assertAnchored(await measure(), "orim");
    const orimHeights = await panel.evaluate(el => [...el.querySelectorAll("li")].map(li => li.getBoundingClientRect().height));
    assert(Math.max(...orimHeights) - Math.min(...orimHeights) <= 1, "orim row heights uneven: " + JSON.stringify(orimHeights));
    // Verify In deck tier sorts above Off-color tier
    const orimStates = await panel.evaluate(el => [...el.querySelectorAll("li")].map(li => li.dataset.quickState));
    const inDeckIdx = orimStates.indexOf("in-deck");
    const offColorIdx = orimStates.indexOf("off-color");
    assert(inDeckIdx !== -1 && offColorIdx !== -1 && inDeckIdx < offColorIdx, "In deck must sort above Off-color: " + JSON.stringify(orimStates));

    await input.fill("orims");
    await page.getByRole("button", { name: "Add Orim's Cure", exact: true }).waitFor();
    assertAnchored(await measure(), "orims");

    await input.fill("orim");
    await page.getByRole("button", { name: "Add Orim, Samite Healer", exact: true }).waitFor();
    assertAnchored(await measure(), "orim-back");

    // Bug 1 + Tap-row-to-add + smooth close + Undo: Deafening Silence (bundled in data5.js)
    await input.fill("deafening");
    const deafeningRow = page.getByRole("button", { name: "Add Deafening Silence", exact: true });
    await deafeningRow.waitFor();
    assert.equal(await deafeningRow.getAttribute("data-quick-addable"), "true", "Deafening Silence must be directly addable");
    assertAnchored(await measure(), "deafening");

    await deafeningRow.tap();
    await page.waitForFunction(() => document.querySelector("#subtotal")?.textContent === "100");
    assert.equal(await input.inputValue(), "", "Input must clear after tap-row-to-add");
    assert.equal(await panel.isHidden(), true, "Overlay must collapse after tap-row-to-add");
    assert.equal(await page.evaluate(() => document.activeElement?.id !== "deck-quick-query"), true, "Input must blur after tap-row-to-add");

    // Verify Undo button in confirmation toast reverses the add cleanly
    const undoBtn = page.locator(".toast").getByRole("button", { name: "Undo", exact: true });
    await undoBtn.waitFor();
    await undoBtn.tap();
    await page.waitForFunction(() => document.querySelector("#subtotal")?.textContent === "99");

    // Enter / Return key adds the top legal match (Charismatic Conqueror from data5.js)
    await input.tap();
    await input.fill("charismatic");
    const charismaticRow = page.getByRole("button", { name: "Add Charismatic Conqueror", exact: true });
    await charismaticRow.waitFor();
    assert.equal(await charismaticRow.getAttribute("data-quick-addable"), "true", "Charismatic Conqueror must NOT be blocked");
    const snapChar = await measure();
    assertAnchored(snapChar, "charismatic");
    assert(snapChar.panel.height < 180, "1-result overlay should be concise (<180px), got " + snapChar.panel.height);
    await input.press("Enter");
    await page.waitForFunction(() => document.querySelector("#subtotal")?.textContent === "100");
    assert.equal(await input.inputValue(), "", "Input must clear after Enter-to-add");
    assert.equal(await panel.isHidden(), true, "Overlay must close after Enter-to-add");

    // Off-color card (Delay) shows concise "Off-color"
    await input.tap();
    await input.fill("delay");
    const delayRow = page.getByRole("button", { name: "Preview Delay (Off-color)", exact: true });
    await delayRow.waitFor();
    assert.equal(await delayRow.getAttribute("data-quick-addable"), "false");
    assertAnchored(await measure(), "delay");

    // Banned card still rejected
    await input.fill("banned test");
    const bannedRow = page.getByRole("button", { name: "Preview Banned Test Card (Banned in Commander)", exact: true });
    await bannedRow.waitFor();
    assert.equal(await bannedRow.getAttribute("data-quick-addable"), "false");
    assertAnchored(await measure(), "banned");

    // Clear search -> panel vanishes cleanly, page stays anchored
    await input.fill("");
    assert.equal(await panel.isHidden(), true);
    assertAnchored(await measure(), "cleared");

    console.log(engine + " 390x844: S-tier Quick Add (uniform 56px rows, DFC front-face+SVG, smart sorting, tap-row-to-add+close+Undo, Enter-to-add, thumbnail preview, 0px jump, catalog addability) PASS");
    await ctx.close();
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
