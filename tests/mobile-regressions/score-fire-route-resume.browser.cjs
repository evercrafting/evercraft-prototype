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
      window.scorePresentations = 0;
      window.scoreBadPresentations = 0;
      window.scoreSurfaceParents = new WeakMap();
      window.scoreSurfaceResizes = new WeakMap();
      const original = window.WebGLRenderingContext?.prototype.drawArrays;
      if (original) window.WebGLRenderingContext.prototype.drawArrays = function (...args) {
        if(this.canvas.matches(".analysis-fire-source")){
          window.scoreDraws++;
          if(this.canvas.isConnected||(window.sharedFireSource&&window.sharedFireSource!==this.canvas))window.scoreBadPresentations++;
          window.sharedFireSource=this.canvas;
        }
        return original.apply(this,args);
      };
      const copy=CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage=function(source,...args){
        if(this.canvas.matches(".analysis-fire")){
          const parent=this.canvas.parentElement;
          const owner=window.scoreSurfaceParents.get(this.canvas);
          if(!this.canvas.isConnected||!parent?.matches(".score-dial-face")||source.isConnected||
             source!==window.sharedFireSource||(owner&&owner!==parent)||this.globalCompositeOperation!=="copy")window.scoreBadPresentations++;
          window.scoreSurfaceParents.set(this.canvas,parent);
          window.scorePresentations++;
        }
        return copy.call(this,source,...args);
      };
      for(const dimension of ["width","height"]){
        const property=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,dimension);
        Object.defineProperty(HTMLCanvasElement.prototype,dimension,{
          ...property,set(value){
            if(this.matches(".analysis-fire"))window.scoreSurfaceResizes.set(this,(window.scoreSurfaceResizes.get(this)||0)+1);
            property.set.call(this,value);
          }
        });
      }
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
    if(await page.evaluate(()=>window.scoreDraws>0))assert(live,"a working shader must produce a live presented ring, not silently fall back");
    if(live)await overview.locator("canvas").evaluate(canvas=>{window.initialOverviewSurface=canvas;});
    for(let i=0;i<2;i++){
      // Return from a nonzero Overview offset, not just the top. Capture the
      // header state in the router event itself before a subsequent rAF can fix it.
      await page.evaluate(()=>{
        const main=document.querySelector("#app>main.screen");
        main.scrollTop=45;
        window.scoreReturnChrome=null;
        window.addEventListener("hashchange",function capture(){
          if(!location.hash.startsWith("#/deck/gisa"))return;
          window.removeEventListener("hashchange",capture);
          const header=document.querySelector("#app>.bar"),main=document.querySelector("#app>main.screen");
          const style=getComputedStyle(header);
          window.scoreReturnChrome={top:main?.scrollTop,scrolled:header?.classList.contains("scrolled"),background:style.backgroundColor,duration:style.transitionDuration};
        });
      });
      await page.getByRole("link",{name:"View analysis",exact:true}).tap();
      await moving(analysis,"#anrating");
      if(live)assert.ok(await analysis.locator("canvas").evaluate(canvas=>
        canvas!==window.initialOverviewSurface&&window.scoreSurfaceParents.get(canvas)===canvas.parentElement),
        "Analysis and Overview must own distinct presentation surfaces");
      await page.goBack();
      await page.waitForFunction(()=>window.scoreReturnChrome!==null);
      const returned=await page.evaluate(()=>window.scoreReturnChrome);
      assert(returned.top>4&&returned.scrolled&&returned.duration==="0s"&&/^rgb\(/.test(returned.background),"restored Overview chrome must be opaque before the next animation frame: "+JSON.stringify(returned));
      await moving(overview,"#ovrating");
      if(live)assert.ok(await overview.locator("canvas").evaluate(canvas=>
        window.scoreSurfaceParents.get(canvas)===canvas.parentElement&&
        window.sharedFireSource&&!window.sharedFireSource.isConnected&&window.scoreBadPresentations===0),
        "one detached shader, no reused/reparented visible GPU surface, complete copies on the active mount");
    }
    // Exercise the actual reported fast scroll/return path, not only hash
    // navigation. The header is opaque while scrolled and must remain a
    // stable presented strip as the fiery canvas passes behind it.
    await page.setViewportSize({width:engine==="webkit"?320:390,height:560});
    await moving(overview,"#ovrating");
    const geometry=await overview.evaluate(node=>{
      const main=node.closest("main.screen"),header=document.querySelector("#app>.bar");
      const r=node.getBoundingClientRect(),h=header.getBoundingClientRect();
      return {crossing:Math.round(main.scrollTop+r.top-h.bottom+r.height*.5),
        offscreen:Math.ceil(main.scrollTop+r.bottom+35),max:main.scrollHeight-main.clientHeight,
        clip:{x:Math.ceil(h.left)+3,y:Math.ceil(h.top)+2,width:Math.floor(h.width)-10,height:Math.floor(h.height)-5}};
    });
    assert(geometry.crossing>5&&geometry.offscreen<=geometry.max,"fixture must actually scroll the ring beneath and beyond the header");
    const setScroll=top=>page.evaluate(async top=>{
      document.querySelector("#app>main.screen").scrollTop=top;
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    },top);
    const header=page.locator("#app>.bar");
    await setScroll(geometry.crossing);
    await page.waitForFunction(()=>document.querySelector("#app>.bar")?.classList.contains("scrolled"),null,{timeout:5000});
    await page.waitForTimeout(260);
    assert.equal(await header.evaluate(node=>(getComputedStyle(node).backdropFilter||getComputedStyle(node).webkitBackdropFilter)),"none","opaque Overview chrome must not sample animated content");
    const strip=await page.screenshot({clip:geometry.clip,animations:"allow"});
    const canvas=live?await overview.locator("canvas").elementHandle():null;
    const resizes=canvas?await canvas.evaluate(c=>window.scoreSurfaceResizes.get(c)||0):0;
    for(const top of [geometry.crossing+8,geometry.crossing,geometry.offscreen]){
      await setScroll(top);
      assert((await page.screenshot({clip:geometry.clip,animations:"allow"})).equals(strip),
        "actual header pixels must stay stable while the animated ring scrolls behind it");
    }
    if(live){
      await page.waitForFunction(()=>document.querySelector(".overview-fire-ring").classList.contains("forge-effects-paused"));
      const idle=await page.evaluate(()=>window.scorePresentations);
      await page.waitForTimeout(180);
      assert.equal(await page.evaluate(()=>window.scorePresentations),idle,"no hidden canvases presenting during scroll");
      await setScroll(0);
      await page.waitForFunction(before=>window.scorePresentations>=before+2,idle,{timeout:2000});
      assert(await canvas.evaluate(c=>c.isConnected&&window.scoreSurfaceParents.get(c)===c.parentElement),"scroll restoration retains the mounted presentation surface");
      assert.equal(await canvas.evaluate(c=>window.scoreSurfaceResizes.get(c)||0),resizes,"visibility restoration must not clear the visible backing buffer");
      assert.equal(await page.evaluate(()=>window.scoreBadPresentations),0,"no cross-route or detached visible paints");
    }else await setScroll(0);
    await moving(overview,"#ovrating");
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
    if(live)assert.equal(await page.evaluate(()=>window.scoreBadPresentations),0,"no stale surface presentations");
    console.log(engine+" score fire: repeated Back, actual presented animation, stable scroll header, suspension and idle rendering PASS");
    await context.close();
  } finally {await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
