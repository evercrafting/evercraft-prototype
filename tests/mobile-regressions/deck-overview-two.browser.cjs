const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const engine = process.env.EVERCRAFT_QA_ENGINE || "chromium";

(async () => {
  const server = await serveHomeScreen(() => process.cwd(), {
    transform: (name, bytes) => name === "/index.html" ? bytes.toString()
      .replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi, "") : bytes,
  });
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM, args: ["--no-sandbox"],
  }));
  try {
    for (const width of [320, 390]) {
      const context = await browser.newContext({
        ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
        viewport: { width, height: 844 }, serviceWorkers: "block", reducedMotion: "reduce",
      });
      try {
        await useLocalLibrary(context, "Overview layout QA");
        await context.route("**/*", route => {
          const origin = new URL(server.base).origin;
          if (new URL(route.request().url()).origin === origin) return route.continue();
          const headers = { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,OPTIONS",
            "access-control-allow-headers": route.request().headers()["access-control-request-headers"] || "accept, content-type, cache-control, pragma" };
          return route.fulfill({ status: route.request().method() === "OPTIONS" ? 204 : 404, headers,
            contentType: "application/json", body: route.request().method() === "OPTIONS" ? undefined : "{}" });
        });
        const page = await context.newPage();
        page.setDefaultTimeout(25000);
        await page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
        const overview = page.locator(".deck-overview");
        const facts = overview.locator(".overview-facts");
        const combo = facts.getByRole("button", { name: "Infinite combos No reviewed matches" });
        await combo.waitFor();
        assert.equal(await facts.locator(".chip").count(), 4);
        assert.equal(await overview.locator(".infinite-combo-chip").count(), 1);
        assert.equal(await overview.locator(".overview-ratings").count(), 0, "unassessed deck must not fabricate a score");
        assert.equal(await overview.locator(".overview-role-disclosure").count(), 0);
        assert.equal(await facts.evaluate(el => el.getBoundingClientRect().bottom <=
          el.closest(".lay-in").querySelector(".overview-actions").getBoundingClientRect().top), true,
          "all important facts precede the primary actions");
        const heights = await facts.locator(".chip").evaluateAll(elements => elements.map(el => el.getBoundingClientRect().height));
        assert(heights.every(height => Math.abs(height - heights[0]) <= 1));
        await combo.tap();
        const sheet = page.getByRole("dialog", { name: "Infinite combos" });
        await sheet.getByText(/Coverage is limited to reviewed/).waitFor();
        await sheet.getByRole("button", { name: "Close", exact: true }).tap();
        await sheet.waitFor({ state: "detached" });
        assert.equal(await combo.evaluate(el => el === document.activeElement), true);
        await overview.getByRole("button", { name: "Analyze deck", exact: true }).tap();
        await page.locator("#analysis-completion").getByText("Analysis ready").waitFor({timeout:45000});
        await page.goto(server.base + "#/deck/gisa", { waitUntil: "domcontentloaded" });
        await overview.locator("#ovrating").waitFor();
        const saved = await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1));
        assert.equal(await overview.locator("#ovrating").textContent(), saved.score.toFixed(1));
        assert.equal(await overview.locator(".score-wordmark img").getAttribute("src"), "brand/evercraft-wordmark-ivory.svg");
        assert.equal(await overview.locator("#ovbracket").count(), 1);
        const layout = await overview.evaluate(el => {
          const box = selector => el.querySelector(selector).getBoundingClientRect();
          const score = box(".overview-ratings .sc"), bracket = box(".overview-ratings .br");
          const curve = box(".overview-curve-card"), roles = box(".overview-role-disclosure"), snapshot = box(".overview-snapshot");
          return { contained: el.scrollWidth <= el.clientWidth + 1,
            peers: Math.abs(score.top-bracket.top)<=1 && Math.abs(score.width-bracket.width)<=1 && score.right<=bracket.left,
            lower: snapshot.bottom<=curve.top && snapshot.bottom<=roles.top,
            sideBySide: Math.abs(curve.top-roles.top)<=1 && curve.right<=roles.left,
            stacked: curve.bottom<=roles.top,
            roleRows: [...el.querySelectorAll(".overview-role-metric > summary")].map(row=>({
              height:row.getBoundingClientRect().height, count:Number(row.querySelector("b").textContent),
              bar:parseFloat(row.querySelector(".overview-role-track > span").style.getPropertyValue("--role-width"))
            })) };
        });
        assert(layout.contained && layout.peers && layout.lower, JSON.stringify(layout));
        assert(width === 390 ? layout.sideBySide : layout.stacked, JSON.stringify(layout));
        assert.equal(layout.roleRows.length, 6);
        const expected = ["ramp","draw","removal","wipe","protection","stax"].map(key => saved.engine.roleCounts[key]);
        assert.deepEqual(layout.roleRows.map(row=>row.count), expected);
        assert(layout.roleRows.every(row=>row.height>=44 && row.bar>=0 && row.bar<=100));
        await overview.locator(".overview-role-metric").filter({ hasText: "Card flow" }).locator("summary").tap();
        await overview.locator(".overview-role-metric[open] .analysis-artwork-group").waitFor();
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.ec5).decks.gisa.runs.filter(run => run.manual).at(-1)), saved,
          "viewing role evidence must not mutate the saved analysis");
        assert.equal(await overview.getByText("Deck Insights", {exact:true}).count(), 0);
        assert.equal(await overview.getByRole("link", {name:"Edit deck",exact:true}).getAttribute("href"), "#/list/gisa");
        assert.equal(await overview.getByRole("link", {name:"Playtest",exact:true}).getAttribute("href"), "#/play/gisa");
        await page.goto("about:blank");
        console.log(engine, width, "Overview facts, real saved ratings, role counts, responsive geometry and navigation PASS");
      } finally {
        await context.unrouteAll({behavior:"wait"});
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
