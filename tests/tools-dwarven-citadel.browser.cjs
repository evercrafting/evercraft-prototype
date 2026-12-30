const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const fs=require("node:fs");
const path=require("node:path");
const candidate=process.cwd(), prior=process.env.EVERCRAFT_TOOLS_PRIOR;
assert(prior,"Supply the exact prior published shell");
const version=root=>fs.readFileSync(path.join(root,"sw.js"),"utf8").match(/var V='([^']+)'/)[1];
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
let root=prior;
const fixture={id:"fixture",name:"Synthetic artwork QA",cmd:["gandalf-the-white"],cards:{plains:20},pr:{},runs:[],status:"draft",newAt:{}};
(async()=>{
 const host=await serveHomeScreen(()=>root);
 const origin=new URL(host.base).origin;
 const proxy={server:origin,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-dev-shm-usage"]}));
 try{
 const profile=process.env.EVERCRAFT_QA_DEVICE||(wk?"iPhone 13":"Pixel 7");
 const setting=profile==="desktop"?{viewport:{width:1440,height:1050},deviceScaleFactor:2}:devices[profile];
 const context=await browser.newContext({...setting,serviceWorkers:wk?"block":"allow",reducedMotion:"reduce"});
 await context.route(url=>url.origin!==origin,route=>route.abort());
 await useLocalLibrary(context,"Tools artwork QA",{decks:{fixture}});
 let page=await context.newPage();
 const route=host.base+"#/tools";
 function appearance(p){return p.locator(".primary-five-banner").evaluate(hero=>{
   const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
   const title=hero.querySelector("h1"),img=hero.querySelector("img"),style=getComputedStyle(title);
   return {image:rect(img),title:rect(title),type:[style.fontFamily,style.fontSize,style.fontWeight],gradient:getComputedStyle(hero,"::after").backgroundImage,
     fit:getComputedStyle(img).objectFit,filter:getComputedStyle(img).filter};
 });}
 async function check(expectedRoot,slug,waitForControl=!wk){
   const image=page.locator(".primary-five-banner img");
   await image.evaluate(im=>im.decode());
   const data=await image.evaluate(im=>({src:im.currentSrc,ratio:im.naturalWidth/im.naturalHeight}));
   const spec=slug+"-(888|1290|1674)\\.webp$";
   assert.match(data.src,new RegExp(spec));
   assert(Math.abs(data.ratio-1.5)<.008,"Density-corrected dimensions retain the 3:2 ratio");
   assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),version(expectedRoot));
   const preload=await page.evaluate(()=>[...document.querySelectorAll('link[rel="preload"][as="image"]')].map(l=>l.imageSrcset||l.href));
   assert(preload.some(p=>p.includes(slug)),"Prelaunch image hint matches the shown art");
   if(waitForControl){
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    if(!await page.evaluate(()=>!!navigator.serviceWorker.controller))await page.reload({waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    const active=await page.evaluate(()=>new Promise(resolve=>{
      const c=new MessageChannel();c.port1.onmessage=e=>resolve(e.data);
      navigator.serviceWorker.controller.postMessage({type:"shell-version"},[c.port2]);
    }));
    assert.equal(active,version(expectedRoot));
   }
   assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.fixture.cards),fixture.cards);
 }
 async function switchTo(next){
   root=next;
   if(wk){
     await page.close();page=await context.newPage();
   }else{
     await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
     page=await activateWaitingWorker(context,page,host.base);
   }
   await page.goto(route,{waitUntil:"domcontentloaded"});
 }
 await page.goto(route,{waitUntil:"domcontentloaded"});
 await check(prior,"eternal-forge");
 const before=await appearance(page);
 assert.equal(before.fit,"contain");
 assert.equal(before.filter,"none");
 await switchTo(candidate);
 await check(candidate,"dwarven-citadel");
 assert.deepEqual(await appearance(page),before,"Title, gradient and dimensions stay unchanged");
  assert.equal(await page.locator(".forge-analysis-decks").count(),1);
  assert.equal(await page.locator(".tools-tile").count(),0);
 if(process.env.EVERCRAFT_QA_SHOT)await page.screenshot({path:process.env.EVERCRAFT_QA_SHOT});
 if(!wk&&profile!=="desktop"){
   await context.setOffline(true);
   try{
    await page.reload({waitUntil:"domcontentloaded"});
    await check(candidate,"dwarven-citadel");
    assert.deepEqual(await appearance(page),before);
   }finally{await context.setOffline(false);}
 }
 await switchTo(prior);
 await check(prior,"eternal-forge");
 assert.deepEqual(await appearance(page),before);
 console.log(profile+": exact Tools artwork/preload, unchanged layout, prior artwork restored with saved deck intact; "+(wk?"same-profile WebKit rendered baseline comparison":profile==="desktop"?"Chromium worker upgrade and rollback":"Chromium worker upgrade and offline rollback rehearsal"));
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
