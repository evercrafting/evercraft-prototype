const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
(async()=>{
  const base=await serveHomeScreen(()=>process.cwd()),isWebkit=process.env.EC_WEBKIT==="1";
  const browser=await (isWebkit?webkit:chromium).launch(isWebkit?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const ctx=await browser.newContext({...devices[isWebkit?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(ctx,"Paging QA",{});
    await ctx.route(url=>url.origin!==new URL(base.base).origin,r=>r.abort());
    const page=await ctx.newPage(),errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.goto(base.base+"#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:55000});
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    await page.getByRole("button",{name:/Browse all synergies/}).click();
    const sheet=page.getByRole("dialog",{name:"Browse all synergies"}),scroll=sheet.locator(".sheet-scroll");
    await sheet.waitFor();
    const rows=sheet.locator(".up-browse-results [data-synergy-name]");
    const more=sheet.getByRole("button",{name:"Load more synergies",exact:true});
    const names=()=>rows.evaluateAll(nodes=>nodes.map(node=>node.dataset.synergyName));
    const first=await names();
    assert.equal(first.length,12);
    await page.waitForTimeout(350);
    assert.deepEqual(await names(),first,"initial viewport must not fetch further");
    await scroll.evaluate(el=>{el.scrollTop=25});
    await page.waitForTimeout(120);
    assert.deepEqual(await names(),first,"programmatic restore must not fetch");
    await scroll.evaluate(el=>{
      el.dispatchEvent(new WheelEvent("wheel",{deltaY:512,bubbles:true}));
      el.scrollTop=el.scrollHeight;
    });
    await page.waitForFunction(()=>document.querySelectorAll(".up-browse-results [data-synergy-name]").length===24);
    const prefix=await names();
    assert.deepEqual(prefix.slice(0,12),first);
    assert.equal(new Set(prefix).size,24);
    assert.equal(await sheet.getByText("Showing 24 of",{exact:false}).count(),1);
    await page.waitForTimeout(450);
    assert.equal(await rows.count(),24,"one scroll does not drain the whole collection");
    const before=await scroll.evaluate(el=>el.scrollTop);
    await sheet.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:/Browse all synergies/}).click();
    assert.deepEqual(await names(),prefix);
    assert.ok(Math.abs((await scroll.evaluate(el=>el.scrollTop))-before)<=2,"reopening keeps the reading position");
    await sheet.getByRole("button",{name:"List view",exact:true}).click();
    assert.deepEqual(await names(),prefix,"layout does not change visible result rank");
    await more.focus();
    assert.equal(await more.evaluate(el=>el.matches(":focus")),true,"manual accessible continuation remains");
    await more.press("Enter");
    const next=await names();
    assert(next.length>24&&new Set(next).size===next.length);
    assert.deepEqual(next.slice(0,24),prefix);
    const prices=await sheet.locator("[data-browse-price]").evaluateAll(nodes=>nodes.map(el=>[el.textContent,el.getAttribute("aria-label")]));
    assert(prices.length>0&&prices.every(([text,label])=>text&&label));
    assert(prices.every(([text])=>!(/undefined|null|NaN/i.test(text))));
    const search=sheet.getByRole("searchbox",{name:"Search synergies"});
    await search.fill("not a fixture match zz");
    assert.equal(await rows.count(),0);
    assert.equal(await more.count(),0);
    assert.equal(await scroll.evaluate(el=>el.scrollTop),0);
    await search.clear();
    assert.deepEqual(await names(),first,"clearing query starts at the same first ranked twelve");
    const directoryContext=await browser.newContext({...devices[isWebkit?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(directoryContext,"Directory paging",{prefs:{cxView:"printings"},decks:{
      cards:{id:"cards",name:"Printing fixture",kind:"personal",cmd:["gandalf-the-white"],cards:{plains:49,"sol-ring":1},pr:{},runs:[],status:"draft",visibility:"private"}
    }});
    await directoryContext.route(url=>url.origin!==new URL(base.base).origin,r=>r.abort());
    const sol=require("./fixtures/viewer-printings.json").find(row=>row.name==="Sol Ring");
    const bundled=require("../feed5.json");
    // Distinct cards: Card Directory shows each card once.
    const prints=Array.from({length:41},(_,index)=>["QA Card "+String(index+1).padStart(2,"0"),"c3333333-3333-4333-8333-"+String(index+1).padStart(12,"0"),"qa",String(index+1),"2026-12-10",
      ["nonfoil"],[],null,"a1111111-1111-4111-8111-"+String(index+1).padStart(12,"0")]);
    await directoryContext.route(url=>url.origin===new URL(base.base).origin&&url.pathname.endsWith("/feed5.json"),r=>r.fulfill({json:{...bundled,prints}}));
    const directoryPage=await directoryContext.newPage();
    await directoryPage.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
    await directoryPage.goto(base.base+"#/cards");
    const printingRows=directoryPage.locator("[data-release-group=directory] [data-directory-exact]");
    await printingRows.first().waitFor();
    assert.equal(await printingRows.count(),12);
    await printingRows.first().evaluate(row=>{window.initialDirectoryCard=row});
    await directoryPage.locator(".directory-page").evaluate(el=>{
      el.dispatchEvent(new WheelEvent("wheel",{deltaY:512,bubbles:true}));
      el.scrollTop=el.scrollHeight;
    });
    await directoryPage.waitForFunction(()=>document.querySelectorAll("[data-release-group=directory] [data-directory-exact]").length===36);
    assert.equal(await printingRows.first().evaluate(row=>row===window.initialDirectoryCard),true,"append does not remount the first printing card");
    const exact=await printingRows.evaluateAll(rows=>rows.map(row=>row.dataset.directoryExact));
    assert.equal(new Set(exact).size,36);
    assert.deepEqual(errors,[]);
    console.log((isWebkit?"WebKit":"Chromium")+": progressive synergies, retained rank and scroll, accessible manual fallback, query reset, quiet price PASS");
  }finally{await browser.close();await base.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
