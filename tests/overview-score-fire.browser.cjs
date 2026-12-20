const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { useLocalLibrary } = require("./support/local-home-screen.cjs");

async function main() {
  const base = process.env.EVERCRAFT_TEST_URL || "http://127.0.0.1:8174/";
  const engine = process.env.EVERCRAFT_QA_BROWSER === "webkit" ? "webkit" : "chromium";
  const width = engine === "webkit" ? 320 : 390;
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  }));
  try {
    const context = await browser.newContext({
      ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
      viewport: { width, height: 844 }, reducedMotion: "reduce", serviceWorkers: "block",
    });
    await useLocalLibrary(context, "Overview score QA");
    // Assets are not needed to exercise the renderer and external requests cannot affect the fixture.
    await context.route("**/*", route => {
      const url=new URL(route.request().url());
      if(url.origin===new URL(base).origin)return route.continue();
      // Use the exact checked-in catalog; do not make WebKit's blocked
      // cross-origin fallback a failure of the shared fire renderer.
      if(url.hostname==="raw.githubusercontent.com"&&url.pathname==="/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")
        return route.fulfill({path:require("node:path").join(process.cwd(),"data/commander-artwork.json"),contentType:"application/json",headers:{"access-control-allow-origin":"*"}});
      return route.fulfill({status:404,headers:{"access-control-allow-origin":"*"}});
    });
    await context.addInitScript(() => {
      // This rendering test uses the checked-in catalog, not a remote
      // GitHub CORS request. Redirect only the exact catalog fetch.
      const originalFetch=window.fetch.bind(window);
      window.fetch=(input,options)=>{
        const url=new URL(input instanceof Request?input.url:String(input),location.href);
        if(url.hostname==="raw.githubusercontent.com"&&url.pathname==="/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")
          return originalFetch(new URL("data/commander-artwork.json",location.href),{...options,credentials:"same-origin"});
        return originalFetch(input,options);
      };
      window.overviewDraws = 0;
      const original = window.WebGLRenderingContext?.prototype.drawArrays;
      if (original) window.WebGLRenderingContext.prototype.drawArrays = function (...args) {
        if (this.canvas.closest(".overview-fire-ring")) window.overviewDraws++;
        return original.apply(this, args);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + "#/analysis/gisa");
    await page.getByRole("button", { name: "Analyze deck", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Analysis ready" }).first().waitFor();
    const analyzed = await page.locator("#anrating").textContent();
    await page.goto(base + "#/deck/gisa");
    const value = page.locator("#ovrating");
    await value.waitFor();
    assert.equal(await value.textContent(), analyzed);
    assert.equal(await page.locator(".overview-fire-ring canvas").count(), 0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.reload();
    await value.scrollIntoViewIfNeeded();
    const ring = page.locator(".overview-fire-ring");
    const runtime = await ring.evaluate(node => node.classList.contains("forge-live-render") ? "webgl" : node.classList.contains("forge-vector-burn") ? "vector" : null);
    assert.ok(runtime, "Deck Overview starts the shared animator");
    if (runtime === "webgl") {
      const draws = await page.evaluate(() => window.overviewDraws);
      await page.waitForFunction(before => window.overviewDraws >= before + 3, draws);
      await ring.locator("canvas").evaluate(canvas => { window.overviewCanvas = canvas; });
    } else {
      assert.ok(await ring.evaluate(node => {
        const glow = node.querySelector(".forge-bloom");
        const style = getComputedStyle(glow);
        return node.classList.contains("forge-vector-burn") && style.animationName === "score-glow" && style.animationPlayState === "running";
      }), "when WebGL is unavailable the shared vector fire visibly animates");
    }
    assert.equal(await value.textContent(), analyzed, "the saved score does not count up again");
    assert.equal(await page.locator("#overview-score-arc").getAttribute("stroke-dasharray"), "100 100");
    await page.getByRole("link", { name: "View analysis", exact: true }).tap();
    await page.locator("#anrating").waitFor();
    assert.equal(await page.locator("#anrating").textContent(), analyzed);
    assert.equal(await page.locator(".overview-fire-ring").count(), 0);
    if (runtime === "webgl") assert.equal(await page.locator(".analysis-dial canvas").evaluate(canvas => canvas === window.overviewCanvas), true);
    await page.goBack();
    await value.scrollIntoViewIfNeeded();
    await ring.locator("canvas").waitFor({state:"attached"});
    assert.equal(await value.textContent(), analyzed);
    if (runtime === "webgl") {
      assert.ok(await ring.locator("canvas").evaluate(canvas => canvas === window.overviewCanvas));
      const draws = await page.evaluate(() => window.overviewDraws);
      await page.waitForFunction(before => window.overviewDraws > before, draws);
    }
    assert.deepEqual(errors.filter(error => !/api\.scryfall\.com\/cards\/(?:named|collection).*due to access control checks\.$/.test(error)), []);
    console.log(`${engine} ${width}px: ${runtime} fire, unchanged ${analyzed}, shared route lifecycle and reduced motion PASS`);
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
