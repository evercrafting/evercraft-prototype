const assert=require("node:assert/strict");
const fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path");
const {createHash}=require("node:crypto");
const {webkit,chromium,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const {localDenyProxy}=require("./support/profile-deny-proxy.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit",desktop=process.env.EC_SHELL_DESKTOP==="1";
const root=process.cwd(),prior=process.env.EC_PRE_ADOPTION_BUILD;
const digest=text=>"sha256-"+createHash("sha256").update(text).digest("base64");
async function bundle(){
  const [worker,html,app]=await Promise.all(["sw.js","index.html","app.js"].map(file=>fs.readFile(path.join(root,file),"utf8")));
  const version=worker.match(/var V='([^']+)'/)[1],pin=html.match(/app\.js\?v=[\w.-]+/)[0];
  return name=>{
    const v=version+"-"+name,p=pin+"-"+name;
    const page=html.replaceAll(version,v).replaceAll(pin,p);
    const body=app+"\n// exact test release "+name+"\n";
    const sw=worker.replaceAll(version,v).replaceAll(pin,p).replaceAll(digest(html),digest(page)).replaceAll(digest(app),digest(body));
    return {version:v,pin:p,html:page,app:body,worker:sw};
  };
}
(async()=>{
  const make=await bundle(),A=make("fixture-a"),B=make("fixture-b"),C=make("fixture-c"),D=make("fixture-d");
  const baseline=process.env.EC_VALIDATE_OLD_WAIT==="1";
  let release=A,stale=false,attempts=0;
  const server=await serveHomeScreen(()=>baseline?prior:root,{async transform(file,data){
    if(!release)return data;
    if(file==="/index.html")return release.html;
    if(file==="/sw.js")return release.worker;
    if(file==="/app.js"){attempts++;return stale?B.app:release.app}
    return data;
  }});
  const deny=await localDenyProxy(),profile=await fs.mkdtemp(path.join(process.env.EC_ADOPTION_PROFILE_BASE||os.tmpdir(),"ec-shell-adoption-qa-"));
  const browser=wk?webkit:chromium;
  let ctx;
  const deck={id:"adoption-qa",name:"Persist through cutover",kind:"built",cmd:["ghoulcaller-gisa"],
    cards:{"ghoulcaller-gisa":1,swamp:97,"sol-ring":1},pr:{"sol-ring":{set:"cmm",cn:"396",finish:"foil"}},
    cover:{art:"",name:"keep old cover fields"},runs:[],notes:[{at:1,text:"Keep this draft note"}],tests:[],newAt:{},
    status:"draft",opened:1,created:1,edited:1,visibility:"private",audiences:{discover:false,friends:false,pods:[]}};
  try{
    if(baseline){assert.ok(prior);release=null}
    ctx=await browser.launchPersistentContext(profile,{...(desktop?{viewport:{width:1280,height:850}}:devices[wk?"iPhone 13":"Pixel 7"]),
      executablePath:wk?process.env.EC_WEBKIT:process.env.EVERCRAFT_QA_CHROMIUM,proxy:{...deny.proxy,bypass:"127.0.0.1,localhost"},
      serviceWorkers:"allow",reducedMotion:"reduce",...(!wk&&{args:["--no-sandbox","--disable-gpu","--disable-dev-shm-usage","--disable-background-networking","--disk-cache-size=8388608"]})});
    await useLocalLibrary(ctx,"Warm update QA",{decks:{"adoption-qa":deck}});
    await ctx.addInitScript(isStandalone=>{
      if(isStandalone)Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
    },!desktop);
    const p=await ctx.newPage();await Promise.all(ctx.pages().filter(q=>q!==p).map(q=>q.close()));p.setDefaultTimeout(20000);
    const save=()=>p.evaluate(()=>{const {opened,...saved}=JSON.parse(localStorage.ec5).decks["adoption-qa"];return saved});
    let loads=0;
    p.on("domcontentloaded",()=>loads++);
    const count=()=>loads;
    const press=locator=>desktop?locator.click():locator.tap();
    const wake=async(type="focus")=>{await p.bringToFront();await p.evaluate(type=>window.dispatchEvent(new Event(type)),type)};
    async function until(label,check,timeout=22000){
      const deadline=Date.now()+timeout;
      while(Date.now()<deadline){
        try{if(await check())return}catch(error){if(!/context was destroyed|navigation/i.test(String(error)))throw error}
        await new Promise(r=>setTimeout(r,180));
      }
      const hint=await p.evaluate(async()=>({meta:document.querySelector('meta[name="evercraft-shell-version"]')?.content?.split("-").slice(-2).join("-"),
        active:(await navigator.serviceWorker.getRegistration())?.active?.state,waiting:(await navigator.serviceWorker.getRegistration())?.waiting?.state,
        route:location.hash,visibility:document.visibilityState,focus:document.activeElement?.tagName,
        guard:sessionStorage.getItem("evercraft:shell:last-auto-reload")?.split("-").slice(-2).join("-")}));
      assert.fail(label+" "+JSON.stringify(hint));
    }
    const waitWorker=()=>until("waiting release",()=>p.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.waiting));
    async function exact(target){
      await until("exact "+target.version.split("-").slice(-2).join("-"),()=>p.evaluate(async ({version,pin})=>{
        const ctl=navigator.serviceWorker.controller;
        if(!ctl||ctl.state!=="activated"||document.querySelector('meta[name="evercraft-shell-version"]')?.content!==version||
           ![...document.scripts].some(script=>script.getAttribute("src")===pin))return false;
        const channel=new MessageChannel();
        const active=await new Promise(resolve=>{
          const timeout=setTimeout(()=>{channel.port1.close();resolve(null)},750);
          channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data)};
          ctl.postMessage({type:"shell-version"},[channel.port2]);
        });
        return active===version&&!!await (await caches.open(version)).match(pin);
      },target),26000);
      await p.waitForLoadState("domcontentloaded");
    }
    await p.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
    if(baseline){
      await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated");
      const old=await p.locator('meta[name="evercraft-shell-version"]').getAttribute("content");
      release=B;
      await p.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
      await waitWorker();await wake();
      assert.equal(await p.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),old);
      console.log("BASELINE: complete waiting release does not replace the old open app on foreground.");
      return;
    }
    await exact(A);
    const original=await save(),start=await count();
    await p.evaluate(()=>{location.hash="#/decks"});
    await press(p.getByRole("button",{name:"New Deck"}));
    await press(p.getByRole("button",{name:/Build from scratch/}));
    await p.locator("#ndname").fill("Unsaved setup must remain");
    await p.waitForTimeout(5300);
    release=B;await wake();
    await waitWorker();
    assert.equal(await count(),start);
    assert.equal(await p.locator("#ndname").inputValue(),"Unsaved setup must remain");
    await press(p.locator(".scratch-builder").getByRole("button",{name:"Close",exact:true}));
    await exact(B);
    assert.equal(await count(),start+1);
    assert.deepEqual(await save(),original);
    console.log("PASS first release downloads, held during unsaved setup, then activates on the same open app.");
    await p.evaluate(()=>{location.hash="#/list/adoption-qa"});
    const editedCard=p.locator("#g-sol-ring .ec-card-quick-trigger");
    await press(editedCard);
    await press(p.getByRole("button",{name:"Remove from deck",exact:true}));
    await p.locator("#ubsave").waitFor({state:"visible"});
    const another=await ctx.newPage();
    await another.goto(server.base+"#/home",{waitUntil:"domcontentloaded"});
    await another.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await p.waitForTimeout(5300);release=C;await wake("online");
    await waitWorker();
    assert.equal(await count(),start+1);
    assert(await p.locator("#ubsave").isVisible());
    await press(p.locator("#ubundo"));
    await p.evaluate(()=>{location.hash="#/home"});
    await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
    await p.waitForTimeout(2200);
    assert.equal(await count(),start+1);
    await another.close();await wake();
    await exact(C);
    assert.equal(await count(),start+2);assert.deepEqual(await save(),original);
    console.log("PASS second consecutive release waits for the other tab, then adopts without a restart.");
    stale=true;release=D;const before=attempts;
    await p.waitForTimeout(5300);await wake("online");
    await p.waitForFunction(()=>!document.hidden);
    const attemptDeadline=Date.now()+15000;
    while(attempts<=before&&Date.now()<attemptDeadline)await new Promise(resolve=>setTimeout(resolve,200));
    assert(attempts>before,"browser attempted the new release");
    await until("discarded incomplete candidate",()=>p.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();return !reg.installing&&!reg.waiting}));
    assert.equal(await count(),start+2);
    assert.equal(await p.locator('meta[name="evercraft-shell-version"]').getAttribute("content"),C.version);
    stale=false;await p.waitForTimeout(5300);await wake("online");
    await exact(D);
    assert.equal(await count(),start+3);assert.deepEqual(await save(),original);
    await ctx.setOffline(true);await p.reload({waitUntil:"domcontentloaded"});
    await p.getByRole("heading",{name:"Home",exact:true}).waitFor();
    assert.deepEqual(await save(),original);
    console.log("PASS rejects incomplete update, recovers on reconnect and uses exact full offline shell and saved data.");
  }finally{await ctx?.close();await server.close();await deny.close();await fs.rm(profile,{recursive:true,force:true})}
})().catch(error=>{console.error(error);process.exitCode=1});
