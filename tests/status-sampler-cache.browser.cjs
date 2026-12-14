const assert=require("node:assert/strict");
const fs=require("node:fs");
const {createHash}=require("node:crypto");
const path=require("node:path");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const candidate=process.cwd(),prior=process.env.EVERCRAFT_PREVIOUS_BUILD;
const version=directory=>fs.readFileSync(path.join(directory,"sw.js"),"utf8").match(/var V='([^']+)'/)[1];
const bytes=(directory,file)=>fs.readFileSync(path.join(directory,file));
const digest=buffer=>createHash("sha256").update(buffer).digest("hex");
const revisionStyle="status-sampler-v1.css";
async function start(){
 assert(prior,"Set EVERCRAFT_PREVIOUS_BUILD to the exact prior release root.");
 assert.deepEqual(bytes(candidate,"styles.css"),bytes(prior,"styles.css"));
 assert.deepEqual(bytes(candidate,"app.js"),bytes(prior,"app.js"));
 const [oldV,newV]=[version(prior),version(candidate)];assert.notEqual(oldV,newV);
 let deployment=prior,rollback=false,allowWorker=true,offline=false;
 const server=await serveHomeScreen(()=>deployment,{
  connection(name){if(offline)return "offline";if(name==="/sw.js"&&!allowWorker)return "asset-unavailable";},
  transform(name,body){return rollback&&/^\/(?:index\.html|sw\.js)$/.test(name)?bytes(prior,name.slice(1)):body;}
 });
 const browser=await chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
 let ctx;
 try{
  ctx=await browser.newContext({...devices["iPhone 13"],viewport:{width:390,height:844},serviceWorkers:"allow"});
  await useLocalLibrary(ctx,"Status sampler QA",{decks:{fixture:{id:"fixture",name:"Status cache rehearsal",kind:"custom",cmd:["gandalf-the-white"],cards:{plains:98,"gandalf-the-white":1,"sol-ring":1},pr:{},runs:[],status:"complete",newAt:{},created:1,edited:1,opened:1,visibility:"private"}}});
  await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
  await ctx.route(url=>url.origin!==new URL(server.base).origin,r=>r.abort());
  async function entry(page){
    await page.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    await page.locator("#home-title").waitFor();
  }
  async function verify(page,expected,hasNew){
    await page.waitForFunction(async expected=>{
      const ctrl=navigator.serviceWorker.controller;
      if(!ctrl)return false;
      const channel=new MessageChannel();
      const active=await new Promise(resolve=>{channel.port1.onmessage=e=>resolve(e.data);setTimeout(()=>resolve(null),400);ctrl.postMessage({type:"shell-version"},[channel.port2])});
      return active===expected||"ec"+active===expected;
    },expected,{timeout:26000});
    assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),expected);
    assert.equal(await page.locator("body>.system-status-sampler").count(),hasNew?1:0);
    const saved=await page.evaluate(()=>JSON.parse(localStorage.ec5).decks.fixture);
    assert.equal(saved.name,"Status cache rehearsal");assert.deepEqual(saved.cards,{plains:98,"gandalf-the-white":1,"sol-ring":1});
    if(hasNew){
      const skin=page.locator(".system-status-sampler");
      assert.equal(await skin.evaluate(el=>getComputedStyle(el).backgroundClip),"text");
      assert.equal(await page.evaluate(async({expected,revisionStyle})=>{
        const r=await (await caches.open(expected)).match(revisionStyle);
        return r?Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await r.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join(""):null;
      },{expected,revisionStyle}),digest(bytes(candidate,revisionStyle)));
    }
  }
  async function miss(page,key,asset,expectedDirectory){
    const receipt=await page.evaluate(async ({key,asset})=>{
      const cache=await caches.open(key),keys=await cache.keys(),item=keys.find(req=>new URL(req.url).pathname.endsWith("/"+asset));
      if(!item)return null;
      if(!await cache.delete(item))return null;
      const response=await fetch(item.url,{cache:"reload"});
      if(!response.ok)return null;
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
    },{key,asset});
    assert.equal(receipt,digest(bytes(expectedDirectory,asset)),asset+" exact network bytes after forced worker cache miss");
  }
  async function advance(page,v){
    await page.evaluate(async()=>{const r=await navigator.serviceWorker.register("./sw.js");await r.update();});
    await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration()).waiting),null,{timeout:26000});
    const replacement=await activateWaitingWorker(ctx,page,server.base);
    await entry(replacement);
    return replacement;
  }
  let page=await ctx.newPage();
  await entry(page);await page.evaluate(()=>navigator.serviceWorker.ready);
  await entry(page);await verify(page,oldV,false);
  deployment=candidate;allowWorker=false;
  await miss(page,oldV,"styles.css",prior);
  console.log("Old installed worker retrieves the byte-identical legacy stylesheet during a forced cache miss.");
  allowWorker=true;page=await advance(page,newV);await verify(page,newV,true);
  offline=true;await entry(page);await verify(page,newV,true);offline=false;
  rollback=true;allowWorker=false;
  await miss(page,newV,revisionStyle,candidate);
  console.log("Additive rollback preserves the revised physical stylesheet for a still-updated worker's forced cache miss.");
  allowWorker=true;page=await advance(page,oldV);await verify(page,oldV,false);
  offline=true;await entry(page);await verify(page,oldV,false);
  console.log("Exact same-profile old > installed repair > offline > additive rollback > offline, saved deck unchanged.");
 }finally{await browser.close();await server.close()}
}
start().catch(e=>{console.error(e);process.exitCode=1});
