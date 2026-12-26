// Real shell route regression on isolated production-origin fixtures. No live account traffic.
const assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");
const {useLocalLibrary}=require("./support/local-home-screen.cjs");
const origins=["https://joinevercraft.com/","https://evercrafting.github.io/evercraft-prototype/","https://next.joinevercraft.com/"];
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2"};
const engine=process.env.EVERCRAFT_QA_ENGINE||"chromium",wk=engine==="webkit";
const root=process.cwd(),receipt="evercraft:move:v1:notice-dismissed",imported="evercraft:move:v1:imported";
const deck={id:"retained",kind:"sample",name:"Retained QA deck",cmd:["gandalf-the-white"],cards:{"gandalf-the-white":1,plains:99},pr:{},runs:[],notes:[],tests:[]};
(async()=>{
 const deny=await localDenyProxy();
 let browser;
 try{
  browser=await(wk?webkit.launch({proxy:deny.proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({proxy:deny.proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
  for(const origin of origins)for(const [width,retained] of [[320,false],[390,true],[920,false]]){
   const u=new URL(origin),ctx=await browser.newContext({...devices[width<920?(wk?"iPhone 13":"Pixel 7"):(wk?"Desktop Safari":"Desktop Chrome")],viewport:{width,height:844},serviceWorkers:"block",reducedMotion:"reduce"});
   try{
    if(retained){
     await useLocalLibrary(ctx,"Retained QA",{decks:{retained:deck}});
     await ctx.addInitScript(([a,b])=>{if(localStorage.getItem(a)===null)localStorage.setItem(a,"1500000000000");if(localStorage.getItem(b)===null)localStorage.setItem(b,'["prior-transfer"]');},[receipt,imported]);
    }
    const migrationRequests=[];
    await ctx.route("**/*",async r=>{
     const url=new URL(r.request().url());
     if(/\/move\/(?:notice|move)\.js$/.test(url.pathname)||(url.origin!==u.origin&&url.href==="https://joinevercraft.com/manifest.webmanifest"))migrationRequests.push(url.href);
     if(url.origin!==u.origin||!url.pathname.startsWith(u.pathname)||r.request().method()!=="GET")return r.abort();
     let name=url.pathname.slice(u.pathname.length)||"index.html";if(name.endsWith("/"))name+="index.html";
     const file=path.resolve(root,name);
     if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404,body:""});
     const buf=fs.readFileSync(file);
     return r.fulfill({body:name==="index.html"?stripNetworkHints(buf.toString()):buf,contentType:types[path.extname(file)]||"application/octet-stream"});
    });
    const page=await ctx.newPage();page.setDefaultTimeout(15000);
    const noNotice=async()=>{assert.equal(await page.locator("#ec-move-notice").count(),0);assert.equal(await page.getByRole("region",{name:"EverCraft address"}).count(),0);assert.equal(await page.locator('a[href="move/"],a[href="./move/"]').count(),0);assert.deepEqual(migrationRequests,[])};
    await page.goto(origin+(retained?"#/home":"#/signin"),{waitUntil:"domcontentloaded"});
    if(retained)await page.locator("#home-title").waitFor();else await page.getByRole("button",{name:"Continue with Google"}).waitFor();
    await page.waitForTimeout(3200);await noNotice();
    const state=()=>page.evaluate(([a,b])=>({receipt:localStorage.getItem(a),imported:localStorage.getItem(b),cards:JSON.parse(localStorage.ec5||"{}").decks?.retained?.cards}),[receipt,imported]);
    const before=await state();
    if(retained){
     assert.deepEqual(before,{receipt:"1500000000000",imported:'["prior-transfer"]',cards:deck.cards});
     for(const hash of ["#/decks","#/cards","#/home"]){await page.evaluate(h=>location.hash=h,hash);await noNotice();}
    }else assert.equal(before.receipt,null);
    await page.reload({waitUntil:"domcontentloaded"});await page.waitForTimeout(3200);await noNotice();
    assert.deepEqual(await state(),before);
    // Historical direct entry simply returns to the same address; it never runs a transfer.
    await page.goto(new URL("move/",origin).href,{waitUntil:"domcontentloaded"});
    await page.waitForURL(url=>url.origin===u.origin&&url.pathname===u.pathname);
    await noNotice();assert.deepEqual(await state(),before);
    console.log("PASS",engine,origin,width,retained?"retained":"fresh sign-in");
   }finally{await ctx.close();}
  }
 }finally{await browser?.close();await deny.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
