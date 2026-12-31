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
    await useLocalLibrary(context, "Analysis score QA");
    // Assets are not needed to exercise the renderer and external requests cannot affect the fixture.
    await context.route("**/*", route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" } }));
    await context.addInitScript(() => {
      window.analysisDraws = 0;
      const original = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (source,...args) {
        if(this.canvas.matches(".analysis-fire")&&source.matches?.(".analysis-fire-source")){
          window.lastFireSource=source;
          if(this.canvas.closest(".analysis-dial"))window.analysisDraws++;
        }
        return original.call(this,source,...args);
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
    const value=page.locator("#anrating"),ring=page.locator(".analysis-dial");
    assert.equal(await ring.count(),1);
    assert.equal(await value.textContent(),analyzed);
    assert.equal(await ring.locator("canvas").count(),0);
    await page.locator("#capin").getByRole("link",{name:"Deck",exact:true}).tap();
    await page.locator("#listmain").waitFor();
    assert.equal(await ring.count(),0);
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
    await value.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector(".analysis-dial")?.matches(".forge-live-render,.forge-vector-burn"));
    const runtime=await ring.evaluate(node=>node.classList.contains("forge-live-render")?"webgl":node.classList.contains("forge-vector-burn")?"vector":null);
    assert.ok(runtime,"Analysis starts the shared animator");
    if(runtime==="webgl"){
      const draws=await page.evaluate(()=>window.analysisDraws);
      await page.waitForFunction(before=>window.analysisDraws>=before+3,draws);
      await ring.locator("canvas").evaluate(canvas=>{window.initialCanvas=canvas;window.initialSource=window.lastFireSource});
    }else{
      assert.ok(await ring.evaluate(node=>{const style=getComputedStyle(node.querySelector(".forge-bloom"));return style.animationName==="score-glow"&&style.animationPlayState==="running"}),"vector fallback visibly animates");
    }
    assert.equal(await value.textContent(),analyzed,"saved score never replays");
    assert.equal(await ring.locator("#analysis-score-arc").getAttribute("stroke-dasharray"),"100 100");
    for(const destination of ["Deck","Synergy"]){
      await page.locator("#capin").getByRole("link",{name:destination,exact:true}).tap();
      await ring.waitFor({state:"detached"});
      assert.equal(await page.locator("#anrating,.overview-fire-ring").count(),0);
      const paused=await page.evaluate(()=>window.analysisDraws);
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(()=>window.analysisDraws),paused,"No hidden rendering outside Analysis");
      await page.locator("#capin").getByRole("link",{name:"Analysis",exact:true}).tap();
      await value.scrollIntoViewIfNeeded();
      assert.equal(await value.textContent(),analyzed);
      assert.equal(await ring.count(),1);
      if(runtime==="webgl"){
        const draws=await page.evaluate(()=>window.analysisDraws);
        await page.waitForFunction(before=>window.analysisDraws>=before+3,draws);
        assert.ok(await ring.locator("canvas").evaluate(canvas=>canvas!==window.initialCanvas&&window.lastFireSource===window.initialSource&&!window.initialSource.isConnected));
      }
    }
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.reload();
    await value.waitFor();
    assert.equal(await value.textContent(),analyzed);
    assert.equal(await ring.locator("canvas").count(),0);
    assert.deepEqual(errors.filter(error => !/api\.scryfall\.com\/cards\/(?:named|collection).*due to access control checks\.$/.test(error)), []);
    console.log(`${engine} ${width}px: ${runtime} fire, unchanged ${analyzed}, shared route lifecycle and reduced motion PASS`);
    await context.close();
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
