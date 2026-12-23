const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("./support/local-home-screen.cjs");

const wk = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const products = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/official-products.json"), "utf8"));
const shotDir = process.env.EVERCRAFT_UPCOMING_ROW_SHOTS;

(async () => {
  const host = await serveHomeScreen(() => process.cwd());
  const browser = await (wk ? webkit.launch() : chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.EVERCRAFT_QA_CHROMIUM }));
  try {
    const ctx = await browser.newContext({
      ...devices[wk ? "iPhone 13" : "Pixel 7"],
      viewport: { width: wk ? 390 : 412, height: 844 },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
      timezoneId: "America/Chicago",
      reducedMotion: "reduce"
    });
    await useLocalLibrary(ctx, "Upcoming expansion row QA");
    await ctx.addInitScript(value => {
      localStorage.setItem("ec5-official-products-v1", JSON.stringify(value));
    }, products);
    await ctx.route(url => url.origin !== new URL(host.base).origin, route => {
      const href = route.request().url();
      if (/^https:\/\/images\.ctfassets\.net\/s5n2t79q9icq\//.test(href)) return route.continue();
      return route.abort();
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => {
      if (/access control checks|Failed to load resource/i.test(error.message)) return;
      errors.push(error.message);
    });

    const openPreviews = async () => {
      await page.goto(host.base + "#/new/previews", { waitUntil: "domcontentloaded" });
      await page.getByRole("heading", { name: "New Releases", exact: true }).waitFor();
      await page.locator(".magic-expansion-cinematic").waitFor();
    };

    await page.clock.setFixedTime(new Date("2026-12-22T18:00:00Z"));
    await openPreviews();
    const hero = page.locator(".magic-expansion-cinematic");
    assert.match(await hero.locator("h3").innerText(), /Nauctis: The Sunken Realm/);
    assert.equal(await page.locator("details.magic-expansion-schedule").count(), 0);
    const heading = page.getByRole("heading", { name: "More upcoming expansions", exact: true });
    await heading.waitFor();
    const row = page.locator(".magic-expansion-row");
    await row.waitFor();
    const cards = row.locator(".magic-expansion-card");
    assert.equal(await cards.count(), 3);
    const cardText = async index => (await cards.nth(index).innerText()).replace(/\u00a0/g, " ");
    assert.match(await cardText(0), /Marvel: Darkhold Destiny/);
    assert.match(await cardText(0), /Apr 9, 2027/);
    assert.match(await cardText(1), /Kamigawa: Titanbreach/);
    assert.match(await cardText(2), /Zhalfir/);
    const peek = await row.evaluate(node => {
      const cards = [...node.querySelectorAll(".magic-expansion-card")];
      const rowBox = node.getBoundingClientRect();
      const third = cards[2].getBoundingClientRect();
      return {
        overflow: node.scrollWidth > node.clientWidth + 8,
        peek: third.left < rowBox.right - 8 && third.right > rowBox.right + 4,
        pageOverflow: document.querySelector(".magic-screen").scrollWidth > document.querySelector(".magic-screen").clientWidth + 1,
        cardWidth: cards[0].getBoundingClientRect().width,
        cardHeight: cards[0].getBoundingClientRect().height
      };
    });
    assert.ok(peek.overflow && peek.peek && !peek.pageOverflow, JSON.stringify(peek));
    assert.ok(peek.cardHeight >= 44 && peek.cardWidth >= 44, JSON.stringify(peek));
    await page.evaluate(() => document.fonts.ready);
    const titleLines = await row.evaluate(node => [...node.querySelectorAll(".magic-expansion-card b")].slice(0, 2).map(title => ({
      text: title.textContent,
      height: title.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(title).lineHeight)
    })));
    for (const title of titleLines) {
      assert.ok(title.height <= title.lineHeight + 1, JSON.stringify(title) + " must stay on one line");
    }
    if (shotDir) {
      fs.mkdirSync(shotDir, { recursive: true });
      await row.evaluate(node => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: path.join(shotDir, (wk ? "iphone-webkit" : "android-chromium") + "-upcoming-row.png"), scale: "css" });
    }

    await cards.nth(0).tap();
    await page.waitForURL(url => url.hash.includes("expansion%3Amdd") || url.hash.includes("expansion:mdd"));
    await page.locator('.magic-expansion-cinematic[data-release-id="expansion:mdd"]').waitFor();
    assert.match(await page.locator(".magic-expansion-cinematic h3").innerText(), /Marvel: Darkhold Destiny/);

    await page.clock.setFixedTime(new Date("2027-02-06T18:00:00Z"));
    await openPreviews();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "New Releases", exact: true }).waitFor();
    await page.locator(".magic-expansion-cinematic").waitFor();
    assert.match(await page.locator(".magic-expansion-cinematic h3").innerText(), /Marvel: Darkhold Destiny/);
    assert.equal(await page.locator(".magic-expansion-card").count(), 2);
    assert.match(await page.locator(".magic-expansion-card").nth(0).innerText(), /Kamigawa: Titanbreach/);
    assert.match(await page.locator(".magic-expansion-card").nth(1).innerText(), /Zhalfir/);
    assert.equal(await page.getByText("Nauctis: The Sunken Realm").count(), 0);
    if (shotDir) {
      await page.locator(".magic-expansion-row").evaluate(node => node.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: path.join(shotDir, (wk ? "iphone-webkit" : "android-chromium") + "-marvel-promoted.png"), scale: "css" });
    }

    await page.getByRole("tab", { name: "Commander Precons", exact: true }).tap();
    await page.locator("[data-release-id='precon:nac:blood-in-the-water']").waitFor();
    await page.getByRole("tab", { name: "Secret Lair", exact: true }).tap();
    await page.locator("[data-release-id='secret_lair:doomsdrop']").waitFor();
    await page.getByRole("tab", { name: "Card Previews", exact: true }).tap();
    await page.locator(".magic-expansion-cinematic").waitFor();
    assert.deepEqual(errors, []);
    console.log((wk ? "WebKit iPhone" : "Chromium Android") + ": cinematic upcoming row, tap-through, and Nauctis-to-Marvel promotion PASS");
  } finally {
    await browser.close();
    await host.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
