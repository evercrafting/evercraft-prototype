const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({ ...devices["iPhone 13"], viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.route("https://api.scryfall.com/**", route => route.abort());
      await context.addInitScript(() => {
        if (!localStorage.getItem("ec5")) localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } }));
      });
      const page = await context.newPage();
      await page.goto(base + "#/decks");
      for (const name of ["", "My Zombie Deck"]) {
        await page.getByRole("button", { name: "New Deck", exact: true }).tap();
        await page.getByRole("button", { name: /Build from scratch/ }).tap();
        const sheet = page.getByRole("dialog", { name: "Build from scratch" });
        const create = sheet.getByRole("button", { name: "Create deck" });
        assert.equal(await create.isEnabled(), false);
        const search = sheet.getByRole("searchbox");
        assert.equal(await search.evaluate(el => getComputedStyle(el).fontSize), "16px");
        if (name) await sheet.locator("#ndname").fill(name);
        await search.fill("Ghoulcaller");
        await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
        await sheet.getByRole("button", { name: /Remove Ghoulcaller Gisa/ }).tap();
        assert.equal(await create.isEnabled(), false);
        await sheet.getByRole("button", { name: /Ghoulcaller Gisa/ }).tap();
        await create.tap();
        await page.waitForURL(/#\/list\/d/);
        await page.getByRole("button", { name: "Add Cards", exact: true }).waitFor();
        const deck = await page.evaluate(() => JSON.parse(localStorage.getItem("ec5")).decks[location.hash.split("/")[2]]);
        assert.equal(deck.name, name || "Ghoulcaller Gisa Deck");
        assert.deepEqual(deck.cards, { "ghoulcaller-gisa": 1 });
        await page.goto(base + "#/decks");
      }
      await context.close();
      console.log(width + "px: offline commander lookup, remove and reselect, direct editor entry, optional title and repeat creation");
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
