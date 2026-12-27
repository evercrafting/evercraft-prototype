const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["iPhone 13","Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      await useLocalLibrary(context,"Backdrop QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
        return new URL(route.request().url()).hostname==="cards.scryfall.io"
          ?route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.abort();
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(15000);
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      const browse=page.locator("#g-sol-ring button.open");
      for(let attempt=0;;attempt++){
        try{await browse.waitFor({state:"visible"});await browse.scrollIntoViewIfNeeded();break;}
        catch(error){if(attempt>=2||!/not attached to the DOM/.test(error.message))throw error;
          await page.evaluate(()=>new Promise(requestAnimationFrame));}
      }
      await page.waitForFunction(()=>document.querySelector("#g-sol-ring > .open img.cardimg")?.naturalWidth);
      await browse.tap();
      const viewer=page.getByRole("dialog",{name:"Card viewer"});
      await viewer.waitFor();
      await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight"));
      const rest=await viewer.evaluate(el=>{
        const scrim=el.querySelector(".scrim"),panel=el.querySelector(".card-detail-panel");
        const material=getComputedStyle(panel,"::before");
        const side=el.querySelector(".slot.side .slide");
        return {
          marked:el.classList.contains("decklist-card-viewer"),
          scrim:getComputedStyle(scrim).backgroundColor,
          blur:getComputedStyle(scrim).backdropFilter||getComputedStyle(scrim).webkitBackdropFilter||"none",
          chrome:+getComputedStyle(el.querySelector(".v-top")).opacity,
          count:el.querySelector(".v-count")?.textContent,
          close:!!el.querySelector(".v-close"),
          panel:material.backgroundColor,
          panelBlur:material.backdropFilter||material.webkitBackdropFilter,
          side:side?getComputedStyle(side,"::before").backgroundColor:null,
          dock:!!document.querySelector("#dock")
        };
      });
      assert.equal(rest.marked,true);
      assert.match(rest.scrim,/rgba\(0,\s*0,\s*0,\s*0\.8\)/);
      assert.match(rest.blur,/blur\(22px\)/);
      assert.equal(rest.chrome,1);
      assert(rest.count&&rest.close);
      assert.match(rest.panel,/rgba\(16,\s*18,\s*20,\s*0\.68\)/);
      assert.match(rest.panelBlur,/blur\(12px\)/);
      assert.match(rest.side,/rgba\(0,\s*0,\s*0,\s*0\.8\)/);
      const close=viewer.getByRole("button",{name:"Close and return"});
      assert.equal((await close.boundingBox()).width,44);

      await page.evaluate(()=>{
        const native=Element.prototype.animate,nativeTimeout=window.setTimeout;
        window.setTimeout=function(callback,ms,...rest){return nativeTimeout.call(this,callback,(ms===250||ms===220)?5000:ms,...rest);};
        window.restoreViewerAnimate=()=>{Element.prototype.animate=native;window.setTimeout=nativeTimeout;};
        Element.prototype.animate=function(frames,options){
          const animation=native.call(this,frames,options);
          if(this.closest?.(".viewer")||this.classList?.contains("decklist-shared-flight")){
            animation.pause();
            animation.currentTime=((options&&options.duration)||210)*0.4;
          }
          return animation;
        };
      });
      await close.tap();
      await page.waitForFunction(()=>document.querySelector(".viewer.decklist-shared-transition"));
      const closing=await page.evaluate(()=>{
        const el=document.querySelector(".viewer");
        return {
          chrome:+getComputedStyle(el.querySelector(".v-top")).opacity,
          count:+getComputedStyle(el.querySelector(".v-count")).opacity,
          close:+getComputedStyle(el.querySelector(".v-close")).opacity,
          scrim:+getComputedStyle(el.querySelector(".scrim")).opacity,
          blur:getComputedStyle(el.querySelector(".scrim")).backdropFilter||"none",
          panel:getComputedStyle(el.querySelector(".card-detail-panel"),"::before").backgroundColor,
          centerRim:getComputedStyle(el.querySelector(".slot:not(.side)")).boxShadow,
          flyingRim:getComputedStyle(el.querySelector(".decklist-shared-flight")).boxShadow,
          flights:el.querySelectorAll(".decklist-shared-flight").length,
          countVisible:getComputedStyle(el.querySelector(".v-count")).visibility,
          closeVisible:getComputedStyle(el.querySelector(".v-close")).visibility,
          neighbors:[...el.querySelectorAll(".slot.side,.v-arrow")].map(node=>getComputedStyle(node).visibility),
          inert:el.inert
        };
      });
      assert(closing.chrome<.005,"outgoing controls must be gone once the grid is clearing: "+JSON.stringify(closing));
      assert.equal(closing.count,1);
      assert.equal(closing.close,1);
      assert.equal(closing.countVisible,"hidden");assert.equal(closing.closeVisible,"hidden");
      assert(closing.inert&&closing.neighbors.every(v=>v==="hidden"),"all chrome and neighbors absent at commit");
      assert.match(closing.blur,/blur\(22px\)/,"keep the backdrop material stable throughout the fade");
      assert.match(closing.panel,/rgba\(16,\s*18,\s*20,\s*0\.68\)/,"preserve approved glass material");
      assert(closing.scrim<.99&&closing.scrim>0,"scrim clears after the outgoing controls retire");
      assert.equal(closing.centerRim,"none","empty center card rim must not remain visible");
      assert.equal(closing.flights,1,"exactly one returning face");
      assert.match(closing.flyingRim,/rgba\(255,\s*255,\s*255,\s*0\.22\)/,"the rim remains on the returning card");
      // Sample the *same elapsed time* on the painted closing layers. A
      // separately finished 95ms scrim used to leave a still-moving face
      // floating above the undimmed grid. Keep the previous midflight checks.
      const layerClock=await page.evaluate(()=>{
        const viewer=document.querySelector(".viewer"),flight=viewer.querySelector(".decklist-shared-flight");
        const panel=viewer.querySelector("#vinfo"),scrim=viewer.querySelector(".scrim"),chrome=viewer.querySelector(".v-top");
        const duration=flight.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform)).effect.getTiming().duration;
        const layers=[scrim,panel,chrome].map(node=>node.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined)));
        const samples=[0,.08,.12,.25,.42,.75,.95].map(progress=>{
          for(const animation of [...layers,...flight.getAnimations()]){animation.pause();animation.currentTime=duration*progress;}
          return [scrim,panel,chrome].map(node=>Number(getComputedStyle(node).opacity));
        });
        return {duration,durations:layers.map(a=>a.effect.getTiming().duration),samples};
      });
      assert.deepEqual(layerClock.durations,[layerClock.duration,layerClock.duration,layerClock.duration]);
      for(const [shade,panel,chrome] of layerClock.samples){
        assert(shade>=0&&shade<=1&&Math.max(panel,chrome)<.005,JSON.stringify(layerClock));
      }
      assert(layerClock.samples.some(([shade,panel,chrome])=>shade<.95&&panel<.005&&chrome<.005));
      assert(layerClock.samples[0][0]>.995,"matte starts from actual rest opacity");
      await page.evaluate(()=>{
        for(const animation of document.querySelector(".viewer")?.getAnimations({subtree:true})||[])animation.finish();
      });
      await viewer.waitFor({state:"detached"});
      await page.evaluate(()=>window.restoreViewerAnimate());

      await page.emulateMedia({reducedMotion:"reduce"});
      await browse.tap();
      await viewer.waitFor();
      await page.waitForFunction(()=>+getComputedStyle(document.querySelector(".viewer .v-top")).opacity>.99);
      await page.waitForTimeout(220);
      const reduced=await viewer.evaluate(el=>({
        chrome:+getComputedStyle(el.querySelector(".v-top")).opacity,
        transform:getComputedStyle(el.querySelector(".v-content")).transform,
        blur:getComputedStyle(el.querySelector(".scrim")).backdropFilter||getComputedStyle(el.querySelector(".scrim")).webkitBackdropFilter||"none",
        flight:!!el.querySelector(".decklist-shared-flight")
      }));
      assert(reduced.chrome>.99,JSON.stringify(reduced));
      assert.equal(reduced.transform,"none");
      assert.equal(reduced.flight,false);
      assert.match(reduced.blur,/blur\(22px\)/);
      await close.tap();
      await page.waitForFunction(()=>{
        const top=document.querySelector(".viewer .v-top");
        return !top||+getComputedStyle(top).opacity<.95;
      });
      await viewer.waitFor({state:"detached"});
      assert.deepEqual(errors,[]);
      console.log(device,"PASS: dark blurred Decklist backdrop, unchanged panel, chrome fade, reduced-motion fade");
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
