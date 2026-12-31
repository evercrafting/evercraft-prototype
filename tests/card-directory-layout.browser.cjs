
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {resolve}=require("node:path");
const cards=require("./fixtures/viewer-printings.json");
const base=process.env.EVERCRAFT_TEST_URL||"http://127.0.0.1:3011/";
async function assertScrollFlow(page,layout){
  const initial=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
    const screen=document.querySelector(".directory-page");
    screen.scrollTop=0;
    const top=element=>element.getBoundingClientRect().top;
    resolve({header:top(document.querySelector("#app>.bar")),dock:top(document.querySelector("#dock"))});
  })));
  const samples=await page.evaluate(async ()=>{
    const screen=document.querySelector(".directory-page");
    const toolbar=document.querySelector(".directory-toolbar");
    const art=document.querySelector(".directory-section .directory-card-art");
    const header=document.querySelector("#app>.bar");
    const dock=document.querySelector("#dock");
    const freeze=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const read=()=>({scroll:screen.scrollTop,top:toolbar.getBoundingClientRect().top,bottom:toolbar.getBoundingClientRect().bottom,
      art:art.getBoundingClientRect().top,header:header.getBoundingClientRect().top,dock:dock.getBoundingClientRect().top,
      frost:!!document.querySelector("#app>.primary-header-frost")});
    const poses=[];
    for(const position of [0,12,29,70,150,288,412,620,850,744,336,162,738,387,73,0]){
      screen.scrollTop=position;
      await freeze();
      poses.push(read());
    }
    // Interrupt a fast scroll in the opposite direction before a frame paints.
    screen.scrollTop=650;
    screen.scrollTop=290;
    screen.scrollTop=440;
    await freeze();
    poses.push(read());
    screen.scrollTop=0;
    await freeze();
    poses.push(read());
    return poses;
  });
  assert.ok(samples.some(row=>row.scroll>300),layout+" fixture did not scroll enough to hit the old sticky threshold");
  for(const row of samples){
    assert.ok(Math.abs(row.top+row.scroll-samples[0].top)<=1.5,layout+" toolbar was pinned or moved at scroll "+row.scroll);
    assert.ok(Math.abs(row.art-row.top-(samples[0].art-samples[0].top))<=1.5,layout+" controls moved independently of the artwork");
    assert.ok(row.bottom<row.art,layout+" toolbar overlapped the artwork");
    assert.ok(Math.abs(row.header-initial.header)<1.5&&Math.abs(row.dock-initial.dock)<1.5,layout+" shared app chrome moved");
    assert.ok(row.frost,layout+" normal primary header frost disappeared during scroll");
  }
}
async function run(engine,device){
  const browser=await (engine==="webkit"?webkit:chromium).launch(engine==="webkit"?{}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
  const context=await browser.newContext({...devices[device],serviceWorkers:"block",reducedMotion:"reduce"});
  try{
    await context.addInitScript(()=>{
      window.__EC5_LOCAL_DECK_MODE=true;
      localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
      if(!localStorage.ec5)localStorage.ec5=JSON.stringify({session:{name:"QA"}});
    });
    const fixture=cards.find(row=>row.name==="Sol Ring");
    const exact={...fixture,id:"ac44b5f3-6246-422c-8358-93b34e5a77a2",set:"c21",set_name:"Commander 2021",collector_number:"271",
      finishes:["foil"],games:["paper"],prices:{usd:null,usd_foil:"7.25"},legalities:{}};
    let terms=[],noResults=false;
    await context.route(url=>url.origin!==new URL(base).origin,async route=>{
      const url=new URL(route.request().url());
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/search"){
        terms.push(url.searchParams.get("q"));
        if(noResults)return route.fulfill({status:404,json:{object:"error"}});
        return route.fulfill({json:{data:[exact]}});
      }
      if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/autocomplete")return route.fulfill({json:{data:[]}});
      if(url.hostname==="cards.scryfall.io"&&url.pathname.includes(fixture.id))return route.fulfill({path:resolve(__dirname,"../img/sol-ring-lg.webp")});
      return route.abort();
    });
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    page.setDefaultTimeout(30000);
    await page.clock.setFixedTime(new Date("2026-12-10T18:00:00Z"));
    await page.goto(base+"#/home");
    await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await page.locator('a[href="#/cards"]').first().tap();
    await page.getByRole("heading",{name:"Card Directory"}).waitFor();
    await page.getByRole("tab",{name:"Upcoming Cards"}).tap();
    const grid=page.locator(".directory-grid");
    await grid.locator(".directory-card").first().waitFor();
    assert.equal((await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns)).split(" ").length,3);
    assert.ok(await page.locator(".directory-hero img").evaluate(async el=>{await el.decode();return el.currentSrc.includes("/img/primary-3x2/forgotten-realm-")&&Math.abs(el.height-Math.max(210,Math.min(360,innerWidth*.55)))<1.5}));
    assert.equal(await grid.locator(".directory-card-art img").first().evaluate(el=>getComputedStyle(el).objectFit),"contain");
    assert.ok(await grid.locator(".directory-card-art").first().evaluate(el=>Math.abs(el.offsetWidth/el.offsetHeight-146/204)<.025),"full card frame must not collapse into a strip");
    await assertScrollFlow(page,"grid");
    if(process.env.EVERCRAFT_DIRECTORY_SCREENSHOTS){
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForFunction(()=>document.querySelectorAll(".directory-grid img[src^=\"img/upcoming/\"]").length>0);
      await page.screenshot({path:process.env.EVERCRAFT_DIRECTORY_SCREENSHOTS+"/"+engine+"-directory.png"});
    }
    await page.getByRole("button",{name:"List view"}).tap().catch(async error=>{
      console.error("list toolbar diagnostics",await page.evaluate(()=>({url:location.hash,buttons:[...document.querySelectorAll(".directory-layout button")].map(el=>[el.getAttribute("aria-label"),el.getBoundingClientRect().toJSON()]),overlays:[...document.querySelectorAll('[role="dialog"]')].map(el=>el.getAttribute("class")),hasFocus:document.hasFocus(),errors:document.body.innerText.slice(0,230)})),errors);throw error;
    });
    await page.locator(".directory-list").first().waitFor();
    await assertScrollFlow(page,"list");
    await page.reload();
    assert.equal(await page.getByRole("button",{name:"List view"}).getAttribute("aria-pressed"),"true");
    await page.getByRole("button",{name:"Advanced filters"}).tap();
    const form=page.locator(".directory-filter-form");
    const blue=form.getByRole("radio",{name:"Blue"});
    assert.equal(await form.locator('input[name="colors"][value="U"] + span use').getAttribute("href"),"#mana-pip-U");
    await blue.check();
    await form.getByRole("button",{name:"Clear Blue",exact:true}).click();
    assert.equal(await form.getByRole("radio",{name:"Any",exact:true}).isChecked(),true);
    assert.equal(await form.getByRole("button",{name:"Clear Blue",exact:true}).count(),0);
    await blue.check();
    await form.getByText("More filters",{exact:true}).click();
    for(const [name,value] of Object.entries({type:"artifact",mv:"2",rarity:"rare",price:"10"}))await form.locator('[name="'+name+'"]').selectOption(value);
    await form.locator('[name="set"]').fill("C21");
    if(process.env.EVERCRAFT_DIRECTORY_SCREENSHOTS)await page.screenshot({path:process.env.EVERCRAFT_DIRECTORY_SCREENSHOTS+"/"+engine+"-filters.png"});
    const filtered=page.waitForRequest(req=>new URL(req.url()).searchParams.get("q")?.includes("set:c21"));
    await page.getByRole("button",{name:"Apply filters"}).tap();
    assert.match(new URL((await filtered).url()).searchParams.get("q"),
      /game:paper id>=u t:artifact mv=2 r:rare usd<=10 set:c21/);
    const row=page.locator('.directory-card[data-cxpick="sol-ring"]');
    await row.waitFor().catch(async error=>{console.error(await page.evaluate(()=>({route:location.hash,prefs:JSON.parse(localStorage.ec5).prefs,body:document.querySelector("#cres")?.innerText.slice(0,400),bar:document.querySelector("[data-a=cxfilter]")?.getAttribute("aria-label")})),terms,errors);throw error});
    assert.match(await row.innerText(),/Commander 2021 · #271 · Legality unverified/);
    assert.match(await row.innerText(),/Foil/);
    assert.match(await row.innerText(),/\$7\.25/);
    await row.tap();
    const sheet=page.locator(".cdsheet");
    assert.match(await sheet.innerText(),/Legality unverified/);
    assert.match(await sheet.innerText(),/\$7\.25/);
    await sheet.getByRole("button",{name:"Close card detail"}).tap();
    assert.equal(await page.getByRole("button",{name:"Advanced filters, 6 active"}).count(),1);
    await page.reload();
    await row.waitFor().catch(async error=>{console.error(await page.evaluate(()=>({route:location.hash,prefs:JSON.parse(localStorage.ec5).prefs,body:document.querySelector("#cres")?.innerText.slice(0,400),bar:document.querySelector("[data-a=cxfilter]")?.getAttribute("aria-label")})),terms,errors);throw error});
    noResults=true;
    await page.locator("#cq").fill("No Such Card");
    await page.getByText("Try a shorter name or fewer filters.").waitFor();
    await page.getByRole("button",{name:"Clear filters"}).tap();
    await page.getByRole("button",{name:"Clear search"}).tap();
    await page.getByRole("tab",{name:"Upcoming Cards"}).tap();
    assert.equal(await page.getByRole("tab",{name:"Upcoming Cards"}).getAttribute("aria-selected"),"true");
    const position=await page.locator(".directory-page").evaluate(el=>{el.scrollTop=600;return el.scrollTop});
    await page.waitForFunction(()=>window.Et?.scroll>0||document.querySelector(".directory-page")?.scrollTop>500);
    await page.locator('a[href="#/home"]').first().tap();
    await page.locator('a[href="#/cards"]').first().tap();
    await page.waitForFunction(expected=>Math.abs(document.querySelector(".directory-page")?.scrollTop-expected)<4,position);
    assert.deepEqual(errors,[]);
    console.log(engine+" / "+device+": grid/list slow, fast and reverse scroll flow, unchanged header/dock/frost, filters, exact printing/finish/price, unknown legality, actionable empty state, preferences and session scroll PASS");
  }finally{await browser.close()}
}
(async()=>{
  const selection=process.env.EVERCRAFT_DIRECTORY_ENGINE;
  if(!selection||selection==="chromium")await run("chromium","Pixel 7");
  if(!selection||selection==="webkit")await run("webkit","iPhone 13");
})().catch(error=>{console.error(error);process.exitCode=1});
