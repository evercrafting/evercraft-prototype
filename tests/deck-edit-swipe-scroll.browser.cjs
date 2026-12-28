const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const nativeReplay=process.env.EC_DECK_EDIT_REAL_HISTORY_ONLY!=="1";
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd(),{
  transform:(name,bytes)=>name==="/index.html"?
    bytes.toString().replace(/<link\b[^>]*rel="(?:preconnect|dns-prefetch)"[^>]*>/g,""):bytes
 });
 // Refuse all non-loopback browser egress even for browser-level requests
 // not observed by Playwright's route interceptor. Port zero is reserved.
 const proxy={server:"http://127.0.0.1:0",bypass:"127.0.0.1,localhost"};
 const browser=await(wk?webkit.launch({proxy,executablePath:process.env.EC_WEBKIT}):chromium.launch({proxy,executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1"]}));
 try{
  const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width:320,height:690},serviceWorkers:"block"});
  try{
   await useLocalLibrary(ctx,"Deck Edit swipe QA");
   await ctx.addInitScript(()=>{
     Object.defineProperty(navigator,"standalone",{configurable:true,value:true});
     window.qaModelRestoration=false;
     addEventListener("popstate",()=>{
       if(!window.qaModelRestoration||location.hash!=="#/list/gandalf")return;
       window.qaReturnMode=history.scrollRestoration;
       if(history.scrollRestoration==="auto"||window.qaReplayRegardlessOfMode){
         // Model iOS's late native persisted-position replay, after the app
         // has already correctly removed the portal and revealed the list.
         setTimeout(()=>{const list=document.querySelector("#listmain");if(list)list.scrollTop=0;},100);
       }
     },true);
   });
   await ctx.route(u=>u.origin!==new URL(host.base).origin,r=>{
     if(r.request().url().startsWith("https://cards.scryfall.io/"))return r.fulfill({path:"img/sol-ring.webp",contentType:"image/webp"});
     return r.abort();
   });
   const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(12000);
   await p.goto(host.base+"#/deck/gandalf");
   await p.getByRole("link",{name:"Edit deck",exact:true}).tap();
   const list=p.locator("#listmain");
   await list.waitFor();
   assert.equal(await list.getAttribute("data-decklist-layout"),"grid");
   const trigger=p.getByRole("button",{name:/^Austere Command.*open card detail/i});
   await trigger.waitFor({state:"attached"});
   await trigger.scrollIntoViewIfNeeded();
   const saved=await p.evaluate(()=>localStorage.ec5);
   const order=()=>list.locator(".gc").evaluateAll(rows=>rows.map(row=>row.id));
   const priorOrder=await order();
   const cdp=wk?null:await ctx.newCDPSession(p);
   const viewer=p.getByRole("dialog",{name:"Card viewer",exact:true});
   const picture=viewer.locator(".slot:not(.side) .slide").first();
   async function swipe(target,dx,dy){
     const b=await target.boundingBox();
     const x=Math.round(b.x+b.width/2),y=Math.round(b.y+Math.min(35,b.height/2));
     for(const [type,px,py] of [["touchStart",x,y],...Array.from({length:7},(_,i)=>["touchMove",x+dx*(i+1)/7,y+dy*(i+1)/7]),["touchEnd",x+dx,y+dy]]){
       if(cdp){await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:px,y:py,id:1}]});continue;}
       await target.evaluate((node,{type,px,py})=>{
         const phase=type.toLowerCase(),point={clientX:px,clientY:py,identifier:1};
         const ev=new Event(phase,{bubbles:true,cancelable:true});
         Object.defineProperties(ev,{touches:{value:phase==="touchend"?[]:[point]},changedTouches:{value:[point]}});
         node.dispatchEvent(ev);
       },{type,px,py});
     }
   }
   const snap=(card=trigger)=>card.evaluate(el=>{
     const list=document.querySelector("#listmain"),r=el.getBoundingClientRect();
     return {top:list.scrollTop,y:r.y,list:list.clientHeight};
   });
   async function arm(open=()=>trigger.tap(),card=trigger){
     const before=await snap(card);
     assert(before.top>200,JSON.stringify(before));
     await p.evaluate(()=>{
       const frames=window.scrollReturn=[];
       const begun=performance.now();
       const track=()=>{
         const list=document.querySelector("#listmain");
         if(!list)return;
         if(window.scrollReturn!==frames)return;
         frames.push({t:Math.round(performance.now()-begun),top:list.scrollTop,hash:location.hash,visible:!!document.querySelector(".viewer")});
         if(performance.now()-begun<6500)requestAnimationFrame(track);
       };requestAnimationFrame(track);
     });
     await open();await viewer.waitFor();
     await p.evaluate(()=>window.scrollReturn.push({top:document.querySelector("#listmain").scrollTop,hash:location.hash,visible:true}));
     return before;
   }
   async function stable(before,kind,card=trigger){
     await viewer.waitFor({state:"detached"});
     await p.waitForFunction(()=>location.hash==="#/list/gandalf");
     const immediately=await snap(card);

     await p.evaluate(()=>new Promise(resolve=>{let n=0;const f=()=>{if(++n>=5)resolve();else requestAnimationFrame(f)};requestAnimationFrame(f)}));
     await p.waitForTimeout(850);
     const after=await snap(card),history=await p.evaluate(()=>window.scrollReturn);
     const gone=history.filter((x,i,a)=>!x.visible&&a.slice(0,i).some(v=>v.visible));
     const first=gone.at(0),last=gone.at(-1);
     console.log(wk?"webkit":"chromium",kind,JSON.stringify({before,after,first,last,bad:gone.filter(x=>Math.abs(x.top-before.top)>1).slice(0,10),state:await p.evaluate(()=>({state:history.state,mode:history.scrollRestoration}))}));
     assert(Math.abs(immediately.top-before.top)<=1&&Math.abs(immediately.y-before.y)<=1,"Return sample keeps exact section");
     assert(Math.abs(after.top-before.top)<=1&&Math.abs(after.y-before.y)<=1,kind+" must retain Deck Edit section/offset");
     assert(gone.every(x=>Math.abs(x.top-before.top)<=1),"No delayed jump after an initially correct reveal");
     if(nativeReplay)assert.equal(await p.evaluate(()=>window.qaReturnMode),"manual");
   }
   if(nativeReplay)await p.evaluate(()=>window.qaModelRestoration=true);
   // A WebKit touch click does not necessarily transfer focus from the
   // search field to a button. Model the native deferred reveal produced
   // when the app attempts to focus that stale input again after dismissal.
   await p.evaluate(()=>{
     const list=document.querySelector("#listmain"),search=list.querySelector("#deck-quick-query");
     search.focus({preventScroll:true});
     window.qaSearchRefocused=0;
     const nativeFocus=search.focus.bind(search);
     search.focus=(options)=>{
       window.qaSearchRefocused++;
       nativeFocus(options);
       setTimeout(()=>{if(list.isConnected&&document.activeElement===search)list.scrollTop=0},100);
     };
   });
   const priest=p.getByRole("button",{name:/^Suture Priest.*open card detail/i});
   await priest.evaluate(node=>{
     const list=document.querySelector("#listmain");
     list.scrollTop+=node.getBoundingClientRect().top-list.getBoundingClientRect().top-190;
   });
   const focusBefore=await arm(()=>priest.evaluate(node=>{
     if(document.activeElement!==document.querySelector("#deck-quick-query"))throw Error("Search focus prerequisite");
     node.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,detail:1}));
   }),priest);
   await swipe(picture,0,155);await stable(focusBefore,"Suture Priest touch with stale search focus, then art swipe",priest);
   assert.equal(await p.evaluate(()=>window.qaSearchRefocused),0,"viewer never returns touch focus to a stale search input");

   await trigger.scrollIntoViewIfNeeded();
   const before=await arm();
   if(nativeReplay)await p.evaluate(()=>window.qaReplayRegardlessOfMode=true);
   await swipe(picture,0,155);await stable(before,"card-art swipe with delayed native replay");
   if(nativeReplay)await p.evaluate(()=>window.qaReplayRegardlessOfMode=false);
   const second=await arm();
   await swipe(viewer.locator(".card-viewer-grip"),0,155);await stable(second,"grip swipe");
   const third=await arm();
   await viewer.getByRole("button",{name:"Close and return"}).tap();await stable(third,"Close");
   const fourth=await arm(()=>p.evaluate(()=>history.forward()));
   const firstCard=await viewer.locator("#vname").innerText();
   if(wk)await viewer.getByRole("button",{name:"Next card",exact:true}).tap();else await swipe(picture,-116,4);
   await p.waitForFunction(value=>document.querySelector("#vname")?.textContent!==value,firstCard);
   await p.evaluate(()=>history.back());await stable(fourth,"browser Forward, next card, browser Back");
   const nested=await arm();
   await viewer.locator("#vprintbtn").tap();
   const picker=p.locator(".exact-printing-picker");
   await picker.waitFor();
   await picker.getByRole("button",{name:"Close",exact:true}).tap();
   await picker.waitFor({state:"detached"});
   await swipe(viewer.locator(".card-viewer-grip"),0,155);await stable(nested,"printing selector then grip swipe");

   const keyboard=await arm(async()=>{
     await trigger.focus();
     await trigger.press("Enter");
   });
   await viewer.getByRole("button",{name:"Close and return"}).press("Enter");await stable(keyboard,"keyboard Close");
   assert.equal(await trigger.evaluate(el=>document.activeElement===el),true,"keyboard keeps focus on its actual card trigger");

   assert.deepEqual(await order(),priorOrder,"Repeated return leaves the rendered deck ordering untouched");
   await p.locator('#dock a[href="#/deck/gandalf"]').tap();
   await p.waitForFunction(()=>location.hash==="#/deck/gandalf");
   assert.equal(await p.evaluate(()=>history.scrollRestoration),"auto","other workspace routes keep their prior native mode");
   assert.deepEqual(errors,[]);
   const cards=text=>JSON.parse(text).decks.gandalf;
   const final=cards(await p.evaluate(()=>localStorage.ec5)),initial=cards(saved);
   assert.deepEqual(final.cards,initial.cards);assert.deepEqual(final.pr,initial.pr);
   // A new direct URL is not the app-owned viewer pair and must not Back
   // into some unrelated prior occurrence of this list.
   await p.goto(host.base+"#/list/gandalf/c/austere-command");
   await p.reload();await viewer.waitFor();
   assert.equal(await p.evaluate(()=>history.scrollRestoration),"auto");
   assert.equal(await p.evaluate(()=>history.state?.evercraftDecklistViewer),undefined);
   await viewer.getByRole("button",{name:"Close and return"}).tap();
   await viewer.waitFor({state:"detached"});
   await p.waitForFunction(()=>location.hash==="#/list/gandalf");

  }finally{await ctx.close()}
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
