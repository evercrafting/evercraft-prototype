const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const fs=require("node:fs/promises");
const {localDenyProxy,stripNetworkHints}=require("./support/profile-deny-proxy.cjs");

(async()=>{
 const repo=process.env.EVERCRAFT_SIDEBAR_REPO||process.cwd();
 const historical=process.env.EVERCRAFT_SIDEBAR_BASELINE==="1";
 const host=await serveHomeScreen(()=>repo,{transform:(p,b)=>p!=="/index.html"?b:
  stripNetworkHints(b.toString())});
 const name=process.env.ENGINE||"chromium",engine=name==="webkit"?webkit:chromium;
 const closed=await localDenyProxy(host.base),proxy={...closed.proxy,bypass:"127.0.0.1,localhost"};
 const browser=await engine.launch(engine===chromium?{proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--disable-background-networking"]}:{proxy});
 try{
  for (const [width,height,safeTop,safeBottom] of [[320,450,20,22],[390,844,47,34],[430,570,59,34],[1280,570,0,0]]){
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
   const startup=[];page.on("pageerror",e=>startup.push(e.message));page.on("requestfailed",req=>{if(new URL(req.url()).origin===new URL(host.base).origin)startup.push(req.url()+" "+req.failure()?.errorText)});
   const landing=await page.goto(host.base+"#/home");assert(landing?.ok(),"Exact loopback fixture must load "+landing?.status());
   const drawer=page.getByRole("dialog",{name:"Menu"});
   const opener=page.getByRole("button",{name:"Open menu"});
   const close=drawer.getByRole("button",{name:"Close menu"});
   try{await opener.tap();}catch(e){console.error("Sidebar fixture startup",JSON.stringify({url:page.url(),title:await page.title(),body:(await page.locator("body").innerText()).slice(0,400),startup}));throw e}
   await drawer.waitFor();
   await page.locator(".drawer.on").waitFor();
   const background=()=>page.evaluate(()=>{
    const d=document.querySelector(".drawer"),nav=document.querySelector("#dock"),app=document.querySelector("#app");
    return [getComputedStyle(nav).visibility,nav.inert,app.inert,d.scrollTop];
   });
   if(!historical){
    assert.deepEqual(await background(),["hidden",true,true,0]);
    assert.equal(await page.locator(".dr-bg").evaluate(el=>getComputedStyle(el).backgroundColor),"rgba(16, 16, 16, 0.38)");
    const material=await drawer.evaluate(el=>({opacity:getComputedStyle(el).getPropertyValue("--ec-glass-opacity").trim(),
      tint:getComputedStyle(el).getPropertyValue("--ec-glass-tint").trim(),position:getComputedStyle(el,"::before").position,paint:getComputedStyle(el,"::before").backgroundColor}));
    assert.deepEqual(material,{opacity:".78",tint:".70",position:"absolute",paint:"rgba(16, 18, 20, 0.78)"},"Keep the original smoked-glass drawer plane independently of ordinary control paint");
    const scroller=drawer.locator(".dr-scroll");
    const rail=await scroller.evaluate(el=>({native:getComputedStyle(el).scrollbarWidth||null,
      webkit:getComputedStyle(el,"::-webkit-scrollbar").display}));
    assert(rail.native!=="none"&&rail.webkit!=="none","Use the same native vertical indicator as the Decklist");
    const parts=await drawer.evaluate(el=>{
      const pane=el.getBoundingClientRect(),top=el.querySelector(".dr-top").getBoundingClientRect(),
        scroll=el.querySelector(".dr-scroll").getBoundingClientRect();
      return [Math.round(top.top-pane.top),Math.round(scroll.top-top.bottom),Math.round(scroll.bottom-pane.bottom)];
    });
    assert.deepEqual(parts,[0,0,0],"Logo and close own the fixed top row above the native scrollport");
    const sections=await drawer.locator(".dr-h").allTextContents();
    assert.deepEqual(sections,["Discover","Quick Actions","Resources","Account"]);
    for(const label of ["Profile","New Releases","Social","New Deck","Import Deck","Rules & Interactions","Forge",
      "Commander Brackets Guide","How EverCraft Score Works","Settings","Help & Feedback","Share EverCraft","Sign Out"]){
      assert.equal(await drawer.getByRole("link",{name:label,exact:true}).count()+
        await drawer.getByRole("button",{name:label,exact:true}).count(),1,label+" stays a single destination");
    }
   }
   const scroll=historical?drawer:drawer.locator(".dr-scroll");
   const cap=()=>close.boundingBox();
   const before=await cap();
   const logo=drawer.getByRole("img",{name:"EverCraft",exact:true});
   const logoBefore=await logo.boundingBox();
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
   if(!historical&&await scroll.evaluate(el=>el.scrollHeight>el.clientHeight+90)){
    if(name==="webkit"){
     await drawer.getByRole("link",{name:"Profile",exact:true}).focus();
     await page.keyboard.press("PageDown");
    }else{
     const r=await scroll.boundingBox();
     await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
     await page.mouse.wheel(0,160);
    }
    await page.waitForFunction(()=>document.querySelector(".dr-scroll").scrollTop>0);
    assert.equal((await cap()).y,before.y,"Close stays stationary during user scrolling");
   }
   await scroll.evaluate(el=>el.scrollTop=el.scrollHeight);
   const bottom=await shot("bottom");
   const maxDelta=Math.max(...top.map((p,i)=>Math.max(...p.map((v,c)=>Math.abs(v-bottom[i][c])))));
   const final=await drawer.getByRole("button",{name:"Sign Out",exact:true}).boundingBox();
   if(historical){
    console.log(name,width,height,"baseline",await background(),"material gutter changes",maxDelta,"RGB units");
    continue;
   }
   const topAfterScroll=await scroll.evaluate(el=>el.scrollTop);
   assert(topAfterScroll>0,"Last actions are reached by scrolling the entries");
   assert.equal((await cap()).y,before.y,"Close stays anchored as the last row clears the safe area");
   assert.deepEqual(await logo.boundingBox(),logoBefore,"Wordmark geometry stays fixed");
   assert.deepEqual(await background(),["hidden",true,true,0],"the enclosing glass pane never becomes a scroller");
   assert(maxDelta<=1,"painted glass gutter must not disappear on scroll: "+maxDelta);
   assert(final.y+final.height<=height-safeBottom-12,`last action clears the installed safe-area: ${final.y+final.height} <= ${height-safeBottom-12}`);
   assert(final.height>=44,"visible bottom action has a full touch target");
   await drawer.getByRole("button",{name:"Sign Out",exact:true}).focus();
   await page.keyboard.press("Tab");
   assert.equal(await close.evaluate(el=>el===document.activeElement),true,"menu keyboard focus wraps inside the dialog");
   assert(await close.boundingBox().then(rect=>rect.y>=0),"The menu scrolls the focused close control back into view");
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
   await page.locator(".drawer.on").waitFor();
   const simulate=async(dx,dy)=>drawer.evaluate((el,[dx,dy])=>{
     const point=(clientX,clientY)=>({clientX,clientY,identifier:1});
     for(const [type,touches,changedTouches] of [
       ["touchstart",[point(18,140)],[]],["touchmove",[point(18+dx,140+dy)],[]],
       ["touchend",[],[point(18+dx,140+dy)]]]){
       const event=new Event(type,{cancelable:true,bubbles:true});
       Object.defineProperties(event,{touches:{value:touches},changedTouches:{value:changedTouches}});
       el.querySelector(".dr-scroll").dispatchEvent(event);
     }
   },[dx,dy]);
   await simulate(16,110);
   assert.equal(await drawer.count(),1,"Vertical browsing never dismisses");
   await simulate(90,5);
   await drawer.waitFor({state:"detached"});
   await opener.tap();
   await page.locator(".drawer.on").waitFor();
   const panel=await drawer.boundingBox();
   const x=Math.round((panel.x+panel.width+width)/2),y=Math.floor(height/2);
   assert(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.matches(".dr-bg"),[x,y]),
     JSON.stringify(await page.evaluate(([x,y])=>{
       const hit=document.elementFromPoint(x,y),scrim=document.querySelector(".dr-bg");
       return {hit:hit?.outerHTML.slice(0,200),z:getComputedStyle(scrim).zIndex,inert:scrim.inert,pointer:getComputedStyle(scrim).pointerEvents,
         history:history.state, width:innerWidth,zoom:visualViewport.scale,rect:scrim.getBoundingClientRect().toJSON(),x,y};
     },[x,y])));
   await page.touchscreen.tap(x,y);
   await drawer.waitFor({state:"detached"});
   await opener.tap();
   await drawer.getByRole("link",{name:"New Releases",exact:true}).tap();
   await page.getByRole("heading",{name:"New Releases",exact:true}).waitFor();
   await drawer.waitFor({state:"detached"});
   assert.equal(await page.locator("#app").evaluate(el=>el.inert),false,"destination is interactive");
   console.log(name,width,height,"stationary glass and header, native scroll indicator, dock suppression, safe areas, focus, swipe, outside tap and Back: PASS");
   await context.close();
  }
 }finally{await browser.close();await closed.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
