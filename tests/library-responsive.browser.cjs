const assert=require("node:assert/strict");
const path=require("node:path");
const layoutTargets=require("./support/responsive-layout-targets.cjs").loadTargets();
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {fixtureNetworkLifecycle}=require("./support/fixture-network-lifecycle.cjs");
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium";
const width=Number(process.env.EVERCRAFT_QA_WIDTH||390);
// The preceding fixture is deliberately unscored. Exercise the actual
// rendered cover metadata geometry with the reported three-chip values, not
// a price-only row. Policy provenance/persistence are separately unit-tested.
async function installStatGeometryFixture(tile){
 await tile.evaluate(el=>{
  const meta=el.querySelector(".dt-meta"),count=meta.querySelector(".dt-compact-count");
  meta.innerHTML='<span class="chip" data-deck-bracket="last" title="Bracket 4 · Last verified" aria-label="Bracket 4 · Last verified">Bracket <b class="n">4</b></span><span class="chip" data-deck-score><b class="n">75.8</b> EverCraft Score</span><span class="chip"><b class="n">$1,235.08</b></span>';
  if(count)meta.append(count);
 });
}
async function assertStatStrip(tile){
 const result=await tile.evaluate(el=>{
  const meta=el.querySelector(".dt-meta"),children=[...meta.children].filter(node=>node.getClientRects().length&&getComputedStyle(node).display!=="none"),boxes=children.map(node=>node.getBoundingClientRect());
  const row=meta.getBoundingClientRect(),menu=el.querySelector(".dt-more").getBoundingClientRect();
  const overlap=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
  return {width:innerWidth,collisions:el.closest('[data-library-layout]')?.dataset.libraryLayout==='list'&&(
 boxes.some(b=>['.deck-tile-art','.dt-txt h2','.dt-cr','.dt-more'].some(sel=>{const n=el.querySelector(sel);return n&&overlap(b,n.getBoundingClientRect());}))||
 boxes.some((b,i)=>boxes.slice(i+1).some(c=>overlap(b,c)))||
 boxes.some(b=>{const r=el.getBoundingClientRect();return b.left<r.left||b.right>r.right;})),
 texts:children.map(node=>node.textContent),tops:boxes.map(b=>b.top),bottoms:boxes.map(b=>b.bottom),
   mode:el.closest('[data-library-layout]')?.dataset.libraryLayout||'home',rowWidth:row.width,chipWidths:boxes.map(b=>b.width),fontSizes:children.map(node=>[getComputedStyle(node).fontSize,getComputedStyle(node.querySelector('b')).fontSize]),entire:boxes.every(b=>b.left>=row.left-1&&b.right<=row.right+1),overflow:meta.scrollWidth>meta.clientWidth+1,
   menu:boxes.some(b=>overlap(b,menu)),line:getComputedStyle(children[0].querySelector("b")).textDecorationLine};
 });
 if(result.mode==="list"){
  assert.equal(result.texts.length,1,"Compact count is the sole visible chip");
  assert.match(result.texts[0],/^\d+ \/ 100(?: · Draft)?$/);
 }else{
  assert.deepEqual(result.texts,["Bracket 4","75.8 EverCraft Score","$1,235.08"]);
  assert(Math.max(...result.tops)-Math.min(...result.tops)<=1&&Math.max(...result.bottoms)-Math.min(...result.bottoms)<=1,"Gallery/Home stats stay on the same line: "+JSON.stringify(result));
 }
 assert(!result.collisions,"Library stats never overlap artwork, title, credit, menu, or each other: "+JSON.stringify(result));
 assert(result.entire&&!result.overflow&&!result.menu&&result.line==="none","No clipped/wrapped stats or dotted artifact: "+JSON.stringify(result));
}

/* Protect the owner's compact centered layout without weakening the existing
   same-line stat, touch-target, art, title and navigation assertions. */
