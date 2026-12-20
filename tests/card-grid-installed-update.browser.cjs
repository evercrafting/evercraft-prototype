const assert=require("node:assert/strict"), fs=require("node:fs/promises"), path=require("node:path"), os=require("node:os"), crypto=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const previous=process.env.EVERCRAFT_PREVIOUS_BUILD;
assert(previous,"Exact prior protected release checkout required");
const current=process.cwd();
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
async function pins(dir){
 const html=await fs.readFile(path.join(dir,"index.html"),"utf8"),sw=await fs.readFile(path.join(dir,"sw.js"),"utf8");
 return {version:sw.match(/var V='([^']+)'/)[1],css:html.match(/styles\.css\?v=[\w.-]+/)[0],app:html.match(/app\.js\?v=[\w.-]+/)[0],
  hash:hash(await fs.readFile(path.join(dir,"styles.css")))};
}
(async()=>{
 const old=await pins(previous),next=await pins(current);
 assert.notEqual(old.version,next.version,"A CSS-only release still requires a distinct cached shell");
 assert.notEqual(old.css,next.css,"A CSS-only release requires a distinct stylesheet pin");
 assert.notEqual(old.hash,next.hash);
 let dir=previous,ctx,disconnected=false;
 const host=await serveHomeScreen(()=>dir,{connection:()=>disconnected?"offline":"online"}),profile=await fs.mkdtemp(path.join(os.tmpdir(),"ec-frame-adoption-"));
 const browser=wk?webkit:chromium;
 const exact=require("./fixtures/viewer-printings.json").find(item=>item.name==="Sol Ring");
 const deck={id:"warm-frame-qa",kind:"built",name:"Warm frame QA",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98,"sol-ring":1},
  pr:{"sol-ring":{id:exact.id,set:exact.set,cn:exact.collector_number,normal:exact.image_uris.normal,large:exact.image_uris.large,finish:"foil"}},
  newAt:{},runs:[],tests:[],notes:[{text:"Retained synthetic deck"}],status:"draft",visibility:"private",opened:1,created:1,edited:1};
 let firstLaunch=true;
 const snapshot=page=>page.evaluate(()=>{const a=JSON.parse(localStorage.ec5),d=a.decks["warm-frame-qa"];return {name:d.name,cards:d.cards,cmd:d.cmd,pr:d.pr,notes:d.notes,budget:a.prefs.budget}});
 const loaded=async page=>{
  const result=await page.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration(),controller=navigator.serviceWorker.controller;
  let version=null;
  if(controller)version=await new Promise(resolve=>{const c=new MessageChannel(),timer=setTimeout(()=>{c.port1.close();resolve(null)},1000);c.port1.onmessage=e=>{clearTimeout(timer);c.port1.close();resolve(e.data)};controller.postMessage({type:"shell-version"},[c.port2])});
  const css=document.querySelector('link[href^="styles.css?v="]')?.getAttribute("href"),meta=document.querySelector('meta[name="evercraft-shell-version"]')?.content;
  let digest=null,cacheEntries=0;
  if(version&&css){
    const cache=await caches.open(version),keys=await cache.keys();cacheEntries=keys.length;
    const href=new URL(css,location.href).href;
    const key=keys.find(req=>req.url===href);
    const r=await cache.match(key||href);
    if(r){const bytes=await crypto.subtle.digest("SHA-256",await r.arrayBuffer());digest=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("")}
  }
  return {version,meta,css,digest,cacheEntries,waiting:reg?.waiting?.state,installing:reg?.installing?.state};
  });
  if(result.version&&result.css&&!result.digest){
    // WebKit's page CacheStorage may not expose the same worker-owned
    // entries to the window. Verify the exact bytes through its controlling
    // worker with the loopback server deliberately offline; network cannot
    // supply the stylesheet. Do not accept a successful online fetch.
    disconnected=true;
    try{result.digest=await page.evaluate(async css=>{
      try{const r=await fetch(new URL(css,location.href),{signal:AbortSignal.timeout(3000),cache:"no-store"});
        if(!r.ok)return null;const b=await crypto.subtle.digest("SHA-256",await r.arrayBuffer());return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
      }catch{return null}
    },result.css)}finally{disconnected=false}
  }
  return result;
 };
 async function launch(){
  ctx=await browser.launchPersistentContext(profile,{...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:844},reducedMotion:"reduce",
   ...(wk?{proxy:{server:"http://127.0.0.1:9",bypass:"127.0.0.1,localhost"}}:{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]})});
  if(firstLaunch){
   // Seed once, before boot, then never recreate state on later launches.
   await useLocalLibrary(ctx,"Frame update QA",{decks:{[deck.id]:deck},prefs:{budget:20}});
   firstLaunch=false;
  }else await ctx.addInitScript(()=>{
   window.__EC5_LOCAL_DECK_MODE=true;
   localStorage.setItem("evercraft:installed-pilot:v1:local-use","1");
  });
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{configurable:true,value:true}));
  await ctx.route(url=>url.origin!==new URL(host.base).origin,route=>route.abort());
  const initial=ctx.pages(),page=await ctx.newPage();
  await Promise.all(initial.map(p=>p.close()));
  await page.goto(host.base+"#/home");
  await page.getByRole("heading",{name:"Home",exact:true}).waitFor({timeout:25000});
  return page;
 }
 async function waitShell(page,expected,ms){
  const end=Date.now()+ms;let seen;
  do{
   try{
    seen=await loaded(page);
    if(seen.version===expected.version&&seen.meta===expected.version&&seen.css===expected.css&&seen.digest===expected.hash)return seen;
   }catch(error){
    // Controller activation may intentionally trigger the app's ordinary
    // safe navigation. Continue polling the same retained page only.
    if(!/Execution context was destroyed|Cannot find context with specified id|navigation/i.test(String(error.message)))throw error;
    await page.waitForLoadState("domcontentloaded");
   }
   await page.waitForTimeout(500);
  }while(Date.now()<end);
  return seen;
 }
 const matches=(a,b)=>a.version===b.version&&a.meta===b.version&&a.css===b.css&&a.digest===b.hash;
 try{
  let page=await launch();
  const initial=await waitShell(page,old,50000);assert(matches(initial,old),"prior exact shell/cache "+JSON.stringify({...initial,version:initial.version?.slice(-65),meta:initial.meta?.slice(-65),css:initial.css?.slice(-65)}));
  await page.goto(host.base+"#/list/warm-frame-qa");
  await page.locator("#g-sol-ring img.cardimg").waitFor();
  const saved=await snapshot(page);
  assert.equal(saved.pr["sol-ring"].id,exact.id);
  await ctx.close();ctx=null;dir=current;
  // Ordinary close and reopen only. No cache/storage clearing, forced update,
  // skipWaiting, CDP activation, or changing the installed origin.
  let seen;
  for(let attempt=1;attempt<=3;attempt++){
   page=await launch();
   seen=await waitShell(page,next,attempt===1?35000:20000);
   assert.deepEqual(await snapshot(page),saved,"saved deck, exact printing and preferences remain intact");
   console.log((wk?"WebKit":"Chromium"),"ordinary reopen",attempt,JSON.stringify({...seen,version:seen.version?.slice(-65),meta:seen.meta?.slice(-65),css:seen.css?.slice(-65)}));
   if(matches(seen,next))break;
   await ctx.close();ctx=null;
  }
  assert(matches(seen,next),"exact new shell, stylesheet pin and SHA256 must all adopt naturally");
  await page.goto(host.base+"#/list/warm-frame-qa");
  const card=page.locator("#g-sol-ring img.cardimg");await card.waitFor();
  assert.match(await card.getAttribute("src"),new RegExp(exact.id));
  assert.equal(await card.evaluate(el=>getComputedStyle(el).objectFit),"contain");
  assert.deepEqual(await snapshot(page),saved);
  console.log((wk?"WebKit":"Chromium"),"prior protected shell → new exact cached CSS through ordinary retained-profile launch, preserved deck and printing PASS");
 }finally{await ctx?.close();await host.close();await fs.rm(profile,{recursive:true,force:true})}
})().catch(error=>{console.error(error);process.exitCode=1});
