const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");
const bundledRules = require("../rules5.json");
const artlessId = "b0d6236a-29b8-4b87-92b1-1ca145a1d2aa";
const printing = require("./fixtures/viewer-printings.json").find(card => card.name === "Sol Ring");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL;
  const baseline = process.argv.includes("--baseline");
  const browser = await (process.env.EVERCRAFT_QA_ENGINE === "webkit"
    ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT })
    : chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  const context = await browser.newContext({ ...devices["iPhone 13"], serviceWorkers: "block" });
  try {
    await useLocalLibrary(context, "Provider QA");
    let stage = "rate", requests = 0, transientRequests = 0;
    let finishSlow;
    const slowResponse = new Promise(resolve => { finishSlow = resolve; });
    let release = { schema: 1, asOf: "2026-12-08", previews: [], prints: [] };
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) {
        if (url.pathname !== "/app.js") return route.continue();
        const response = await route.fetch();
        const app = await response.text(), marker = "Gn(),markLocalShell()";
        assert.equal(app.split(marker).length, 2);
        return route.fulfill({ response, body: app.replace(marker,
          "window.providerQA={Ee,Io,Ur,Wt,Hr,In,Xr,ut,refreshSharedReleases,loadRulesIndex,printingCacheKey,release:()=>sharedReleaseFeed};\n"+marker) });
      }
      if (url.pathname.endsWith("/card-data/releases.json")) return route.fulfill({ json: release });
      if (url.pathname.endsWith("/rules-data/rules.json")) return route.fulfill({ json: {
        ...bundledRules, date: "2026-12-10", sha256: "f".repeat(64), glossary: [null],
      } });
      if (url.origin !== "https://api.scryfall.com") return route.abort();
      if (url.pathname === "/cards/named") {
        requests++;
        if (stage === "rate" && url.searchParams.get("exact") === "Sol Ring") {
          return route.fulfill({ status: 429, headers: { "Retry-After": "2", "Access-Control-Expose-Headers": "Retry-After" }, json: {} });
        }
        if (stage === "timeout") await slowResponse;
        return route.fulfill({ json: printing });
      }
      if (url.pathname === "/cards/search") {
        if (stage === "transient-printings") {
          transientRequests++;
          if (transientRequests === 1) return route.fulfill({ status: 503, json: {} });
          return route.fulfill({ json: { data: [printing], has_more: false } });
        }
        if (stage === "no-art") return route.fulfill({ json: {
          data: [{ ...printing, id: artlessId, collector_number: "987", image_uris: undefined }], has_more: false,
        } });
        if (stage === "invalid-pagination") return route.fulfill({ json: {
          data: [printing], has_more: true, next_page: "https://other.invalid/cards/search?page=2",
        } });
        if (stage === "short-page") return route.fulfill({ json: {
          data: [printing], has_more: true,
        } });
        return route.abort();
      }
      return route.abort();
    });

    const page = await context.newPage();
    await page.goto(base + "#/tools");
    await page.waitForFunction(() => !!window.providerQA);
    const rate = await page.evaluate(async () => {
      const { Ee, In } = window.providerQA;
      const endpoint = "https://api.scryfall.com/cards/named?exact=";
      const results = await Promise.allSettled([Ee(endpoint + "Sol%20Ring"), Ee(endpoint + "Arcane%20Signet")]);
      return { results: results.map(result => result.status), lockMs: In.lock - Date.now() };
    });
    console.log(JSON.stringify({ rate, requests }));
    if (!baseline) {
      assert.deepEqual(rate.results, ["rejected", "rejected"]);
      assert.equal(requests, 1, "already queued work respects the cooldown");
      assert(rate.lockMs > 0 && rate.lockMs <= 2000, "honors the provider's shorter retry window");
    }
    await page.clock.setFixedTime(new Date(Date.now() + 31000));
    stage = "offline";
    const pricing = await page.evaluate(async row => {
      const { Ur, Wt, Hr, printingCacheKey } = window.providerQA;
      const cache = await caches.open("ec5-printing-metadata-v1");
      await cache.put(printingCacheKey(row.oracle_id), new Response(JSON.stringify({
        rows: [{ ...row, prices: { usd: "4.25", usd_foil: "9.00" } }], checkedAt: Date.now() - 7 * 3600000,
      })));
      const early = [];
      const rows = await Ur({ oid: row.oracle_id }, list => early.push(Hr(list[0], "nonfoil")));
      return { id: rows[0].id, price: Hr(rows[0], "nonfoil"), early,
        malformedPrice: Wt({ ...row, prices: { usd: "8.50wrong" } }).usd };
    }, printing);
    console.log(JSON.stringify(pricing));
    if (!baseline) {
      assert.deepEqual(pricing, { id: printing.id, price: null, early: [null], malformedPrice: null });
      for (const failure of ["invalid-pagination", "short-page"]) {
        stage = failure;
        await page.evaluate(async card => {
          const { Ur } = window.providerQA;
          const result = await Promise.allSettled([Ur({ oid: card.oracle_id }, undefined, { fresh: true })]);
          if (result[0].status !== "rejected") throw new Error("Partial printing pages must not become a fresh result");
        }, printing);
      }
    }

    if (!baseline) {
      stage = "transient-printings";
      const recovered = await page.evaluate(async card => (await window.providerQA.Ur(
        { oid: card.oracle_id }, undefined, { fresh: true })).map(row => row.id), printing);
      assert.deepEqual(recovered, [printing.id]);
      assert.equal(transientRequests, 2, "the first printing page retries a temporary upstream error once");
    }
    const refresh = () => page.evaluate(async () => {
      const { Xr, refreshSharedReleases, release } = window.providerQA;
      await Xr();
      await refreshSharedReleases(true, true);
      return release()?.asOf;
    });
    assert.equal(await refresh(), "2026-12-08");
    release = { ...release, asOf: "2026-12-09", previews: [null] };
    const afterMalformed = await refresh();
    console.log(JSON.stringify({ afterMalformed }));
    if (!baseline) {
      assert.equal(afterMalformed, "2026-12-08");
      release = { ...release, asOf: "2026-12-07", previews: [] };
      assert.equal(await refresh(), "2026-12-08");
      release = { ...release, asOf: "2026-12-10" };
      assert.equal(await refresh(), "2026-12-10");
      const rules = await page.evaluate(async () => {
        const { R } = await window.providerQA.loadRulesIndex();
        return { date: R.date, cached: R.cached };
      });
      assert.deepEqual(rules, { date: bundledRules.date, cached: true });

      stage = "timeout";
      const pending = page.evaluate(async () => {
        const result = await Promise.allSettled([window.providerQA.Ee("https://api.scryfall.com/cards/named?exact=slow")]);
        return result[0].reason?.name;
      });
      try { assert.equal(await pending, "TimeoutError"); }
      finally { finishSlow(); }
      stage = "recovery";
      await page.evaluate(async () => {
        const { Io } = window.providerQA;
        const rows = await Promise.allSettled([Io("Sol Ring"), Io("Arcane Signet")]);
        if (rows[0].status !== "fulfilled" || rows[0].value.n !== "Sol Ring") throw new Error("provider recovery failed");
        if (rows[1].status !== "rejected") throw new Error("named lookup accepted a different card");
      });

      stage = "no-art";
      await page.evaluate(() => caches.delete("ec5-printing-metadata-v1"));
      await page.reload();
      await page.waitForFunction(() => !!window.providerQA);
      await page.evaluate(() => window.providerQA.ut("sol-ring"));
      await page.locator('[data-cdp="'+artlessId+'"]').tap();
      await page.locator("#cdset").getByText(/#987/).waitFor();
      const art = page.locator("#cdimg");
      assert.equal(await art.locator("img").count(), 0, "unavailable exact artwork must not display a different printing");
      assert.match(await art.innerText(), /Artwork unavailable for this printing/);
    }
  } finally {
    await context.close();
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
