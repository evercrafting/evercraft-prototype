const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const fs=require("node:fs/promises");
const path=require("node:path");
const os=require("node:os");
const {chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary,activateWaitingWorker}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/local-deny-proxy.cjs");
const art="img/primary-3x2/dwarven-citadel-888.webp";
const prior=process.env.EVERCRAFT_PREVIOUS_BUILD,candidate=process.cwd();
const sha=b=>createHash("sha256").update(b).digest("hex");
async function shell(page,dir){
  const html=await fs.readFile(path.join(dir,"index.html"),"utf8");
  const sw=await fs.readFile(path.join(dir,"sw.js"),"utf8");
  const version=sw.match(/var V='([^']+)'/)[1],app=html.match(/app\.js\?v=[\w.\-]+/)[0];
  const css=html.match(/styles\.css\?v=[\w.\-]+/)[0];
  let got;
  const deadline=Date.now()+20000;
  while(!got&&Date.now()<deadline){
    got=await page.evaluate(async({version,app,css,art})=>{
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
      const responses=await Promise.all(["index.html",app,css,art].map(key=>cache.match(key)));
      if(responses.some(r=>!r))return null;
      return Promise.all(responses.map(async response=>{
        const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer()));
        return [...hash].map(x=>x.toString(16).padStart(2,"0")).join("");
      }));
    },{version,app,css,art});
    if(!got)await page.waitForTimeout(100);
  }
  assert.deepEqual(got,[sha(html),sha(await fs.readFile(path.join(dir,"app.js"))),sha(await fs.readFile(path.join(dir,"styles.css"))),sha(await fs.readFile(path.join(dir,art)))]);
  assert.equal(await page.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),version);
}
(async()=>{
  assert(prior,"Set EVERCRAFT_PREVIOUS_BUILD to the exact prior Pages checkout");
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),"evercraft-route-qa-"));
  let root=prior,online=true;
  const initial={prefs:{budget:"20"},decks:{footerQA:{id:"footerQA",name:"Disposable Forge QA deck",cmd:["gandalf-the-white"],cards:{"plains":7,"sol-ring":1},pr:{},runs:[],status:"draft",newAt:{},visibility:"private",audiences:{discover:false,friends:false,pods:[]}}}};
  const server=await serveHomeScreen(()=>root,{connection:()=>online?"online":"offline"});
  const denied=await localDenyProxy(),proxy={...denied.proxy,bypass:"127.0.0.1,localhost"};
  let context;
  try{
    context=await chromium.launchPersistentContext(profile,{...devices["Pixel 7"],proxy,timezoneId:"America/Chicago",locale:"en-US",
      executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
      ignoreDefaultArgs:["--disable-dev-shm-usage"],reducedMotion:"reduce"});
    await context.route(url=>url.origin!==new URL(server.base).origin,route=>route.abort());
    await useLocalLibrary(context,"Offline Forge QA",initial);
    const visit=async(existing)=>{
      const page=existing||await context.newPage();
      page.setDefaultTimeout(20000);
      await page.clock.setFixedTime(new Date("2027-04-09T13:30:00Z"));
      await page.goto(server.base+"#/home");
      await page.locator(".notify-bell").first().waitFor();
      return page;
    };
    const startup=context.pages();
    let page=await visit();
    await Promise.all(startup.map(p=>p.close()));
    await page.waitForFunction(()=>JSON.parse(localStorage.ec5).decks?.footerQA?.name);
    const readState=()=>page.evaluate(()=>{
      const state=JSON.parse(localStorage.ec5);
      return {budget:String(state.prefs.budget),
        decks:Object.keys(state.decks).sort().map(id=>[id,state.decks[id].name,state.decks[id].cards])};
    });
    const existing=await readState();
    assert.equal(existing.budget,"20");
    let baselineAppearance;
    const inspect=async(candidateExpected)=>{
      const name=candidateExpected?"Forge":"Tools";
      const dock=page.locator("#capnav");
      const tab=dock.getByRole("link",{name,exact:true});
      assert.equal(await tab.getAttribute("href"),"#/tools");
      assert.equal(await dock.locator(".cap-in > :is(a,button)").count(),5);
      await tab.focus();
      await tab.press("Enter");
      await page.waitForURL(url=>url.hash==="#/tools");
      await page.getByRole("heading",{name,exact:true}).waitFor();
      assert.equal(await page.title(),candidateExpected?"Forge · EverCraft":"EverCraft · Commander Deck Builder");
      const banner=page.locator(".tools-original-art");
      const snap=await banner.evaluate(async e=>{
        const img=e.querySelector("img");await img.decode();
        const box=x=>{const b=x.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
        const h=e.querySelector("h1"), css=getComputedStyle(h);
        return {src:img.currentSrc,img:box(img),caption:box(h.parentElement),
         ratio:img.naturalWidth/img.naturalHeight,fit:getComputedStyle(img).objectFit,
         type:[css.fontFamily,css.fontSize,css.fontWeight],gradient:getComputedStyle(e,"::after").backgroundImage};
      });
      assert.match(snap.src,/dwarven-citadel-(888|1290|1674)\.webp$/);
      assert(Math.abs(snap.ratio-1.5)<.008);
      assert.equal(snap.fit,"contain");
      const {src,ratio,...appearance}=snap;
      baselineAppearance??=appearance;
      assert.deepEqual(appearance,baselineAppearance);
      if(candidateExpected){assert.equal(await page.locator(".tools-tile").count(),0);assert.equal(await page.locator(".forge-analysis-decks").count(),1);}
      else assert.equal(await page.locator(".tools-tile").count(),await page.locator(".tools-tile-interactions").count()?2:3);
      if(candidateExpected)assert.equal(await tab.locator("path").getAttribute("d"),"M3 17H23V12H59V23H51L43 31V42L51 49V53H19V49L27 42V32C17 30 7 23 3 17Z");
      await dock.getByRole("link",{name:"Home",exact:true}).focus();
      await dock.getByRole("link",{name:"Home",exact:true}).press("Enter");
      await page.getByRole("heading",{name:"Home",exact:true}).waitFor();
      assert.deepEqual(await readState(),existing);
    };
    const update=async(dir)=>{
      if(!page.url().includes("#/home"))await page.goto(server.base+"#/home");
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
    console.log("Persistent Pixel-profile Chromium: exact shell, app, CSS and Dwarven Citadel fallback on worker upgrade; offline Forge, unchanged artwork/position and rollback preserve disposable local deck/preferences PASS");
  }finally{await context?.close();await server.close();await denied.close();await fs.rm(profile,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