async function assertCompactCenter(tile){
 const g=await tile.evaluate(el=>{
  const rect=node=>node.getBoundingClientRect(),midY=r=>(r.top+r.bottom)/2,midX=r=>(r.left+r.right)/2;
  const art=rect(el.querySelector(".deck-tile-art")),menu=rect(el.querySelector(".dt-more")),t=el.querySelector(".dt-txt"),copy=rect(t),meta=el.querySelector(".dt-meta"),row=rect(meta);
  const extras=[el.querySelector(".dt-cr")].filter(node=>node&&getComputedStyle(node).display!=="none").map(rect);
  const r=rect(el),chips=[...meta.children].filter(node=>node.matches(".chip")&&node.getClientRects().length).map(rect);
  const flags=el.querySelector(".dt-flags"),badges=[...flags.children],flagBox=rect(flags);
  const intersects=(a,b)=>a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1;
  const pin=flags.querySelector(".pin-tag"),last=flags.querySelector(".lo-tag");
  const compactNarrowAssessment=false;
  const visible=chips.length>0&&meta.scrollWidth<=meta.clientWidth+1;
  return {compactNarrowAssessment,artCenter:Math.abs(midY(art)-midY(r)),menuCenter:Math.abs(midY(menu)-midY(art)),
    // The credit is deliberately anchored lower; the main copy retains the previous centered slot.
    groupCenter:Math.abs((copy.top+copy.bottom+(extras.length?16.85:0))/2-midY(art)),
    creditBottom:extras.length?r.bottom-extras[0].bottom:null,creditGap:extras.length?extras[0].top-copy.bottom:null,
    creditMenuOverlap:extras.some(b=>intersects(b,menu)),
    textAlign:getComputedStyle(t).textAlign,commanderAlign:getComputedStyle(t.querySelector(".dt-commander")).justifyContent,
    creditAlign:el.querySelector(".dt-cr")?getComputedStyle(el.querySelector(".dt-cr")).textAlign:null,
    chipCenter:visible?Math.abs((chips[0].left+chips[chips.length-1].right)/2-midX(row)):null,
    creditCenter:extras.length?Math.abs(midX(extras[0])-midX(copy)):null,
    flags:{count:badges.length,hidden:getComputedStyle(flags).display==="none",top:flagBox.top-r.top,right:r.right-flagBox.right,
      overlap:badges.some(b=>[art,copy,menu,...extras].some(target=>intersects(rect(b),target))),pinCenter:pin?Math.abs(midX(rect(pin))-midX(menu)):null,
      badgesFit:badges.every(b=>rect(b).left>=flagBox.left-1&&rect(b).right<=flagBox.right+1&&rect(b).top>=r.top+2),
      badgeOverlap:badges.some(b=>[art,copy,menu,...extras].some(target=>intersects(rect(b),target))),
      pinTop:pin?Math.abs(rect(pin).top-flagBox.top):null,
      lastOffset:last?flagBox.top-rect(last).top:null,lastClearance:last?rect(last).top-menu.bottom:null,
      lastOnly:!!last&&!pin,lastMenuRail:last?Math.abs(midX(rect(last))-midX(menu)):null,
      statusOnly:getComputedStyle(flags).pointerEvents==="none"}};
 });
 assert.equal(g.textAlign,"center");assert.equal(g.commanderAlign,"center");
 if(g.creditAlign)assert.equal(g.creditAlign,"center");
 if(g.creditBottom!==null)assert(Math.abs(g.creditBottom-layoutTargets.compactCreditBottom)<=1&&g.creditGap>=1&&!g.creditMenuOverlap,"Credit is centered horizontally and stays at its configured bottom inset without touching the stats or menu: "+JSON.stringify(g));
 assert(g.artCenter<=1.5,"Artwork aligned within its compact tile: "+JSON.stringify(g));
 if(g.flags.count){
  assert(!g.flags.hidden&&g.flags.statusOnly&&g.flags.badgesFit&&!g.flags.overlap&&g.flags.top>=0&&g.flags.top<=13&&g.flags.right>=0&&g.flags.right<=3,
    "Status badges fit the top-right corner without overlapping the art, copy, menu or credit: "+JSON.stringify(g));
  assert(!g.flags.badgeOverlap,"Actual status badges do not touch the deck content or options: "+JSON.stringify(g));
  if(g.flags.pinCenter!==null)assert(g.flags.pinCenter<=2&&g.flags.pinTop<=1,"Pin keeps its original upper-right centerline and vertical position: "+JSON.stringify(g));
  if(g.flags.lastOffset!==null){
    if(g.flags.lastOnly)assert(g.flags.lastMenuRail<=5.5,"Standalone Last opened stays above the options rail with clearance from the card edge and without changing the compact row height: "+JSON.stringify(g));
    else assert(g.flags.lastClearance>=1&&g.flags.lastMenuRail<=2,"Pinned Last opened stays below the unchanged menu rail: "+JSON.stringify(g));
  }
 }else assert(g.flags.hidden,"No empty status element on unflagged decks");
 if(g.chipCenter!==null)assert(g.chipCenter<=1.5,"Fitting chip group stays horizontally centered: "+JSON.stringify(g));
 if(!g.compactNarrowAssessment){
  assert(g.menuCenter<=1.5&&g.groupCenter<=1.5,"Menu and original copy slot centered on artwork: "+JSON.stringify(g));
  if(g.creditCenter!==null)assert(g.creditCenter<=1.5,"Credit shares copy alignment: "+JSON.stringify(g));
 }
}

