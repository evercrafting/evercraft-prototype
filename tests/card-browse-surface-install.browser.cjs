const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const candidate=process.cwd();
const prior=process.env.EVERCRAFT_BROWSE_PRIOR_ROOT;
assert(prior,"Supply the previous exact published shell checkout");
const version=root=>fs.readFileSync(path.join(root,"sw.js"),"utf8").match(/var V='([^']+)'/)[1];
const contents={plains:20,"sol-ring":1,"halo-fountain":1,"arcane-signet":1};
const key="secret_lair:doomsdrop";
(async()=>{
 let root=candidate;
 const host=await serveHomeScreen(()=>root);
 const proxy={server:new URL(host.base).origin,bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy}):chromium.launch({proxy,
   executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"allow",reducedMotion:"reduce"});
   await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
   await useLocalLibrary(ctx,"Graphite rollback QA",{
     feed:{alerts:{[key]:true}},decks:{fixture:{id:"fixture",name:"Synthetic grid QA",
       cmd:["gandalf-the-white"],cards:contents,pr:{},runs:[],status:"draft",newAt:{},visibility:"private",
       audiences:{discover:false,friends:false,pods:[]}}}
   });
   let page=await ctx.newPage();
   page.setDefaultTimeout(60000);
   const route=host.base+"#/list/fixture";
   async function assertView(shell,shade){
     await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
     if(!await page.evaluate(()=>!!navigator.serviceWorker.controller))await page.reload({waitUntil:"domcontentloaded"});
     await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
     assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),version(shell));
     const activeWorker=await page.evaluate(()=>new Promise(resolve=>{
       const channel=new MessageChannel();
       channel.port1.onmessage=event=>resolve(event.data);
       navigator.serviceWorker.controller.postMessage({type:"shell-version"},[channel.port2]);
     }));
     assert.equal(activeWorker,version(shell));
     const grid=page.locator("#decklist-results .grid:has(> .gc:nth-child(3))").first();
     await grid.waitFor();
     assert.equal(await grid.evaluate(el=>getComputedStyle(el).backgroundColor),shade);
     const saved=await page.evaluate(id=>{
       const state=JSON.parse(localStorage.ec5);
       return {cards:state.decks.fixture.cards,remembered:state.feed.alerts[id]};
     },key);
     assert.deepEqual(saved.cards,contents);
     assert.equal(saved.remembered,true);
   }
   await page.goto(route,{waitUntil:"domcontentloaded"});
   await assertView(candidate,"rgb(28, 30, 33)");
   root=prior;
   if(!wk){
     await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
     page=await activateWaitingWorker(ctx,page,host.base);
   }else{
     // WebKit verifies re-registration with the same browser profile, not
     // timing of an idle Home Screen process waking up.
     await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.unregister();});
     await page.close();
     page=await ctx.newPage();
   }
   page.setDefaultTimeout(60000);
   await page.goto(route,{waitUntil:"domcontentloaded"});
   await assertView(prior,"rgba(0, 0, 0, 0)");
   console.log((wk?"WebKit (prior-shell re-registration)":"Chromium (waiting-worker activation after last window closed)")+
     ": exact graphite install and prior stable shell rollback PASS; deck and reminder retained");
 }finally{await browser.close();await host.close()}
})().catch(error=>{console.error(error);process.exitCode=1;});
