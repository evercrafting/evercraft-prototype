/* Ordinary fresh and installed browser test for the exact stale-edge incident. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {createHash}=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const candidate=process.cwd(),prior=process.env.EC_ARTWORK_PREVIOUS_BUILD;
assert(prior,"Set exact preceding release build");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const artifact=root=>{
 const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 return {version:html.match(/name="evercraft-shell-version" content="([^"]+)"/)[1],
  pin:html.match(/app\.js\?v=[\w.-]+/)[0],
  hash:createHash("sha256").update(fs.readFileSync(path.join(root,"app.js"))).digest("hex")};
};
const a=artifact(prior),b=artifact(candidate);assert.notEqual(a.version,b.version);assert.notEqual(a.pin,b.pin);
const stale=Buffer.from("window.__staleEdgeScriptExecuted=true;");
(async()=>{
 let root=candidate,canonicalWrong=false,pinnedHits=0,canonicalHits=0;
 const shell=await serveHomeScreen(()=>root,{transform:(name,bytes,url)=>{
   if(root===candidate&&name==="/app.js"){
     if(url.search){pinnedHits++;return stale}
     canonicalHits++;if(canonicalWrong)return stale;
   }
   return bytes;
 }});
 const deny=await localDenyProxy();
 const browser=await (wk?webkit:chromium).launch({proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},
   executablePath:wk?process.env.EC_WEBKIT:process.env.EVERCRAFT_QA_CHROMIUM,
   ...(!wk&&{args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]})});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  await useLocalLibrary(ctx,"Edge QA");let page=await ctx.newPage();page.setDefaultTimeout(20000);
  await page.goto(shell.base+"#/home",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
  assert(pinnedHits&&canonicalHits);assert.equal(await page.evaluate(()=>window.__staleEdgeScriptExecuted),undefined);
  assert.equal(await page.locator("script[data-evercraft-app-pin]").getAttribute("data-evercraft-app-pin"),b.pin.split("?v=")[1]);
  console.log("PASS fresh normal launch rejected stale pin, recovered canonically with same SRI");
  await ctx.close();
  const blocked=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await useLocalLibrary(blocked,"Edge QA");canonicalWrong=true;page=await blocked.newPage();
  const beforeBad=canonicalHits;
  await page.goto(shell.base+"#/home",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(()=>!!document.querySelector("script[data-evercraft-app-pin]"));
  await new Promise(r=>setTimeout(r,1000));
  assert(canonicalHits>beforeBad);assert.equal(await page.evaluate(()=>window.__staleEdgeScriptExecuted),undefined);
  assert.equal(await page.getByRole("heading",{name:"Home",exact:true}).count(),0);
  console.log("PASS fresh launch refused both wrong responses without executing stale code");
  await blocked.close();
  root=prior;
  const installed=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"allow",reducedMotion:"reduce"});
  const initial={decks:{edgefixture:{id:"edgefixture",kind:"import",name:"Edge saved deck",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98,"sol-ring":1},pr:{},runs:[],notes:[],tests:[],created:1,edited:1,opened:1,status:"complete"}}};
  await useLocalLibrary(installed,"Edge QA",initial);
  await installed.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  page=await installed.newPage();page.setDefaultTimeout(20000);
  const launch=async()=>{await page.goto(shell.base+"#/home",{waitUntil:"domcontentloaded"});await page.getByRole("heading",{name:"Home",exact:true}).waitFor()};
  async function exact(target){
   await page.waitForFunction(async t=>{
    const ctrl=navigator.serviceWorker.controller;
    if(!ctrl||document.querySelector('meta[name="evercraft-shell-version"]')?.content!==t.version)return false;
    const version=await new Promise(resolve=>{const c=new MessageChannel(),id=setTimeout(()=>resolve(null),500);c.port1.onmessage=e=>{clearTimeout(id);resolve(e.data)};ctrl.postMessage({type:"shell-version"},[c.port2]);});
    if(version!==t.version)return false;
    const hit=await(await caches.open(t.version)).match(t.pin);if(!hit)return false;
    return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await hit.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("")===t.hash;
   },target,{timeout:30000});
  }
  const saved=()=>page.evaluate(()=>{const {opened,...data}=JSON.parse(localStorage.ec5).decks.edgefixture;return data});
  await launch();await exact(a);const baseline=await saved();
  const update=()=>page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration()||await navigator.serviceWorker.register("sw.js",{updateViaCache:"none"});await r.update().catch(()=>{})});
  root=candidate;const start=canonicalHits;await update();
  for(let i=0;i<30&&canonicalHits===start;i++){await new Promise(r=>setTimeout(r,1000));if(canonicalHits===start)await update()}
  assert(canonicalHits>start,"candidate canonical retry observed");
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r?.installing&&!r?.waiting});
  await exact(a);assert.deepEqual(await saved(),baseline);
  assert.equal(await page.evaluate(v=>caches.has(v),b.version),false);
  console.log("PASS failed candidate discarded; prior exact active app and saved deck retained");
  canonicalWrong=false;await update();
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting,{},{timeout:30000});
  const old=page;page=await installed.newPage();await old.close();await launch();await exact(b);
  assert.deepEqual(await saved(),baseline);assert.equal(await page.evaluate(()=>window.__staleEdgeScriptExecuted),undefined);
  console.log("PASS ordinary next launch activated exact recovered candidate with unchanged saved deck");
  root=prior;await update();
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting,{},{timeout:30000});
  const current=page;page=await installed.newPage();await current.close();await launch();await exact(a);
  assert.deepEqual(await saved(),baseline);
  console.log("PASS normal rollback restored exact prior app and unchanged saved deck");
  await installed.close();
 }finally{await browser.close();await shell.close();await deny.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
