const assert = require("node:assert/strict");
const { chromium, webkit, devices } = require(process.env.EVERCRAFT_PLAYWRIGHT || "playwright");
const { serveHomeScreen, useLocalLibrary } = require("../support/local-home-screen.cjs");
const { commanderBrowserFixture } = require("../support/commander-policy-browser.cjs");

(async () => {
  const host = await serveHomeScreen(() => process.cwd(), {transform:(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes});
  const base = host.base;
  const engine = process.env.EVERCRAFT_QA_ENGINE === "webkit" ? "webkit" : "chromium";
  const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({
    executablePath: process.env.EVERCRAFT_QA_CHROMIUM,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
  }));
  try {
    const context = await browser.newContext({
      ...devices[engine === "webkit" ? "iPhone 13" : "Pixel 7"],
      viewport: {width: engine === "webkit" ? 320 : 390, height: 844},
      reducedMotion: "reduce", serviceWorkers: "block",
    });
    await useLocalLibrary(context, "Score resume QA");
    const fixture=await commanderBrowserFixture();
    await context.route("**/*", route => {
      const url=new URL(route.request().url()),payload=fixture.routes.get(url.href);
      if(payload)return route.fulfill({body:payload,contentType:url.pathname.endsWith("/index.html")?"text/html":"application/json",headers:{"access-control-allow-origin":"*"}});
      if(url.origin===new URL(base).origin)return route.continue();
      return route.fulfill({status:404,contentType:"application/json",body:"{}",headers:{"access-control-allow-origin":"*"}});
    });
    await context.addInitScript(() => {
      window.scoreDraws = 0;
      const original = window.WebGLRenderingContext?.prototype.drawArrays;
      if (original) window.WebGLRenderingContext.prototype.drawArrays = function (...args) {
        if(this.canvas.matches(".analysis-fire")) window.scoreDraws++;
        return original.apply(this,args);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    await page.goto(base + "#/analysis/gisa");
    await page.getByRole("button", {name:"Analyze deck", exact:true}).click();
    await page.getByRole("status").filter({hasText:"Analysis ready"}).first().waitFor();
    const saved = await page.locator("#anrating").textContent();
    await page.emulateMedia({reducedMotion:"no-preference"});
    await page.goto(base + "#/deck/gisa");
    await page.reload();
    const overview = page.locator(".overview-fire-ring");
    const analysis = page.locator(".analysis-dial");
    async function moving(ring, number) {
      // Saved-data hydration can replace the initial ring even during the
      // screenshot API's own scroll. Reacquire only a proven detached setup
      // node, before the first reference image exists. Never retry a motion
      // assertion, switch the measured mount, or replay navigation.
      const selector=number==="#ovrating"?".overview-fire-ring":".analysis-dial";
      const route=page.url();
      let mounted,before;
      for(let attempt=0;attempt<3;attempt++){
        await page.waitForFunction(({selector,number})=>{
          const node=document.querySelector(selector);
          if(!node?.isConnected||!node.querySelector(number))return false;
          if(window.scoreSetupNode!==node){
            window.scoreSetupNode=node;
            node.scrollIntoView({block:"center",behavior:"instant"});
            return false;
          }
          const r=node.getBoundingClientRect();
          const painted=node.classList.contains("forge-live-render")||node.classList.contains("forge-vector-burn");
          return painted&&node.isConnected&&r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight;
        },{selector,number},{polling:"raf",timeout:10000});
        mounted=await ring.elementHandle();
        try{
          assert.equal(await mounted.evaluate((node,number)=>node.querySelector(number)?.textContent,number),saved,"saved score does not replay");
          before=await mounted.screenshot({animations:"allow"});
          break;
        }catch(error){
          const detached=!(await mounted.evaluate(node=>node.isConnected));
          if(attempt===2||page.url()!==route||!detached||!String(error.message).includes("Element is not attached to the DOM"))throw error;
          console.log(engine+" Score setup ring detached before reference capture; reacquire current route");
        }
      }
      assert.ok(before,"captured real reference image");
      assert.ok(await mounted.evaluate(node=>node.isConnected),"reference ring remains mounted");
      let changed=false;
      for(let i=0;i<4&&!changed;i++){
        await page.waitForTimeout(180);
        assert.equal(page.url(),route,"motion measurement must stay on the same route");
        assert.ok(await mounted.evaluate(node=>node.isConnected),"motion measurement must stay on the same ring");
        changed=!(await mounted.screenshot({animations:"allow"})).equals(before);
      }
      assert.ok(changed, "the actually presented score fire must change, not merely report draw calls");
    }
    await moving(overview,"#ovrating");
    const live=await overview.evaluate(node=>node.classList.contains("forge-live-render"));
    if(live)await overview.locator("canvas").evaluate(canvas=>{window.sharedFireCanvas=canvas;});
    for(let i=0;i<2;i++){
      await page.getByRole("link",{name:"View analysis",exact:true}).tap();
      await moving(analysis,"#anrating");
      await page.goBack();
      await moving(overview,"#ovrating");
      if(live)assert.ok(await overview.locator("canvas").evaluate(canvas=>canvas===window.sharedFireCanvas),"one shared WebGL canvas");
    }
    // Native document suspension/restoration must not keep a hidden draw loop alive.
    if(live){
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pagehide",{persisted:true})));
      const paused=await page.evaluate(()=>window.scoreDraws);
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(()=>window.scoreDraws),paused,"no shader draws while page is suspended");
      await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent("pageshow",{persisted:true})));
      await page.waitForFunction(before=>window.scoreDraws>=before+3,paused);
      await moving(overview,"#ovrating");
    }
    await page.goto(base+"#/list/gisa");
    await page.locator(".overview-fire-ring").waitFor({state:"detached"});
    const idle=await page.evaluate(()=>window.scoreDraws);
    await page.waitForTimeout(180);
    assert.equal(await page.evaluate(()=>window.scoreDraws),idle,"no off-route shader draws");
    console.log(engine+" score fire: repeated Back, presented animation, suspension and idle rendering PASS");
    await context.close();
  } finally {await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
