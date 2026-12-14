const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const {createHash}=require("node:crypto");
const {tmpdir}=require("node:os");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const candidate=process.env.EVERCRAFT_RULES_RELEASE_BUILD||path.resolve(__dirname,"..");
const previous=process.env.EVERCRAFT_PREVIOUS_BUILD;
assert(previous,"Provide the verified prior Pages build at EVERCRAFT_PREVIOUS_BUILD.");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require(path.join(candidate,"tests/support/local-home-screen.cjs"));
const checksum=bytes=>createHash("sha256").update(bytes).digest("hex");

(async()=>{
 let root=previous;
 let offline=false;
 const site=await serveHomeScreen(()=>root,{connection:()=>offline?"offline":"online"});
 const profile=await fs.mkdtemp(path.join(tmpdir(),"ec-rules-installed-"));
 const device=process.env.EVERCRAFT_INSTALL_DEVICE||"iPhone 13";
 const published=await fs.readFile(path.join(candidate,"rules5.json"));
 const rules=JSON.parse(published);
 let ctx,page;
 try{
  ctx=await chromium.launchPersistentContext(profile,{...devices[device],timezoneId:"America/Chicago",reducedMotion:"reduce",
    executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  await useLocalLibrary(ctx,"Rules Install QA",{decks:{gisa:{id:"gisa",kind:"built",name:"Disposable Rules QA deck",
   cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:99},pr:{},runs:[],notes:[]}}});
  await ctx.route(url=>url.origin!==new URL(site.base).origin,route=>{
   if(offline)return route.abort();
   const pathname=new URL(route.request().url()).pathname;
   const headers={"access-control-allow-origin":"*"};
   if(pathname.endsWith("/rules-data/status.json")){
    return route.fulfill({headers,json:{sha256:rules.sha256,effective:rules.effective,checkedAt:new Date().toISOString()}}); // Current production shape.
   }
   if(pathname.endsWith("/rules-data/rules.json"))return route.fulfill({headers,body:published,contentType:"application/json"});
   return route.abort();
  });
  [page]=ctx.pages();
  page.setDefaultTimeout(22000);
  const activeVersion=async dir=>{
   const script=await fs.readFile(path.join(dir,"sw.js"),"utf8");
   const version=script.match(/var V='([^']+)'/)[1];
   await page.waitForFunction(version=>new Promise(resolve=>{
    const worker=navigator.serviceWorker.controller;
    if(!worker||worker.state!=="activated"){resolve(false);return}
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();resolve(false)},500);
    channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data===version)};
    worker.postMessage({type:"shell-version"},[channel.port2]);
   }),version);
   const index=await fs.readFile(path.join(dir,"index.html"),"utf8");
   const app=index.match(/app\.js\?v=[\w.-]+/)[0];
   assert.equal(await page.evaluate(version=>document.querySelector('meta[name="evercraft-shell-version"]')?.content===version,version),true);
   for(const [resource,file] of [["index.html","index.html"],[app,"app.js"]]){
    const url=new URL(resource,site.base).href;
    let actual;
    for(let attempt=0;attempt<40&&!actual;attempt++){
     actual=await page.evaluate(async ({version,url})=>{
      const hit=await (await caches.open(version)).match(url);
      if(!hit)return null;
      const digest=await crypto.subtle.digest("SHA-256",await hit.arrayBuffer());
      return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
     },{version,url});
     if(!actual)await page.waitForTimeout(100);
    }
    if(!actual)console.error(await page.evaluate(async version=>({version,location:location.href,keys:await caches.keys(),
      matching:(await (await caches.open(version)).keys()).map(r=>r.url).slice(0,3)}),version));
    assert.equal(actual,checksum(await fs.readFile(path.join(dir,file))));
   }
   return version;
  };
  const ask=async expected=>{
   await page.locator("#rqq").fill("CR 704.5aa");
   await page.getByRole("button",{name:"Ask",exact:true}).tap();
   const answer=page.locator("#rans");
   await answer.getByText(expected,{exact:true}).waitFor();
   return answer.innerText();
  };
  const transition=async dir=>{
   root=dir;
   await page.evaluate(async()=> (await navigator.serviceWorker.getRegistration()).update());
   await page.waitForFunction(async()=> (await navigator.serviceWorker.getRegistration()).waiting?.state==="installed");
   page=await activateWaitingWorker(ctx,page,site.base);
   await page.goto(site.base+"#/tools/ask",{waitUntil:"domcontentloaded"});
   return activeVersion(dir);
  };
  await page.goto(site.base+"#/home",{waitUntil:"domcontentloaded"});
  await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
  const original=await activeVersion(previous);
  const saved=await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa));
  assert.match(saved,/Disposable Rules QA deck/);
  await page.goto(site.base+"#/tools/ask");
  await ask("Rule 704.5aa was not found in this edition.");
  const current=await transition(candidate);
  assert.match(await ask("Official rule 704.5aa"),/Current source check unavailable/);
  assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa)),saved);
  await page.waitForFunction(async version=>!!await (await caches.open(version)).match("rules5.json?v=2"),current);
  offline=true;
  await ctx.setOffline(true);
  await page.reload({waitUntil:"domcontentloaded"});
  assert.equal(await activeVersion(candidate),current);
  assert.match(await ask("Official rule 704.5aa"),/Saved copy used/);
  assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa)),saved);
  offline=false;
  await ctx.setOffline(false);
  assert.equal(await transition(previous),original);
  assert.equal(await page.evaluate(()=>JSON.stringify(JSON.parse(localStorage.ec5).decks.gisa)),saved);
  console.log("PASS "+device+" controlled Rules service worker upgrade, cached 704.5aa offline, and exact prior rollback with unchanged deck.");
 }finally{await ctx?.close();await site.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1});
