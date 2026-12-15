const assert = require("node:assert/strict");
const { chromium, devices, webkit } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const [template] = require("./fixtures/viewer-printings.json");

const cacheKey = "evercraft.recommendation-art.v1";
const cards = Array.from({ length: 23 }, (_, index) => {
  const id = "c0758425-41a3-4a31-90f2-" + String(index).padStart(12, "0");
  const image_uris = Object.fromEntries(["small", "normal", "large"].map(size =>
    [size, "https://cards.scryfall.io/" + size + "/front/c/0/" + id + ".jpg"]));
  return { ...template, id, name: "Synthetic Cache Card " + index, image_uris };
});
const missing = "Synthetic Missing Recommendation";

async function checkDeckNavigation(browser, base) {
  const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
  try {
    await useLocalLibrary(context, "Deck Navigation QA");
    await context.route(url => url.origin !== new URL(base).origin, route => route.abort());
    await context.addInitScript(() => {
      const original = Storage.prototype.setItem;
      window.libraryWrites = [];
      Storage.prototype.setItem = function (key, value) {
        if (key === "ec5") window.libraryWrites.push(new TextEncoder().encode(value).byteLength);
        return original.call(this, key, value);
      };
    });
    const page = await context.newPage();
    await page.goto(base + "#/decks");
    await page.getByRole("button", { name: "New Deck" }).waitFor();
    const started = await page.evaluate(() => {
      window.libraryWrites.length = 0;
      return Date.now();
    });
    await page.evaluate(() => { location.hash = "#/list/gandalf"; });
    const plains = page.locator("#g-plains button.open");
    await plains.waitFor();
    const opened = await page.evaluate(() => ({
      writes: window.libraryWrites.slice(),
      deck: JSON.parse(localStorage.ec5).decks.gandalf,
    }));
    assert(opened.deck.opened >= started, "entering a deck persists its last-opened time");
    await plains.tap();
    await page.getByRole("dialog", { name: "Card viewer" }).waitFor();
    await page.getByRole("button", { name: "Close and return" }).tap();
    await page.getByRole("dialog", { name: "Card viewer" }).waitFor({ state: "detached" });
    const afterViewer = await page.evaluate(() => ({
      writes: window.libraryWrites.slice(),
      deck: JSON.parse(localStorage.ec5).decks.gandalf,
    }));
    assert.deepEqual(afterViewer.deck.cards, opened.deck.cards);
    console.log(JSON.stringify({ deckEntryWrites: opened.writes.length,
      viewerOnlyWrites: afterViewer.writes.length - opened.writes.length,
      libraryBytes: afterViewer.writes.reduce((sum, bytes) => sum + bytes, 0) }));
    if (!process.argv.includes("--baseline")) {
      assert.equal(opened.writes.length, 1, "entering a deck writes its timestamp once");
      assert.equal(afterViewer.writes.length, 1, "viewer-only navigation does not save the library");
      assert.equal(afterViewer.deck.opened, opened.deck.opened);
    }
  } finally {
    await context.close();
  }
}

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
  const browser = await (process.env.EVERCRAFT_QA_ENGINE === "webkit"
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    await checkDeckNavigation(browser, base);
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await useLocalLibrary(context, "Recommendation Cache QA");
    await context.addInitScript(key => {
      const original = Storage.prototype.setItem;
      window.recommendationWrites = [];
      Storage.prototype.setItem = function (name, value) {
        if (name === key) window.recommendationWrites.push(new TextEncoder().encode(value).byteLength);
        return original.call(this, name, value);
      };
    }, cacheKey);
    // Expose the existing batch entry point only in this loopback fixture.
    await context.route(url => url.origin === new URL(base).origin && url.pathname === "/app.js", async route => {
      const response = await route.fetch();
      const source = await response.text();
      const marker = "const recommendationArtKey=";
      assert.equal(source.split(marker).length, 2);
      await route.fulfill({ response, body: source.replace(marker,
        "window.recommendationQA={prepareSynergyCards,lookupSynergyCard,synergyCard};" + marker) });
    });
    const requests = { collections: 0, named: [] };
    await context.route(url => url.origin !== new URL(base).origin, route => {
      const url = new URL(route.request().url());
      if (url.hostname !== "api.scryfall.com") return route.abort();
      if (url.pathname === "/cards/collection") {
        requests.collections++;
        const requested = new Set(route.request().postDataJSON().identifiers.map(item => item.name));
        return route.fulfill({ json: { data: cards.slice(0, 5).filter(card => requested.has(card.name)) } });
      }
      if (url.pathname === "/cards/named") {
        const name = url.searchParams.get("exact");
        requests.named.push(name);
        const card = cards.find(card => card.name === name);
        if (card) return route.fulfill({ json: card });
        return route.fulfill({ status: 404, json: { object: "error", code: "not_found" } });
      }
      return route.abort();
    });

    const page = await context.newPage();
    await page.goto(base + "#/decks");
    await page.getByRole("button", { name: "New Deck" }).waitFor();
    const names = [...cards.map(card => card.name), missing];
    const result = await page.evaluate(async ({ names, key }) => {
      const { prepareSynergyCards, lookupSynergyCard, synergyCard } = window.recommendationQA;
      const batch = prepareSynergyCards(names);
      await Promise.all([batch, prepareSynergyCards(names)]);
      const writes = window.recommendationWrites.slice();
      const saved = JSON.parse(localStorage.getItem(key));
      const last = saved.at(-1)[1].sid;
      await lookupSynergyCard(names.find(name => synergyCard(name).sid === last));
      return { writes, repeatWrites: window.recommendationWrites.length - writes.length, saved };
    }, { names, key: cacheKey });
    console.log(JSON.stringify({ collections: requests.collections, named: requests.named.length, writes: result.writes.length,
      bytes: result.writes.reduce((sum, bytes) => sum + bytes, 0), repeatWrites: result.repeatWrites }));

    assert.equal(requests.collections, 1, "concurrent callers share the collection");
    assert.deepEqual(requests.named.sort(), [...names.slice(5)].sort(), "only absent cards need exact-name fallback");
    assert.deepEqual(result.saved.map(([, art]) => art.sid).sort(), cards.map(card => card.id).sort());
    for (const [, art] of result.saved) {
      const { image_uris: { normal, large, small } } = cards.find(card => card.id === art.sid);
      assert.deepEqual(art, { normal, large, small, sid: art.sid });
    }
    await page.reload();
    await page.getByRole("button", { name: "New Deck" }).waitFor();
    const restored = await page.evaluate(names => names.slice(0, -1).map(name => window.recommendationQA.synergyCard(name).sid), names);
    assert.deepEqual(restored, cards.map(card => card.id), "exact artwork survives reopening");
    if (!process.argv.includes("--baseline")) {
      assert.equal(result.writes.length, 1, "persist the collection and successful fallbacks together after independent rows can paint");
      assert.equal(result.repeatWrites, 0, "skip writing an unchanged exact-art cache");
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
