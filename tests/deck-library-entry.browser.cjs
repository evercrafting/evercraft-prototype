const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const mode=process.env.EVERCRAFT_QA_ENGINE||"chromium", width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
const baseline=process.env.EVERCRAFT_LIBRARY_BASELINE==="1";
(async()=>{
 const root=process.env.EVERCRAFT_SOURCE_ROOT||process.cwd();
 const host=await serveHomeScreen(()=>root);
 const browser=mode==="webkit"?await webkit.launch():await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]});
 try {
  const ctx=await browser.newContext({...devices[mode==="webkit"?"iPhone 13":"Pixel 7"],viewport:{width,height:844},reducedMotion:"reduce",serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Library layout fixture");
  // Deterministic geometry fixture, not a catalog-art approval. The separate
  // navigation fixture exercises the provider outage and exact fallback path.
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>{
   const request=route.request(),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":request.headers()["access-control-request-headers"]||"content-type, accept"};
   if(request.method()==="OPTIONS")return route.fulfill({status:204,headers:cors});
   if(request.resourceType()==="image"&&request.url().includes("cards.scryfall.io/"))return route.fulfill({status:200,contentType:"image/webp",headers:cors,path:path.join(root,"img/ghoulcaller-gisa-art.webp")});
   return route.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  });
  const page=await ctx.newPage();
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const data=JSON.parse(localStorage.ec5),fixture=data.decks.gisa;
   for(let i=0;i<48;i++){
    const id="library-fixture-"+i;
    data.decks[id]={...fixture,id,kind:"custom",name:i===47?"Long uninterruptedartworktitle library fixture shown on the bottom":"Library fixture deck "+i,opened:Date.now()+i,created:1+i,runs:[]};
   }
   data.pins=["library-fixture-47"];localStorage.ec5=JSON.stringify(data);
  });
  if(mode==="chromium"&&process.env.EVERCRAFT_CPU_PROFILE==="1"){
   const cdp=await ctx.newCDPSession(page);
   await cdp.send("Emulation.setCPUThrottlingRate",{rate:4});
  }
  await page.addInitScript(()=> {
   window.libraryTimings=[];
   new MutationObserver(()=>{
    const field=document.querySelector("#dq"),cover=document.querySelector("#dlist .deck-tile-art img");
    if(field&&!window.libraryTimings.some(x=>x[0]==="input")){
     window.libraryTimings.push(["input",performance.now()]);
     if(cover)window.libraryTimings.push(["cover mounted",performance.now()]);
     requestAnimationFrame(()=>requestAnimationFrame(()=>window.libraryTimings.push(["render opportunity",performance.now()])));
     if(cover)cover.decode().then(()=>window.libraryTimings.push(["cover decoded",performance.now()])).catch(()=>{});
     document.fonts.ready.then(()=>window.libraryTimings.push(["fonts ready",performance.now()]));
    }
   }).observe(document,{childList:true,subtree:true});
  });
  await page.goto(host.base+"?library-fixture#/decks",{waitUntil:"domcontentloaded"});
  const input=page.getByRole("searchbox",{name:"Search decks"});
  const first=page.locator("#dlist .dtile").first();
  await first.waitFor();
  const cover=first.locator(".deck-tile-art img:not([hidden])").first(),initialArt=await cover.getAttribute("src");
  await cover.evaluate(img=>img.decode().catch(()=>{}));
  const enabledBefore=await input.isEnabled();
  if(baseline)await page.getByRole("button",{name:"Search decks",exact:true}).tap();
  const fieldGeometry=()=>input.evaluate(el=>{
   const wrap=el.closest(".search"),r=wrap.getBoundingClientRect();const css=getComputedStyle(wrap);
   return {box:[r.x,r.y,r.width,r.height],fill:css.backgroundColor,edge:css.borderColor,radius:css.borderRadius,outline:css.outlineStyle};
  });
  const before=await fieldGeometry();
  await input.tap();
  const focused=await input.evaluate(el=>el===document.activeElement);
  const after=await fieldGeometry();
  const edits=await page.evaluate(()=>{
   const el=document.querySelector("#dq"),results=[];
   for(const value of ["Library","Ibrary","Brary","Rary","Ary","Library","fixture deck 0","Library"]){
    const tile=document.querySelector("#dlist .dtile");el.value=value;
    const start=performance.now();el.dispatchEvent(new Event("input",{bubbles:true}));
    results.push({ms:performance.now()-start,same:tile===document.querySelector("#dlist .dtile")});
   }
   return results;
  });
  console.log(JSON.stringify({mode,width,baseline,cold:await page.evaluate(()=>libraryTimings),enabledBefore,focused,edits}));
  if(baseline)return;
  assert(enabledBefore&&focused,"Always-visible search focuses on the first tap");
  assert.deepEqual(before.box,after.box);
  assert.deepEqual([after.fill,after.edge,after.radius,after.outline],["rgba(16, 18, 20, 0.76)","rgba(255, 255, 255, 0.13)","14px","none"]);
  assert(edits.slice(1,6).every(x=>x.same),"Stable result sets retain the exact cover nodes");
  assert.equal(await input.evaluate(el=>el===document.activeElement),true);
  assert.equal(await cover.getAttribute("src"),initialArt);
  // Gallery intentionally restores the approved full-bleed illustration and
  // ink gradient; compact List retains independent art and copy regions.
  // Switch presentation without replacing the actual cover or adding history.
  const originalHistory=await page.evaluate(()=>history.length);
  const originalNode=await cover.elementHandle();
  for(const mode of ["Gallery","List"]){
   const control=page.getByRole("button",{name:mode+" view",exact:true});
   await control.click();
   assert.equal(await control.getAttribute("aria-pressed"),"true");
   assert.equal(await cover.evaluate((element,node)=>element===node,originalNode),true);
   const layout=await first.evaluate(el=>{
    const box=selector=>el.querySelector(selector).getBoundingClientRect();
    const tile=el.getBoundingClientRect(),title=box(".dt-txt"),menu=box(".dt-more"),flags=box(".dt-flags"),credit=box(".dt-cr"),art=box(".deck-tile-art");
    const overlaps=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
    return {hasThumbnail:!!el.querySelector(".dt-card"),overflow:el.scrollWidth>el.clientWidth,artTitleOverlap:overlaps(art,title),menuWidth:menu.width,menuHeight:menu.height,
     menuTitleOverlap:overlaps(menu,el.querySelector(".dt-txt h2").getBoundingClientRect()),creditInside:credit.bottom<=tile.bottom+1,flagsInside:flags.bottom<=tile.bottom+1};
   });
   assert(!layout.hasThumbnail&&!layout.overflow&&(mode==="Gallery"||!layout.artTitleOverlap)&&!layout.menuTitleOverlap&&layout.menuWidth>=44&&layout.menuHeight>=44&&layout.creditInside&&layout.flagsInside,JSON.stringify(layout));
  }
  assert.equal(await page.evaluate(()=>history.length),originalHistory);
  assert.equal(await input.inputValue(),"Library");
  assert.equal(await cover.getAttribute("src"),initialArt);
  await page.locator("#dsort").selectOption("name");
  assert.equal(await first.getAttribute("id"),"dt-library-fixture-47","Pin stays first");
  await input.fill("fixture deck 3");
  assert.equal(await page.locator("#dt-library-fixture-3").count(),1,"Filtering still reaches later decks");
  await input.fill("");
  await input.tap();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  assert.equal((await fieldGeometry()).outline,"solid","Tab focus remains accessible");
  if(process.env.EVERCRAFT_LIBRARY_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_SCREEN});
  await page.locator('#dock a[href="#/home"]').tap();
  await page.locator(".home-resume-tile").waitFor();
  assert.equal(await page.locator(".home-resume-tile.library-cover").count(),0);
  await page.locator('#dock a[href="#/decks"]').tap();
  await input.waitFor();
  assert(await input.isEnabled());
  assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.ec5).decks).filter(id=>id.startsWith("library-fixture-")).length),48);
  console.log(mode,width,"Library covers, search, sort, keyboard and warm return: PASS");
 } finally {await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
