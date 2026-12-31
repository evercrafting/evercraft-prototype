/* Exact previous/candidate artwork bundle cutover with corrupt registry rejection.
 * Uses disposable local decks and the actual release assets, no remote writes.
 * Run with EC_ARTWORK_PREVIOUS_BUILD, EVERCRAFT_QA_ENGINE and the existing
 * Playwright settings. Closing the sole window tests ordinary next-launch
 * activation; foreground lifecycle behavior belongs to installed-auto-adoption.
 */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {createHash}=require("node:crypto");const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const prev=process.env.EC_ARTWORK_PREVIOUS_BUILD;assert(prev,"Set exact previous build path");
const candidate=process.cwd(),wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
function artifact(root){const worker=fs.readFileSync(path.join(root,"sw.js"),"utf8"),html=fs.readFileSync(path.join(root,"index.html"),"utf8");
 const version=worker.match(/var V='([^']+)'/)[1],pins=[...worker.matchAll(/'(data\/commander-artwork(?:-rights)?\.json\?v=commander-art-v1-[a-f0-9]{24})'/g)].map(m=>m[1]);
 assert.equal(pins.length,2);
 return {version,pins,hashes:pins.map(pin=>digest(fs.readFileSync(path.join(root,pin.split("?")[0])))),app:html.match(/app\.js\?v=[\w.-]+/)[0]};}
(async()=>{
 const a=artifact(prev),b=artifact(candidate);assert.notEqual(a.version,b.version);assert.notDeepEqual(a.hashes,b.hashes);
 let root=prev,corrupt=false,attempts=0;
 const server=await serveHomeScreen(()=>root,{transform:(name,bytes)=>{
   if(root===candidate&&name==="/data/commander-artwork-rights.json"){attempts++;if(corrupt)return Buffer.from("{}");}
   return bytes;
 }});
 const deny=await localDenyProxy();const browser=await(wk?webkit:chromium).launch({proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},executablePath:wk?process.env.EC_WEBKIT:process.env.EVERCRAFT_QA_CHROMIUM,...(!wk&&{args:["--no-sandbox","--disable-dev-shm-usage"]})});
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"allow",reducedMotion:"reduce"});
  const deck={id:"artwork-rollback",kind:"import",name:"Artwork rollback fixture",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:98,"sol-ring":1},pr:{},runs:[],notes:[],tests:[],created:1,edited:1,opened:1,status:"complete"};
  await useLocalLibrary(ctx,"Artwork rollback QA",{decks:{[deck.id]:deck}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  let page=await ctx.newPage();page.setDefaultTimeout(20000);
  const launch=async()=>{await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});await page.getByRole("heading",{name:"Home",exact:true}).waitFor()};
  const deckState=async()=>page.evaluate(id=>{const {opened,...data}=JSON.parse(localStorage.ec5).decks[id];return data},deck.id);
  async function verify(target){
   await page.waitForFunction(async t=>{
    const reg=await navigator.serviceWorker.getRegistration(),ctl=navigator.serviceWorker.controller;
    if(!reg||!ctl||document.querySelector('meta[name="evercraft-shell-version"]')?.content!==t.version)return false;
    const version=await new Promise(resolve=>{const ch=new MessageChannel(),timer=setTimeout(()=>resolve(null),500);ch.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data)};ctl.postMessage({type:"shell-version"},[ch.port2]);});
    if(version!==t.version)return false;
    const cache=await caches.open(t.version);const toHex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,"0")).join("");
    for(let i=0;i<t.pins.length;i++){const hit=await cache.match(t.pins[i]);if(!hit||toHex(await crypto.subtle.digest("SHA-256",await hit.arrayBuffer()))!==t.hashes[i])return false;}
    return !!await cache.match(t.app);
   },target,{timeout:30000});
  }
  // Chromium can briefly drop the registration handle while settling a
  // rejected install even though the current worker still controls the page.
  // Re-establish the same production registration precondition before asking
  // for an update; the corrupt candidate still has to fail closed below.
  const update=()=>page.evaluate(async()=>{
   const r=await navigator.serviceWorker.getRegistration()||await navigator.serviceWorker.register("sw.js",{updateViaCache:"none"});
   await r.update().catch(()=>{});
  });
  async function nextLaunch(target){
   await update();
   await page.waitForFunction(async t=>{const r=await navigator.serviceWorker.getRegistration();return !!r?.waiting||document.querySelector('meta[name="evercraft-shell-version"]')?.content===t.version},target,{timeout:30000});
   const old=page;page=await ctx.newPage();await old.close();await launch();await verify(target);
  }
  await launch();await verify(a);const baseline=await deckState();
  root=candidate;corrupt=true;const start=attempts;await update();
  const deadline=Date.now()+30000;
  while(attempts<=start&&Date.now()<deadline){
   // A coincident launch-time update may already be in flight for the old
   // worker. Request the new version again after it settles, without
   // accepting a passing result until the corrupt bytes were observed.
   await new Promise(r=>setTimeout(r,1000));
   if(attempts<=start)await update();
  }
  assert(attempts>start,"candidate registry was actually attempted");
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r?.installing&&!r?.waiting});
  await verify(a);assert.deepEqual(await deckState(),baseline);console.log("PASS exact prior registry/catalog retained after corrupt candidate");
  corrupt=false;await nextLaunch(b);assert.deepEqual(await deckState(),baseline);console.log("PASS exact new registry/catalog and saved deck on ordinary next launch");
  root=prev;await nextLaunch(a);assert.deepEqual(await deckState(),baseline);console.log("PASS exact prior registry/catalog and saved deck restored");
 }finally{await browser.close();await server.close();await deny.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
