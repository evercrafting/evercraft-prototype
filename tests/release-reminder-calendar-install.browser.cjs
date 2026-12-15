const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const prior=process.env.EVERCRAFT_PREVIOUS_BUILD,candidate=process.cwd();
const id="precon:qa:offline-calendar",day="2027-04-09";
const href="#/new/precons?release="+encodeURIComponent(id);
const sha=b=>createHash("sha256").update(b).digest("hex");
async function shell(page,dir){
  const html=await fs.readFile(path.join(dir,"index.html"),"utf8");
  const sw=await fs.readFile(path.join(dir,"sw.js"),"utf8");
  const version=sw.match(/var V='([^']+)'/)[1],app=html.match(/app\.js\?v=[\w.\-]+/)[0];
  let got;
  const deadline=Date.now()+20000;
  while(!got&&Date.now()<deadline){
    got=await page.evaluate(async({version,app})=>{
      const controller=navigator.serviceWorker.controller;
      if(!controller||controller!==(await navigator.serviceWorker.getRegistration())?.active)return null;
      const expected=await new Promise(resolve=>{
        const channel=new MessageChannel();
        const timeout=setTimeout(()=>finish(false),500);
        function finish(value){clearTimeout(timeout);channel.port1.close();resolve(value);}
        channel.port1.onmessage=e=>finish(e.data===version);
        controller.postMessage({type:"shell-version"},[channel.port2]);
      });
      if(!expected)return null;
      const cache=await caches.open(version);
      const responses=await Promise.all(["index.html",app].map(key=>cache.match(key)));
      if(responses.some(r=>!r))return null;
      return Promise.all(responses.map(async response=>{
        const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer()));
        return [...hash].map(x=>x.toString(16).padStart(2,"0")).join("");
      }));
    },{version,app});
    if(!got)await page.waitForTimeout(100);
  }
  assert.deepEqual(got,[sha(html),sha(await fs.readFile(path.join(dir,"app.js")))]);
  assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),version);
}
(async()=>{
  assert(prior,"Set EVERCRAFT_PREVIOUS_BUILD to the exact prior Pages checkout");
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),"evercraft-calendar-qa-"));
  let root=prior,online=true;
  const initial={feed:{alerts:{[id]:true},inboxRead:{["release:"+id]:true},
    inboxReleases:{[id]:{id:"release:"+id,title:"Offline Calendar QA",type:"Release",detail:"Scheduled release day is here.",
      calendarDate:day,date:Date.parse(day),href}}}};
  const server=await serveHomeScreen(()=>root,{connection:()=>online?"online":"offline"});
  let context;
  try{
    context=await chromium.launchPersistentContext(profile,{...devices["Pixel 7"],timezoneId:"America/Chicago",locale:"en-US",
      executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
      ignoreDefaultArgs:["--disable-dev-shm-usage"],reducedMotion:"reduce"});
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
    await useLocalLibrary(context,"Offline calendar QA",initial);
    const visit=async(existing)=>{
      const page=existing||await context.newPage();
      page.setDefaultTimeout(20000);
      await page.clock.setFixedTime(new Date("2027-04-09T13:30:00Z"));
      await page.goto(server.base+"#/decks");
      await page.locator(".notify-bell").first().waitFor();
      return page;
    };
    const startup=context.pages();
    let page=await visit();
    await Promise.all(startup.map(p=>p.close()));
    const existing=await page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
    const inspect=async(candidateExpected)=>{
      await page.locator(".notify-bell").first().tap();
      const row=page.locator('[data-note-key="local:release:'+id+'"]');
      await row.waitFor();
      assert.equal(await row.evaluate(el=>el.closest("[data-note-group]").dataset.noteGroup),candidateExpected?"today":"earlier");
      assert.equal(await row.locator("time").innerText(),candidateExpected?"Apr 9":"Apr 8");
      assert.equal(await row.locator("time").getAttribute("datetime"),candidateExpected?day:new Date(day).toISOString());
      assert.equal(await row.evaluate(el=>el.classList.contains("unread")),false);
      const state=await page.evaluate(()=>JSON.parse(localStorage.ec5).feed);
      for(const key of ["inboxRead","inboxReleases","alerts"])assert.deepEqual(state[key],existing[key]);
    };
    const update=async(dir)=>{
      root=dir;
      await page.evaluate(async()=>await (await navigator.serviceWorker.getRegistration()).update());
      const deadline=Date.now()+20000;
      while(!await page.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).waiting?.state==="installed")){
        assert(Date.now()<deadline,"Expected a waiting service worker");
        await page.waitForTimeout(100);
      }
      page=await visit(await activateWaitingWorker(context,page,server.base));
      await shell(page,dir);
    };
    const offline=async(dir)=>{
      await page.close();online=false;await context.setOffline(true);
      page=await visit();await shell(page,dir);
    };
    await shell(page,prior);
    await inspect(false);
    await update(candidate);await offline(candidate);await inspect(true);
    online=true;await context.setOffline(false);
    await update(prior);await offline(prior);await inspect(false);
    console.log("Persistent Pixel-profile Chromium: exact shell and controlling worker upgrade, offline calendar display, offline rollback and unchanged local reminder receipt/read state PASS");
  }finally{await context?.close();await server.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
