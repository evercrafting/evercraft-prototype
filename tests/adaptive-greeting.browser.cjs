const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=(process.env.EVERCRAFT_QA_ENGINE||process.env.ENGINE)==="webkit";
const widths=wk?[320,390,1024]:[320,412,1280];
const key="evercraft:home-greeting:v2",old="evercraft:home-greeting:v1";
const longName="מסע <b>forest</b> "+ "𐐀".repeat(60);
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const origin=new URL(host.base).origin;
 try {
  for(const width of widths){
   const context=await browser.newContext({
    ...(width<1000?devices[wk?"iPhone 13":"Pixel 7"]:{}),
    viewport:{width,height:850},deviceScaleFactor:1,reducedMotion:"reduce",serviceWorkers:"block"
   });
   await useLocalLibrary(context,"Greeting QA",{profile:{name:"Stale local profile"}});
   await context.route("**/*",r=>{
    const url=new URL(r.request().url());
    if(url.origin===origin)return r.continue();
    if(url.hostname==="api.scryfall.com")return r.fulfill({
     status:404,contentType:"application/json",headers:{"access-control-allow-origin":"*"},
     body:JSON.stringify({object:"error",code:"not_found",details:"Not in the local greeting fixture"})
    });
    return r.abort();
   });
   await context.addInitScript(({key,old,longName})=>{
    window.qaAccount={state:"signed-in",name:longName};
    window.EvercraftAccount={localAccess:()=>true,snapshot:()=>window.qaAccount};
    if(!localStorage.getItem("qa-seed")){
     sessionStorage.setItem(old+":signed-in",JSON.stringify("namedLate:2"));
     sessionStorage.setItem(old,JSON.stringify("late:1"));
     localStorage.setItem(old,JSON.stringify(["late:1"]));
     localStorage.setItem("qa-seed","done");
    }
    Math.random=()=>0;
    Date.prototype.getHours=function(){return window.qaHour??20};
   },{key,old,longName});
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
   const glyph=page.locator("#home-greeting-name");
   const text=()=>page.locator("#home-greeting-time").textContent();
   await glyph.waitFor();
   await page.evaluate(()=>document.fonts.ready);
   const geometry=()=>page.evaluate(()=>[".home-original-art","#home-title","#greet","#home-greeting-name",
     ".home-onboarding"].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x,r.y,r.width,r.height]}));
   const art=await page.locator(".home-original-art img").getAttribute("src");
   const greeting=await geometry();
   assert.equal(await text(),"Good evening,");
   assert.equal(await glyph.textContent(),longName);
   assert.equal(await page.evaluate(({old,key})=>[localStorage.getItem(old),sessionStorage.getItem(old),sessionStorage.getItem(old+":signed-in"),JSON.parse(sessionStorage.getItem(key))],{old,key}).then(JSON.stringify),JSON.stringify([null,null,null,"evening:0"]));
   assert.equal(await glyph.locator("b").count(),0);
   const clipping=await glyph.evaluate(n=>{
    const css=getComputedStyle(n);
    return {overflow:n.scrollWidth>n.clientWidth,ellipsis:css.textOverflow,hidden:css.overflowX,nowrap:css.whiteSpace};
   });
   assert.equal(clipping.ellipsis,"ellipsis");
   assert.equal(clipping.hidden,"hidden");
   assert.equal(clipping.nowrap,"nowrap");
   if(width<1000)assert(clipping.overflow,"The hostile long mobile name must actually exercise clipping");
   assert(await page.locator("#greet").evaluate(n=>n.getAnimations().length===0));
   await page.evaluate(()=>{window.qaHour=8;document.dispatchEvent(new Event("visibilitychange"))});
   assert.equal(await text(),"Good evening,");
   await page.locator("#capnav").getByRole("link",{name:"Decks",exact:true}).click();
   await page.waitForURL("**/#/decks");
   await page.locator("#capnav").getByRole("link",{name:"Home",exact:true}).click();
   await page.waitForURL("**/#/home");
   assert.equal(await text(),"Good evening,");
   await page.reload({waitUntil:"domcontentloaded"});
   await glyph.waitFor();
   assert.equal(await text(),"Good evening,");
   async function account(state,name){
    await page.evaluate(account=>{
     window.qaAccount=account;
     // The real sign-out clears explicit device-use admission. Keep the
     // fixture route mounted to assert that the signed-in name disappears.
     if(account.state==="signed-out")localStorage.removeItem("evercraft:installed-pilot:v1:local-use");
     window.dispatchEvent(new CustomEvent("evercraft:account-changed",{detail:account}));
    },{state,name});
   }
   await account("signed-in","Second account");
   assert.equal(await glyph.textContent(),"Second account");
   assert.equal(await text(),"Good evening,");
   await account("signed-out",longName);
   await page.locator("#greet").waitFor();
   assert.equal(await text(),"Good evening");
   assert.equal(await glyph.textContent(),"");
   assert.deepEqual(await geometry(),greeting);
   assert.equal(await page.locator(".home-original-art img").getAttribute("src"),art);
   assert.deepEqual(errors,[]);
   await context.close();
   console.log(wk?"webkit":"chromium",width,"stable greeting, isolated text and fixed art/title geometry PASS");
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
