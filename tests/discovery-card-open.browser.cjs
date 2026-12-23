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
      await useLocalLibrary(context,"Discovery open QA");
      await context.route(url=>url.origin!==new URL(server.base).origin,route=>{
        return new URL(route.request().url()).hostname==="cards.scryfall.io"
          ?route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.continue();
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(15000);
      page.on("pageerror",error=>errors.push(error.message));
      for(const surface of [
        {name:"Home",hash:"#/home",tile:".home-commander-grid [data-a='commander-discover-detail']"},
        {name:"Discover",hash:"#/cards/commanders",tile:"[data-a='commander-discover-detail']"},
        {name:"Recently Released",hash:"#/cards",tile:'[data-release-group="directory"] button'},
        {name:"Directory",hash:"#/cards",tile:"[data-cxpick]"}
      ]){
      await page.goto(server.base+surface.hash,{waitUntil:"domcontentloaded"});
      await page.waitForFunction(sel=>document.querySelector(sel+" img")?.naturalWidth,surface.tile);
      const tile=page.locator(surface.tile).first();
      for(let attempt=0;;attempt++){
        try{await tile.scrollIntoViewIfNeeded();break;}
        catch(error){if(attempt>=3||!/not attached to the DOM/.test(error.message))throw error;
          await page.waitForFunction(sel=>document.querySelector(sel+" img")?.naturalWidth,surface.tile);}
      }
      await page.waitForFunction(sel=>{
        const img=document.querySelector(sel+" img");
        const box=img?.getBoundingClientRect();
        return !!(img?.naturalWidth&&box&&box.width>2&&box.height>2);
      },surface.tile);
      const source=await tile.locator("img").boundingBox();
      assert(source,device+" "+surface.name+" source tile missing");
      await page.evaluate(()=>{
        window.openMarks=[];
        const snap=()=>{
          const sheet=document.querySelector(".cdsheet");
          if(!sheet)return;
          const flight=sheet.querySelector(".discovery-shared-flight");
          const card=sheet.querySelector("#cdimg");
          const bg=sheet.previousElementSibling;
          window.openMarks.push({
            anim:getComputedStyle(sheet).animationName,
            flight:!!flight,
            width:flight?flight.getBoundingClientRect().width:card.getBoundingClientRect().width,
            bg:getComputedStyle(bg).backgroundColor,
            blur:getComputedStyle(bg).backdropFilter||getComputedStyle(bg).webkitBackdropFilter||"none",
            type:!!sheet.querySelector(".tl2")?.textContent,
            cart:!!sheet.querySelector("#cdtcg:not([hidden])"),
            prints:sheet.querySelectorAll("#cdstrip [data-cdp]").length
          });
        };
        const start=performance.now();
        const tick=()=>{snap();if(performance.now()-start<800)requestAnimationFrame(tick);};
        document.addEventListener("pointerdown",()=>requestAnimationFrame(tick),true);
      });
      await tile.tap();
      await page.locator(".cdsheet").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight"));
      const marks=await page.evaluate(()=>window.openMarks);
      const flying=marks.filter(row=>row.flight);
      assert(flying.length,device+" "+surface.name+" grow flight missing");
      assert(flying[0].width<source.width+18,JSON.stringify({surface:surface.name,start:flying[0],source}));
      assert(marks.every(row=>row.anim==="none"),surface.name+" detail must not slide up as a sheet");
      const landed=marks.at(-1);
      assert(landed.type&&landed.cart&&landed.prints>=1,JSON.stringify(landed));
      assert.match(landed.bg,/rgba\(0,\s*0,\s*0,\s*0\.8\)/);
      assert.match(landed.blur,/blur\(22px\)/);
      const rim=await page.locator("#cdimg").evaluate(el=>getComputedStyle(el).boxShadow);
      assert.match(rim,/rgba\(255,\s*255,\s*255,\s*0\.22\)/);
      const clip=await page.evaluate(async()=>{
        const sheet=document.querySelector(".cdsheet");
        const scroll=sheet.querySelector(".sheet-scroll");
        const card=sheet.querySelector("#cdimg");
        scroll.scrollTop=scroll.scrollHeight;
        await new Promise(requestAnimationFrame);
        const sr=scroll.getBoundingClientRect(),cr=card.getBoundingClientRect();
        return {visible:Math.min(cr.bottom,sr.bottom)-Math.max(cr.top,sr.top),hidden:card.classList.contains("cd-card-clipped-away")};
      });
      assert(clip.visible<=0||clip.visible>=56||clip.hidden,JSON.stringify(clip));
      await page.getByRole("button",{name:"Close card detail"}).tap();
      await page.locator(".cdsheet").waitFor({state:"detached"});
      await page.emulateMedia({reducedMotion:"reduce"});
      await tile.tap();
      await page.locator(".cdsheet").waitFor();
      assert.equal(await page.locator(".discovery-shared-flight").count(),0);
      await page.getByRole("button",{name:"Close card detail"}).tap();
      await page.locator(".cdsheet").waitFor({state:"detached"});
      await page.emulateMedia({reducedMotion:"no-preference"});
      console.log(device,"PASS:",surface.name,"card grows from its grid spot with details, rim, blur and clean scroll");
      }
      assert.deepEqual(errors,[]);
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
