const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
(async()=>{
 const live=process.env.EVERCRAFT_TEST_URL;assert(["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"].includes(live));const host={base:live,close:async()=>{}};let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await useLocalLibrary(context,"Responsive fixture");
  // Deterministic geometry-only image fixture. Contents do NOT certify catalog art correctness.
  await context.route("**/*",r=>{
    const req=r.request(),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    const target=new URL(req.url());
    // Scryfall's public collection POST is a read-only lookup of card
    // identifiers, not an account or data mutation. This browser has only
    // synthetic fixture decks. Permit only that exact endpoint/method with
    // the documented identifiers payload; all other write methods abort.
    if(req.method()==="POST"&&target.origin==="https://api.scryfall.com"&&target.pathname==="/cards/collection"){
      const payload=req.postDataJSON();
      assert(Array.isArray(payload?.identifiers)&&payload.identifiers.length<=75&&Object.keys(payload).length===1,"synthetic card lookup only");
      return r.continue();
    }
    if(!["GET","HEAD","OPTIONS"].includes(req.method()))return r.abort();
    if(new URL(req.url()).origin===new URL(host.base).origin)return r.continue();
    // This exact bundled Nykthos printing triggered a synthetic 503/CORS race in
    // WebKit. Exercise the ordinary public read-only data request on live.
    if(req.method()==="GET"&&req.url()==="https://api.scryfall.com/cards/ths/223/en")return r.continue();
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    // The optional refresh is unrelated to control geometry. Serve the exact
    // bundled snapshot as a valid no-new-version response, rather than an
    // artificial 503/CORS failure racing a document reload in WebKit.
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json"){
      return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    }
    if(req.resourceType()==="image"&&req.url().includes("cards.scryfall.io/")){
      return r.fulfill({status:200,contentType:"image/webp",headers:cors,path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
    }
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  });
  const page=await context.newPage();page.setDefaultTimeout(18000);
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  // Let the first document complete its controlled catalog refresh before
  // replacing that document. Keep the strict pageerror assertion intact.
  const publisherResponse=page.waitForResponse(response=>response.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json",{timeout:40000});
  await page.goto(host.base+"#/list/gisa");
  await page.getByRole("button",{name:"Decklist options",exact:true}).waitFor();
  // A decorative Library cover starts the optional publisher refresh even on
  // shells where Decklist does not request decorative art.
  await page.goto(host.base+"#/decks");
  await page.locator("main.decks-screen #dlist .library-cover").first().waitFor();
  const publisher=await publisherResponse;assert.equal(publisher.status(),200);assert.equal(await publisher.finished(),null);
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
  await first.waitFor();await page.locator(".library-original-art img").evaluate(el=>el.decode());await page.evaluate(()=>document.fonts.ready);
  // Shared tonal chrome: actual computed styles, not just source selectors.
  const controls=await screen.evaluate(root=>{
   const inspect=el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {fill:s.backgroundColor,stroke:s.borderTopColor,shadow:s.boxShadow,w:r.width,h:r.height,top:r.top,bottom:r.bottom}};
   const sw=root.querySelector(".library-layout-switch"),search=root.querySelector(".library-search"),sort=root.querySelector(".sortsel"),create=root.querySelector(".deck-create"),mast=root.querySelector(".deck-masthead");
   return {sw:inspect(sw),states:[...sw.querySelectorAll("button")].map(b=>({pressed:b.getAttribute("aria-pressed"),...inspect(b)})),search:inspect(search),sort:inspect(sort),create:inspect(create),mastBorder:getComputedStyle(mast).borderBottomColor,overflow:mast.scrollWidth>mast.clientWidth+1};
  });
  const tonal="rgb(41, 42, 44)",active="rgb(56, 57, 59)",clear="rgba(0, 0, 0, 0)";
  for(const key of ["sw","search","sort","create"]){
   assert.equal(controls[key].fill,tonal,key+" uses the approved tonal surface");
   assert.equal(controls[key].stroke,clear,key+" has no decorative outer stroke");
   assert(controls[key].h>=44,key+" retains its touch target");
  }
  assert.equal(controls.mastBorder,clear);
  assert(!controls.overflow,JSON.stringify(controls));
  for(const item of controls.states){
   assert(item.w>=44&&item.h>=44);
   assert.equal(item.fill,item.pressed==="true"?active:clear);
   assert.equal(item.shadow,"none");
  }
  assert(Math.abs(controls.search.top-controls.sort.top)<=1&&Math.abs(controls.search.bottom-controls.sort.bottom)<=1,"Search and sort align");
  await page.getByRole("button",{name:"New Deck",exact:true}).click();
  const newSheet=page.locator(".sheet.newdeck");
  await newSheet.waitFor();
  for(const name of ["Build from scratch","Scan a deck","Import Deck"])await newSheet.getByRole("button",{name:new RegExp(name,"i")}).waitFor();
  const rows=await newSheet.locator(".create-deck-option").evaluateAll(nodes=>nodes.map(el=>{
   const r=el.getBoundingClientRect(),s=getComputedStyle(el),icon=el.querySelector(".create-deck-icon svg").getBoundingClientRect();
   return {fill:s.backgroundColor,stroke:s.borderTopColor,w:r.width,h:r.height,x:r.x,icon:[icon.width,icon.height],overflow:el.scrollWidth>el.clientWidth+1};
  }));
  assert.equal(rows.length,3);
  for(const row of rows){assert.equal(row.fill,tonal);assert.equal(row.stroke,clear);assert(row.h>=58&&!row.overflow);assert.deepEqual(row.icon,[18,18]);assert(Math.abs(row.x-rows[0].x)<=1&&Math.abs(row.w-rows[0].w)<=1);}
  if(process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN+"-new-deck.png",scale:"css"});
  await newSheet.getByRole("button",{name:"Close New Deck"}).click();
  await newSheet.waitFor({state:"hidden"});
  const defaultMode="gallery";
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
      radius:getComputedStyle(tile).borderTopLeftRadius, titleSize:getComputedStyle(title).fontSize, weight:getComputedStyle(title).fontWeight, artWidth:a.width, tileWidth:box(tile).width, artPosition:getComputedStyle(tile.querySelector(".deck-tile-art")).position, color:getComputedStyle(tile.querySelector(".dt-commander")).color, screenWidth:r.width,titleClamped:getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="none"&&getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="",artTitleOverlap:overlap(a,t),menuTitleOverlap:overlap(m,box(tile.querySelector("h2"))),
      titleTextVisible:text.bottom<=box(title).bottom+1&&text.top>=box(title).top-1,titleMetaOverlap:overlap(text,meta),
      over:root.scrollWidth>root.clientWidth+1||tile.scrollWidth>tile.clientWidth+1,
      menu:[m.width,m.height],banner:root.querySelector(".library-original-art img").currentSrc};
   });
   assert.equal(geometry.columns,mode==="gallery"?width>=1000?3:width>=650?2:1:width>=1000?2:1);
   assert(!geometry.over&&!geometry.titleClamped&&(mode==="gallery"||!geometry.artTitleOverlap)&&!geometry.menuTitleOverlap&&geometry.titleTextVisible&&!geometry.titleMetaOverlap,JSON.stringify(geometry));
   assert(geometry.menu.every(n=>n>=44));
   assert.equal(geometry.radius,"20px","retain the original cover radius");
   assert.equal(geometry.titleSize,"19px","retain the approved deck title typography");
   assert.equal(geometry.weight,"600");
   if(mode==="gallery")assert(geometry.artWidth>=geometry.tileWidth-2&&geometry.artPosition==="absolute","Gallery uses the original full-bleed art viewport");
   else assert(geometry.artWidth<geometry.tileWidth*.5&&geometry.artPosition==="relative","List reserves a separate art lane");
   assert.match(geometry.banner,/golden-athenaeum-(888|1290|1674)\.webp$/);
   if(width>=650)assert(geometry.screenWidth>=Math.min(width,1120)-3,"Use available tablet and desktop width");
   if(process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN+"-"+mode+".png",scale:"css"});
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
  // The retained Library history guard re-applies the saved offset until a
  // genuine input gesture. Test user-controlled scroll, not a competing
  // programmatic write inside that guard's 450ms restoration window.
  await page.keyboard.press("PageDown");
  await last.scrollIntoViewIfNeeded();
  await screen.evaluate(el=>{el.scrollTop=el.scrollHeight;return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  const bounds=await last.evaluate(el=>({bottom:el.getBoundingClientRect().bottom,dock:document.querySelector("#dock .cap").getBoundingClientRect().top}));
  assert(bounds.bottom<=bounds.dock+1,"Last cover can scroll above floating dock: "+JSON.stringify(bounds));
  assert.deepEqual(errors,[]);
  console.log(engine,width,"PASS Library 2.0 responsive geometry, exact original art source, both densities, search/pagination, no history pollution, dock clearance");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
