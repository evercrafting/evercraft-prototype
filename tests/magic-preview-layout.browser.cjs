
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {useLocalLibrary,serveHomeScreen}=require("./support/local-home-screen.cjs");
const feed=require("../feed5.json");
let base=process.env.EVERCRAFT_TEST_URL;
async function check(engine,device,width){
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
  try{
    const context=await browser.newContext({...devices[device],viewport:{width,height:844},timezoneId:"America/Chicago",serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Previews QA");
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      const url=new URL(route.request().url());
      // Testing without network: answer speculative catalog lookups with the
      // provider's ordinary CORS-enabled missing response, not a CORS failure.
      if(url.hostname==="api.scryfall.com")return route.fulfill({
        status:404,headers:{"Access-Control-Allow-Origin":"*"},
        json:{object:"error",code:"not_found",status:404}
      });
      const id=url.hostname==="cards.scryfall.io"&&url.pathname.match(/([a-f0-9-]{36})\.jpg$/)?.[1];
      const file=id&&path.join(__dirname,"../img/upcoming",id+".webp");
      return file&&fs.existsSync(file)?route.fulfill({path:file}):route.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-12-13T17:00:00Z"));
    await page.goto(base+"#/home",{waitUntil:"domcontentloaded"});
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await page.locator("#capnav").getByRole("button",{name:"Explore",exact:true}).tap();
    await page.getByRole("dialog",{name:"Explore",exact:true}).getByRole("link",{name:"New Releases",exact:true}).tap();
    const hero=page.locator(".magic-expansion-feature");
    await hero.waitFor();
    assert.match(await hero.innerText(),/Nauctis: The Sunken Realm/);
    assert.equal(await hero.locator("time").getAttribute("datetime"),"2027-02-05");
    assert.ok(await page.locator(".magic-expansion-schedule").count());
    await page.getByRole("tab",{name:"Reveals — Recently Revealed",exact:true}).tap();
    await page.getByRole("heading",{name:/Recently Revealed/}).waitFor();
    assert.equal(await page.locator(".magic-preview-group,.magic-preview-set-tabs,.magic-preview-set-banner").count(),0);
    const previewRows=page.locator(".magic-preview-results [data-release-id]");
    assert.equal(await page.locator(".magic-section-title").evaluate(el=>getComputedStyle(el).textTransform),"none");
    const previewTotal=Number(await page.locator(".magic-section-title .n").textContent());
    assert.equal(await page.getByRole("link",{name:"See all revealed cards"}).count(),0);
    assert.equal(await page.locator(".magic-expansion-schedule").count(),0);
    await page.waitForFunction(total=>document.querySelectorAll(".magic-preview-results [data-release-id]").length===Math.min(total,18),previewTotal);
    assert.equal(await page.getByRole("button",{name:"Load more cards",exact:true}).count(),previewTotal>18?1:0);
    assert.equal(await previewRows.count(),Math.min(previewTotal,18));
    assert.match(page.url(),/#\/new\/revealed$/);
    assert.equal(await page.getByRole("button",{name:/Enlarge .* artwork/}).count(),0);
    const grid=page.locator(".magic-preview-results.directory-grid");
    assert.equal((await grid.first().evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(" ").length,3);
    assert.ok(await grid.first().locator(".directory-card-art").first().evaluate(el=>Math.abs(el.offsetWidth/el.offsetHeight-146/204)<.035));
    await grid.first().locator(".magic-preview-art-placeholder:not([hidden])").first().waitFor({state:"visible"});
    assert.equal(await grid.first().locator("img[data-magic-preview-thumb][hidden]").first().isVisible(),false);

    assert.equal(await page.locator(".magic-preview-results").getByText(/Could fit /).count(),0,"unanalyzed decks must not get fit labels");
    const exact=feed.previews.find(row=>row.card.n==="Gargantos, the Endbringer");
    const card=page.locator('.magic-preview-results [data-release-id="'+exact.id+'"]');
    while(!await card.count()&&await page.getByRole("button",{name:"Load more cards",exact:true}).count()){
      const more=page.getByRole("button",{name:"Load more cards",exact:true});await more.focus();await more.press("Enter");
    }
    assert.deepEqual(await card.locator("img").evaluate(img=>[img.dataset.releaseSid,img.dataset.releaseKey]),[exact.card.sid,exact.card.sid]);
    const previewName=card.getByRole("button",{name:/^Gargantos, the Endbringer/});
    assert.equal(await card.locator(".release-reminder").count(),0);
    await previewName.tap();
    const firstDetail=page.locator("body>.cdsheet");
    const bell=firstDetail.getByRole("button",{name:"Remind Me",exact:true});
    await bell.tap();
    await firstDetail.getByRole("button",{name:"Reminder Set",exact:true}).waitFor();
    await firstDetail.getByRole("button",{name:"Close card detail"}).tap();
    await page.getByRole("button",{name:"Preview list view"}).tap();
    assert.ok(await page.locator(".magic-preview-results.directory-list").count());
    await page.reload({waitUntil:"domcontentloaded"});
    await card.waitFor();
    assert.equal(await page.getByRole("button",{name:"Preview list view"}).getAttribute("aria-pressed"),"true");
    await previewName.tap();
    const detail=page.locator("body>.cdsheet");
    await detail.getByText(/Commander.*Not yet legal/).waitFor();
    assert.equal(await detail.getByRole("button",{name:/Save to Test Next|Add to Deck/}).count(),0);
    await detail.getByRole("button",{name:"Reminder Set",exact:true}).waitFor();
    await detail.getByRole("button",{name:"Close card detail"}).tap();
    await detail.waitFor({state:"detached"});
    await previewName.tap();
    await detail.getByRole("button",{name:"View full screen",exact:true}).tap();
    const lightbox=page.locator(".lb");
    await lightbox.waitFor();
    const image=lightbox.locator(".lb-img").first();
    await image.waitFor();
    assert.match(await image.getAttribute("src"),new RegExp(exact.card.sid));
    await lightbox.getByRole("button",{name:"Close enlarged card"}).tap();
    await lightbox.waitFor({state:"detached"});
    await detail.getByRole("button",{name:"Close card detail"}).tap();
    await page.getByRole("button",{name:"Preview grid view"}).tap();
    if(process.env.EVERCRAFT_PREVIEW_SHOTS){
      await page.locator(".magic-preview-heading").scrollIntoViewIfNeeded();
      await page.screenshot({path:process.env.EVERCRAFT_PREVIEW_SHOTS+"/"+engine.name()+"-"+width+".png"});
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({path:process.env.EVERCRAFT_PREVIEW_SHOTS+"/"+engine.name()+"-"+width+"-darkhold.png"});
    }
    const samples=await page.evaluate(async ()=>{
      const scroller=document.querySelector(".magic-screen"), toolbar=document.querySelector(".magic-preview-heading"), tabstrip=document.querySelector(".magic-tabs");
      const records=[];
      for(const top of [0,42,107,381,701,256,42,0]){
        scroller.scrollTop=top;
        await new Promise(resolve=>requestAnimationFrame(resolve));
        records.push([scroller.scrollTop,toolbar.getBoundingClientRect().top,tabstrip.getBoundingClientRect().top]);
      }
      return records;
    });
    assert.ok(samples.some(row=>row[0]>300));
    assert.ok(samples.every(row=>Math.abs(row[0]+row[1]-samples[0][1])<2&&Math.abs(row[0]+row[2]-samples[0][2])<2),"preview layout and category controls should move with the page");
    await page.getByRole("tab",{name:"Commander Precons"}).tap();
    await page.locator(".precon-release").first().waitFor();
    assert.equal(await page.getByRole("button",{name:/Preview (grid|list) view/}).count(),0);
    // Isolated synthetic editorial feed: all production URLs are still intercepted.
    const seed=feed.previews.find(row=>row.card.n==="Gargantos, the Endbringer");
    const extras=Array.from({length:22},(_,i)=>({...seed,id:"qa:pagination:"+i,
      card:{...seed.card,s:"ecpaginator"+i,n:"QA Pagination "+i,oid:"qa-paginate-"+i,cn:"900"+i,sid:null}}));
    const synthetic={...feed,previews:[...feed.previews,...extras]};
    await context.route(url=>url.origin===new URL(base).origin&&url.pathname.endsWith("/feed5.json"),route=>route.fulfill({json:synthetic}));
    // Reuse the context's already installed controlled clock. Some WPE
    // builds cannot set the Playwright clock in a second fresh page.
    const extraPage=page;
    await extraPage.goto(base+"?qa-pagination=1#/new/revealed",{waitUntil:"domcontentloaded"});
    await extraPage.locator(".magic-section-title .n").waitFor();
    assert.equal(await extraPage.getByRole("link",{name:"See all revealed cards"}).count(),0);
    const fixtureTotal=Number(await extraPage.locator(".magic-section-title .n").textContent());
    assert.ok(fixtureTotal>36,"the synthetic feed must exercise two page increments");
    const next=extraPage.getByRole("button",{name:"Load more cards",exact:true});
    await next.waitFor();
    const rendered=extraPage.locator(".magic-preview-results [data-release-id]");
    assert.equal(await rendered.count(),18);
    await next.focus();await next.press("Enter");
    assert.equal(await rendered.count(),36);
    await next.focus();await next.press("Enter");
    assert.equal(await rendered.count(),fixtureTotal);
    assert.equal(await next.count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,"Home Explore, expansion chronology/date, true three-column geometry, exact detail/art, reminder persistence, and non-overlay browsing PASS");
  }finally{await browser.close()}
}
(async()=>{
  const server=base?null:await serveHomeScreen(()=>process.cwd());
  base ||= server.base;
  try{
    if(process.env.EVERCRAFT_PREVIEW_ENGINE!=="webkit")await check(chromium,"Pixel 7",360);
    if(process.env.EVERCRAFT_PREVIEW_ENGINE!=="chromium")await check(webkit,"iPhone 13",390);
  }finally{await server?.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
