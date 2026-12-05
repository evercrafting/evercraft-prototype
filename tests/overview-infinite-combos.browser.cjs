const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8276/";
  const browser = await chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
  });
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({
        ...devices["iPhone 13"], viewport: { width, height: 844 },
        reducedMotion: "reduce", serviceWorkers: "block",
      });
      await context.route("**/*", route =>
        new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
      await context.addInitScript(() => {
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const page = await context.newPage();
      await page.goto(base + "#/deck/gandalf");
      const badge = page.getByRole("button", { name: "Infinite combos None found" });
      await badge.tap();
      const sheet = page.getByRole("dialog", { name: "Infinite combos" });
      assert.match(await sheet.innerText(), /No documented infinite combos/);
      await sheet.getByRole("button", { name: "Close", exact: true }).tap();
      assert(await badge.evaluate(element => element === document.activeElement));
      assert.equal(await sheet.count(), 0);
      await page.evaluate(() => {
        const state = JSON.parse(localStorage.ec5);
        const variant = EvercraftComboCheck.snapshot.variants.find(item => item.id === "1274-3693");
        for (const part of variant.parts) {
          const slug = part.name.toLowerCase().replace(/[^a-z\d -]/g, "").replaceAll(" ", "-");
          state.decks.gandalf.cards[slug] = 1;
        }
        localStorage.ec5 = JSON.stringify(state);
      });
      // Provide fixture card metadata before the application reads the saved deck on reload.
      await context.route("**/data5.js?*", async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()) + `
          window.EC5.cards["heliod-sun-crowned"] ||= {s:"heliod-sun-crowned",n:"Heliod, Sun-Crowned",tl:"Creature",ci:["W"],mv:3};
          window.EC5.cards["walking-ballista"] ||= {s:"walking-ballista",n:"Walking Ballista",tl:"Creature",ci:[],mv:0};
        ` });
      });
      await page.reload();
      const found = page.getByRole("button", { name: "Infinite combos Found" });
      const saved = await page.evaluate(() => localStorage.ec5);
      await found.tap();
      await sheet.getByRole("heading", { name: "Heliod, Sun-Crowned + Walking Ballista" }).waitFor();
      assert.match(await sheet.innerText(), /Infinite damage/);
      assert.match(await sheet.innerText(), /at least two \+1\/\+1 counters/);
      assert.match(await sheet.getByRole("link", { name: /View combo steps for Heliod/ }).getAttribute("href"), /1274-3693/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await sheet.getByRole("button", { name: "Close", exact: true }).tap();
      assert(await found.evaluate(element => element === document.activeElement));
      assert.equal(await page.evaluate(() => localStorage.ec5), saved);
      await context.close();
    }
    console.log("Infinite combo empty and matched states, details, source, focus return and saved deck preservation passed at 320px and 390px.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
