const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const editions=require("./fixtures/card-source-quality.json");
const bundled=require("../feed5.json");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const key=row=>row.set+"-"+row.collector_number;
const labels=row=>row.set.toUpperCase()+" #"+row.collector_number;
const fixtureDeck=Object.fromEntries(editions.map(row=>[row.name.toLowerCase().replaceAll(" ","-"),1]));
const feed={...bundled,prints:editions.map(row=>[row.name,row.oracle_id,row.set,row.collector_number,row.released_at,row.finishes,[],row.scryfall_uri,row.id])};
const shots=process.env.EVERCRAFT_QUALITY_SHOTS;
const imageFolder=process.env.EVERCRAFT_QUALITY_IMAGE_DIR;
const maxWait=35000;
async function decoded(img,baseline, expectedSource,minimum){
  await img.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
  await img.page().waitForFunction(([sel,base])=>[...document.querySelectorAll(sel)].some(node=>node.complete&&node.naturalWidth>0&&node.currentSrc.includes(base)),[expectedSource,baseline]);
  const measured=await img.evaluate(node=>({
    source:node.currentSrc,width:node.naturalWidth,height:node.naturalHeight,displayWidth:node.getBoundingClientRect().width,
    displayHeight:node.getBoundingClientRect().height,dpr:devicePixelRatio,filter:getComputedStyle(node).filter,
  }));
  assert.match(measured.source,new RegExp(baseline));
  assert.ok(measured.width>=minimum,JSON.stringify(measured));
  assert.ok(measured.width>=Math.round(measured.displayWidth*measured.dpr)||minimum>500,JSON.stringify(measured));
  assert.equal(measured.filter,"none");
  assert.ok(Math.abs(measured.width/measured.height-measured.displayWidth/measured.displayHeight)<.02,JSON.stringify(measured));
  return measured;
}
(async()=>{
  const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):bytes});
  const browser=await (engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    for(const slow of [false,true]){
      const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
      try{
        await useLocalLibrary(context,"Exact art QA",{
          prefs:{cxView:"printings"},
          decks:{fixture:{id:"fixture",name:"Art fixture",cmd:["gandalf-the-white"],cards:{plains:20,...fixtureDeck},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}
        });
        const seen=[];
        await context.route(url=>url.origin!==new URL(server.base).origin,async route=>{
          const url=new URL(route.request().url());
          if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"&&route.request().method()==="POST"){
            const ids=route.request().postDataJSON().identifiers.map(row=>row.id);
            return route.fulfill({json:{data:editions.filter(row=>ids.includes(row.id)),not_found:[]},headers:{"access-control-allow-origin":"*"}});
          }
          if(url.hostname!=="cards.scryfall.io")return route.abort();
          const row=editions.find(row=>url.pathname.includes(row.id));
          if(!row)return route.abort();
          const tier=url.pathname.split("/")[1];
          seen.push({key:key(row),tier});
          if(slow&&tier==="normal"&&key(row)==="sld-2926"){
            await new Promise(resolve=>setTimeout(resolve,275));
            return route.abort();
          }
          if(!imageFolder)return route.continue();
          const asset=path.join(imageFolder,key(row)+"-"+tier);
          if(!fs.existsSync(asset))return route.abort();
          return route.fulfill({path:asset,contentType:tier==="png"?"image/png":"image/jpeg"});
        });
        const page=await context.newPage();
        page.setDefaultTimeout(maxWait);
        const failures=[];page.on("pageerror",error=>failures.push(error.message));
        await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
        await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
        await page.getByRole("heading",{name:"Card Directory",exact:true}).waitFor();
        const tab=page.getByRole("tab",{name:"New Printings",exact:true});
        if(await tab.getAttribute("aria-selected")!=="true")await tab.evaluate(button=>button.click());
        const grid=page.getByRole("button",{name:"Grid view",exact:true});
        if(await grid.getAttribute("aria-pressed")!=="true")await grid.evaluate(button=>button.click());
        // Card Directory shows each card once: Sol Ring keeps its newest printing
        // (PW26 #25, 2026-12-11); the older SLP #59 repeat is not shown again.
        const repeat=editions.find(row=>key(row)==="slp-59");
        assert.equal(await page.locator('.directory-card img[data-release-sid="'+repeat.id+'"]').count(),0,"repeat Sol Ring printing is not shown twice");
        for(const row of editions.filter(row=>row!==repeat)){
          const idsel='.directory-card img[src*="'+row.id+'"]';
          const art=page.locator('.directory-card img[data-release-sid="'+row.id+'"]');
          const metrics=await decoded(art,row.id,idsel,488);
          assert.match(metrics.source,/\/normal\/|\/large\//);
          assert.equal(metrics.width,slow&&key(row)==="sld-2926"?672:488,labels(row));
        }
        if(shots&&!slow){
          await page.locator(".directory-card").first().evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
          await page.screenshot({path:path.join(shots,engine+"-grid.png")});
        }
        await page.getByRole("button",{name:"List view"}).evaluate(button=>button.click());
        const halo=editions.find(row=>key(row)==="sld-2926");
        await decoded(page.locator(".directory-list .directory-card").filter({hasText:halo.name}).locator("img"),halo.id,'.directory-list img[src*="'+halo.id+'"]',488);
        assert.equal(await page.locator('.directory-list .directory-card img[data-release-sid="'+repeat.id+'"]').count(),0,"repeat Sol Ring printing is not shown twice in list view");
        await page.goto(server.base+"#/new/printings",{waitUntil:"domcontentloaded"});
        const signet=editions.find(row=>key(row)==="trc-485");
        await page.getByRole("button",{name:"Printing grid view"}).evaluate(button=>button.click());
        const signetRow=page.locator(".directory-card").filter({has:page.locator('img[data-release-sid="'+signet.id+'"]')});
        await decoded(signetRow.locator("img"),signet.id,'.directory-card img[src*="'+signet.id+'"]',488);
        await signetRow.evaluate(button=>button.click());
        const detail=page.locator(".directory-card-detail");
        const enlarge=detail.getByRole("button",{name:"View full screen"});
        assert.equal(await enlarge.isEnabled(),true);
        // This fixture proves decoded source quality; gesture delivery has separate browser coverage.
        await enlarge.evaluate(button=>button.click());
        const full=await decoded(page.locator(".lb-img:not([aria-hidden])"),signet.id,".lb-img:not([aria-hidden])",672);
        assert.match(full.source,/\/large\/|\/png\//);
        if(shots&&!slow)await page.screenshot({path:path.join(shots,engine+"-full.png")});
        await page.getByRole("button",{name:"Close enlarged card"}).evaluate(button=>button.click());
        await page.locator(".lb").waitFor({state:"detached"});
        await enlarge.evaluate(button=>button.click());
        assert.equal((await decoded(page.locator(".lb-img:not([aria-hidden])"),signet.id,".lb-img:not([aria-hidden])",672)).source,full.source);
        assert.deepEqual(failures,[]);
        assert.ok(!seen.some(request=>request.tier==="small"),JSON.stringify(seen));
        console.log(engine+": "+(slow?"same-print failure fallback":"cold load")+"; six exact editions, grid/list and warm enlarged reopen PASS");
      }finally{await context.close();}
    }
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