(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());let browser;
 try{browser=await(engine==="webkit"?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));}
 catch(error){await host.close();throw error;}
 try{
  const context=await browser.newContext({...width<1024?devices[engine==="webkit"?"iPhone 13":"Pixel 7"]:{},viewport:{width,height:width>=650?950:844},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"});
  if(process.env.EVERCRAFT_NAV_INSTALLED==="1")await context.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  const network=fixtureNetworkLifecycle(context);
  await useLocalLibrary(context,"Responsive fixture");
  let collectionResponses=0;
  // Deterministic geometry-only image fixture. Contents do NOT certify catalog art correctness.
  await context.route(url=>url.origin!==new URL(host.base).origin,network.wrap(r=>{
    const req=r.request(),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    // The optional refresh is unrelated to control geometry. Serve the exact
    // bundled snapshot as a valid no-new-version response, rather than an
    // artificial 503/CORS failure racing a document reload in WebKit.
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json"){
      return r.fulfill({status:200,contentType:"application/json",headers:cors,path:path.join(process.cwd(),"data/commander-artwork.json")});
    }
    // Decklist and Home can queue background card/price lookups during this
    // geometry journey. Return the provider's valid empty collection instead
    // of forcing a transient 503 retry across a document replacement in WebKit.
    // This neither supplies fake prices nor ignores CORS/page errors; actual
    // provider success/failure and price semantics have their own tests.
    if(req.method()==="POST"&&req.url()==="https://api.scryfall.com/cards/collection"){
      const {identifiers}=req.postDataJSON();
      assert(Array.isArray(identifiers)&&identifiers.length>0&&identifiers.length<=75,"Valid bounded collection request");
      collectionResponses++;
      return r.fulfill({status:200,headers:cors,json:{object:"list",data:[],not_found:identifiers}});
    }
    if(req.resourceType()==="image"&&req.url().includes("cards.scryfall.io/")){
      return r.fulfill({status:200,contentType:"image/webp",headers:cors,path:path.join(process.cwd(),"img/ghoulcaller-gisa-art.webp")});
    }
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
  }));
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
    state.decks[id]={...template,id,kind:"custom",name:i===0?"An exceptionally long commander deck title with multiple words":"Responsive fixture "+String(i).padStart(2,"0"),opened:i===0?Date.now()+1000:i+1,created:i+1,runs:[]};
   }
   state.pins=["responsive-library-0","responsive-library-1"];localStorage.ec5=JSON.stringify(state);
  });
  // Do not cancel in-flight synthetic collection/artwork requests during a
  // full-document replacement. The existing exact pageerror guard still
  // applies, and a request that does not settle fails the fixture.
  await network.waitForQuiet();
  await page.goto(host.base+"?responsive-fixture#/decks");
  const screen=page.locator("main.decks-screen"),first=page.locator("#dlist .library-cover").first(),search=page.getByRole("searchbox",{name:"Search decks"});
  await first.waitFor();await page.locator(".library-original-art img").evaluate(el=>el.decode());await page.evaluate(()=>document.fonts.ready);
  // Shared tonal chrome: actual computed styles, not just source selectors.
  const controls=await screen.evaluate(root=>{
   const inspect=el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return {fill:s.backgroundColor,stroke:s.borderTopColor,shadow:s.boxShadow,w:r.width,h:r.height,top:r.top,bottom:r.bottom}};
   const sw=root.querySelector(".library-layout-switch"),search=root.querySelector(".library-search"),sort=root.querySelector(".sortsel"),create=root.querySelector(".deck-create"),mast=root.querySelector(".deck-masthead");
   const input=search.querySelector("input[type=search]"),inputStyle=getComputedStyle(input),canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   ctx.font=`${inputStyle.fontWeight} ${inputStyle.fontSize} ${inputStyle.fontFamily}`;
   const textRoom=input.clientWidth-parseFloat(inputStyle.paddingLeft)-parseFloat(inputStyle.paddingRight);
   return {narrow:{searchInset:parseFloat(getComputedStyle(search).paddingInlineStart),sortInset:parseFloat(getComputedStyle(sort).paddingInlineStart),gap:parseFloat(getComputedStyle(root.querySelector(".libtools")).gap),textRoom,labelWidth:ctx.measureText(input.placeholder).width},sw:inspect(sw),states:[...sw.querySelectorAll("button")].map(b=>({pressed:b.getAttribute("aria-pressed"),...inspect(b)})),search:inspect(search),sort:inspect(sort),create:inspect(create),mastBorder:getComputedStyle(mast).borderBottomColor,overflow:mast.scrollWidth>mast.clientWidth+1};
  });
  const tonal="rgb(31, 31, 31)",track="rgb(21, 21, 21)",clear="rgba(0, 0, 0, 0)",rim="rgba(255, 255, 255, 0.08)";
  for(const key of ["search","sort","create"]){
   assert.equal(controls[key].fill,tonal,key+" uses the approved tonal surface");
   assert.equal(controls[key].stroke,clear,key+" has no decorative outer stroke");
   assert(controls[key].h>=44,key+" retains its touch target");
  }
  assert.equal(controls.sw.fill,track,"sw uses the recessed dark glass track");
  assert.equal(controls.sw.stroke,rim,"sw keeps the light glass rim");
  assert(controls.sw.h>=44,"sw retains its touch target");
  assert.equal(controls.mastBorder,clear);
  assert(!controls.overflow,JSON.stringify(controls));
  if(width<=340){
   assert.equal(controls.narrow.searchInset,layoutTargets.libraryNarrowSearchInset);assert.equal(controls.narrow.sortInset,layoutTargets.libraryNarrowSortInset);assert.equal(controls.narrow.gap,layoutTargets.libraryNarrowControlsGap);
   assert(controls.narrow.textRoom>=controls.narrow.labelWidth-1,"The native search field has room for its entire prompt: "+JSON.stringify(controls.narrow));
  }
  for(const item of controls.states){
   assert(item.w>=44&&item.h>=44);
   assert.equal(item.fill,clear);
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
  for(const row of rows){assert.equal(row.fill,tonal);assert.equal(row.stroke,clear);assert(row.h>=58&&!row.overflow);assert.deepEqual(row.icon,[layoutTargets.libraryCreateIconPx,layoutTargets.libraryCreateIconPx]);assert(Math.abs(row.x-rows[0].x)<=1&&Math.abs(row.w-rows[0].w)<=1);}
  if(process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN+"-new-deck.png",scale:"css"});
  await newSheet.getByRole("button",{name:"Close New Deck"}).click();
  await newSheet.waitFor({state:"hidden"});
  const defaultMode="gallery";
  assert.equal(await screen.getAttribute("data-library-layout"),defaultMode);
  const initialHistory=await page.evaluate(()=>history.length);
  const firstNode=await first.elementHandle(),artSrc=await first.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src");
  const modes=["gallery","list"];
  await installStatGeometryFixture(first);
  let galleryIdentity, galleryMetrics;
  for(const mode of modes){
   const button=page.getByRole("button",{name:mode==="gallery"?"Gallery view":"List view",exact:true});
   await button.click();
   assert.equal(await button.getAttribute("aria-pressed"),"true");
   assert.equal(await first.evaluate((el,node)=>el===node,firstNode),true,"Layout switch reuses original card DOM");
   assert.equal(await first.locator(".deck-tile-art img:not([hidden])").first().getAttribute("src"),artSrc);
   await page.evaluate(()=>new Promise(requestAnimationFrame));
   await assertStatStrip(first);
   if(mode==="list"){
     assert.equal(await first.locator(".dt-flags>.lo-tag").innerText(),"Last opened");
     assert.equal(await first.locator(".dt-flags>.pin-tag").getAttribute("aria-label"),"Pinned");
     await assertCompactCenter(first);
     const pinOnly=page.locator("#dt-responsive-library-1");
     assert.equal(await pinOnly.locator(".dt-flags>.pin-tag").count(),1);
     assert.equal(await pinOnly.locator(".dt-flags>.lo-tag").count(),0);
     await assertCompactCenter(pinOnly);
     const unflagged=page.locator("#dlist .library-cover").filter({has:page.locator(".dt-flags:empty")}).first();
     await unflagged.waitFor();
     assert.equal(await unflagged.locator(".dt-flags>*").count(),0);
     await assertCompactCenter(unflagged);
     // Exercise the same rendered status-only markup with Last opened alone.
     const pin=await first.locator(".dt-flags>.pin-tag").elementHandle();
     await pin.evaluate(el=>el.remove());
     await assertCompactCenter(first);
     await first.locator(".dt-flags").evaluate((el,node)=>el.append(node),pin);
   }
   const geometry=await screen.evaluate(root=>{
    const box=e=>e.getBoundingClientRect(),tile=root.querySelector(".library-cover"),a=box(tile.querySelector(".deck-tile-art")),t=box(tile.querySelector(".dt-txt")),m=box(tile.querySelector(".dt-more")),r=box(root);
    const title=tile.querySelector("h2"),range=document.createRange();range.selectNodeContents(title);const rawText=range.getBoundingClientRect(),titleBox=box(title),titleStyle=getComputedStyle(title);
     // Clamped text beyond the visible title is not painted; still check the visible portion.
     const hide=(titleStyle.overflowY==="hidden"||titleStyle.overflowY==="clip")&&titleStyle.webkitLineClamp!=="none";
     const text=hide?{left:Math.max(rawText.left,titleBox.left),right:Math.min(rawText.right,titleBox.right),top:Math.max(rawText.top,titleBox.top),bottom:Math.min(rawText.bottom,titleBox.bottom)}:rawText,meta=box(tile.querySelector(".dt-meta"));
    const overlap=(x,y)=>x.left<y.right-1&&x.right>y.left+1&&x.top<y.bottom-1&&x.bottom>y.top+1;
    return {columns:getComputedStyle(root.querySelector("#dlist")).gridTemplateColumns.split(" ").length,
      radius:getComputedStyle(tile).borderTopLeftRadius, titleSize:getComputedStyle(title).fontSize, weight:getComputedStyle(title).fontWeight, artWidth:a.width, tileWidth:box(tile).width, artPosition:getComputedStyle(tile.querySelector(".deck-tile-art")).position, color:getComputedStyle(tile.querySelector(".dt-commander")).color, screenWidth:r.width,titleClamped:getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="none"&&getComputedStyle(tile.querySelector("h2")).webkitLineClamp!=="",artTitleOverlap:overlap(a,t),menuTitleOverlap:overlap(m,box(tile.querySelector("h2"))),
      titleTextVisible:text.bottom<=box(title).bottom+1&&text.top>=box(title).top-1,titleMetaOverlap:overlap(text,meta),
      over:root.scrollWidth>root.clientWidth+1||tile.scrollWidth>tile.clientWidth+1,
      menu:[m.width,m.height],border:getComputedStyle(tile).borderTopColor,artHeight:a.height,tileHeight:box(tile).height,flagsOverlap:[...tile.querySelectorAll(".dt-flags>*")].some(n=>overlap(m,box(n))),creditMenuOverlap:overlap(m,box(tile.querySelector(".dt-cr"))),titleLineHeight:getComputedStyle(title).lineHeight,metaText:tile.querySelector(".dt-meta").innerText,commanderText:tile.querySelector(".dt-commander").textContent,creditText:tile.querySelector(".dt-cr").textContent,banner:root.querySelector(".library-original-art img").currentSrc};
   });
   assert.equal(geometry.columns,mode==="gallery"?width>=1000?3:width>=650?2:1:width>=1000?2:1);
   // Owner-approved compact list: two title lines below 360px, otherwise one. Gallery keeps two.
   const titleLines=mode==="list"?(width<=359?2:1):2;
   const clampedTitle=await first.locator(".dt-txt h2").evaluate((el,lines)=>{const c=getComputedStyle(el);return c.webkitLineClamp===String(lines)&&el.getBoundingClientRect().height<=parseFloat(c.lineHeight)*lines+1;},titleLines);
   assert(!geometry.over&&clampedTitle&&(mode==="gallery"||!geometry.artTitleOverlap)&&!geometry.menuTitleOverlap&&!geometry.titleMetaOverlap,JSON.stringify(geometry));
   assert(geometry.menu.every(n=>n>=44));
   const density=await screen.evaluate(root=>{
     const b=e=>e.getBoundingClientRect(),grid=root.querySelector("#dlist"),tile=grid.querySelector(".library-cover"),heading=grid.querySelector(".vh2"),search=root.querySelector(".library-search"),style=getComputedStyle(grid);
     return {ratio:getComputedStyle(tile,"::before").aspectRatio,gap:parseFloat(style.rowGap),tileHeight:b(tile).height,tileWidth:b(tile).width,headingAlignment:heading?Math.abs(b(heading).left-b(tile).left):0,searchAlignment:Math.abs(b(search).left-b(tile).left),inset:parseFloat(style.paddingLeft),creditGap:b(tile.querySelector(".dt-cr")).top-b(tile.querySelector(".dt-meta")).bottom};
   });
   assert(density.headingAlignment<=1&&density.searchAlignment<=1,JSON.stringify(density));
   if(width<650)assert(density.gap===(mode==="gallery"?layoutTargets.libraryGalleryGap:layoutTargets.libraryCompactGap)&&density.inset===layoutTargets.libraryInset,JSON.stringify(density));
   if(mode==="gallery"){assert.equal(density.ratio,"16 / 9");assert(density.creditGap>=-1,JSON.stringify(density));}
   assert.equal(geometry.radius,layoutTargets.coverRadiusPx+"px","retain the configured shared cover radius");
   if(mode==="gallery")assert.equal(geometry.titleSize,layoutTargets.libraryGalleryTitleFontPx+"px","Gallery titles use the configured shared title token");
   else assert.equal(geometry.titleSize,layoutTargets.libraryCompactTitleFontPx+"px","Compact titles use the configured shared title token");
   assert.equal(geometry.weight,"600");
   if(mode==="gallery")assert(geometry.artWidth>=geometry.tileWidth-2&&geometry.artPosition==="absolute","Gallery uses the original full-bleed art viewport");
   else {
     // Owner-authorized Vincent compact: every row shares the original ordinary art lane.
     const expectedPinned=width<=359?52:Math.max(68,Math.min(84,width*.21));
     assert(Math.abs(geometry.artWidth-expectedPinned)<=1&&Math.abs(geometry.artWidth-geometry.artHeight)<=1&&geometry.artPosition==="relative","Pinned compact has the same exact square art lane: "+JSON.stringify(geometry));
     const ordinary=await page.locator("#dlist>.library-cover").filter({has:page.locator(".dt-flags:empty")}).first().evaluate(tile=>{
      const art=tile.querySelector(".deck-tile-art"),r=art.getBoundingClientRect();
      return {width:r.width,height:r.height,position:getComputedStyle(art).position};
     });
     assert((width<=359?ordinary.width===52:ordinary.width>=67)&&ordinary.width<=85&&Math.abs(ordinary.width-ordinary.height)<=1&&ordinary.position==="relative","Ordinary compact retains the protected square art lane: "+JSON.stringify(ordinary));
     assert(Math.abs(geometry.artWidth-ordinary.width)<=1,"Pinned and ordinary compact artwork has equal size");
     assert(!geometry.flagsOverlap&&!geometry.creditMenuOverlap,"Artist/flags never overlap the 44px menu: "+JSON.stringify(geometry));
     assert.deepEqual([geometry.color,geometry.border,geometry.commanderText,geometry.creditText],galleryIdentity,"Both layouts retain exactly the same identity, metadata, credit and artwork");
     if(width<650)assert(geometry.tileHeight<galleryMetrics.tileHeight,"Compact should be denser than Gallery on the same phone-size record: "+JSON.stringify({compact:geometry.tileHeight,gallery:galleryMetrics.tileHeight,width}));
   }
   if(mode==="gallery"){
     galleryIdentity=[geometry.color,geometry.border,geometry.commanderText,geometry.creditText];
     galleryMetrics=geometry;
   }
   assert.match(geometry.banner,/golden-athenaeum-(888|1290|1674)\.webp$/);
   if(width>=650)assert(geometry.screenWidth>=Math.min(width,1120)-3,"Use available tablet and desktop width");
   if(process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN)await page.screenshot({path:process.env.EVERCRAFT_LIBRARY_RESPONSIVE_SCREEN+"-"+mode+".png",scale:"css"});
  }
  // Real Home route: compare the same pinned/last-opened record before searching.
  await page.locator('#dock a[href="#/home"]').click();
  const homeTile=page.locator(".home-resume-tile#dt-responsive-library-0");
  await homeTile.waitFor();
  await installStatGeometryFixture(homeTile);await assertStatStrip(homeTile);
  const homeGeometry=await homeTile.evaluate(tile=>{
    const b=e=>e.getBoundingClientRect(),title=tile.querySelector("h2"),art=tile.querySelector(".deck-tile-art");
    return {ratio:getComputedStyle(tile,"::before").aspectRatio,radius:getComputedStyle(tile).borderTopLeftRadius,titleSize:getComputedStyle(title).fontSize,titleLineHeight:getComputedStyle(title).lineHeight,artWidth:b(art).width,artHeight:b(art).height,tileWidth:b(tile).width,tileHeight:b(tile).height,color:getComputedStyle(tile.querySelector(".dt-commander")).color,border:getComputedStyle(tile).borderTopColor};
  });
  assert.equal(homeGeometry.ratio,"16 / 9");assert.equal(homeGeometry.radius,galleryMetrics.radius);
  assert.equal(homeGeometry.titleSize,galleryMetrics.titleSize);assert.equal(homeGeometry.titleLineHeight,galleryMetrics.titleLineHeight);
  assert.equal(homeGeometry.color,galleryMetrics.color);assert.equal(homeGeometry.border,galleryMetrics.border);
  if(width<650&&Math.abs(homeGeometry.tileWidth-galleryMetrics.tileWidth)<=2){
    assert(Math.abs(homeGeometry.tileHeight-galleryMetrics.tileHeight)<=3,"The default Gallery matches the same Home Last Opened card height: "+JSON.stringify({homeGeometry,galleryMetrics}));
    assert(Math.abs(homeGeometry.artHeight-galleryMetrics.artHeight)<=3,"The Gallery uses the same full-bleed art viewport");
  }
  await page.locator('#dock a[href="#/decks"]').click();await search.waitFor();
  assert.equal(await screen.getAttribute("data-library-layout"),"list","The compact selection survives the Home visit");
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
  await network.waitForQuiet();
  await context.close(); // retain pageerror observer through disposal
  assert.deepEqual(errors,[]);
  console.log("LIBRARY_COLLECTION_FIXTURE",JSON.stringify({engine,width,collectionResponses}));
  console.log(engine,width,"PASS Library 2.0 responsive geometry, exact original art source, both densities, search/pagination, no history pollution, dock clearance");
 }finally{await browser.close();await host.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
