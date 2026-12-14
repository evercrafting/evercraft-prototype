const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fs=require("node:fs/promises");

(async()=>{
 const repo=process.env.EVERCRAFT_SIDEBAR_REPO||process.cwd();
 const historical=process.env.EVERCRAFT_SIDEBAR_BASELINE==="1";
 const host=await serveHomeScreen(()=>repo,{transform:(p,b)=>p!=="/index.html"?b:
  b.toString().replace(/<link\b[^>]*\brel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi,"")});
 const name=process.env.ENGINE||"chromium",engine=name==="webkit"?webkit:chromium;
 const browser=await engine.launch(engine===chromium?{executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}:{});
 try{
  for (const [width,height,safeTop,safeBottom] of [[320,450,20,22],[390,844,47,34],[430,570,59,34]]){
   const context=await browser.newContext({...devices[engine===chromium?"Pixel 7":"iPhone 13"],
      viewport:{width,height},screen:{width,height},deviceScaleFactor:1,serviceWorkers:"block",reducedMotion:"reduce"});
   await useLocalLibrary(context,"Sidebar fixture");
   await context.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
   await context.addInitScript(({safeTop,safeBottom})=>{
    Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
    document.addEventListener("DOMContentLoaded",()=>{
      document.documentElement.style.setProperty("--sat",safeTop+"px");
      document.documentElement.style.setProperty("--sab",safeBottom+"px");
    },{once:true});
   },{safeTop,safeBottom});
   const page=await context.newPage();
   await page.goto(host.base+"#/home");
   const drawer=page.getByRole("dialog",{name:"Menu"});
   const opener=page.getByRole("button",{name:"Open menu"});
   const close=drawer.getByRole("button",{name:"Close menu"});
   await opener.tap();
   await drawer.waitFor();
   await page.locator(".drawer.on").waitFor();
   const background=()=>page.evaluate(()=>{
    const d=document.querySelector(".drawer"),nav=document.querySelector("#dock"),app=document.querySelector("#app");
    return [getComputedStyle(nav).visibility,nav.inert,app.inert,d.scrollTop];
   });
   if(!historical)assert.deepEqual(await background(),["hidden",true,true,0]);
   const scroll=historical?drawer:drawer.locator(".dr-scroll");
   const cap=()=>close.boundingBox();
   const before=await cap();
   const shot=async tag=>{
    const bytes=await page.screenshot({scale:"css"});
    if(process.env.SHOTS){
     await fs.mkdir(process.env.SHOTS,{recursive:true});
     await fs.writeFile(process.env.SHOTS+"/"+name+"-"+width+"-"+tag+".png",bytes);
    }
    const png=PNG.sync.read(bytes),at=(x,y)=>{
     const i=(png.width*y+x)*4;return [...png.data.slice(i,i+3)];
    };
    return Array.from({length:height-20},(_,i)=>at(4,i+10));
   };
   const top=await shot("top");
   await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
   const bottom=await shot("bottom");
   const maxDelta=Math.max(...top.map((p,i)=>Math.max(...p.map((v,c)=>Math.abs(v-bottom[i][c])))));
   const final=await drawer.getByRole("button",{name:"Sign Out",exact:true}).boundingBox();
   if(historical){
    console.log(name,width,height,"baseline",await background(),"material gutter changes",maxDelta,"RGB units");
    continue;
   }
   assert.equal((await cap()).y,before.y,"Close remains reachable while menu is scrolled");
   assert.deepEqual(await background(),["hidden",true,true,0],"the enclosing glass pane never becomes a scroller");
   assert(maxDelta<=1,"painted glass gutter must not disappear on scroll: "+maxDelta);
   assert(final.y+final.height<=height-safeBottom-12,`last action clears the installed safe-area: ${final.y+final.height} <= ${height-safeBottom-12}`);
   assert(final.height>=44,"visible bottom action has a full touch target");
   await drawer.getByRole("button",{name:"Sign Out",exact:true}).focus();
   await page.keyboard.press("Tab");
   assert.equal(await close.evaluate(el=>el===document.activeElement),true,"menu keyboard focus wraps inside the dialog");
   await page.keyboard.press("Escape");
   await drawer.waitFor({state:"detached"});
   assert.equal(await opener.evaluate(el=>el===document.activeElement),true);
   for(let i=0;i<2;i++){
    await opener.tap();
    await drawer.waitFor();
    await page.goBack();
    await drawer.waitFor({state:"detached"});
    assert.equal(await page.locator("#dock").evaluate(el=>getComputedStyle(el).visibility),"visible");
    assert.equal(await page.locator("#dock").evaluate(el=>el.inert),false);
   }
   await opener.tap();
   await drawer.getByRole("link",{name:"New Releases",exact:true}).tap();
   await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
   await drawer.waitFor({state:"detached"});
   assert.equal(await page.locator("#app").evaluate(el=>el.inert),false,"destination is interactive");
   console.log(name,width,height,"stationary glass, fixed controls, dock suppressed, safe area, focus and Back: PASS");
   await context.close();
  }
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
