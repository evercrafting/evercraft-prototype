// Bottom dock sliding highlight: the pill glides to the tapped destination (~250ms ease),
// lands exactly on it, switches instantly under Reduce Motion, and leaves dock navigation intact.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const pillX=page=>page.evaluate(()=>{const p=document.querySelector("#dock .cap.tabs .ec-dock-indicator");if(!p)return null;const m=new DOMMatrixReadOnly(getComputedStyle(p).transform);return {x:m.m41,w:p.getBoundingClientRect().width,ready:p.dataset.ready,dur:getComputedStyle(p).transitionDuration,ease:getComputedStyle(p).transitionTimingFunction};});
const activeRect=page=>page.evaluate(()=>{const rail=document.querySelector("#dock .cap.tabs > .cap-in"),a=rail.querySelector(":scope > :is(a,button).on");const rr=rail.getBoundingClientRect(),ar=a.getBoundingClientRect();return {x:ar.left-rr.left-rail.clientLeft,w:ar.width,label:a.textContent.trim(),bg:getComputedStyle(a).backgroundColor};});
async function sample(page,ms){return page.evaluate(ms=>new Promise(res=>{const out=[],t0=performance.now();const tick=()=>{const p=document.querySelector("#dock .cap.tabs .ec-dock-indicator");if(p){const m=new DOMMatrixReadOnly(getComputedStyle(p).transform);out.push(m.m41);}if(performance.now()-t0<ms)requestAnimationFrame(tick);else res(out);};tick();}),ms);}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const results={};
 try{
  for(const reduced of [false,true]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:reduced?"reduce":"no-preference"});
   await useLocalLibrary(ctx,"Dock QA",{});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
   await page.goto(host.base+"#/home",{waitUntil:"domcontentloaded"});
   await page.locator("#dock .cap.tabs .ec-dock-indicator[data-ready='1']").waitFor({state:"attached",timeout:30000});
   await page.waitForTimeout(600);
   const start=await pillX(page), home=await activeRect(page);
   assert.ok(Math.abs(start.x-home.x)<1&&Math.abs(start.w-home.w)<1,"pill starts on Home "+JSON.stringify({start,home}));
   assert.equal(home.bg,"rgba(0, 0, 0, 0)","selected item no longer paints its own fill");
   const samplesP=sample(page,700);
   await page.locator("#dock .cap.tabs > .cap-in > a[href='#/cards']").click();
   const samples=await samplesP;
   await page.waitForTimeout(200);
   const end=await pillX(page), cards=await activeRect(page);
   assert.equal(cards.label,"Cards","dock navigation to Cards worked");
   assert.ok(Math.abs(end.x-cards.x)<1&&Math.abs(end.w-cards.w)<1,"pill lands on Cards "+JSON.stringify({end,cards}));
   const lo=Math.min(start.x,end.x)+2,hi=Math.max(start.x,end.x)-2;
   const between=samples.filter(x=>x>lo&&x<hi).length;
   if(reduced){assert.ok(end.dur.split(", ").every(d=>d==="0s"),"Reduce Motion disables the transition");assert.ok(between<=1,"Reduce Motion switches instantly, intermediate frames="+between);}
   else{assert.ok(end.dur.split(", ").every(d=>d==="0.25s"),"slides in 250ms");assert.ok(/ease/.test(end.ease),"uses ease: "+end.ease);assert.ok(between>=2,"pill glides through intermediate positions, frames="+between);}
   // Back to Decks, then into a deck-context dock must not break.
   await page.locator("#dock .cap.tabs > .cap-in > a[href='#/decks']").click();
   await page.waitForTimeout(600);
   const decks=await activeRect(page), dp=await pillX(page);
   assert.equal(decks.label,"Decks");assert.ok(Math.abs(dp.x-decks.x)<1,"pill lands on Decks");
   assert.deepEqual(errors,[]);
   results[reduced?"reduce":"motion"]={start:start.x,end:end.x,between,dur:end.dur,ease:end.ease};
   await ctx.close();
  }
  console.log("PASS",wk?"webkit":"chromium",JSON.stringify(results));
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
