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
      await useLocalLibrary(context,"Open QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
        return new URL(route.request().url()).hostname==="cards.scryfall.io"
          ?route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.abort();
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(15000);
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
      const browse=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
      for(let attempt=0;;attempt++){
        try{await browse.waitFor({state:"visible"});await browse.scrollIntoViewIfNeeded();await browse.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));break;}
        catch(error){if(attempt>=2||!/not attached to the DOM/.test(error.message))throw error;
          await page.evaluate(()=>new Promise(requestAnimationFrame));}
      }
      await page.waitForFunction(()=>document.querySelector("#g-sol-ring > .open img")?.naturalWidth);
      await page.evaluate(()=>{
        window.openMarks=[];
        const snap=()=>{
          const viewer=document.querySelector(".viewer");
          if(!viewer)return;
          const flight=viewer.querySelector(".decklist-shared-flight");
          const card=viewer.querySelector(".slot:not(.side) .slide");
          const panel=viewer.querySelector(".card-detail-panel");
          const print=viewer.querySelector(".card-panel-printbtn");
          const box=el=>{if(!el)return null;const r=el.getBoundingClientRect();return {w:r.width,h:r.height,t:r.top,b:r.bottom};};
          window.openMarks.push({
            t:performance.now(),
            flight:!!flight,
            card:box(flight||card),
            real:box(card),
            panel:box(panel),
            print:box(print),
            chrome:+getComputedStyle(viewer.querySelector(".v-top")).opacity,
            settled:!viewer.classList.contains("decklist-shared-transition")&&!flight
          });
        };
        window.captureDecklistOpenFrame=snap;
        document.addEventListener("pointerdown",()=>{
          const start=performance.now();
          let settledAt=null;
          const tick=()=>{
            snap();
            const latest=window.openMarks.at(-1),now=performance.now();
            if(latest?.settled&&settledAt===null)settledAt=now;
            if(now-start<1800&&(settledAt===null||now-settledAt<220))requestAnimationFrame(tick);
          };
          snap();requestAnimationFrame(tick);
        },{capture:true,once:true});
      });
      const openedAt=Date.now();
      await browse.tap();
      await page.waitForFunction(()=>{
        const settled=document.querySelector(".viewer")&&!document.querySelector(".decklist-shared-flight")&&!document.querySelector(".viewer.decklist-shared-transition");
        if(settled)window.captureDecklistOpenFrame();
        return !!settled;
      });
      const openMs=Date.now()-openedAt;
      await page.waitForTimeout(280);
      const result=await page.evaluate(()=>{
        window.captureDecklistOpenFrame();
        const marks=window.openMarks.filter(row=>row.card);
        const settled=marks.filter(row=>row.settled);
        const firstSettled=settled[0];
        const last=marks.at(-1);
        const landing=marks.find(row=>row.card&&firstSettled&&Math.abs(row.card.w-firstSettled.card.w)<1.5&&Math.abs(row.card.h-firstSettled.card.h)<1.5);
        return {marks:marks.length,openMs:null,firstSettled,last,landing,printVisible:!!last?.print&&last.print.b<=innerHeight-1};
      });
      assert(result.firstSettled,"viewer must settle after open");
      assert(Math.abs(result.last.real.w-result.firstSettled.real.w)<1.5,JSON.stringify(result));
      assert(Math.abs(result.last.real.h-result.firstSettled.real.h)<1.5,"card must not grow again after landing");
      assert(Math.abs(result.last.real.t-result.firstSettled.real.t)<1.5,"card must not jump after landing");
      assert(result.last.chrome>.99,"count and close must be fully present when the card has landed");
      assert(result.last.print,"Change printing must be mounted when the open motion finishes");
      assert(Math.abs(result.last.panel.t-result.firstSettled.panel.t)<1.5,"details panel must arrive with the opened card");
      assert(Math.abs(result.last.print.t-result.firstSettled.print.t)<1.5,"Change printing must finish with the panel, not after a second settle");
      console.log(device,"open settled in",openMs,"ms",JSON.stringify({
        card:result.last.real,panelTop:result.last.panel.t,printBottom:result.last.print?.b,chrome:result.last.chrome
      }));

      // The rim is painted by each moving physical slide, never a
      // stationary selected slot. That remains true after carousel swipes.
      const rim=await page.evaluate(()=>{
        const v=document.querySelector(".viewer");
        return {slot:getComputedStyle(v.querySelector(".slot:not(.side)")).boxShadow,
          slides:[...v.querySelectorAll(".slot .slide")].map(el=>getComputedStyle(el).boxShadow),
          dock:getComputedStyle(document.querySelector("#dock")).visibility,
          source:getComputedStyle(document.querySelector("#g-sol-ring > .open")).boxShadow,
          sourceCached:getComputedStyle(document.querySelector("#g-sol-ring > .open")).borderImageSource};
      });
      assert.equal(rim.slot,"none");
      assert(rim.slides.every(shadow=>/rgba\(255,\s*255,\s*255,\s*0\.22\)/.test(shadow)),JSON.stringify(rim));
      assert.equal(rim.dock,"visible","underlying dock must not disappear/reappear with viewer paint");
      assert.equal(rim.source,"none","hidden source cannot leave an empty rim");
      assert.equal(rim.sourceCached,"none","hidden source cannot leave a cached rim behind the flight");
      const rapid=await page.evaluate(()=>{
        const v=document.querySelector(".viewer"),button=document.querySelector("#g-sol-ring > .open");
        const image=button.querySelector("img"),r=image.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        v.querySelector(".v-close").click();
        const art=v.querySelector(".decklist-shared-flight"),before=art?.getBoundingClientRect();
        const hit=document.elementFromPoint(x,y)?.closest("#g-sol-ring > .open");
        const ready=!!hit&&!hit.closest("[inert]");
        if(ready)hit.click();
        const reverse=v.querySelector(".decklist-shared-flight"),after=reverse?.getBoundingClientRect();
        return {ready,departing:!!art,same:document.querySelector(".viewer")===v,
          active:!v.inert&&!v.classList.contains("v-dismissing"),reverse:!!reverse,
          delta:before&&after&&Math.max(Math.abs(before.x-after.x),Math.abs(before.y-after.y),Math.abs(before.width-after.width)),
          rim:reverse&&getComputedStyle(reverse).boxShadow};
      });
      assert(rapid.ready&&rapid.departing&&rapid.same&&rapid.active&&rapid.reverse,JSON.stringify(rapid));
      assert(rapid.delta<16&&/rgba\(255,\s*255,\s*255,\s*0\.22\)/.test(rapid.rim),JSON.stringify(rapid));
      await page.waitForFunction(()=>!document.querySelector(".decklist-shared-flight"));
      const beforeArrow=await page.locator(".slot:not(.side)").getAttribute("data-s");
      await page.getByRole("button",{name:"Next card"}).tap();
      await page.waitForFunction(old=>document.querySelector(".slot:not(.side)")?.dataset.s!==old,beforeArrow);
      const afterArrow=await page.evaluate(()=>[...document.querySelectorAll(".viewer .slot .slide")].map(el=>getComputedStyle(el).boxShadow));
      assert.deepEqual(afterArrow,rim.slides,"the rim must not move between slots as selection changes");
      await page.getByRole("button",{name:"Previous card"}).tap();
      await page.waitForFunction(old=>document.querySelector(".slot:not(.side)")?.dataset.s===old,beforeArrow);

      await page.emulateMedia({reducedMotion:"reduce"});
      await page.getByRole("button",{name:"Close and return"}).tap();
      await page.locator(".viewer").waitFor({state:"detached"});
      await browse.tap();
      await page.locator(".viewer").waitFor();
      const reduced=await page.evaluate(()=>{
        const viewer=document.querySelector(".viewer");
        const card=viewer.querySelector(".slot:not(.side) .slide").getBoundingClientRect();
        return {
          flight:!!viewer.querySelector(".decklist-shared-flight"),
          transform:getComputedStyle(viewer.querySelector(".v-content")).transform,
          card:[card.width,card.height],
          chrome:+getComputedStyle(viewer.querySelector(".v-top")).opacity
        };
      });
      assert.equal(reduced.flight,false);
      assert.equal(reduced.transform,"none");
      await page.waitForFunction(()=>+getComputedStyle(document.querySelector(".viewer .v-top")).opacity>.99);
      assert.deepEqual(errors,[]);
      console.log(device,"PASS: one-motion Decklist open, no second card settle, Reduce Motion fade");
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
