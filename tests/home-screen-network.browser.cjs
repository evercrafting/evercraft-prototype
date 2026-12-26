const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const baseline = process.env.EVERCRAFT_NETWORK_BASELINE === "1";
const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const rulesBody = fs.readFileSync(path.join(__dirname, "../rules5.json"), "utf8");
const rules = JSON.parse(rulesBody);
const feedBytes = fs.statSync(path.join(__dirname, "../feed5.json")).size;
const artBytes = fs.statSync(path.join(__dirname, "../printing-art.json")).size;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(browser, profile) {
  const context = await browser.newContext({ ...devices[profile], serviceWorkers: "block", reducedMotion: "reduce" });
  const requests = { feed: 0, art: 0, releases: 0, products: 0, status: 0, rules: 0 };
  let statusUnavailable = false, rulesUnavailable = false, edition = rules;
  await context.addInitScript(() => {
    window.__EC5_LOCAL_DECK_MODE = true;
    localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
    if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Network QA" } });
  });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin) {
      if (url.pathname.endsWith("/feed5.json")) requests.feed++;
      if (url.pathname.endsWith("/printing-art.json")) requests.art++;
      return route.continue();
    }
    if (url.pathname.endsWith("/card-data/releases.json")) requests.releases++;
    if (url.pathname.endsWith("/product-data/products.json")) requests.products++;
    if (url.pathname.endsWith("/rules-data/status.json")) {
      requests.status++;
      if (statusUnavailable) return route.abort();
      await delay(100);
      return route.fulfill({ json: { sha256: edition.sha256, effective: edition.effective, checkedAt: "2026-12-09T15:00:00Z" } });
    }
    if (url.pathname.endsWith("/rules-data/rules.json")) {
      requests.rules++;
      if (rulesUnavailable) return route.abort();
      await delay(550);
      return route.fulfill({ contentType: "application/json", body: edition === rules ? rulesBody : JSON.stringify(edition) });
    }
    return route.abort();
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const jump = hash => page.evaluate(hash => { location.hash = hash; }, hash);
    const clock = new Date("2026-12-09T16:00:00Z");
    await page.clock.setFixedTime(clock);
    await page.goto(base + "#/decks");
    await page.locator("#deck-library-title").waitFor();
    await delay(950);
    const library = { ...requests };
    await page.locator('a[href="#/cards"]').first().tap();
    await page.getByRole("tab", { name: "Recently Released" }).waitFor();
    assert.equal(requests.feed, 1);
    assert.equal(requests.art, baseline ? 1 : 0, "Current catalog must not fetch the retired artwork map");
    await page.locator('a[href="#/tools"]').first().tap();
    await page.locator(".tools-hub").waitFor();
    const beforePoll = requests.feed + requests.releases + requests.products;
    await page.clock.setFixedTime(new Date(+clock + 31 * 60000));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await delay(450);
    const toolPoll = requests.feed + requests.releases + requests.products - beforePoll;
    await jump("#/tools/ask");
    const answer = page.locator("#rans");
    await page.locator("#rqq").fill("CR 704.5f");
    async function ask() {
      await page.getByRole("button", { name: "Ask", exact: true }).evaluate(button => button.click());
      await answer.getByText("Official rule 704.5f", { exact: true }).waitFor();
      return answer.innerText();
    }
    const start = Date.now();
    assert.match(await ask(), /Wizards checked/);
    const firstRulesMs = Date.now() - start;
    const unchangedRules = requests.rules;
    edition = { ...rules, sha256: "a".repeat(64), effective: "December 10, 2026", date: "2026-12-10" };
    await page.clock.setFixedTime(new Date(+clock + 48 * 60000));
    assert.match(await ask(), /Effective December 10, 2026/);
    assert.equal(requests.rules, unchangedRules + 1);
    statusUnavailable = rulesUnavailable = true;
    await page.clock.setFixedTime(new Date(+clock + 65 * 60000));
    assert.match(await ask(), /Saved copy used/);
    assert.equal(requests.rules, unchangedRules + 2);
    statusUnavailable = rulesUnavailable = false;
    await page.clock.setFixedTime(new Date(+clock + 67 * 60000));
    assert.match(await ask(), /Wizards checked/);
    if (!baseline) {
      assert.equal(library.feed + library.art + library.releases + library.products, 0);
      assert.equal(toolPoll, 0);
      assert.equal(unchangedRules, 0);
      assert.equal(requests.rules, 2, "reconnect reuses the verified saved edition");
      const discoveryRefresh = page.waitForRequest(request => new URL(request.url()).pathname.endsWith("/card-data/releases.json"));
      await jump("#/cards");
      await discoveryRefresh;
      await page.getByRole("tab", { name: "Recently Released" }).waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ profile, libraryFeedRequests: library.feed + library.art + library.releases + library.products,
      libraryFeedBytes: library.feed * feedBytes + library.art * artBytes, toolPoll,
      unchangedRules, unchangedRulesBodyBytes: unchangedRules * Buffer.byteLength(rulesBody), firstRulesMs }));
  } finally { await context.close(); }
}

async function main() {
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    for (const profile of useWebKit ? ["iPhone SE"] : ["iPhone 13", "Pixel 7"]) await run(browser, profile);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
