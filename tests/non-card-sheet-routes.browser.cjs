/* Actual installed-shell guest routes, no real accounts or writes. */
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const b=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [320,390,430]){
   const ctx=await b.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   try{
    await useLocalLibrary(ctx,"Non-card pull fixture",{profile:{bio:"Saved fixture text"}});
    await ctx.route(url=>url.origin!==new URL(host.base).origin,r=>r.abort());
    const p=await ctx.newPage();p.setDefaultTimeout(12000);const errors=[];p.on("pageerror",e=>errors.push(e.message));
    const cdp=wk?null:await ctx.newCDPSession(p);
    async function pull(target,dy,ending="end"){
     if(cdp){
      const box=await target.boundingBox(),x=Math.round(box.x+box.width/2),y=Math.round(box.y+Math.min(10,box.height/2));
      await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for(let i=1;i<=8;i++)await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x,y:y+dy*i/8}]});
      await cdp.send("Input.dispatchTouchEvent",{type:ending==="cancel"?"touchCancel":"touchEnd",touchPoints:[]});
     }else{
      await target.evaluate(async(el,{dy,ending})=>{
       const box=el.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+Math.min(10,box.height/2);
       const emit=(phase,offset)=>{const point={identifier:5,clientX:x,clientY:y+offset},e=new Event("touch"+phase,{bubbles:true,cancelable:true});Object.defineProperties(e,{touches:{value:/end|cancel/.test(phase)?[]:[point]},changedTouches:{value:[point]}});el.dispatchEvent(e)};
       emit("start",0);for(let i=1;i<=8;i++){emit("move",dy*i/8);await new Promise(requestAnimationFrame)}emit(ending,dy);
      },{dy,ending});
     }
    }
    const ready=async s=>{await s.waitFor();assert.equal(await s.getAttribute("data-non-card-motion"),"true");await s.evaluate(e=>Promise.all(e.getAnimations().map(a=>a.finished.catch(()=>{}))))};
    const grip=s=>s.locator(".ec-pull-row").first();
    await p.goto(host.base+"#/home");
    const bell=p.locator(".notify-bell"),notice=p.locator(".notification-sheet");
    await bell.tap();await ready(notice);
    await pull(grip(notice),20,"cancel");await notice.waitFor();
    await p.waitForFunction(()=>{const s=document.querySelector(".notification-sheet");return s&&!s.classList.contains("sheet-dragging")});
    await pull(grip(notice),116);await notice.waitFor({state:"detached"});
    assert(await bell.evaluate(e=>document.activeElement===e));
    await bell.tap();await ready(notice);
    await notice.getByRole("button",{name:"Close notifications"}).tap();await notice.waitFor({state:"detached"});
    await p.goto(host.base+"#/profile");
    await p.getByRole("link",{name:"Edit Profile",exact:true}).tap();
    const bio=p.locator("#pfbio");await bio.fill("Unsaved fixture");await bio.blur();
    const banner=p.getByRole("button",{name:"Edit banner",exact:true});await banner.tap();
    const menu=p.locator(".profile-menu");await ready(menu);
    await pull(menu.locator(".sheet-scroll"),110);assert(await menu.isVisible(),"content scroll owns non-header contact");
    await pull(grip(menu),116);await menu.waitFor({state:"detached"});
    assert.equal(await bio.inputValue(),"Unsaved fixture");
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).profile.bio),"Saved fixture text");
    await p.goto(host.base+"#/settings/experience");
    const discard=p.locator(".profile-discard-sheet");
    // The hash changes before its handler opens the discard confirmation.
    // The preceding assertion established that this profile has unsaved edits.
    await ready(discard);
    await discard.getByRole("button",{name:"Discard changes",exact:true}).tap();
    await discard.waitFor({state:"detached"});
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.ec5).profile.bio),"Saved fixture text");
    await p.waitForURL("**/#/settings/experience");
    const clear=p.locator("[data-a=settings-clear-art]");await clear.tap();
    const confirmation=p.locator(".settings-cache-sheet");await ready(confirmation);
    await pull(grip(confirmation),114);await confirmation.waitFor({state:"detached"});
    assert(await clear.isVisible(),"settings remain after cancel without clearing artwork");
    await p.goto(host.base+"#/decks");
    const newDeck=p.getByRole("button",{name:"New Deck",exact:true});
    await newDeck.tap();
    const newDeckMenu=p.getByRole("dialog",{name:"New Deck",exact:true});await ready(newDeckMenu);
    await pull(grip(newDeckMenu),20,"cancel");await newDeckMenu.waitFor();
    await p.waitForFunction(()=>!document.querySelector(".newdeck")?.classList.contains("sheet-dragging"));
    await pull(grip(newDeckMenu),116);await newDeckMenu.waitFor({state:"detached"});
    await newDeck.tap();await ready(newDeckMenu);
    await p.getByRole("button",{name:/^Build from scratch/}).tap();
    const scratch=p.locator(".scratch-builder");await scratch.waitFor();
    assert.equal(await scratch.getAttribute("data-non-card-motion"),"true","only the scratch sheet grip uses utility pull; card gestures remain independent");
    await scratch.getByRole("button",{name:"Close",exact:true}).tap();await scratch.waitFor({state:"detached"});
    assert.deepEqual(errors,[]);
    console.log(wk?"WebKit":"Chromium",width,"actual Notifications cancel/reopen/focus, profile draft and scroll, settings cancel, deck creation grip and card gesture isolation PASS");
   }finally{await ctx.close()}
  }
 }finally{await b.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
