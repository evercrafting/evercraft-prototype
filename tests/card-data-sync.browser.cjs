const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");

async function main() {
  const snapshot = process.env.EVERCRAFT_CARD_DATA_SNAPSHOT;
  assert.ok(snapshot, "Generate a snapshot with scripts/sync-card-data.py first");
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8272/";
  const liveRoot = "https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/";
  const browser = await chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript(() => { window.EvercraftAccount={localAccess:()=>true}; localStorage.ec5 ||= JSON.stringify({ session: { name: "QA" } }); });
    const feed = JSON.parse(fs.readFileSync(path.join(snapshot, "releases.json")));
    const row = structuredClone(feed.previews[0]);
    row.card.n = "Evercraft QA Revealed Card";
    row.card.oid = "cd66ad2b-762e-4970-8128-887118f3f6ed";
    row.id = "preview:" + row.card.oid;
    row.pv.previewed_at = "2026-12-03";
    row.released = "2026-12-04";
    feed.previews = [row];
    const files = new Set();
    await context.route("**/*", async route => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      if (!url.startsWith(liveRoot)) return route.abort();
      const file = url.slice(liveRoot.length);
      files.add(file);
      const headers = { "access-control-allow-origin": "*" };
      if (file === "releases.json") return route.fulfill({ json: feed, headers });
      return route.fulfill({ path: path.join(snapshot, file), headers });
    });
    const page = await context.newPage();
    const errors = [];
    page.setDefaultTimeout(12000);
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-03T18:00:00Z"));
    await page.goto(base + "?test=#/new/previews");
    await page.getByText(row.card.n, { exact: true }).first().waitFor();
    assert.equal(await page.evaluate(async name=>{
      await window.__ec.scanNames();
      return window.__ec.scanMatch(name)[0]?.n;
    },row.card.n),row.card.n);
    await page.goto(base + "#/analysis/gandalf");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor();
    assert.equal([...files].filter(file => /^catalog\/\d{14}\/upgrade-catalog-\d\.bin$/.test(file)).length, 6);
    assert.ok(await page.evaluate(() => globalThis.EvercraftRecommendationCatalog?.length >= 20000));
    assert.deepEqual(errors, []);
    console.log("Live release feed and all six shards reached the phone-width app.");
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
