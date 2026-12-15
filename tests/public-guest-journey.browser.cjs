// Two-origin rehearsal: actual public HTML and installed app, no real OAuth or accounts.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const site="https://joinevercraft.com", app="https://evercrafting.github.io/evercraft-prototype/";
const installed=new URL(app), broker="https://evercraft-owner-social.evercraft-app.workers.dev";
const roots=[path.resolve(process.argv[2]),path.resolve(process.argv[3])];
const type={".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2",".json":"application/json",".webmanifest":"application/manifest+json"};
const key="evercraft:installed-pilot:v1:local-use";
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"],ignoreDefaultArgs:["--disable-dev-shm-usage"]}));
 try{
  for(const mode of ["guest","sign-in","bad-query","valid-existing"]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
   let starts=0;
   const opaqueFixture={decks:{},customSavedMarker:"Keep the original"}, sessionKey="evercraft:installed-pilot:v1:session";
   await context.addInitScript(({origin,mode,sessionKey,opaqueFixture})=>{
    if(location.origin!==origin)return;
    if(mode==="valid-existing"){
     localStorage.setItem("ec5",JSON.stringify(opaqueFixture));
     localStorage.setItem(sessionKey,JSON.stringify({access:"a".repeat(43),expires:Date.now()+60000}));
    }
    window.visibleSignIn=false;
    function record(){
     window.visibleSignIn||=Array.from(document.querySelectorAll('.signin [data-verified-auth]')).some(el=>el.getClientRects().length>0&&getComputedStyle(el).visibility==="visible"&&getComputedStyle(el).opacity!=="0");
     if(!window.visibleSignIn)requestAnimationFrame(record);
    }
    requestAnimationFrame(record);
   },{origin:installed.origin,mode,sessionKey,opaqueFixture});
   await context.route("**/*",async r=>{
    const url=new URL(r.request().url());
    if(url.origin===broker){
     const headers={"Access-Control-Allow-Origin":installed.origin,"Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS","Cache-Control":"private, no-store"};
     if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
     if(url.pathname==="/auth/pages-social"){starts++;return r.fulfill({status:400,headers});}
     if(url.pathname==="/auth/providers")return r.fulfill({status:200,headers,json:{providers:["google","discord"]}});
     if(mode==="valid-existing"&&r.request().method()==="POST"){
      const action=r.request().postDataJSON().action;
      if(action==="profile.read")return r.fulfill({status:200,headers,json:{data:[{id:"60000000-0000-4000-8000-000000000001",relationship:"self",handle:"qa",display_name:"QA existing"}]}});
      return r.fulfill({status:200,headers,json:{data:[]}});
     }
     return r.fulfill({status:401,headers,json:{error:"Signed out fixture"}});
    }
    const isSite=url.origin===site;
    if(!isSite&&(url.origin!==installed.origin||!url.pathname.startsWith(installed.pathname)))return r.abort();
    const root=roots[isSite?0:1], local=isSite?url.pathname.slice(1):url.pathname.slice(installed.pathname.length);
    const file=path.resolve(root,(local||"")+(!local||local.endsWith("/")?"index.html":""));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return r.fulfill({status:404});
    return r.fulfill({path:file,contentType:type[path.extname(file)]||"application/octet-stream"});
   });
   const page=await context.newPage();
   await page.goto(site+"/join/");
   assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
   if(mode==="bad-query")await page.goto(app+"?return=unknown#/signin?guest=1");
   else await page.getByRole("link",{name:mode==="sign-in"?"Sign in":"Explore as guest",exact:true}).click();
   if(mode==="guest"||mode==="valid-existing"){
    await page.waitForURL(u=>u.origin===installed.origin&&u.hash==="#/home");
    await page.locator(".home-masthead").waitFor();
    await page.waitForFunction(expected=>window.EvercraftAccount?.snapshot().state===expected,mode==="guest"?"signed-out":"signed-in");
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),"1");
    assert.equal(await page.evaluate(()=>window.visibleSignIn),false);
    const expectedName=mode==="guest"?"":"QA existing";
    await page.waitForFunction(expected=>document.querySelector("#home-greeting-name")?.textContent===expected,expectedName);
    assert.equal((await page.locator("#home-greeting-time").textContent()).endsWith(","),Boolean(expectedName));
    if(mode==="valid-existing"){
     assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec5).customSavedMarker),opaqueFixture.customSavedMarker);
     assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).access,sessionKey),"a".repeat(43));
    }
   }else{
    await page.getByRole("button",{name:"Continue with Google"}).waitFor();
    await page.getByRole("button",{name:"Continue with Discord"}).waitFor();
    await page.getByRole("button",{name:"Continue as guest"}).waitFor();
    const brand=page.getByRole("img",{name:"EverCraft",exact:true});
    await brand.waitFor();
    await brand.locator("img[src$='evercraft-wordmark-ivory.svg']").evaluate(img=>img.decode());
    assert.equal(await brand.locator("img[src$='evercraft-icon-small-red.svg']").count(),1);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
   }
   assert.equal(starts,0,"Opening a link must not initiate an OAuth transaction");
   await context.close();
   console.log(wk?"WPE iPhone":"Chromium Pixel",mode,"PASS");
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
