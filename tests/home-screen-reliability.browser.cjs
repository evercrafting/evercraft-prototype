const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const printing = require("./fixtures/viewer-printings.json").find(card => card.set === "fic");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";
const baseline = process.env.EVERCRAFT_RELIABILITY_BASELINE === "1";
const slowOnly = process.env.EVERCRAFT_RELIABILITY_SLOW_ONLY === "1";

async function run(browser, profile) {
  const context = await browser.newContext({ ...devices[profile], serviceWorkers: "block" });
  let requests = 0, abandoned = 0, fail = true;
  let releaseSlow;
  const slowResponse = new Promise(resolve => { releaseSlow = resolve; });
  await context.addInitScript(() => {
    window.__EC5_LOCAL_DECK_MODE = true;
    localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
    if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Reliability QA" } });
  });
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(base).origin && url.pathname.endsWith("/app.js")) {
      const response = await route.fetch();
      const app = await response.text();
      const end = "Gn(),markLocalShell()";
      assert(app.includes(end));
      return route.fulfill({ response, body: app.replace(end,
        "window.reliabilityQA = { vi, Ur, Tr, printingRecords };\n" + end) });
    }
    if (url.origin === new URL(base).origin) return route.continue();
    if (url.hostname !== "api.scryfall.com") return route.abort();
    requests++;
    const query = url.searchParams.get("q") || "";
    if (query.startsWith("Slow QA") && url.pathname.endsWith("/search")) await slowResponse;
    if (query.startsWith("Abandoned")) abandoned++;
    if (query.startsWith("Interrupted") && fail) return route.abort();
    if (url.pathname.endsWith("/autocomplete")) return route.fulfill({ json: { data: [] } });
    if (url.pathname.endsWith("/search")) {
      const oracle = query.match(/^oracleid:(qa-\d+) /)?.[1];
      return route.fulfill({ json: { data: [oracle ? { ...printing, oracle_id: oracle } : printing], has_more: false } });
    }
    return route.abort();
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "#/home");
    await page.locator("#home-title").waitFor();
    await page.waitForFunction(() => window.reliabilityQA);
    if (slowOnly) {
      const started = Date.now();
      const watchdog = setTimeout(releaseSlow, 14500);
      let expired = false;
      try {
        await page.evaluate(() => window.reliabilityQA.vi("Slow QA"));
      } catch {
        expired = true;
      } finally {
        clearTimeout(watchdog);
        releaseSlow();
      }
      assert.equal(expired, !baseline);
      assert.equal((await page.evaluate(() => window.reliabilityQA.vi("Slow QA")))[0]?.sid, printing.id);
      console.log(JSON.stringify({ profile, expired, elapsedMs: Date.now() - started }));
      return;
    }
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    async function snapshot() {
      if (!cdp) return;
      await cdp.send("HeapProfiler.collectGarbage");
      const { nodes, jsEventListeners } = await cdp.send("Memory.getDOMCounters");
      const { usedSize } = await cdp.send("Runtime.getHeapUsage");
      return { nodes, jsEventListeners, heapBytes: usedSize };
    }
    async function navigate(hash, selector) {
      await page.evaluate(hash => { location.hash = hash; }, hash);
      await page.locator(selector).waitFor();
    }
    const before = await snapshot();
    const started = Date.now();
    const requestStart = requests;
    await page.evaluate(() => Promise.all(Array.from({ length: 8 }, () => window.reliabilityQA.vi("Concurrent QA"))));
    const concurrentRequests = requests - requestStart;
    for (let cycle = 0; cycle < 30; cycle++) {
      await navigate("#/tools/stack", "#rq");
      await page.evaluate(cycle => {
        const input = document.getElementById("rq");
        input.value = "Abandoned " + cycle;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        location.hash = "#/home";
      }, cycle);
      await page.locator("#home-title").waitFor();
      await page.evaluate(async cycle => {
        for (let i = 0; i < 5; i++) await window.reliabilityQA.vi("Disposable " + (cycle * 5 + i));
        for (let i = 0; i < 2; i++) await window.reliabilityQA.Ur({ oid: "qa-" + (cycle * 2 + i) });
        return window.reliabilityQA.vi("Concurrent QA");
      }, cycle);
    }
    await assert.rejects(page.evaluate(() => window.reliabilityQA.vi("Interrupted QA")));
    fail = false;
    assert.equal((await page.evaluate(() => window.reliabilityQA.vi("Interrupted QA")))[0]?.sid, printing.id);
    const cacheSizes = await page.evaluate(() => ({
      searches: window.reliabilityQA.Tr.cache instanceof Map ? window.reliabilityQA.Tr.cache.size : Object.keys(window.reliabilityQA.Tr.cache).length,
      printings: window.reliabilityQA.printingRecords.size,
    }));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ profile, elapsedMs: Date.now() - started, concurrentRequests, abandoned,
      cacheSizes, before, after: await snapshot() }));
    if (!baseline) {
      assert.equal(concurrentRequests, 2);
      assert.equal(abandoned, 0);
      assert(cacheSizes.searches <= 64);
      assert(cacheSizes.printings <= 48);
    }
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
