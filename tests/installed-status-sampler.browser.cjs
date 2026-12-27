const assert=require("node:assert/strict"),fs=require("node:fs");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const transform=(name,bytes)=>name==="/index.html"?bytes.toString().replace(/<link\b(?=[^>]*\brel=["'](?:preconnect|dns-prefetch)["'])(?=[^>]*\bhref=["']https?:\/\/)[^>]*>/gi,""):bytes;
const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
async function capture(host,browser,{profile="iPhone 13",inset=47,installed,webkit,width}){
 const emulation=devices[profile],viewport=width?{width,height:932}:profile.startsWith("iPhone")?emulation.screen:emulation.viewport;
 const ctx=await browser.newContext({...emulation,viewport,reducedMotion:"reduce",serviceWorkers:"block"});
 const errors=[];
 await useLocalLibrary(ctx,"Status edge QA");
 await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>{
    const url=new URL(r.request().url());
    if(url.hostname==="cards.scryfall.io")return r.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
    return r.abort();
 });
 await ctx.addInitScript(({inset,installed,webkit})=>{
  if(installed)Object.defineProperty(navigator,"standalone",{value:true});
  if(webkit)document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--sat",inset+"px"));
  if(navigator.permissions?.query){const query=navigator.permissions.query.bind(navigator.permissions);navigator.permissions.query=descriptor=>descriptor?.name==="camera"?Promise.resolve({state:"granted",addEventListener(){},removeEventListener(){}}):query(descriptor)}
  window.Tesseract={createWorker:async()=>({setParameters:async()=>{},recognize:async()=>({data:{text:"",confidence:0}})})};
  Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{
    enumerateDevices:async()=>[{kind:"videoinput",deviceId:"qa-back",label:"Back Camera"}],
    getUserMedia:async()=>{
      window.statusQACameraRequests=(window.statusQACameraRequests||0)+1;
      const canvas=Object.assign(document.createElement("canvas"),{width:640,height:480});
      const ink=canvas.getContext("2d");ink.fillStyle="#23344b";ink.fillRect(0,0,640,480);
      if(!canvas.captureStream)throw new DOMException("Synthetic camera unavailable","NotAllowedError");
      const stream=canvas.captureStream(6);const track=stream.getVideoTracks()[0];window.statusQATrack=track;
      const timer=setInterval(()=>{if(track.readyState==="ended")clearInterval(timer);else ink.fillRect(0,0,640,480)},100);
      return stream;
    }
  }});
 },{inset,installed,webkit});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.setDefaultTimeout(8500);
 if(!webkit){
   const s=await ctx.newCDPSession(page);
   await s.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:inset,right:0,bottom:24,left:0}});
 }
 const results={};
 async function sample(id,selector,shot=false,grip=false){
   const el=page.locator(selector).first();
   await el.waitFor();
   await page.evaluate(wait);
   const metrics=await el.evaluate((el,{grip})=>{
      const r=el.getBoundingClientRect(),s=getComputedStyle(el),root=getComputedStyle(document.documentElement);
      const t=document.querySelector(".system-status-sampler,.system-status-fill"),p=getComputedStyle(t),q=t.getBoundingClientRect();
      const m=getComputedStyle(el,"::before");
      const dock=document.querySelector("#capin")?.getBoundingClientRect();
      const frosted=document.querySelector("#app>.primary-header-frost");
      // Approximate the current upstream first DOM hit at viewport top
      // center. Do not confuse this with iOS native color sampling / blur.
      
      const actualHit=document.elementFromPoint(innerWidth/2,4);
      const oldPriorities=[];
      for(const node of [t,...document.querySelectorAll("body>.viewer,body>.lb,body>.sheet-bg,body>#explore-layer,body>#explore-layer>.explore-material,body>.drawer,body>.drawer-shade")]){
        oldPriorities.push([node,node.getAttribute("style")]);
        node.style.setProperty("pointer-events","auto","important");
      }
      const firstHit=document.elementFromPoint(innerWidth/2,4);
      oldPriorities.reverse().forEach(([node,value])=>value===null?node.removeAttribute("style"):node.setAttribute("style",value));
      return {top:r.top,x:r.left,w:r.width,h:r.height,dock:dock?.toJSON(),firstInk:r.top+(grip?(r.height-parseFloat(m.height))/2:0),
        viewport:innerWidth,sat:root.getPropertyValue("--sat").trim(),sampler:q.height,samplerWidth:q.width,samplerFilter:p.backdropFilter||p.webkitBackdropFilter,
        z:p.zIndex,clip:p.backgroundClip,samplerColor:p.backgroundColor,eligible:firstHit===t,firstHit:firstHit?.className?.baseVal??firstHit?.className,normalHit:actualHit!==t,
        filter:s.filter,chrome:document.body.className,glass:frosted&&getComputedStyle(frosted).backdropFilter,dpr:devicePixelRatio};
   },{grip});
   if(shot&&process.env.EVERCRAFT_STATUS_SHOTS){
      const name=process.env.EVERCRAFT_STATUS_SHOTS+"/"+(webkit?"wpe":"chromium")+"-"+id;
      const shot=PNG.sync.read(await page.screenshot({path:name+".png",scale:"device"}));
      if(grip){
        const centerX=Math.round((metrics.x+metrics.w/2)*metrics.dpr);
        const top=Math.ceil(metrics.firstInk*metrics.dpr),limit=top+Math.floor(4*metrics.dpr);
        metrics.gripPixels=[];
        for(let y=top;y<limit;y++){
          const i=(y*shot.width+centerX)*4;
          metrics.gripPixels.push(shot.data[i]);
        }
        metrics.gripBrightRows=metrics.gripPixels.filter(n=>n>75).length;
      }
   }
   results[id]=metrics;
 }
 try{
   if(installed&&!process.env.EVERCRAFT_STATUS_BASELINE_ROOT&&!process.env.EVERCRAFT_STATUS_BASELINE){
     let releaseApp;const gate=new Promise(resolve=>{releaseApp=resolve});
     const delayApp=async route=>{await gate;await route.continue()};
     await page.route("**/app.js?*",delayApp,{times:1});
     try{
       await page.goto(host.base+"#/home",{waitUntil:"commit"});
       const sampler=page.locator("body>.system-status-sampler");
       await sampler.waitFor({state:"attached"});
       await page.waitForFunction(()=>{const t=document.querySelector("body>.system-status-sampler");
          return t&&getComputedStyle(t).zIndex==="1100"&&getComputedStyle(t).backgroundClip==="text"});
       assert.equal(await page.locator("#home-title").count(),0,"static status edge is available before app bundle runs");
     }finally{releaseApp()}
     await page.waitForLoadState("domcontentloaded");
   }else await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
   await page.locator("#home-title").waitFor();
   await page.locator(".notify-bell").waitFor();
   function savedCards(){return Object.fromEntries(Object.entries(JSON.parse(localStorage.ec5).decks||{}).map(([id,d])=>[id,d.cards]));}
   await sample("home",".brand");
   const main=page.locator("#app>main");
   await main.evaluate(el=>{el.scrollTop=175});
   await page.waitForFunction(()=>document.querySelector("#app>.bar").classList.contains("scrolled"));
   await sample("scrolled home",".brand");
   for(const [label,open,close,selector] of [
      ["explore",".explore-toggle","#explore-close","#explore-layer"],
      ["sidebar",'[data-a="drawer"]','[data-a="closedrawer"]',".drawer"]
   ]){
     const trigger=page.locator(open).first();
     if(await trigger.count()){
       await trigger.tap();await sample(label,selector);await page.keyboard.press("Escape");
       await page.locator(selector).waitFor({state:"detached"});
     }
   }
   await page.locator(".notify-bell").tap();
   await sample("notification grip",".notification-sheet .ec-pull-row",true,true);
   await sample("notification title",".notification-sheet h3");
   await page.locator('.notification-sheet button[data-a="closesheet"]').tap();
   assert.equal(await main.evaluate(el=>el.scrollTop),175);
   for(const [id,route,selector] of [
     ["decks", "#/decks", ".brand"],["cards","#/cards",".brand"],["tools","#/tools",".brand"],["upcoming","#/new",".brand"],
     ["overview","#/deck/gisa",".bar-row .ib"],["playtest","#/play/gisa",".bar-row .ib"],["decklist","#/list/gisa","#listchrome .bar-row .ib"]
   ]){
      await page.evaluate(route=>location.hash=route,route);
      await page.waitForFunction(route=>location.hash===route,route);
      await sample(id,selector,id==="playtest");
   }
   async function scanner(label,title,exit){
     const shell=page.locator(".scanv");await shell.waitFor();
     await shell.locator(".sc-top b").getByText(title,{exact:true}).waitFor();
     assert.equal(await page.locator("#app>.primary-header-frost").count(),0,label+" no primary glass");
     await sample(label+" heading",".scanv .sc-top b",true);
     await sample(label+" close",".scanv .sc-top [aria-label='Close scanner']");
     await sample(label+" done",".scanv .sc-top button:last-child");
     const viewport=await shell.locator(".sc-surface").evaluate(node=>{const r=node.getBoundingClientRect();return {actual:[r.x,r.y,r.width,r.height],viewport:[0,0,innerWidth,innerHeight]}});
     assert.deepEqual(viewport.actual,viewport.viewport,label+" full uninterrupted camera viewport");
     await page.waitForFunction(()=>window.statusQACameraRequests>0);
     await shell.getByRole("button",{name:exit,exact:true}).tap();
     await shell.waitFor({state:"detached"});
     assert(await page.evaluate(()=>!window.statusQATrack||window.statusQATrack.readyState==="ended"));
   }

   const saved=await page.evaluate(savedCards);
   const tile=page.getByRole("button",{name:/^Sol Ring.*open card detail/i});
   await tile.scrollIntoViewIfNeeded();
   await tile.tap({force:true});
   if(!await page.locator(".viewer").waitFor({state:"visible",timeout:1500}).then(()=>true,()=>false))await tile.evaluate(el=>el.click());
   await sample("regular viewer",".viewer .card-viewer-grip",true,true);
   const slide=page.locator(".viewer .slot:not(.side) .slide").first();
   if(await slide.count()){
     await slide.tap({force:true});
     const lb=page.locator(".lb");
     if(await lb.waitFor({state:"visible",timeout:1500}).then(()=>true,()=>false)){
       await sample("enlarged viewer",".lb .card-viewer-grip",true,true);await lb.getByRole("button",{name:"Close enlarged card"}).click();
       await lb.waitFor({state:"detached"});
     }
   }
   await page.locator(".viewer .v-close").click();
   await page.locator(".viewer").waitFor({state:"detached"});
   await page.getByRole("button",{name:"Add Cards",exact:true}).first().tap();
   await sample("add heading",".adder .ad-chrome h2,.adder .ad-chrome h3,.adder .ad-head",true);
   const input=page.locator(".adder input[type=search],.adder input[type=text]").first();
   await input.fill("Swamp");
   assert.equal(await input.inputValue(),"Swamp");
   await page.getByRole("button",{name:"Scan into this deck"}).tap();
   await scanner("deck scanner","Scan cards","Done");
   assert.equal(await input.inputValue(),"Swamp","return to the same Add Cards search");
   await page.evaluate(()=>{location.hash="#/scan"});
   await page.getByRole("button",{name:"Open camera",exact:true}).tap();
   await scanner("price scanner","Scan a card","Close scanner");
   await page.getByRole("button",{name:"Open camera",exact:true}).waitFor();
   assert.deepEqual(await page.evaluate(savedCards),saved);
   assert.deepEqual(errors,[]);
   return results;
 }finally{await ctx.close()}
}
(async()=>{
 const shadows=(name,bytes)=>name==="/styles.css"&&process.env.EVERCRAFT_STATUS_BASELINE?fs.readFileSync(process.env.EVERCRAFT_STATUS_BASELINE):transform(name,bytes);
 const host=await serveHomeScreen(()=>process.env.EVERCRAFT_STATUS_BASELINE_ROOT||process.cwd(),{transform:shadows});
 const engine=process.env.EVERCRAFT_QA_ENGINE==="webkit"?webkit:chromium;
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.EVERCRAFT_QA_WEBKIT}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
 try{
  const cases=process.env.EVERCRAFT_STATUS_FULL?[{installed:true,inset:47,width:430},{installed:true,inset:0},{installed:true,inset:62},{installed:false,inset:47},{installed:true,inset:0,profile:"iPhone 13 landscape"},...(engine===chromium?[{installed:false,inset:0,profile:"Pixel 7"}]:[])]:[{installed:true,inset:0}];
  for(const test of cases){
    const data=await capture(host,browser,{...test,webkit:engine===webkit});
    const active=!process.env.EVERCRAFT_STATUS_BASELINE_ROOT&&!process.env.EVERCRAFT_STATUS_BASELINE&&test.installed;
    for(const [k,v] of Object.entries(data)){
      assert(v.sampler<=12);
      assert(v.normalHit,k+" pointer-inert sampler");
      if(active){
        assert.equal(v.sampler,12,k+" solid sampler is over 10 px");
        assert.equal(v.samplerWidth,v.viewport,k+" full viewport width");
        assert.equal(v.samplerColor,"rgb(16, 16, 16)",k+" opaque sampled background");
        assert.equal(v.samplerFilter,"none",k+" no backing blur");
        assert(v.clip.includes("text"),k+" no CSS pixels from sampler");
        assert(v.eligible,k+" unfiltered direct sampler top hit, found "+String(v.firstHit));
      }
      if(!test.installed)assert.equal(v.sampler,0,k+" ordinary tab has no sampler");
    }
    console.log(engine.name(),test,JSON.stringify(Object.fromEntries(Object.entries(data).map(([k,v])=>[k,[v.top,v.firstInk,v.eligible,v.firstHit,v.sampler,v.glass,v.gripBrightRows,v.dock?.top,v.z,v.clip,v.x,v.w,v.h,v.sat]]))));
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
