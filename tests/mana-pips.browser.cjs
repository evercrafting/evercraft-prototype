const assert = require("node:assert/strict");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8272/";
  const browser = await chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox"],
  });
  try {
    const context = await browser.newContext({
      ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce",
    });
    await context.addInitScript(() => localStorage.setItem("ec5", JSON.stringify({ session: { name: "QA" } })));
    let manaRequests = 0;
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.pathname.includes("/mana/")) {
        manaRequests++;
        return route.abort();
      }
      return url.origin === new URL(base).origin ? route.continue() : route.abort();
    });
    const page = await context.newPage();

    const verifyPips = async (root, codes) => {
      const mana = root.locator(".mana").filter({ has: root.page().locator("svg") }).first();
      await mana.waitFor();
      const pips = await mana.locator("svg use").evaluateAll(nodes => nodes.map(node => {
        const id = node.getAttribute("href").slice(1);
        const bounds = node.getBBox();
        return [id.replace("mana-pip-", ""), !!document.getElementById(id), bounds.width > 0 && bounds.height > 0];
      }));
      assert.deepEqual(pips, codes.map(code => [code, true, true]));
    };

    await page.goto(base + "#/home");
    const home = page.locator("main.screen");
    const homeMana = home.locator(".mana").first();
    await homeMana.waitFor();
    assert(await homeMana.locator("use").count(), "Home must draw its first pips without assets");
    for (let visit = 0; visit < 2; visit++) {
      await page.evaluate(() => { location.hash = "#/deck/kaalia"; });
      await verifyPips(page.locator(".deck-overview"), ["W", "B", "R"]);
      await page.evaluate(() => { location.hash = "#/list/kaalia"; });
      const commander = page.locator("#sec-Commander button[data-card]").first();
      await commander.tap();
      await verifyPips(page.locator("#vinfo"), ["1", "R", "W", "B"]);
      await page.getByRole("button", { name: "Close and return" }).tap();
      await page.locator(".viewer").waitFor({ state: "detached" });
    }
    assert.equal(manaRequests, 0);
    console.log("Home, deck identity and card costs render with mana network requests blocked.");
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
