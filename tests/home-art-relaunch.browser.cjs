const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8336/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
    await context.addInitScript(() => {
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
    });
    let releaseCover;
    let coverGate;
    await context.route(url => url.origin !== new URL(base).origin, async route => {
      if (new URL(route.request().url()).hostname !== "cards.scryfall.io") return route.abort();
      if (route.request().url() === "https://cards.scryfall.io/test-cover.jpg") await coverGate;
      await route.fulfill({ path: path.join(__dirname, "../img/ghoulcaller-gisa-art.webp") });
    });
    let page = await context.newPage();
    await page.goto(base + "#/decks");
    await page.getByRole("button", { name: "New Deck", exact: true }).tap();
    await page.getByRole("button", { name: /Build from scratch/ }).tap();
    const sheet = page.getByRole("dialog", { name: "Build from scratch" });
    await sheet.locator("#ndname").fill("Cold launch fixture");
    await sheet.getByRole("searchbox").fill("Ghoulcaller");
    await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
    await sheet.getByRole("button", { name: "Create deck" }).tap();
    await page.waitForURL(/#\/list\/d/);
    const deckId = await page.evaluate(() => {
      const id = location.hash.split("/")[2];
      const state = JSON.parse(localStorage.ec5);
      state.decks[id].cover = { art: "https://cards.scryfall.io/test-cover.jpg" };
      localStorage.ec5 = JSON.stringify(state);
      return id;
    });
    await page.close();

    coverGate = new Promise(resolve => { releaseCover = resolve; });
    page = await context.newPage();
    await page.goto(base + "#/home", { waitUntil: "domcontentloaded" });
    const featured = page.locator("#dt-" + deckId);
    await featured.getByRole("heading", { name: "Cold launch fixture" }).waitFor();
    const front = featured.locator(".dt-card img");
    await front.evaluate(image => image.decode());
    const beforeRelease=await featured.evaluate(tile=>({
      waiting:!!tile.closest(".home-art-pending"),
      front:getComputedStyle(tile.querySelector(".dt-card img")).visibility,
      cover:getComputedStyle(tile.querySelector(".bg")).visibility
    }));
    assert.equal(beforeRelease.cover,"hidden");
    assert.equal(beforeRelease.front,beforeRelease.waiting?"hidden":"visible");
    assert.equal(typeof releaseCover, "function");
    releaseCover();
    await page.waitForFunction(() => [...document.querySelectorAll(".dtile img,.recent-deck > img")].every(image =>
      image.naturalWidth && getComputedStyle(image).visibility === "visible"));
    await featured.evaluate(el => { window.featured = el; window.resumeImage = el.querySelector(".bg"); });
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.equal(await featured.evaluate(el => window.featured === el && window.resumeImage === el.querySelector(".bg")), true);
    console.log("Mobile Home keeps the deck layout stable while fresh artwork decodes, then reveals it together.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
