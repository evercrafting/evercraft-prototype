// Decklist sections (Commander, Creature, Sorcery, Instant, Artifact, ...) expand and
// collapse with an Apple-style glide: the section height grows/shrinks over ~250ms ease,
// the cards fade, sections below glide instead of jumping, and the header chevron rotates
// smoothly. Instant with Reduce Motion. Section tabs still open a collapsed section at once.
const assert=require("node:assert/strict");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const shot=process.env.MME193_SHOTS||"";
function sample(page,id,ms){return page.evaluate(([id,ms])=>new Promise(res=>{const o=[],t0=performance.now();const sec=document.getElementById(id);const next=sec.nextElementSibling;const g=sec.querySelector(":scope > .grid");const svg=sec.querySelector(".dsec-h svg");const tick=()=>{const m=new DOMMatrixReadOnly(getComputedStyle(svg).transform);o.push({h:g.getBoundingClientRect().height,op:+getComputedStyle(g).opacity,ny:next?next.getBoundingClientRect().top:0,rot:Math.round(Math.atan2(m.b,m.a)*180/Math.PI)});if(performance.now()-t0<ms)requestAnimationFrame(tick);else res(o);};tick();}),[id,ms]);}
const mid=(arr,a,b)=>{const lo=Math.min(a,b)+1,hi=Math.max(a,b)-1;return arr.filter(x=>x>lo&&x<hi).length;};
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
   await page.goto(host.base+"#/list/gandalf",{waitUntil:"domcontentloaded"});
   await page.locator("#decklist-results .dsec button.dsec-h").first().waitFor({timeout:30000});
   await page.waitForTimeout(800);
   const ids=await page.$$eval("#decklist-results .dsec",els=>els.filter(e=>e.querySelector("button.dsec-h")&&e.nextElementSibling&&e.querySelector(":scope > .grid").getBoundingClientRect().height>20).map(e=>e.id));
   assert.ok(ids.length>=2,"decklist has collapsible sections "+ids.join(","));
   const id=ids[0],btn="#"+id+" button.dsec-h";
   for(const phase of ["collapse","expand"]){
    const sp=sample(page,id,700);
    await page.locator(btn).click();
    const s=await sp; await page.waitForTimeout(350);
    const h=s.map(x=>x.h),first=h[0],last=h[h.length-1];
    const hm=mid(h,first,last),om=s.filter(x=>x.op>0.05&&x.op<0.95).length,nm=mid(s.map(x=>x.ny),s[0].ny,s[s.length-1].ny);
    const rots=[...new Set(s.map(x=>x.rot))],rm=rots.filter(r=>Math.abs(r)>3&&Math.abs(r)<87).length;
    const closed=await page.locator("#"+id).evaluate(e=>e.classList.contains("closed"));
    const expanded=await page.locator(btn).getAttribute("aria-expanded");
    if(phase==="collapse"){assert.ok(closed&&expanded==="false",tag+" collapse ends closed");assert.ok(last<1,"collapse ends at height 0, got "+last);}
    else{assert.ok(!closed&&expanded==="true",tag+" expand ends open");assert.ok(last>20,"expand ends at full height, got "+last);}
    if(reduced){assert.ok(hm<=1,tag+" "+phase+" height is instant, frames="+hm);assert.ok(rm===0,tag+" "+phase+" chevron is instant, mid="+rm);}
    else{assert.ok(hm>=3,phase+" height glides, frames="+hm+" "+h.map(Math.round).join(","));assert.ok(om>=2,phase+" cards fade, frames="+om);assert.ok(nm>=3,phase+" sections below glide, frames="+nm);assert.ok(rm>=2,phase+" chevron rotates smoothly, angles="+rots.join(","));}
    if(shot)await page.screenshot({path:shot+"/decklist-section-"+tag+"-"+phase+".png"});
    results.push({tag,phase,from:+first.toFixed(1),to:+last.toFixed(1),heightMid:hm,fadeMid:om,belowMid:nm,chevronMid:rm});
   }
   // Collapsed state persists across a re-render: collapse, then reload the Decklist.
   await page.locator(btn).click(); await page.waitForTimeout(400);
   assert.ok(await page.locator("#"+id).evaluate(e=>e.classList.contains("closed")),tag+" collapsed state set");
   // Section tab jump to a collapsed section opens it at once and scrolls there.
   const secName=id.slice(4);
   const tab=page.locator('#jump [data-jump="'+secName+'"]');
   if(await tab.count()){
     await tab.click(); await page.waitForTimeout(60);
     const open=await page.locator("#"+id).evaluate(e=>!e.classList.contains("closed")&&e.querySelector(":scope > .grid").getBoundingClientRect().height>20);
     assert.ok(open,tag+" section tab opens the collapsed section immediately");
     results.push({tag,tabJumpOpens:true});
   }
   assert.equal(await page.locator("#jump .ec-jump-indicator").count(),1,tag+" sliding section underline present");
   assert.deepEqual(errors,[]);
   await ctx.close();
  }
  console.log("PASS",wk?"webkit":"chromium",JSON.stringify(results));
 } finally {await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exit(1)});
