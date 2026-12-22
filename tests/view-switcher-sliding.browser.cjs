// View switchers (Library, Card Directory, Decklist options) glide the premium pill to the
// tapped option; Decklist section tabs slide one underline and scroll smoothly. Instant with Reduce Motion.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const state=(page,sel,ind)=>page.evaluate(([sel,ind])=>{const g=document.querySelector(sel);const pill=g&&g.querySelector(":scope > "+ind);if(!pill)return null;const m=new DOMMatrixReadOnly(getComputedStyle(pill).transform);const a=g.querySelector(":scope > button[aria-pressed=true], :scope > button.on");const gr=g.getBoundingClientRect(),ar=a&&a.getBoundingClientRect();return {x:m.m41,w:pill.getBoundingClientRect().width,ax:ar?ar.left-gr.left-g.clientLeft+g.scrollLeft:null,aw:ar?ar.width:null,dur:getComputedStyle(pill).transitionDuration,act:a?(a.getAttribute("aria-label")||a.textContent.trim()):null};},[sel,ind]);
const sample=(page,sel,ind,ms)=>page.evaluate(([sel,ind,ms])=>new Promise(res=>{const o=[],t0=performance.now();const tick=()=>{const g=document.querySelector(sel),p=g&&g.querySelector(":scope > "+ind);if(p)o.push(new DOMMatrixReadOnly(getComputedStyle(p).transform).m41);if(performance.now()-t0<ms)requestAnimationFrame(tick);else res(o);};tick();}),[sel,ind,ms]);
const between=(s,a,b)=>{const lo=Math.min(a,b)+2,hi=Math.max(a,b)-2;return s.filter(x=>x>lo&&x<hi).length;};
async function glide(page,label,sel,ind,click,reduced){
  await page.waitForTimeout(700);
  const before=await state(page,sel,ind);
  assert.ok(before,label+" has the sliding indicator");
  assert.ok(Math.abs(before.x-before.ax)<1&&Math.abs(before.w-before.aw)<1,label+" indicator starts on the selected option "+JSON.stringify(before));
  const sp=sample(page,sel,ind,900);
  await click();
  const s=await sp; await page.waitForTimeout(400);
  const after=await state(page,sel,ind);
  assert.ok(after&&Math.abs(after.x-after.ax)<1.5&&Math.abs(after.w-after.aw)<1.5,label+" indicator lands on the tapped option "+JSON.stringify(after));
  assert.ok(Math.abs(after.x-before.x)>4,label+" selection moved");
  const n=between(s,before.x,after.x);
  if(reduced)assert.ok(n<=1,label+" Reduce Motion switches instantly, frames="+n);
  else assert.ok(n>=2,label+" indicator glides through intermediate positions, frames="+n);
  return {label,from:+before.x.toFixed(1),to:+after.x.toFixed(1),between:n,dur:after.dur};
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 const results=[];
 try{
  for(const reduced of [false,true]){
   const ctx=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:reduced?"reduce":"no-preference"});
   const cards={"gandalf-the-white":1,"drannith-magistrate":1,"boromir-warden-of-the-tower":1,plains:40,"swords-to-plowshares":1,"wrath-of-god":1,"sol-ring":1,"llanowar-elves":1,"counterspell":1,"ponder":1,"negate":1};
   const now=Date.now();
   await useLocalLibrary(ctx,"QA",{decks:{gandalf:{id:"gandalf",name:"Gandalf",cmd:["gandalf-the-white"],cards,pr:{},created:now,edited:now,status:"draft",notes:[],tests:[],runs:[],visibility:"private"}}});
   const page=await ctx.newPage(),errors=[];page.on("pageerror",e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});
   const tag=reduced?"reduce":"motion";
   await page.goto(host.base+"#/decks",{waitUntil:"domcontentloaded"});
   await page.locator(".library-layout-switch").waitFor({timeout:30000});
   results.push({tag,...await glide(page,"Library", ".library-layout-switch",".ec-seg-indicator",()=>page.locator(".library-layout-switch > button[aria-pressed=false]").click(),reduced)});
   assert.equal(await page.locator("main.decks-screen").getAttribute("data-library-layout"),"list","Library switches to list");
   await page.goto(host.base+"#/cards",{waitUntil:"domcontentloaded"});
   await page.locator(".directory-layout").first().waitFor({timeout:30000});
   results.push({tag,...await glide(page,"Card Directory",".directory-layout",".ec-seg-indicator",()=>page.locator(".directory-layout > button[aria-pressed=false]").first().click(),reduced)});
   await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
   await page.locator("#jump .ec-jump-indicator[data-ready='1']").waitFor({state:"attached",timeout:30000});
   const scrollSamples=page.evaluate(()=>new Promise(res=>{const o=[],m=document.querySelector("#app > main.screen"),t0=performance.now();const tick=()=>{o.push(m.scrollTop);if(performance.now()-t0<1600)requestAnimationFrame(tick);else res(o);};tick();}));
   results.push({tag,...await glide(page,"Decklist sections","#jump",".ec-jump-indicator",()=>page.locator("#jump [data-jump='Instant']").click(),reduced)});
   const sc=[...new Set((await scrollSamples).map(Math.round))];
   const sMid=sc.filter(v=>v>sc[0]+2&&v<sc[sc.length-1]-2).length;
   if(reduced)assert.ok(sMid<=1,"Reduce Motion section scroll is instant "+sc.join(","));
   else assert.ok(sMid>=2,"section tap scrolls smoothly "+sc.join(","));
   assert.equal(await page.locator("#jump > button.on").getAttribute("data-jump"),"Instant","section tab selection lands on Instant");
   assert.equal(await page.locator("#jump > button.on").evaluate(b=>getComputedStyle(b,"::after").display),"none","per-tab underline hidden while sliding underline is ready");
   await page.locator(".decklist-options").click();
   await page.locator(".decklist-option-view .ec-seg-indicator[data-ready='1']").waitFor({state:"attached",timeout:10000});
   const dv=await state(page,".decklist-option-view",".ec-seg-indicator");
   assert.ok(dv&&Math.abs(dv.x-dv.ax)<1&&Math.abs(dv.w-dv.aw)<1,"Decklist options pill sits on the selected view "+JSON.stringify(dv));
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log("PASS",wk?"webkit":"chromium",JSON.stringify(results));
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
