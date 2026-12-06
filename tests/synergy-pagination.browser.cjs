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
    await page.getByRole("link",{name:"Find Upgrades"}).click();
    const section=page.locator(".synergy-candidates");
    await section.locator("summary").tap();
    const rows=section.locator("[data-synergy-name]");
    const more=section.getByRole("button",{name:/Show more/});
    await more.waitFor();
    const total=Number(await section.locator(".synergy-summary-count").textContent());
    assert(total>25);
    assert.equal(await rows.count(),24);
    await rows.nth(23).tap();
    const cardViewer=page.getByRole("dialog",{name:"Card viewer"});
    const count=cardViewer.locator("#vcount");
    const current=()=>cardViewer.locator("#vname").textContent();
    await count.waitFor();
    assert.equal(await count.textContent(),"24 / "+total);
    const cdp=await context.newCDPSession(page);
    async function swipe(){
      const {width,height}=page.viewportSize();
      const x=Math.round(width/2+60),y=Math.round(height/2-100);
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let i=1;i<=4;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-i*30,y}]});
      await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    }
    await swipe();
    assert.equal(await count.textContent(),"25 / "+total);
    const card25=await current();
    const center=cardViewer.locator(".slot:not(.side) .slide");
    await page.waitForFunction(()=>document.querySelector(".viewer .slot:not(.side) img.hi")?.classList.contains("on"));
    await page.waitForTimeout(425);
    await center.tap();
    const enlarged=page.locator(".lb");
    await enlarged.waitFor();
    assert.equal(await enlarged.getAttribute("aria-label"),"Enlarged card: "+card25);
    await swipe();
    await page.waitForFunction(()=>window.__ec.LB().i===25);
    await enlarged.getByRole("button",{name:"Close enlarged card"}).click();
    await enlarged.waitFor({state:"detached"});
    assert.equal(await count.textContent(),"26 / "+total);
    await cardViewer.getByRole("button",{name:"Close and return"}).click();
    await cardViewer.waitFor({state:"detached"});
    assert.equal(await rows.count(),24,"viewer paging leaves the list at 24 rows");
    while(await more.count())await more.click();
    await rows.last().tap();
    assert.equal(await count.textContent(),total+" / "+total);
    assert(await cardViewer.getByRole("button",{name:"Next card"}).isDisabled());
    await swipe();
    assert.equal(await count.textContent(),total+" / "+total);
    console.log(device+": both viewers cross Show more and stop at the actual last card.");
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
