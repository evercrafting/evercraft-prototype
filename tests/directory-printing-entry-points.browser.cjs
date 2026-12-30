const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const bundled=require("../feed5.json");
const card=require("./fixtures/viewer-printings.json").find(row=>row.name==="Sol Ring");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const rows=Array.from({length:17},(_,i)=>{
  const cn=String(i+1),id="a1111111-1111-4111-8111-"+cn.padStart(12,"0");
  return [card.name,card.oracle_id,"qa",cn,"2026-12-10",[i?"nonfoil":"foil"],[],null,id];
});
const feed={...bundled,prints:rows};

(async()=>{
  const server=await serveHomeScreen(()=>process.cwd(),{transform:(name,bytes)=>name==="/feed5.json"?JSON.stringify(feed):bytes});
  const browser=await(engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  try{
    const context=await browser.newContext({...devices[engine==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width:320,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
    await useLocalLibrary(context,"Printing QA",{prefs:{cxView:"printings"},decks:{
      test:{id:"test",name:"Test Deck",cmd:["gandalf-the-white"],cards:{plains:50,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}
    }});
    await context.route(url=>url.origin!==new URL(server.base).origin,r=>{
      const url=new URL(r.request().url());
      if(url.hostname==="cards.scryfall.io"||url.hostname==="api.scryfall.com"&&url.searchParams.get("format")==="image")
        return r.fulfill({path:path.join(__dirname,"../img/sol-ring-lg.webp"),contentType:"image/webp"});
      return r.abort();
    });
    const page=await context.newPage(), errors=[];
    page.on("pageerror",err=>errors.push(err.message));
    page.setDefaultTimeout(55000);
    await page.clock.setFixedTime(new Date("2026-12-13T18:00:00Z"));
    const checkGrid=async(list)=>{
      assert.equal((await list.evaluate(e=>getComputedStyle(e).gridTemplateColumns)).split(" ").length,await list.evaluate(e=>e.closest(".directory-archive")?2:3));
      assert.equal(await list.locator(".directory-enlarge").count(),0);
      const art=list.locator("img").first();
      await art.evaluate(el=>el.scrollIntoView({block:"center"}));
      await art.evaluate(img=>img.decode());
      const size=await art.boundingBox();
      assert(Math.abs(size.width/size.height-146/204)<.03);
    };
    await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
    const directory=page.locator(".directory-section .directory-results");
    const count=list=>list.locator(".directory-card").count();
    await directory.locator(".directory-card").first().waitFor().catch(async error=>{
      console.error("Directory state:",(await page.locator("body").innerText()).slice(0,1200),errors);throw error;
    });
    const labelBoxes=await page.locator(".directory-tabs").evaluate(tabs=>[...tabs.querySelectorAll("button")].map(button=>{
      const range=document.createRange();
      range.selectNodeContents(button);
      return {size:button.getBoundingClientRect().height,rects:[...range.getClientRects()].map(r=>({left:r.left,right:r.right}))};
    }));
    assert.ok(labelBoxes.every(label=>label.size>=44&&label.rects.length<=2));
    assert.ok(labelBoxes.slice(1).every((label,i)=>
      Math.min(...label.rects.map(r=>r.left))-Math.max(...labelBoxes[i].rects.map(r=>r.right))>=2));
    // Card Directory shows each card once: the 17 Sol Ring printings collapse to
    // their lowest collector number, so there is no See all window here.
    assert.equal(await count(directory),1);
    // Grid and list identify the same representative printing.
    assert.equal(await directory.locator(".ec-card-print-meta[data-print-set=qa][data-print-collector='2'] .ec-set-symbol").count(),1);
    assert.match(await directory.innerText(),/QA · #2/);
    await checkGrid(directory);
    assert.equal(await page.getByRole("button",{name:"See all",exact:true}).count(),0);
    assert.match(page.url(),/#\/cards$/);
    await page.getByRole("button",{name:"List view",exact:true}).evaluate(el=>el.click());
    assert.equal(await count(directory),1);
    assert.match(await directory.getAttribute("class"),/directory-list/);
    assert.match(await directory.innerText(),/QA · #2/,"list view keeps the lowest collector number");
    await page.goto(server.base+"#/new/printings");
    const releases=page.locator(".magic-printing-results");
    await releases.locator(".directory-card").first().waitFor();
    assert.equal(await count(releases),17);
    assert.match(await releases.getAttribute("class"),/directory-list/);
    await page.getByRole("button",{name:"Printing grid view",exact:true}).evaluate(el=>el.click());
    await checkGrid(releases);
    if(process.env.EVERCRAFT_PRICE_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_PRICE_SHOTS,engine+"-printing-parity.png")});
    const first=releases.locator('[data-magic-printing-exact="a1111111-1111-4111-8111-000000000001"]');
    // Exact printing caption and no floating foil sparkle.
    assert.match(await first.innerText(),/QA · #1/);assert.equal(await first.locator(".ec-card-print-meta[data-print-set=qa][data-print-collector='1'] .ec-set-symbol").count(),1);assert.equal(await first.locator(".ec-card-print-sparkle").count(),0);
    const printingScroll=await first.evaluate(el=>{
      el.scrollIntoView({block:"center"});
      return el.closest("main").scrollTop;
    });
    await first.evaluate(el=>el.click());
    const detail=page.locator(".directory-card-detail");
    assert.match(await detail.locator("#cdfin").innerText(),/Foil.*QA #1/);
    await detail.getByRole("button",{name:"View full screen",exact:true}).evaluate(el=>el.click());
    const enlarged=page.locator(".lb-img").first();
    await enlarged.waitFor();
    assert.match(await enlarged.getAttribute("src"),/a1111111-1111-4111-8111-000000000001/);
    // The gallery contains identical names but distinct exact printing IDs.
    // The foil-only QA #1 sorts last; its preceding exact printing is QA #17.
    // Minimize updates both printing and finish, without losing the carousel.
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.src.includes("000000000017"));
    await page.getByRole("button",{name:"Close enlarged card"}).evaluate(el=>el.click());
    await page.locator(".lb").waitFor({state:"detached"});
    assert.match(await detail.locator("#cdfin").innerText(),/Non-foil.*QA #17/);
    assert.match(await detail.locator("#cdimg img").getAttribute("src"),/a1111111-1111-4111-8111-000000000017/);
    await detail.getByRole("button",{name:"View full screen",exact:true}).evaluate(el=>el.click());
    await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.src.includes("000000000017"));
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(()=>document.querySelector(".lb-img:not([aria-hidden])")?.src.includes("000000000001"));
    await page.evaluate(()=>history.back());
    await page.locator(".lb").waitFor({state:"detached"});
    assert.match(await detail.locator("#cdfin").innerText(),/Foil.*QA #1/);
    assert.match(await detail.locator("#cdimg img").getAttribute("src"),/a1111111-1111-4111-8111-000000000001/);
    await page.keyboard.press("Escape");
    await detail.waitFor({state:"detached"});
    assert.equal(await count(releases),17);
    assert(Math.abs((await page.locator(".magic-screen").evaluate(el=>el.scrollTop))-printingScroll)<=2);
    assert.match(page.url(),/#\/new\/printings$/);
    await page.goBack();
    await directory.locator(".directory-card").first().waitFor();
    assert.equal(await count(directory),1);
    assert.match(await directory.getAttribute("class"),/directory-grid/);
    assert.deepEqual(errors,[]);
    console.log(engine+": same-route See all, no scroll jump, shared full-card grid/list, exact overlay/enlargement, direct route and Back PASS");
  }finally{await browser.close();await server.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
