const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch({executablePath:process.env.WEBKIT_BIN}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const [width,reduce,installed] of [[390,false,false],[320,true,true]]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:720},reducedMotion:reduce?"reduce":"no-preference",serviceWorkers:installed?"allow":"block"});
   // Use deterministic read-only catalog fixtures. Aborting cross-origin
   // lookups can raise an unhandled WebKit CORS exception unrelated to motion.
   await ctx.route("**/*",r=>{
    const req=r.request(),u=new URL(req.url()),cors={"access-control-allow-origin":"*","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":req.headers()["access-control-request-headers"]||"content-type, accept"};
    if(req.method()==="OPTIONS")return r.fulfill({status:204,headers:cors});
    if(req.method()==="GET"&&u.origin===new URL(host.base).origin)return r.continue();
    if(req.url()==="https://raw.githubusercontent.com/evercrafting/evercraft-prototype/card-data/catalog/commander-artwork.json")return r.fulfill({status:200,contentType:"application/json",headers:cors,path:require("node:path").join(process.cwd(),"data/commander-artwork.json")});
    if(req.method()==="POST"&&u.origin==="https://api.scryfall.com"&&u.pathname==="/cards/collection"){
      const v=req.postDataJSON();assert(Array.isArray(v?.identifiers));return r.fulfill({json:{object:"list",data:[],not_found:v.identifiers},headers:cors});
    }
    if(req.method()==="GET"&&u.origin==="https://api.scryfall.com"&&["/cards/tdc/319/en","/cards/ths/223/en"].includes(u.pathname))return r.continue();
    return r.fulfill({status:503,contentType:"application/json",headers:cors,body:"{}"});
   });
   await useLocalLibrary(ctx,"Decklist options QA");
   if(installed)await ctx.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.goto(host.base+"#/list/gisa");
   if(installed){
    await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    if(!await p.evaluate(()=>!!navigator.serviceWorker.controller))await p.reload();
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
   }
   const trigger=p.locator("#listmain").getByRole("button",{name:"Decklist options",exact:true});
   const open=()=>trigger.tap();
   const dialog=p.getByRole("dialog",{name:"Decklist options"});
   const sort=dialog.getByRole("group",{name:"Sort by"}).getByRole("button",{name:"Mana value",exact:true});
   const before=await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards);
   async function pull(target,dy,cancel=false){
    return target.evaluate(async (node,{dy,cancel})=>{
      const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const fire=(type,n,done)=>{const touch={identifier:81,clientX:x,clientY:y+n};
        const e=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:done?[]:[touch]},changedTouches:{value:[touch]}});node.dispatchEvent(e);};
      fire("touchstart",0,false);fire("touchmove",dy,false);await new Promise(requestAnimationFrame);
      const shade=Number(getComputedStyle(node.closest(".sheet").previousElementSibling).opacity);
      fire(cancel?"touchcancel":"touchend",dy,true);
      return shade;
    },{dy,cancel});
   }
   await open();await dialog.waitFor();
   await pull(sort,104);
   assert(await dialog.isVisible(),"a scroll starting on a sort row must not dismiss Decklist options");
   assert.equal(await dialog.getAttribute("data-dismissing"),null,"a scroll starting on a sort row must not dismiss Decklist options");
   assert.equal(await sort.getAttribute("aria-pressed"),"false");
   await sort.tap();
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).prefs.decklistSort),"mana");
   await dialog.waitFor();
   assert.equal(await dialog.getAttribute("data-dismissing"),null,"choosing a sort keeps Decklist options open");
   assert.equal(await sort.getAttribute("aria-pressed"),"true");
   const grip=dialog.locator(".ec-pull-row");
   if(!reduce){
    // A visible sheet may still be running its CSS entrance. Measure the
    // steady-state interactive pull after the original entrance settles.
    await p.waitForFunction(()=>{const s=document.querySelector(".decklist-option-sheet");return s&&s.getAnimations().every(a=>a.playState==="finished")&&s.previousElementSibling.getAnimations().every(a=>a.playState==="finished")&&Number(getComputedStyle(s.previousElementSibling).opacity)===1});
    const during=await pull(grip,35,true);
    assert(during>.65&&during<.92,"grip fades the scrim with the finger: "+during);
    await p.waitForFunction(()=>{const s=document.querySelector(".decklist-option-sheet");return s&&!s.classList.contains("sheet-dragging")&&getComputedStyle(s).transform==="none"&&Number(getComputedStyle(s.previousElementSibling).opacity)===1;});
   }
   await pull(grip,104);await dialog.waitFor({state:"detached"});
   assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
   await open();await dialog.waitFor();await dialog.getByRole("button",{name:"Close",exact:true}).click();await dialog.waitFor({state:"detached"});
   assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.ec5).decks.gisa.cards),before);
   assert.deepEqual(errors,[]);
   await ctx.close();
   console.log(wk?"WebKit PASS":"Chromium PASS",width,installed?"installed":"browser","row scroll; actual sort; grip; close; focus; deck preserved");
  }
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
