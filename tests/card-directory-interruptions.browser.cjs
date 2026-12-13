const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const cards = require("./fixtures/viewer-printings.json");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    for (const device of ["iPhone 13", "Pixel 7"]) {
      const context = await browser.newContext({ ...devices[device], serviceWorkers: "block" });
      await context.addInitScript(() => {
        window.__EC5_LOCAL_DECK_MODE = true;
        localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
        if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "QA" } });
      });
      const gates = new Map();
      let failOnce = true;
      await context.route(url => url.origin !== new URL(base).origin, async route => {
        const url = new URL(route.request().url());
        if (url.hostname === "api.scryfall.com" && url.pathname === "/cards/autocomplete") {
          return route.fulfill({ json: { data: [] } });
        }
        if (url.hostname !== "api.scryfall.com" || url.pathname !== "/cards/search") return route.abort();
        const query = url.searchParams.get("q");
        const gate = gates.get(query);
        if (gate) await gate.ready;
        if (query.startsWith("Sol Ring") && failOnce) {
          failOnce = false;
          return route.abort("internetdisconnected");
        }
        const card = query.startsWith("Sol Ring") ? cards.find(row => row.name === "Sol Ring") : cards[0];
        return route.fulfill({ json: { data: [card] } });
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto(base + "#/cards");
      const input = page.locator("#cq");
      const results = page.locator("#cres");
      const request = query => page.waitForRequest(req => new URL(req.url()).searchParams.get("q") === query);
      const hold = query => {
        let release;
        const ready = new Promise(resolve => { release = resolve; });
        gates.set(query, { ready });
        return release;
      };

      const release = hold("Phyrexian game:paper");
      let sent = request("Phyrexian game:paper");
      await input.fill("Phyrexian");
      await sent;
      await results.evaluate(el => {
        window.oldSearchRendered = false;
        new MutationObserver(() => {
          if (el.querySelector('[data-cxpick="phyrexian-altar"]')) window.oldSearchRendered = true;
        }).observe(el, { childList: true, subtree: true });
      });
      await input.fill("");
      await results.getByRole("tab", { name: "Recently Released" }).waitFor();
      assert.equal(await results.evaluate(el => el.classList.contains("busy")), false, "clearing a pending search restores the directory");
      release();
      await results.getByRole("tab", { name: "Upcoming Cards" }).tap();

      // Interrupt one request and retry; it must clear its error and busy state.
      await input.fill("Sol Ring");
      await results.getByText(/Scryfall didn’t answer/).waitFor();
      await input.fill("");
      await input.fill("Sol Ring");
      await results.locator('button[data-cxpick="sol-ring"]').waitFor();
      assert.equal(await results.evaluate(el => el.classList.contains("busy")), false);
      assert.equal(await page.evaluate(() => window.oldSearchRendered), false,
        "a late result from the cleared query must not replace the current view");

      // Leave while a lookup is queued, then repeat real tab navigation and relaunch.
      const escaped = [];
      page.on("request", req => {
        if (new URL(req.url()).searchParams.get("q") === "Never sent game:paper") escaped.push(req.url());
      });
      await input.evaluate(el => {
        el.value = "Never sent";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        location.hash = "#/home";
      });
      await page.getByRole("heading", { name: "Home" }).waitFor();
      await page.waitForTimeout(220);
      assert.deepEqual(escaped, []);
      for (let i = 0; i < 16; i++) {
        await page.locator('a[href="#/cards"]').first().tap();
        await input.waitFor();
        await input.fill("");
        await page.locator('a[href="#/home"]').first().tap();
        await page.getByRole("heading", { name: "Home" }).waitFor();
      }
      await page.close();
      const reopened = await context.newPage();
      await reopened.goto(base + "#/home");
      await reopened.getByRole("heading", { name: "Home" }).waitFor();
      assert.deepEqual(errors, []);
      console.log(device + ": cancelled lookup, failed request retry, repeated navigation and Home relaunch passed.");
      await context.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
