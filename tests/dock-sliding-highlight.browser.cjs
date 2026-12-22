// Bottom dock sliding highlight: the pill glides to the tapped destination (~250ms ease),
// lands exactly on it, switches instantly under Reduce Motion, and leaves dock navigation intact.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const pillX=page=>page.evaluate(()=>{const p=document.querySelector("#dock .cap:not([hidden]) .ec-dock-indicator");if(!p)return null;const m=new DOMMatrixReadOnly(getComputedStyle(p).transform);return {x:m.m41,w:p.getBoundingClientRect().width,ready:p.dataset.ready,inline:p.style.transform,dur:getComputedStyle(p).transitionDuration,ease:getComputedStyle(p).transitionTimingFunction};});
const activeRect=page=>page.evaluate(()=>{const rail=document.querySelector("#dock .cap:not([hidden]) > .cap-in"),a=rail.querySelector(":scope > :is(a,button).on");const rr=rail.getBoundingClientRect(),ar=a.getBoundingClientRect();return {x:ar.left-rr.left-rail.clientLeft,w:ar.width,label:a.textContent.trim(),bg:getComputedStyle(a).backgroundColor};});
// Begin recording without holding a pending browser evaluation across a
// Playwright click. Start the settling deadline on the actual selected route,
// not on the time the actionability check began (WebKit can delay that click).
async function startSample(page,href){
 await page.evaluate(href=>{
  const state=window.__dockFrames={out:[],selectedAt:null,done:false};
  const begin=performance.now();
  const tick=()=>{
   const now=performance.now(),rail=document.querySelector("#dock .cap:not([hidden]) > .cap-in");
   const p=rail?.querySelector(".ec-dock-indicator"),active=rail?.querySelector(":scope > :is(a,button).on");
   if(active?.getAttribute("href")===href&&state.selectedAt===null)state.selectedAt=now;
   if(p)state.out.push({x:new DOMMatrixReadOnly(getComputedStyle(p).transform).m41,t:now});
   if((state.selectedAt!==null&&now-state.selectedAt>=450)||now-begin>=10000){state.done=true;return;}
   setTimeout(tick,16);
  };
  tick();
 },href);
}
async function finishSample(page){
 await page.waitForFunction(()=>window.__dockFrames?.done,{},{timeout:15000});
 const result=await page.evaluate(()=>window.__dockFrames);
 assert.notEqual(result.selectedAt,null,"the tapped route actually became selected");
 return result.out.map(f=>f.x);
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const results={};
 try{
  for(const reduced of [false,true]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:reduced?"reduce":"no-preference"});
   await useLocalLibrary(ctx,"Dock QA",{decks:{dockqa:{id:"dockqa",name:"Dock QA deck",kind:"built",status:"draft",cmd:["ghoulcaller-gisa"],cards:{"ghoulcaller-gisa":1,swamp:12},pr:{},runs:[],visibility:"private"}}});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
   await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
   await page.locator("#dock .cap:not([hidden]) .ec-dock-indicator[data-ready='1']").waitFor({state:"attached",timeout:30000});
   await page.waitForTimeout(600);
   const start=await pillX(page), home=await activeRect(page);
   assert.ok(Math.abs(start.x-home.x)<1&&Math.abs(start.w-home.w)<1,"pill starts on Home "+JSON.stringify({start,home}));
   assert.equal(home.bg,"rgba(0, 0, 0, 0)","selected item no longer paints its own fill");
   await page.evaluate(()=>window.__dockPill=document.querySelector("#dock .ec-dock-indicator"));
   await startSample(page,"#/cards");
   await page.locator("#dock .cap.tabs > .cap-in > a[href='#/cards']").click();
   const samples=await finishSample(page);
   await page.waitForTimeout(200);
   const end=await pillX(page), cards=await activeRect(page);
   assert.equal(cards.label,"Cards","dock navigation to Cards worked");
   assert.equal(await page.evaluate(()=>window.__dockPill===document.querySelector("#dock .ec-dock-indicator")),true,"pill remains mounted");
   assert.ok(Math.abs(end.x-cards.x)<1&&Math.abs(end.w-cards.w)<1,"pill lands on Cards "+JSON.stringify({end,cards}));
   const lo=Math.min(start.x,end.x)+2,hi=Math.max(start.x,end.x)-2;
   const between=new Set(samples.filter(x=>x>lo&&x<hi).map(x=>Math.round(x))).size;
   if(reduced){assert.ok(end.dur.split(", ").every(d=>d==="0s"),"Reduce Motion disables the transition");assert.ok(between<=1,"Reduce Motion switches instantly, intermediate frames="+between);}
   else{assert.ok(end.dur.split(", ").every(d=>d==="0.25s"),"slides in 250ms");assert.ok(/ease/.test(end.ease),"uses ease: "+end.ease);assert.ok(between>=2,"pill glides through intermediate positions, frames="+between);}
   // Back to Decks, then into a deck-context dock must not break.
   await page.locator("#dock .cap.tabs > .cap-in > a[href='#/decks']").click();
   await page.waitForTimeout(600);
   const decks=await activeRect(page), dp=await pillX(page);
   assert.equal(decks.label,"Decks");assert.ok(Math.abs(dp.x-decks.x)<1,"pill lands on Decks");
   // Open a real deck; the primary selection must not fly across its thumbnail.
   await page.locator('a[href="#/deck/dockqa"]').first().click();
   const deckRail=page.locator("#dock .cap:not(.tabs) > .cap-in");
   await deckRail.locator(".ec-dock-indicator[data-ready='1']").waitFor({state:"attached"});
   await page.waitForTimeout(350);
   const thumbnail=()=>page.evaluate(()=>{const t=document.querySelector("#dock a.home"),r=t.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,src:t.querySelector("img").getAttribute("src"),href:t.getAttribute("href")};});
   await page.evaluate(()=>window.__dockPill=document.querySelector("#dock .ec-dock-indicator"));
   const originalThumb=await thumbnail();
   assert.equal(originalThumb.href,"#/decks");
   assert.equal((await activeRect(page)).label,"Overview");
   const dockStart=await pillX(page), overview=await activeRect(page);
   assert.ok(Math.abs(dockStart.x-overview.x)<1&&Math.abs(dockStart.w-overview.w)<1,"deck entry rests on Overview");
   for(const [route,label] of [["list","Decklist"],["analysis","Analysis"],["upgrades","Upgrades"],["deck","Overview"]]){
    const from=await pillX(page);await startSample(page,"#/"+route+"/dockqa");
    await deckRail.locator('a[href="#/'+route+'/dockqa"]').click();
    const moves=await finishSample(page);
    await page.waitForTimeout(200);
    const to=await pillX(page), selection=await activeRect(page);
    assert.equal(selection.label,label);
    assert.equal(selection.bg,"rgba(0, 0, 0, 0)");
    assert.ok(Math.abs(to.x-selection.x)<1&&Math.abs(to.w-selection.w)<1,"highlight lands on "+label);
    const min=Math.min(from.x,to.x)+2,max=Math.max(from.x,to.x)-2;
    const intermediate=new Set(moves.filter(x=>x>min&&x<max).map(x=>Math.round(x))).size;
    if(reduced){assert.ok(to.dur.split(", ").every(d=>d==="0s"));assert.ok(intermediate<=1,"reduced motion "+label);}
    else{assert.ok(to.dur.split(", ").every(d=>d==="0.25s"));assert.ok(intermediate>=2,"continuous motion "+label);}
    assert.deepEqual(await thumbnail(),originalThumb,"thumbnail remains untouched on "+label);
    assert.equal(await deckRail.locator(".ec-dock-indicator").count(),1);
    assert.equal(await page.evaluate(()=>window.__dockPill===document.querySelector("#dock .ec-dock-indicator")),true,"deck pill remains mounted");
   }
   await deckRail.locator("a.home").click();
   await page.locator("#dock .cap.tabs > .cap-in > a.on").waitFor();
   await page.waitForTimeout(350);
   assert.equal((await activeRect(page)).label,"Decks");
   assert.ok(Math.abs((await pillX(page)).x-(await activeRect(page)).x)<1,"return rests on Decks");
   assert.deepEqual(errors,[]);
   results[reduced?"reduce":"motion"]={start:start.x,end:end.x,between,dur:end.dur,ease:end.ease};
   await ctx.close();
  }
  console.log("PASS",wk?"webkit":"chromium",JSON.stringify(results));
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
