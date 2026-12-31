const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const baseline = process.argv.includes("--baseline");
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await useLocalLibrary(context, "Capacity QA");
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(base + "#/list/gisa");
    await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.ec5);
      const template = state.decks.gisa;
      for (let index = 0; index < 1200; index++) {
        const id = "capacity-" + index;
        state.decks[id] = { ...template, id, kind: "custom", name: "Capacity Deck " + String(index).padStart(4, "0"),
          runs: [], color: template.color, col: "#363638", opened: index, created: index };
      }
      for (let index = 0; index < 3000; index++) {
        const s = "fixture-card-" + index;
        state.cardDB[s] = { s, n: "Fixture Card " + index, tl: "Artifact", ci: [] };
      }
      state.pins = ["capacity-1199", "capacity-1198"];
      localStorage.ec5 = JSON.stringify(state);
    });
    await page.goto(base + "?capacity=1#/decks");
    await page.locator("#dt-capacity-1199").waitFor();
    const count = page.locator("#dlist .dtile");
    const initialTiles = await count.count();
    const more = page.getByRole("button", { name: /Show more decks/ });
    if (!baseline) await more.waitFor();
    const input = page.getByRole("searchbox", { name: "Search decks" });
    if (baseline) await page.getByRole("button", { name: "Search decks", exact: true }).click();
    else await input.tap();
    const changeSearch = value => input.evaluate((element, query) => {
      element.value = query;
      element.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
    const edits = await input.evaluate(element => {
      const results = [];
      for (const value of ["Capacity", "Capacity Deck 0000", "", "Capacity", "", "Capacity"]) {
        element.value = value;
        const start = performance.now();
        element.dispatchEvent(new Event("input", { bubbles: true }));
        results.push(performance.now() - start);
      }
      return results;
    });
    const broadTiles = await count.count();
    const libraryElements = await page.locator("#dlist *").count();
    const priceSortMs = await page.locator("#dsort").evaluate(element => {
      element.value = "price";
      const start = performance.now();
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return performance.now() - start;
    });
    const ordered = edits.slice().sort((a, b) => a - b);
    const medianEditMs = (ordered[2] + ordered[3]) / 2;
    console.log(JSON.stringify({ decks: 1200, catalogExtras: 3000, initialTiles, broadTiles, libraryElements, priceSortMs: +priceSortMs.toFixed(2), medianEditMs: +medianEditMs.toFixed(2), edits }));
    if (baseline) return;
    assert(initialTiles <= 24);
    assert(broadTiles <= 24);
    assert.equal(await input.evaluate(element => document.activeElement === element), true);
    await changeSearch("Capacity Deck 0000");
    assert.equal(await count.count(), 1, "search reaches an unloaded deck");
    await page.locator("#dt-capacity-0").waitFor();
    await changeSearch("Capacity");
    const firstTile = await count.first().elementHandle();
    await more.scrollIntoViewIfNeeded();
    await more.click();
    assert.equal(await input.inputValue(), "Capacity", "scrolling to another page keeps the active search");
    assert.equal(await count.count(), 48);
    assert.equal(await count.first().evaluate((tile, previous) => tile === previous, firstTile), true);
    await changeSearch("");
    await page.locator("#dsort").selectOption("name");
    assert.equal(await count.count(), 24);
    assert.equal(await count.nth(2).getAttribute("id"), "dt-capacity-0", "pins stay ordered before the sorted unpinned decks");
    assert.equal(await page.evaluate(() => Object.keys(JSON.parse(localStorage.ec5).decks).filter(id => id.startsWith("capacity-")).length), 1200);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
