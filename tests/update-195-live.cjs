const assert=require("node:assert/strict");
const fs=require("node:fs");
const crypto=require("node:crypto");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const expected=fs.readFileSync("index.html","utf8").match(/<meta name="evercraft-shell-version" content="([^"]+)"/)[1];
const origins=["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/"];
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({args:["--no-sandbox"],executablePath:process.env.EVERCRAFT_QA_CHROMIUM}));
 try{
  for(const origin of origins){
   for(const asset of ["index.html","app.js","sw.js","rules-interactions.js","styles.css"]){
    let matched=false;
    for(let attempt=0;attempt<20;attempt++){
     // Check the exact URL actually referenced by the published shell.
     // Bare CDN URL aliases may remain cached although the versioned app
     // asset is already current. Index and service worker stay unversioned.
     const pinned=["app.js","styles.css","rules-interactions.js"].includes(asset)
       ?fs.readFileSync("index.html","utf8").match(new RegExp('["]'+asset.replace(".","\\.")+'([?]v=[^"]+)["]'))?.[1]:"";
     assert(pinned!==undefined,"missing actual published asset pin: "+asset);
     const response=await fetch(origin+asset+pinned,{cache:"no-store"});
     if(response.status===200 && hash(Buffer.from(await response.arrayBuffer()))===hash(fs.readFileSync(asset))){matched=true;break}
     if(attempt===0||attempt===19)console.log("Asset pin readback retry",origin,asset+pinned,response.status);
     if(attempt<19)await new Promise(r=>setTimeout(r,5000));
    }
    assert(matched,"exact live bytes not found: "+origin+asset);
   }
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:390,height:780},serviceWorkers:"allow",reducedMotion:"reduce"});
   try{
    const page=await ctx.newPage();page.setDefaultTimeout(60000);
    await page.goto(origin+"#/home",{waitUntil:"domcontentloaded"});
    const guest=page.getByRole("button",{name:"Continue as guest",exact:true}),home=page.locator("#home-title");
    await guest.or(home).first().waitFor();
    if(await guest.isVisible())await guest.click();
    const notice=page.getByRole("button",{name:"Not now",exact:true});
    if(await notice.isVisible())await notice.click();
    await home.waitFor();
    const pin=fs.readFileSync("index.html","utf8").match(/app\.js\?v=[\w.-]+/)[0];
    const evidence={expected,pin,hash:hash(fs.readFileSync("app.js"))};
    async function waitVerified(check,input,{timeout}){
      const deadline=Date.now()+timeout;
      do{
        if(await page.evaluate(check,input)===true)return;
        await page.waitForTimeout(300);
      }while(Date.now()<deadline);
      throw new Error("Verification timed out: "+origin+" "+check.toString().slice(0,65));
    }
    async function exact(){
      await waitVerified(async({expected,pin,hash})=>{
        const ctl=navigator.serviceWorker.controller;
        if(!ctl||ctl.state!=="activated"||document.querySelector('meta[name="evercraft-shell-version"]')?.content!==expected)return false;
        const channel=new MessageChannel(),v=await new Promise(resolve=>{
          const t=setTimeout(()=>resolve(null),1800);
          channel.port1.onmessage=e=>{clearTimeout(t);resolve(e.data)};
          ctl.postMessage({type:"shell-version"},[channel.port2]);
        });
        if(v!==expected||!await caches.has(expected))return false;
        const c=await caches.open(expected),res=await c.match(new URL(pin,document.baseURI).href);
        if(!res||!await c.match("index.html"))return false;
        const digest=await crypto.subtle.digest("SHA-256",await res.arrayBuffer());
        return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")===hash;
      },evidence,{timeout:120000});
    }
    await exact();await page.reload({waitUntil:"domcontentloaded"});await home.waitFor();await exact();
    assert.equal(await page.locator("#offline-shell-notice").count(),0);
    const worker=fs.readFileSync('sw.js','utf8');
    const pins=JSON.parse(worker.match(/const SHELL_INTEGRITY = (\{[\s\S]*?\n\});/)[1]);
    const assets=worker.match(/const SHELL=\[([\s\S]*?)\];/)[1].split("\n").map(l=>l.trim().match(/^'([^']+)'[,]?$/)?.[1]).filter(Boolean);
    assert(assets.length>=100&&Object.keys(pins).length>=100);
    assert(Object.keys(pins).every(k=>assets.includes(k)));
    const checkpoint=async()=>page.evaluate(async expected=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const c=await caches.open(expected),keys=await c.keys();
      return {count:keys.length,active:reg?.active?.state,installing:reg?.installing?.state,waiting:reg?.waiting?.state,marker:!!await c.match("__evercraft-shell-active"),index:!!await c.match("index.html")};
    },expected);
    console.log(origin,"immediate",JSON.stringify(await checkpoint()));
    await waitVerified(async({expected,assets})=>{
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg||reg.installing||reg.waiting||!await caches.has(expected))return false;
      const keys=new Set((await (await caches.open(expected)).keys()).map(k=>k.url));
      return assets.every(k=>keys.has(new URL(k,reg.scope).href));
    },{expected,assets},{polling:500,timeout:120000});
    console.log(origin,"settled",JSON.stringify(await checkpoint()));
    const failures=await page.evaluate(async({assets,pins,expected})=>{
      const c=await caches.open(expected),errors=[];
      const scope=(await navigator.serviceWorker.getRegistration()).scope;
      const keys=await c.keys();
      const stored=new Map(keys.map(k=>[k.url,k]));
      for(const path of assets){
        const url=new URL(path,scope).href,key=stored.get(url),r=await c.match(key||url);
        if(!r?.ok){errors.push([path,pins[path]||'required',key?'key-without-response':'missing']);continue;}
        if(!pins[path])continue;
        const sum=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
        const actual='sha256-'+btoa(String.fromCharCode(...new Uint8Array(sum)));
        if(actual!==pins[path])errors.push([path,pins[path],actual]);
      }
      return {errors,scope,before:keys.length,after:(await c.keys()).length,names:await caches.keys()};
    },{assets,pins,expected});
    console.log("Installed cache",origin,assets.length,"resources",Object.keys(pins).length,"hashes",JSON.stringify({...failures,errors:failures.errors.slice(0,3),count:failures.errors.length}));
    if(failures.errors.length){process.exitCode=1;continue;}
    await page.reload({waitUntil:"load"});await home.waitFor();await exact();
    const last=await checkpoint();
    console.log(origin,"repeat load",JSON.stringify(last));
    assert(last.index&&last.count>=assets.length&&!last.installing&&!last.waiting);
    console.log("PASS",origin,expected,wk?"WebKit":"Chromium","live guest home, reload, exact installed bytes and matching active worker");
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
