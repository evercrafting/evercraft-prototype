const {browseSynergies}=require("./support/upgrades-ui.cjs");
const assert=require("node:assert/strict");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const path=require("node:path");
const artFixture=require("./fixtures/viewer-printings.json")[0];
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:8176/";
const device=process.env.EVERCRAFT_ANALYSIS_DEVICE||"iPhone 13";
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  try{
    const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
    await context.addInitScript(()=>{
      window.EvercraftAccount={localAccess:()=>true};
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
    });
    await context.route(url=>url.origin!==new URL(base).origin,route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.hostname==="api.scryfall.com"&&url.pathname.endsWith("/cards/named")){
        return route.fulfill({json:{...artFixture,name:url.searchParams.get("exact")}});
      }
      if(url.hostname==="api.scryfall.com"&&url.pathname.endsWith("/cards/collection")){
        return route.fulfill({json:{data:request.postDataJSON().identifiers.map(({name})=>({...artFixture,name}))}});
      }
      return url.hostname==="cards.scryfall.io"?
        route.fulfill({path:path.resolve(__dirname,"../img/ghoulcaller-gisa-lg.webp"),contentType:"image/webp"}):route.abort();
    });
    const page=await context.newPage();
    await page.goto(base+"?test=#/analysis/gisa");
    await page.getByRole("button",{name:"Analyze deck",exact:true}).click();
    await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).click(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
    const section=await browseSynergies(page);
    const rows=section.locator("[data-synergy-name]");
    const next=section.getByRole("button",{name:"Load more synergies",exact:true});
    await next.waitFor();
    const total=Number((await section.locator(".up-synergy-total").textContent()).split(" of ").at(-1));
    assert(total>25);
    assert.equal(await rows.count(),12);
    await rows.nth(11).tap();
    const cardViewer=page.getByRole("dialog",{name:"Card viewer"});
    const count=cardViewer.locator("#vcount");
    const current=()=>cardViewer.locator("#vname").textContent();
    await count.waitFor();
    assert.equal(await count.textContent(),"12 / "+total);
    const cdp=await context.newCDPSession(page);
    async function swipe(){
      const {width,height}=page.viewportSize();
      const x=Math.round(width/2+60),y=Math.round(height/2-100);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let i=1;i<=4;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-i*30,y}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    await swipe();
    assert.equal(await count.textContent(),"13 / "+total);
    const nextCard=await current();
    const center=cardViewer.locator(".slot:not(.side) .slide");
    await page.waitForFunction(()=>document.querySelector(".viewer .slot:not(.side) img.hi")?.classList.contains("on"));
    await page.waitForTimeout(425);
    await center.tap();
    const enlarged=page.locator(".lb");
    await enlarged.waitFor();
    assert.equal(await enlarged.getAttribute("aria-label"),"Enlarged card: "+nextCard);
    await swipe();
    await page.waitForFunction(()=>window.__ec.LB().i===13);
    await enlarged.getByRole("button",{name:"Close enlarged card"}).click();
    await enlarged.waitFor({state:"detached"});
    assert.equal(await count.textContent(),"14 / "+total);
    await cardViewer.getByRole("button",{name:"Close and return"}).click();
    await cardViewer.waitFor({state:"detached"});
    await rows.first().waitFor();
    assert.equal(await rows.count(),12,"Viewer navigation leaves browse at the same visible prefix");
    while(await next.isVisible()){
      const before=await rows.count(), first=await rows.first().getAttribute("data-synergy-name");
      await next.focus(); await next.press("Enter");
      assert.equal(await rows.count(),Math.min(total,before+12));
      assert.equal(await rows.first().getAttribute("data-synergy-name"),first);
    }
    await rows.last().tap();
    assert.equal(await count.textContent(),total+" / "+total);
    assert(await cardViewer.getByRole("button",{name:"Next card"}).isDisabled());
    await swipe();
    assert.equal(await count.textContent(),total+" / "+total);
    console.log(device+": both viewers cross the initial mounted limit and stop at the actual last card.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
