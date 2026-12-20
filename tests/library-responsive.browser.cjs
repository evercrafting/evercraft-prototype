const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const local=await serveHomeScreen(()=>process.cwd());const host={...local,base:process.env.EVERCRAFT_LIBRARY_LIVE_BASE||local.base};let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(context,"Responsive fixture");
  // Match the navigation fixture: WebKit may produce an interception-only
  // CORS rejection on synthetic third-party POSTs. Stub external fetches,
  // retaining real local/live-origin fetches, images and page-error checks.
  await context.addInitScript(()=>{
   const original=window.fetch.bind(window);
   window.fetch=(input,options)=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href);
    if(/^https?:$/.test(url.protocol)&&url.origin!==location.origin){
     const signal=options?.signal||(input instanceof Request?input.signal:null);
     if(signal?.aborted)return Promise.reject(new DOMException("Aborted","AbortError"));
     return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}));
    }
    return original(input,options);
   };
  });
  // Deterministic geometry-only image fixture. Contents do NOT certify catalog art correctness.
  await context.route(url=>url.origin!==new URL(host.base).origin,r=>{
    const req=r.request(),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.resourceType()==="image"&&req.url().includes("cards.scryfall.io/")){
      return r.fulfill({status:200,contentType:"image/webp",headers:cors,path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
    }
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  await page.evaluate(()=>{
   const state=JSON.parse(localStorage.ec5),template=state.decks.gisa;
   for(let i=0;i<36;i++){
    const id="responsive-library-"+i;
    state.decks[id]={...template,id,kind:"custom",name:i===0?"An exceptionally long commander deck title with multiple words":"Responsive fixture "+String(i).padStart(2,"0"),opened:i+1,created:i+1,runs:[]};
   }
   state.pins=["responsive-library-0"];localStorage.ec5=JSON.stringify(state);
  });
  await page.goto(host.base+"?responsive-fixture#/decks");
  const screen=page.locator("main.decks-screen"),first=page.locator("#dlist .library-cover").first(),search=page.getByRole("searchbox",{name:"Search decks"});
  await first.waitFor();assert.equal(await page.locator(".deck-library-count").count(),0);
  assert.equal(await page.locator("#library-results-count").count(),1);
  assert.equal(await first.getAttribute("id"),"dt-responsive-library-0");
  assert.equal(await first.locator(".library-pin").textContent(),"Pinned");
  assert.equal(await page.locator("#dlist .library-pin").count(),1);
  assert.equal(await page.locator("#dlist > .vh2").count(),0,"Pins remain in the contiguous uniform grid");
  assert.equal(await first.locator(".library-stat > span:first-child").allTextContents().then(x=>x.join("|")),"Cards|Bracket|EverCraft Score|Deck value");
  await page.locator(".library-original-art img").evaluate(el=>el.decode());await page.evaluate(()=>document.fonts.ready);
  const defaultMode=width>=650?"gallery":"list";
  assert.equal(await screen.getAttribute("data-library-layout"),defaultMode);
  const initialHistory=await page.evaluate(()=>history.length);
  const firstNode=await first.elementHandle(),artSrc=await first.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src");
  const modes=["gallery","list"];
  for(const mode of modes){
   const button=page.getByRole("button",{name:mode==="gallery"?"Gallery view":"List view",exact:true});
   await button.click();
   assert.equal(await button.getAttribute("aria-pressed"),"true");
   assert.equal(await first.evaluate((el,node)=>el===node,firstNode),true,"Layout switch reuses original card DOM");
   assert.equal(await first.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src"),artSrc);
   await page.evaluate(()=>new Promise(requestAnimationFrame));
   const geometry=await screen.evaluate(root=>{
    const box=e=>e.getBoundingClientRect(),tile=root.querySelector(".library-cover"),a=box(tile.querySelector(".deck-tile-art")),t=box(tile.querySelector(".dt-txt")),m=box(tile.querySelector(".dt-more")),r=box(root);
    const title=tile.querySelector("h2"),range=document.createRange();range.selectNodeContents(title);const text=range.getBoundingClientRect(),meta=box(tile.querySelector(".dt-meta"));
    const overlap=(x,y)=>x.left<y.right-1&&x.right>y.left+1&&x.top<y.bottom-1&&x.bottom>y.top+1;
    return {columns:getComputedStyle(root.querySelector("#dlist")).gridTemplateColumns.split(" ").length,
      screenWidth:r.width,titleClamped:getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="none"&&getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="",artTitleOverlap:overlap(a,t),menuTitleOverlap:overlap(m,box(tile.querySelector("h2"))),menuArtOverlap:overlap(m,a),metaArtOverlap:overlap(meta,a),
      titleTextVisible:text.bottom<=box(title).bottom+1&&text.top>=box(title).top-1,titleMetaOverlap:overlap(text,meta),
      over:root.scrollWidth>root.clientWidth+1||tile.scrollWidth>tile.clientWidth+1,
      menu:[m.width,m.height],dimensions:[...root.querySelectorAll(".library-cover")].map(c=>{const f=box(c.querySelector(".deck-tile-art"));return [f.width,f.height]}),
      identityColumns:[...root.querySelectorAll(".library-cover .dt-txt")].map(c=>getComputedStyle(c).gridTemplateColumns.split(" ").length),
      backgrounds:[...root.querySelectorAll(".library-cover .deck-tile-art")].map(c=>({paint:getComputedStyle(c).backgroundImage,images:[...c.querySelectorAll("img:not([hidden])")].length})),
      border:getComputedStyle(tile).borderTopWidth,credit:tile.querySelector(".library-attribution")?.getBoundingClientRect().top,
      banner:root.querySelector(".library-original-art img").currentSrc};
   });
   console.log(JSON.stringify({engine,width,mode,geometry:{...geometry,dimensions:geometry.dimensions.slice(0,3)}}));
   if(process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN+"-"+mode+".png",scale:"css"});
   assert.equal(geometry.columns,mode==="gallery"?width>=1000?3:width>=650?2:1:width>=1000?2:1);
   assert(!geometry.over&&!geometry.titleClamped&&!geometry.artTitleOverlap&&!geometry.menuTitleOverlap&&!geometry.menuArtOverlap&&!geometry.metaArtOverlap&&geometry.titleTextVisible&&!geometry.titleMetaOverlap,JSON.stringify(geometry));
   assert(geometry.menu.every(n=>n>=44));
   assert.equal(geometry.border,"0px","No decorative tile borders");
   assert(geometry.identityColumns.every(n=>n===1),"Every cover (including full-card fallback) uses the same single identity column");
   assert(geometry.backgrounds.every(x=>x.images>0||x.paint!=="none"),"Missing image remains an intentional cover surface, never an empty unpainted slot");
   assert(geometry.dimensions.every(([w,h])=>Math.abs(w-geometry.dimensions[0][0])<=1&&Math.abs(h-geometry.dimensions[0][1])<=1),"Pinned and regular covers have equal artwork dimensions");
   assert.equal(await first.locator(".library-stat").count(),4);
   await first.getByRole("button",{name:/More for/}).click();
   await page.getByText("Deck options",{exact:true}).waitFor();
   await page.getByRole("button",{name:"Close",exact:true}).last().click();
   assert.match(geometry.banner,/golden-athenaeum-(888|1290|1674)\.webp$/);
   if(width>=650)assert(geometry.screenWidth>=Math.min(width,1120)-3,"Use available tablet and desktop width");
  }
  await search.fill("Responsive fixture");assert.equal(await page.locator("#dlist .library-cover").count(),24);
  assert.match(await page.locator("#library-results-count").innerText(),/24 of 35/);
  await page.locator("#dsort").selectOption("name");
  await page.getByRole("button",{name:/Show more decks/}).click();
  assert.equal(await page.locator("#dlist .library-cover").count(),35);
  assert.equal(await page.locator("#library-results-count").innerText(),"35 decks");
  await page.locator('#dock a[href="#/home"]').click();await page.locator(".home-page").waitFor();
  await page.locator('#dock a[href="#/decks"]').click();await search.waitFor();
  assert.equal(await screen.getAttribute("data-library-layout"),"list");
  assert.equal(await search.inputValue(),"Responsive fixture");
  assert.equal(await page.locator("#dlist .library-cover").count(),35);
  assert.equal(await page.evaluate(()=>history.length),initialHistory);
  const last=page.locator("#dlist .library-cover").last();
  // Real keyboard scroll intent releases the route-return correction guard.
  // A synthetic programmatic scroll alone is intentionally corrected for 450ms.
  await page.keyboard.press("End");
  await last.scrollIntoViewIfNeeded();
  await screen.evaluate(el=>el.scrollTop=el.scrollHeight);
  const bounds=await last.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,dock:document.querySelector("#dock .cap").getBoundingClientRect().top}));
  assert(bounds.bottom<=bounds.dock+1,"Last cover can scroll above floating dock: "+JSON.stringify(bounds));
  assert.deepEqual(errors,[]);
  console.log(engine,width,"PASS Library 2.0 responsive geometry, exact original art source, both densities, search/pagination, no history pollution, dock clearance");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
