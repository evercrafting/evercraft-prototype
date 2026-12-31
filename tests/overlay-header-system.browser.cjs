const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const serverTransform=(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes;
const visible=(target)=>target.waitFor({state:"visible"});
async function chromeGeometry(dialog,expected){
 await visible(dialog);
 await dialog.evaluate(el=>Promise.all(el.getAnimations().map(animation=>animation.finished.catch(()=>{}))));
 const data=await dialog.evaluate((surface)=>{
  const chrome=surface.querySelector(".ec-sheet-chrome"),grip=chrome.querySelector(".ec-pull-row"),content=surface.querySelector(".sheet-scroll,.discovery-selector-scroll");
  const title=chrome.querySelector(".pk-head h1,.pk-head h2,.pk-head h3");
  const close=chrome.querySelector('button[data-a="closesheet"]:last-child,button[aria-label="Close deck selection"]');
  const r=el=>el?.getBoundingClientRect().toJSON();
  const g=getComputedStyle(grip,"::before");
  return {grip:r(grip),head:r(chrome),title:r(title),close:r(close),closeTarget:close?[close.offsetWidth,close.offsetHeight]:null,content:r(content),gripX:parseFloat(g.width),gripY:parseFloat(g.height),
    ink:getComputedStyle(close||grip).filter,width:surface.getBoundingClientRect().width,overflow:surface.scrollWidth>surface.clientWidth,
    t:title?.textContent};
 });
 if(expected)assert.match(data.t,expected);
 assert(!data.overflow,JSON.stringify(data));
 assert.equal(data.ink,"none");
 assert.equal(data.gripX,36);assert.equal(data.gripY,4);
 assert(Math.abs(data.grip.x+data.grip.width/2-data.head.x-data.head.width/2)<1,JSON.stringify(data));
 if(data.title)assert(data.title.top>=data.grip.bottom-1,JSON.stringify(data));
 if(data.close){
   assert(data.close.top>=data.grip.bottom-1&&data.close.right<=data.head.right+1&&data.closeTarget.every(size=>size>=44),JSON.stringify(data));
 }
 assert(data.head.bottom<=data.content.top+1,JSON.stringify(data));
 return data;
}
// Compare actual high-DPR edge/core pixels with the same foreground over solid chrome.
async function sharpAgainstSolid(surface,label,select){
 await surface.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{}))));
 const checks=await surface.evaluate((el,select)=>{
  const nodes=[...el.querySelectorAll(select)].filter(node=>node.getClientRects().length);
  const observations=[];
  for(const node of nodes)for(let ancestor=node;ancestor&&ancestor!==document.body;ancestor=ancestor.parentElement){
    const style=getComputedStyle(ancestor);
    if(style.filter!=="none"||style.backdropFilter!=="none"||style.opacity!=="1"||
      style.willChange.includes("filter")||style.transform!=="none")observations.push({tag:ancestor.tagName,class:ancestor.className.baseVal??ancestor.className,filter:style.filter,backdrop:style.backdropFilter,opacity:style.opacity,transform:style.transform,willChange:style.willChange});
  }
  return {observations};
 },select);
 assert.deepEqual(checks.observations,[],label+" foreground/ancestor compositing effects");
 const controls=surface.locator(select), first=controls.first();
 const current=await first.screenshot({animations:"disabled",scale:"device"});
 const style=await surface.page().addStyleTag({content:`[data-qa-solid]::before{background:#181818!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}`});
 await surface.evaluate(el=>{el.dataset.qaSolid="1"});
 const solid=await first.screenshot({animations:"disabled",scale:"device"});
 await surface.evaluate(el=>{delete el.dataset.qaSolid});await style.evaluate(el=>el.remove());
 const a=PNG.sync.read(current),b=PNG.sync.read(solid);
 assert.equal(a.width,b.width);assert.equal(a.height,b.height);
 const core=img=>new Set(Array.from({length:img.data.length/4},(_,i)=>i).filter(i=>{const offset=i*4;return img.data[offset]>226&&img.data[offset+1]>220&&img.data[offset+2]>210}));
 const A=core(a),B=core(b),shared=[...A].filter(p=>B.has(p)).length;
 assert(A.size>60&&shared/Math.max(A.size,B.size)>.96,`${label}: ${shared}/${A.size}/${B.size} matching bright glyph core pixels`);
 console.log(label,"foreground core",shared+"/"+Math.max(A.size,B.size));
 if(process.env.EVERCRAFT_OVERLAY_SHOTS){
   const base=path.join(process.env.EVERCRAFT_OVERLAY_SHOTS,label.replace(/[^a-z0-9-]/gi,"-"));
   fs.writeFileSync(base+"-glass.png",current);fs.writeFileSync(base+"-solid.png",solid);
 }
}
async function touchPull(grip,dy,cancel=false){
 await grip.evaluate((el,{dy,cancel})=>{
  const {left,top,width,height}=el.getBoundingClientRect(),x=left+width/2,y=top+height/2;
  const type=(name,offset)=>{
   const point={identifier:22,clientX:x,clientY:y+offset,target:el};
   let event;
   try{
    const touch=new Touch(point);
    event=new TouchEvent(name,{bubbles:true,cancelable:true,touches:name==="touchend"||name==="touchcancel"?[]:[touch],changedTouches:[touch]});
   }catch{
    event=new Event(name,{bubbles:true,cancelable:true});
    Object.defineProperties(event,{touches:{value:name==="touchend"||name==="touchcancel"?[]:[point]},changedTouches:{value:[point]}});
   }
   el.dispatchEvent(event);
  }
  type("touchstart",0);type("touchmove",dy*.55);type("touchmove",dy);type(cancel?"touchcancel":"touchend",dy);
 },{dy,cancel});
}
async function run(server,engine,width){
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
 try{
  const ctx=await browser.newContext({...devices[engine===webkit?"iPhone 13":"Pixel 7"],viewport:{width,height:800},serviceWorkers:"block",
    reducedMotion:width===320?"reduce":"no-preference"});
  await useLocalLibrary(ctx,"Overlay QA");
  const fixtures=process.env.EVERCRAFT_OVERLAY_ART;
  const records=fixtures?fs.readdirSync(fixtures).filter(name=>name.endsWith(".json")).map(name=>JSON.parse(fs.readFileSync(path.join(fixtures,name),"utf8"))):[];
  await ctx.route(u=>u.origin!==new URL(server.base).origin,r=>{
    const url=new URL(r.request().url());
    if(url.hostname==="api.scryfall.com"&&url.pathname==="/cards/collection"&&fixtures){
      const ids=r.request().postDataJSON().identifiers||[];
      const data=records.filter(card=>ids.some(({name,id})=>name===card.name||id===card.id));
      return r.fulfill({json:{object:"list",data,not_found:ids.filter(({name,id})=>!data.some(card=>name===card.name||id===card.id)),has_more:false}});
    }
    const found=url.hostname==="cards.scryfall.io"&&url.pathname.match(/\/(large|normal)\/.+(\b[0-9a-f]{8}-[0-9a-f-]{27,})\.jpg$/i);
    if(found&&fixtures&&fs.existsSync(path.join(fixtures,found[2]+"-"+found[1]+".jpg")))return r.fulfill({path:path.join(fixtures,found[2]+"-"+found[1]+".jpg")});
    return r.abort();
  });
  const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(22000);
  const saved=()=>page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa.cards));
  await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
  const bell=page.locator(".notify-bell");
  await bell.tap();
  const notices=page.locator(".notification-sheet");
  await chromeGeometry(notices,/Notifications/);
  await sharpAgainstSolid(notices,engine.name()+"-"+width+"-Notifications",".notify-header h3");
  await touchPull(notices.locator(".ec-pull-row"),18,true);
  await visible(notices);
  await touchPull(notices.locator(".ec-pull-row"),119);
  await notices.waitFor({state:"detached"});
  assert(await bell.evaluate(e=>e===document.activeElement));

  await page.goto(server.base+"#/cards",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:/Advanced filters/}).tap();
  const filters=page.locator(".directory-filter-sheet");
  await chromeGeometry(filters,/Advanced filters/);
  await sharpAgainstSolid(filters,engine.name()+"-"+width+"-Filters",".pk-head h3");
  await filters.getByText("More filters",{exact:true}).tap();
  const head=await chromeGeometry(filters,/Advanced filters/);
  const scroll=await filters.locator(".sheet-scroll").evaluate(el=>{el.scrollTop=640;return el.scrollTop});
  if(scroll>0)assert.equal((await chromeGeometry(filters,/Advanced filters/)).head.y,head.head.y);
  await filters.getByRole("button",{name:"Close",exact:true}).tap();
  await filters.waitFor({state:"detached"});

  await page.goto(server.base+"#/list/gisa",{waitUntil:"domcontentloaded"});
  const add=page.getByRole("button",{name:"Add Cards",exact:true}),before=await saved();
  await visible(add);
  const paint=await add.evaluate(el=>{const r=el.getBoundingClientRect();return {top:r.top,height:r.height,paint:getComputedStyle(el).backgroundColor,nextTop:el.previousElementSibling.getBoundingClientRect().top}});
  assert.equal(paint.paint,"rgb(31, 31, 31)");
  assert(paint.height>=44&&Math.abs(paint.top-paint.nextTop)<1,JSON.stringify(paint));
  await add.tap();
  const adder=page.locator(".adder");await visible(adder);
  await sharpAgainstSolid(adder.locator(".ad-back"),engine.name()+"-"+width+"-Add-Cards-back","svg");
  const addSearch=adder.locator('input[type="search"],input[placeholder]').first();
  await visible(addSearch);
  await page.goBack();
  await adder.waitFor({state:"detached"});
  assert.equal(await saved(),before);

  await page.goto(server.base+"#/analysis/gisa",{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:"Analyze deck",exact:true}).tap();
  await page.getByText("Analysis ready",{exact:false}).first().waitFor({timeout:50000});
  await page.locator('#capin').getByRole('link',{name:'Synergy',exact:true}).tap(); await page.waitForURL("**/#/synergy/*"); await page.evaluate(()=>{location.hash=location.hash.replace("#/synergy/","#/upgrades/")});
  const focus=page.getByRole("button",{name:"Preview swap",exact:true}).first();
  await focus.evaluate(el=>el.scrollIntoView({block:"center"}));
  await focus.tap();
  const preview=page.getByRole("dialog",{name:/Preview swap/i});
  await chromeGeometry(preview,/Preview swap/);
  assert(await preview.locator(".sheet-scroll").evaluate(el=>el.firstElementChild?.matches(".up-review-swaps,.up-review-issues")));
  assert.equal(await preview.locator(".up-card-pair .swap-side").count(),2);
  const cards=await preview.locator(".up-card-pair .swap-side button").evaluateAll(items=>items.map(el=>[el.clientWidth,el.clientHeight,getComputedStyle(el).filter]));
  assert(cards.every(([w,h,filter])=>w>=100&&Math.abs(w/h-488/680)<.06&&filter==="none"),JSON.stringify(cards));
  if(fixtures){
    const image=await preview.locator(".swap-side img").evaluateAll(async images=>{
      await Promise.all(images.map(image=>image.decode()));
      return images.map(image=>({src:image.currentSrc,width:image.naturalWidth,fx:getComputedStyle(image).filter}));
    });
    assert.equal(image.length,2,JSON.stringify(image));
    assert(image.every((row,index)=>row.src.includes(records.find(c=>c.name===(index?"Silversmote Ghoul":"Vindictive Lich")).id)&&row.width>=480&&row.fx==="none"),JSON.stringify(image));
  }
  await sharpAgainstSolid(preview,engine.name()+"-"+width+"-Preview",".up-sheet-head h3");
  if(process.env.EVERCRAFT_OVERLAY_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_OVERLAY_SHOTS,engine.name()+"-"+width+"-preview.png")});
  await preview.locator(".up-preview-details summary").tap();
  assert(await preview.getByText(/Exact printing and finish prices/).isVisible());
  assert(await preview.getByRole("button",{name:"Apply to draft"}).count());
  assert.equal(await saved(),before);
  await touchPull(preview.locator(".ec-pull-row"),115);
  await preview.waitFor({state:"detached"});
  assert(await focus.evaluate(el=>el===document.activeElement));
  assert.equal(await saved(),before);

  const synergies=page.getByRole("button",{name:"Browse all synergies",exact:true});
  await synergies.evaluate(el=>el.scrollIntoView({block:"center"}));
  await synergies.tap();
  const browse=page.locator(".upgrade-synergy-sheet");
  const normal=await chromeGeometry(browse,/Browse all synergies/i);
  await browse.locator(".up-sheet-head h3").evaluate(el=>{el.textContent="Browse all Synergies with a very long title that must wrap naturally and leave the dismiss control aligned"});
  const long=await chromeGeometry(browse,/very long title/);
  assert(Math.abs(long.grip.x-normal.grip.x)<1&&Math.abs(long.close.right-normal.close.right)<1);
  assert(long.title.height>normal.title.height);
  if(process.env.EVERCRAFT_OVERLAY_SHOTS)await page.screenshot({path:path.join(process.env.EVERCRAFT_OVERLAY_SHOTS,engine.name()+"-"+width+"-long.png")});
  await page.keyboard.press("Escape");
  await browse.waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log(engine.name(),width,"centered handle row, stationary scroll chrome, long title, touch pull/cancel, close/focus, graphite + Add Cards/back, Preview imagery/terms with unchanged saved deck PASS");
 }finally{await browser.close()}
}
(async()=>{
 const server=await serveHomeScreen(()=>process.cwd(),{transform:serverTransform});
 try{for(const engine of [chromium,webkit]){
  if(process.env.EVERCRAFT_QA_ENGINE&&engine.name()!==process.env.EVERCRAFT_QA_ENGINE)continue;
  for(const width of [320,390,430]){
   if(process.env.EVERCRAFT_QA_WIDTH&&width!==Number(process.env.EVERCRAFT_QA_WIDTH))continue;
   await run(server,engine,width);
  }
 }}finally{await server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
