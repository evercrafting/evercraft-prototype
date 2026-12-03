const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 },
        reducedMotion: "reduce", serviceWorkers: "block" });
      await context.route("**/*", route =>
        new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await context.addInitScript(() => {
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(base + "#/list/gandalf");
      const title = page.getByRole("button", { name: /^Rename deck:/ });
      const input = page.getByRole("textbox", { name: "Deck name", exact: true });
      const savedDeck = () => page.evaluate(() => JSON.parse(localStorage.getItem("ec5")).decks.gandalf);
      const old = await savedDeck();

      await title.tap();
      assert.equal(await input.inputValue(), old.name);
      assert(await input.evaluate(element => document.activeElement === element));
      assert(await input.evaluate(element => element.closest(".decklist-summary") !== null));
      assert.equal(await page.locator(".sheet:visible").count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await input.fill("Abandoned change");
      await page.getByRole("button", { name: "Cancel rename" }).tap();
      assert.equal((await savedDeck()).name, old.name);
      assert(await title.evaluate(element => document.activeElement === element));

      await title.tap();
      await input.fill("   ");
      await input.press("Enter");
      assert.equal(await input.getAttribute("aria-invalid"), "true");
      assert.equal((await savedDeck()).name, old.name);
      await input.press("Escape");
      assert.equal(await input.isVisible(), false);

      await title.tap();
      await input.fill("Retry me");
      await page.evaluate(() => {
        window.originalDeckStorage = Storage.prototype.setItem;
        Storage.prototype.setItem = function(key, value) {
          if (key === "ec5") throw new Error("test storage failure");
          return window.originalDeckStorage.call(this, key, value);
        };
      });
      await page.locator(".decklist-name-form").getByRole("button", { name: "Save" }).tap();
      assert.match(await page.locator("#decklist-name-error").innerText(), /Couldn’t save/);
      assert.equal((await savedDeck()).name, old.name);
      await page.evaluate(() => { Storage.prototype.setItem = window.originalDeckStorage; });
      await input.fill("  Gandalf – Inline QA  ");
      if (process.env.EVERCRAFT_QA_SCREENSHOT && width === 390) {
        await page.screenshot({ path: process.env.EVERCRAFT_QA_SCREENSHOT });
      }
      await page.locator(".decklist-name-form").getByRole("button", { name: "Save" }).tap();
      assert.match(await title.innerText(), /Gandalf – Inline QA/);
      assert(await title.evaluate(element => document.activeElement === element));
      assert.deepEqual((await savedDeck()).cards, old.cards);
      await page.reload();
      assert.match(await title.innerText(), /Gandalf – Inline QA/);
      await title.tap();
      const longName = "Gandalf of the White Tower — Tokens, Protection, and the Long Game";
      await input.fill(longName);
      await input.press("Enter");
      assert.equal(await title.innerText().then(value => value.trim()), longName);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.goto(base + "#/decks");
      await page.getByRole("link", { name: "Open " + longName }).waitFor();
      assert.deepEqual(errors, []);
      console.log(width + "px: inline focus, no sheet, button and Enter save, both cancel paths, invalid and failed save, reload and library.");
      await context.close();
    }

    const page = await browser.newPage();
    await page.goto(base + "#/list/gandalf");
    await page.evaluate(() => navigator.serviceWorker.register("sw.js"));
    await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
    const cachedTogether = await page.evaluate(async () => {
      const app = document.querySelector('script[src^="app.js?v="]')?.src;
      const styles = document.querySelector('link[href^="styles.css?v="]')?.href;
      if (!app || !styles) return false;
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        if (await cache.match(app) && await cache.match(styles)) return true;
      }
      return false;
    });
    assert(cachedTogether, "The shell cache contains the app script and stylesheet used by the page.");
    console.log("Service worker caches the matching app and stylesheet.");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
