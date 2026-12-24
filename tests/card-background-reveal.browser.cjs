const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");

(async()=>{
 const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
 const server=await serveHomeScreen(()=>path.resolve(__dirname,".."));
 let browser;
 try{
  browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  const profile=wk?"iPhone 13":"Pixel 7";
  const ctx=await browser.newContext({...devices[profile],serviceWorkers:"block"});
  await useLocalLibrary(ctx,"Card background QA");
  await ctx.route(url=>url.origin!==new URL(server.base).origin,route=>{
   return new URL(route.request().url()).hostname==="cards.scryfall.io"
    ?route.fulfill({path:path.resolve(__dirname,"../img/sol-ring.webp"),contentType:"image/webp"}):route.abort();
  });
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(18000);page.on("pageerror",e=>errors.push(e.message));
  const surfaces=[
   ...["grid","list"].map(layout=>({name:"Directory "+layout,hash:"#/cards",tab:"#directory-tab-upcoming",layout:'[data-a="cxlayout"][data-v="'+layout+'"]',tile:'[data-release-group="directory"] [data-cxpick]'})),
   ...["grid","list"].map(layout=>({name:"New Releases "+layout,hash:"#/new/previews",layout:'[data-a="magic-preview-layout"][data-v="'+layout+'"]',tile:'[data-release-group="previews"] [data-cxpick]'}))
  ];
  const paint=()=>page.evaluate(()=>{
   const sheet=document.querySelector(".cdsheet"),bg=sheet.previousElementSibling;
   const art=document.querySelector(".discovery-shared-flight"),card=sheet.querySelector("#cdimg");
   return {shade:+getComputedStyle(bg).opacity,blur:getComputedStyle(bg).backdropFilter||getComputedStyle(bg).webkitBackdropFilter,
    panelOpacity:+getComputedStyle(sheet).opacity,panelTop:sheet.getBoundingClientRect().top,
    cardTop:card.getBoundingClientRect().top,artTop:art?.getBoundingClientRect().top,
    artCount:document.querySelectorAll(".discovery-shared-flight").length,header:document.querySelector(".primary-header-frost")===window.headerBefore,
    dismissing:!!sheet.dataset.dismissing};
  });
  async function shot(){return PNG.sync.read(await page.screenshot({scale:"css"}));}
  function delta(a,b,rect){
   let sum=0,n=0;
   for(let y=Math.max(0,Math.ceil(rect.y+2));y<Math.min(a.height,b.height,Math.floor(rect.y+rect.height-2));y++)
    for(let x=Math.max(0,Math.ceil(rect.x));x<Math.min(a.width,b.width,Math.floor(rect.x+rect.width*.77));x++){
     for(let c=0;c<3;c++){sum+=Math.abs(a.data[4*(y*a.width+x)+c]-b.data[4*(y*b.width+x)+c]);n++;}
    }
   assert(n>100);return sum/n;
  }
  async function gesture(kind,offset){
   await page.evaluate(({kind,offset})=>{
    const grab=document.querySelector(".cdsheet .grab");
    if(kind==="touchstart"){
     const r=grab.getBoundingClientRect();window.pullPoint={x:r.left+r.width/2,y:r.top+r.height/2};
    }
    const point={identifier:17,clientX:window.pullPoint.x,clientY:window.pullPoint.y+offset};
    const event=new Event(kind,{bubbles:true,cancelable:true});
    Object.defineProperty(event,"touches",{value:kind==="touchend"||kind==="touchcancel"?[]:[point]});
    Object.defineProperty(event,"changedTouches",{value:[point]});grab.dispatchEvent(event);
   },{kind,offset});
  }
  for(const surface of surfaces){
   await page.goto(server.base+surface.hash,{waitUntil:"domcontentloaded"});
   if(surface.tab)await page.locator(surface.tab).tap();
   const control=page.locator(surface.layout);if(await control.getAttribute("aria-pressed")!=="true")await control.tap();
   const tile=page.locator(surface.tile).first();
   await page.waitForFunction(sel=>document.querySelector(sel+" img")?.naturalWidth,surface.tile);
   for(let attempt=0;;attempt++){
    try{await tile.scrollIntoViewIfNeeded();break;}catch(error){if(attempt>=3||!/not attached to the DOM/.test(error.message))throw error;}
   }
   await page.evaluate(()=>{window.headerBefore=document.querySelector(".primary-header-frost");});
   const header=await page.locator("#app>.bar").boundingBox();
   const before=await shot();
   await tile.tap();
   await page.waitForFunction(()=>document.querySelector(".cdsheet")&&!document.querySelector(".discovery-shared-flight"));
   const rest=await paint();assert.equal(rest.shade,1);assert.match(rest.blur,/blur\(22px\)/);
   await gesture("touchstart",0);await gesture("touchmove",9);
   const early=await paint();
   assert(early.panelOpacity===0&&early.artCount===1&&Math.abs(early.panelTop-rest.panelTop)<2&&early.artTop>rest.cardTop+7,JSON.stringify(early));
   await gesture("touchmove",38);
   await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector(".cdsheet").previousElementSibling).opacity)<.6);
   const mid=await paint();
   assert(mid.shade>.40&&mid.shade<.60&&mid.panelOpacity===0&&mid.artCount===1&&Math.abs(mid.panelTop-rest.panelTop)<2&&mid.artTop>rest.cardTop+30,JSON.stringify(mid));
   assert.equal(mid.blur,rest.blur,"no blur switch during the pull");
   // A compositor can retain a sheet backing despite computed opacity.
   // Compare actual full-viewport pixels to forcibly hiding the same sheet.
   const held=await shot();
   await page.locator(".cdsheet").evaluate(el=>el.style.setProperty("clip-path","inset(100%)","important"));
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   const hidden=await shot();
   await page.locator(".cdsheet").evaluate(el=>el.style.removeProperty("clip-path"));
   let changed=0,sum=0;
   for(let i=0;i<held.data.length;i+=4){
     const d=Math.max(...[0,1,2].map(c=>Math.abs(held.data[i+c]-hidden.data[i+c])));
     sum+=d;if(d>3)changed++;
   }
   const count=held.data.length/4;
   assert(count>1000&&sum/count<.5&&changed/count<.01,"interactive pull must contribute zero sheet pixels: "+surface.name);
   await gesture("touchcancel",38);
   await page.waitForFunction(()=>!document.querySelector(".discovery-shared-flight")&&Number(getComputedStyle(document.querySelector(".cdsheet")).opacity)>.99);
   const canceled=await paint();
   assert.equal(canceled.dismissing,false,"cancel returns to the open card");
   assert.equal(canceled.shade,1);
   assert(Math.abs(canceled.cardTop-rest.cardTop)<2&&Math.abs(canceled.panelTop-rest.panelTop)<2,JSON.stringify(canceled));
   await gesture("touchstart",0);await gesture("touchmove",76);
   const revealed=await paint();
   assert.equal(revealed.shade,0,"background is fully clear while finger is still held");
   assert.equal(revealed.panelOpacity,0);assert.equal(revealed.artCount,1);
   assert(Math.abs(revealed.panelTop-rest.panelTop)<2&&revealed.artTop>rest.cardTop+70,JSON.stringify(revealed));
   assert.equal(revealed.blur,rest.blur);assert.equal(revealed.header,true);
   const pulled=await shot(),difference=delta(before,pulled,header);
   assert(difference<8,"actual top-bar raster must be revealed, not just opacity: "+surface.name+" "+difference);
   await gesture("touchend",76);
   await page.locator(".cdsheet").waitFor({state:"detached"});
   // A normal close tap must also release the shade AND opaque sheet paint
   // ahead of the unchanged card flight, with no last-frame paint toggle.
   await tile.tap();
   await page.waitForFunction(()=>document.querySelector(".cdsheet")&&!document.querySelector(".discovery-shared-flight"));
   const close=await page.evaluate(()=>{
    const sheet=document.querySelector(".cdsheet"),bg=sheet.previousElementSibling;
    const blur=getComputedStyle(bg).backdropFilter||getComputedStyle(bg).webkitBackdropFilter;
    sheet.querySelector(".cdx").click();
    const art=document.querySelector(".discovery-shared-flight");
    const move=art?.getAnimations()[0],shade=bg.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
    const panel=sheet.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.opacity!==undefined));
    const times=[move,shade,panel].map(a=>a?.effect.getTiming().duration);
    const afterBlur=getComputedStyle(bg).backdropFilter||getComputedStyle(bg).webkitBackdropFilter;
    if(move&&shade&&panel){move.pause();move.currentTime=110;shade.pause();shade.currentTime=95;panel.pause();panel.currentTime=95;}
    const result={times,shade:+getComputedStyle(bg).opacity,panel:+getComputedStyle(sheet).opacity,flight:!!art&&art.isConnected,blur,afterBlur};
    if(move&&shade&&panel){shade.finish();panel.finish();move.finish();}
    return result;
   });
   assert.deepEqual(close.times,[175,175,175]);assert(close.shade>=0&&close.shade<1);assert.equal(close.panel,0);assert(close.flight);
   assert.equal(close.blur,close.afterBlur);
   await page.locator(".cdsheet").waitFor({state:"detached"});
   assert.equal(await page.locator(".discovery-shared-flight,.discovery-source-hidden").count(),0);
   console.log(profile,surface.name,"PASS: actual top-bar raster mean delta",difference.toFixed(2),"finger-controlled shade, cancel, early reveal");
  }
  assert.deepEqual(errors,[]);await ctx.close();
 }finally{await browser?.close();await server.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
