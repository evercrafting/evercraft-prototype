const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const fixtures = require("./fixtures/viewer-printings.json");
const sol = fixtures.find(card => card.name === "Sol Ring");
const signet = fixtures.find(card => card.name === "Arcane Signet");
const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:3000/";
const isBaseline = process.env.EVERCRAFT_INTEGRITY_BASELINE === "1";
const useWebKit = process.env.EVERCRAFT_QA_ENGINE === "webkit";

async function main() {
  const browser = await (useWebKit ? webkit.launch({ executablePath: process.env.EVERCRAFT_QA_WEBKIT }) :
    chromium.launch({ executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"] }));
  try {
    const context = await browser.newContext({ ...devices[useWebKit ? "iPhone SE" : "Pixel 7"], serviceWorkers: "block", reducedMotion: "reduce" });
    await context.addInitScript(() => {
      window.__EC5_LOCAL_DECK_MODE = true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use", "1");
      if (!localStorage.ec5) localStorage.ec5 = JSON.stringify({ session: { name: "Integrity fixture" } });
    });
    const exact = { ...sol, prices: { usd: "4.25", usd_foil: null } };
    const digital = { ...exact, id: "digital-fixture", games: ["mtgo"], collector_number: "999" };
    let stage = "first";
    let requests = 0;
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) {
        if (!url.pathname.endsWith("/app.js")) return route.continue();
        const response = await route.fetch();
        const marker = "Gn(),markLocalShell()";
        const app = await response.text();
        assert(app.includes(marker));
        return route.fulfill({ response, body: app.replace(marker,
          "window.integrityQA={Ur,Fr,Hr,Xi,b,printingCacheKey};\n" + marker) });
      }
      if (url.hostname !== "api.scryfall.com" || !url.pathname.endsWith("/cards/search") ||
        !url.searchParams.get("q")?.includes(sol.oracle_id)) return route.abort();
      requests++;
      if (stage === "offline") return route.abort();
      if (url.searchParams.get("page") === "2") return route.fulfill({ json: {
        data: [{ ...exact, prices: { usd: "99", usd_foil: "999" } }], has_more: false,
      } });
      return route.fulfill({ json: {
        data: [signet, digital, exact], has_more: true, next_page: url.href + "&page=2",
      } });
    });
    const page = await context.newPage();
    await page.goto(base + "#/tools");
    await page.waitForFunction(() => window.integrityQA);
    const result = await page.evaluate(async ({ sol, signet }) => {
      const cache = await caches.open("ec5-printing-metadata-v1");
      const { Ur, Hr, printingCacheKey } = window.integrityQA;
      await cache.put(printingCacheKey(sol.oracle_id), new Response(JSON.stringify({ rows: [signet], checkedAt: Date.now() })));
      const cached = [];
      const rows = await Ur({ oid: sol.oracle_id }, entries => cached.push(...entries.map(row => row.id)));
      return { cached, rows: rows.map(row => [row.id, Hr(row, "nonfoil"), Hr(row, "foil")]) };
    }, { sol, signet });
    stage = "offline";
    const offline = await page.evaluate(async sol => (await window.integrityQA.Ur({ oid: sol.oracle_id })).map(row => row.id), sol);
    console.log(JSON.stringify({ engine: useWebKit ? "WebKit" : "Chromium", result, offline, requests }));
    if (!isBaseline) {
      assert.deepEqual(result.cached, [], "wrong Oracle cache row must never reach the picker");
      assert.deepEqual(result.rows, [[sol.id, 4.25, null]]);
      assert.deepEqual(offline, [sol.id]);
      assert.equal(requests, 2);
    }
    stage = "first";
    const fresh = await page.evaluate(async sol => (await window.integrityQA.Ur({ oid: sol.oracle_id }, undefined, { fresh: true }))
      .map(row => [row.id, window.integrityQA.Hr(row, "foil")]), sol);
    if (!isBaseline) assert.deepEqual(fresh, [[sol.id, null]]);
    if (!isBaseline) {
      await page.goto(base + "#/list/gisa");
      await page.locator("#g-sol-ring button.open").tap();
      await page.getByRole("dialog", { name: "Card viewer" }).getByRole("button", { name: /Change printing/ }).tap();
      const picker = page.locator(".sheet.picker");
      await picker.locator('[data-pid="' + sol.id + '"]').waitFor();
      assert.equal(await picker.locator("[data-pid]").count(), 1);
      const foil = picker.getByRole("radio", { name: /^Foil/ });
      await foil.tap();
      assert.equal(await foil.getAttribute("aria-checked"), "true");
      assert.doesNotMatch(await foil.innerText(), /\$4\.25|\$999/);
      const delta = await page.evaluate(() => {
        const { Fr, Hr, Xi, b } = window.integrityQA;
        b.pr["sol-ring"] = { id: "saved-foil", usd: null };
        return {
          priceDelta: Fr({ inC: { usd: 10 }, out: { s: "sol-ring", usd: 5 } }),
          invalidPrice: Hr({ finishes: ["foil"], prices: { usd_foil: "8.00wrong" } }, "foil"),
          active: Xi({ s: "different-fixture", sid: "exact-id", set: "FIC", cn: "359" },
            [{ id: "other-id", set: "fic", collector_number: "359" }]),
        };
      });
      assert.deepEqual(delta, { priceDelta: null, invalidPrice: null, active: "exact-id" });
    }
    await context.close();
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
