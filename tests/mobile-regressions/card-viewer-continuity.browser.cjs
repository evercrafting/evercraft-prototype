const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("../support/local-home-screen.cjs");

// Card artwork requested after a tile is opened is held back, so the opened
// card must keep showing the thumbnail that was already on screen.
(async()=>{
  const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
  const server=await serveHomeScreen(()=>path.resolve(__dirname,"../.."));
  const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const device of wk?["iPhone 13"]:["Pixel 7"]){
      const context=await browser.newContext({...devices[device],serviceWorkers:"block"});
      await useLocalLibrary(context,"Card viewer continuity");
      let hold=false;
      await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
        const host=new URL(route.request().url()).hostname;
        if(hold&&host==="cards.scryfall.io")await new Promise(resolve=>setTimeout(resolve,6000));
        return route.continue();
      });
      const page=await context.newPage(),errors=[];
      page.setDefaultTimeout(20000);
      page.on("pageerror",error=>errors.push(error.message));

      const surfaces=[
        {name:"Home",hash:"#/home",tile:".home-commander-grid [data-a='commander-discover-detail']",home:true},
        ...["grid","list"].map(layout=>({name:"Upcoming Cards "+layout,hash:"#/cards",tile:'[data-release-group="directory"] [data-cxpick]',tab:"#directory-tab-upcoming",layout:'[data-a="cxlayout"][data-v="'+layout+'"]'})),
        ...["grid","list"].map(layout=>({name:"Recently Revealed "+layout,hash:"#/new/previews",tile:'[data-release-group="previews"] [data-cxpick]',layout:'[data-a="magic-preview-layout"][data-v="'+layout+'"]'})),
      ];

      for(const surface of surfaces){
        hold=false;
        await page.goto(server.base+surface.hash,{waitUntil:"domcontentloaded"});
        if(surface.tab)await page.locator(surface.tab).evaluate(el=>el.click());
        if(surface.layout)await page.locator(surface.layout).first().evaluate(el=>{if(el.getAttribute("aria-pressed")!=="true")el.click();});
        await page.waitForFunction(sel=>[...document.querySelectorAll(sel+" img")].some(img=>img.naturalWidth>0),surface.tile);
        await page.waitForTimeout(1200);
        const tile=page.locator(surface.tile).first();
        await page.waitForFunction(sel=>{
          const el=document.querySelector(sel);
          if(!el||!el.isConnected)return false;
          el.scrollIntoView({block:"center",inline:"nearest"});
          return el.isConnected;
        },surface.tile);
        // Another tile's image can finish loading before this tile is laid out,
        // and Home can replace the thumbnail between a readiness check and a
        // separate measurement. Capture the measurement in the same browser task.
        const sourceHandle=await page.waitForFunction(sel=>{
          const img=document.querySelector(sel)?.querySelector("img");
          if(!img||!img.isConnected||!img.complete||!img.naturalWidth)return false;
          const r=img.getBoundingClientRect();
          if(!(r.width>0&&r.height>0))return false;
          return {ready:true,x:r.x,y:r.y,w:r.width,h:r.height};
        },surface.tile);
        const source=await sourceHandle.jsonValue();
        await sourceHandle.dispose();
        assert(source.ready,device+" "+surface.name+" thumbnail was not loaded before opening");
        assert(source.w>0&&source.h>0,device+" "+surface.name+" thumbnail had no layout before opening: "+JSON.stringify(source));

        hold=true;
        await page.evaluate(()=>{
          window.face=[];
          const start=performance.now();
          const tick=()=>{
            const card=document.querySelector(".viewer.browse-card-viewer #track .slot:nth-child(3) .slide");
            if(card){
              const img=card.querySelector("img.hi.on,img.lo.on,img");
              const bridge=card.querySelector(".decklist-artwork-bridge");
              const flight=document.querySelector(".decklist-shared-flight");
              const imgReady=!!img&&img.complete&&img.naturalWidth>0&&getComputedStyle(img).opacity!=="0";
              const covered=!!bridge||!!flight;
              window.face.push({t:Math.round(performance.now()-start),shown:imgReady||covered,bridge:!!bridge,nw:img?.naturalWidth||0});
            }
            if(performance.now()-start<1600)requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await tile.evaluate(el=>el.click());
        await page.locator(".viewer.browse-card-viewer #track .slot:nth-child(3) .slide").first().waitFor();
        await page.waitForTimeout(1400);
        const face=await page.evaluate(()=>window.face);
        const settled=face.filter(row=>row.t>180);
        assert(settled.length>0,device+" "+surface.name+" did not sample the opened card");
        const blank=settled.filter(row=>!row.shown);
        assert.equal(blank.length,0,device+" "+surface.name+" opened with a blank artwork area: "+JSON.stringify(blank.slice(0,4)));
        if(surface.home){
          const held=await page.evaluate(()=>{
            const img=document.querySelector(".viewer.browse-card-viewer #track .slot:nth-child(3) .slide img.hi.on, .viewer.browse-card-viewer #track .slot:nth-child(3) .slide img.lo.on");
            return {nw:img?.naturalWidth||0,bridge:!!document.querySelector(".decklist-artwork-bridge")};
          });
          assert(held.bridge||held.nw>0,device+" Home commander detail lost the loaded thumbnail");
        }

        await page.evaluate(()=>{
          window.returns=[];
          const start=performance.now();
          new MutationObserver(records=>{
            for(const record of records)for(const node of record.addedNodes){
              if(node.nodeType===1&&node.classList?.contains("decklist-shared-flight"))window.returns.push({added:Math.round(performance.now()-start)});
            }
          }).observe(document.documentElement,{childList:true,subtree:true});
          window.returnSamples=[];
          const tick=()=>{
            const flight=document.querySelector(".decklist-shared-flight");
            if(flight){
              const r=flight.getBoundingClientRect();
              // Do not read animation keyframes here. On WebKit, getKeyframes()
              // holds the return flight at its starting size.
              window.returnSamples.push({t:Math.round(performance.now()-start),w:r.width,h:r.height,x:r.x,y:r.y});
            }
            if(performance.now()-start<900)setTimeout(tick,16);
          };
          // WebKit can stop scheduling animation frames while the return
          // flight is running, which leaves only the opening sample. A timer
          // keeps sampling until the flight lands on its tile.
          setTimeout(tick,16);
        });
        await page.locator(".viewer.browse-card-viewer .v-close").evaluate(el=>el.click());
        await page.locator(".viewer.browse-card-viewer").waitFor({state:"detached"});
        const flight=await page.evaluate(()=>({returns:window.returns,samples:window.returnSamples}));
        assert(flight.returns.length>0,device+" "+surface.name+" X close did not shrink back into its tile");
        const landed=flight.samples.at(-1);
        if(landed){
          const near=Math.abs(landed.w-source.w)<Math.max(28,source.w*0.45)||landed.w<source.w*1.8;
          assert(near,device+" "+surface.name+" return flight did not travel toward its tile: "+JSON.stringify({landed,source}));
        }
        hold=false;
        await page.waitForTimeout(300);
        assert.equal(await page.locator(".decklist-shared-flight,.decklist-artwork-bridge,.discovery-source-hidden").count(),0,device+" "+surface.name+" left flight artwork behind");
        console.log(device,"PASS:",surface.name,"keeps the loaded thumbnail and the X close shrinks back");
      }
      assert.deepEqual(errors,[]);
      await context.close();
    }
  }finally{
    await browser.close();
    await server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1});
