// Real Decklist: long, short and single-card groups, native touchscreen tap, repeated
// reverse actions, exact artwork/rim raster, keyboard/reduced motion, list/grid and bulk.
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const {PNG}=require(process.env.EVERCRAFT_PNGJS||"pngjs");
const {serveHomeScreen,useLocalLibrary}=require("./support/local-home-screen.cjs");
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
const data={window:{}};vm.runInNewContext(fs.readFileSync("data5.js","utf8"),data);
const creatures=Object.entries(data.window.EC5.cards).filter(([k,c])=>k!=="gandalf-the-white"&&/Creature/.test(c.tl)).slice(0,22).map(([k])=>k);
const cards=Object.fromEntries(["gandalf-the-white",...creatures,"sol-ring","ponder","wrath-of-god","swords-to-plowshares","counterspell","negate"].map(k=>[k,1]));cards.plains=40;
const now=Date.now(),deck={id:"section-qa",name:"Section QA",cmd:["gandalf-the-white"],cards,pr:{},created:now,edited:now,status:"draft",notes:[],tests:[],runs:[],visibility:"private"};
const raf=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const mid=(v,a,b)=>v.filter(x=>x>Math.min(a,b)+1&&x<Math.max(a,b)-1).length;
function pixelDelta(a,b,r){
 let sum=0,n=0;
 for(let y=Math.max(0,Math.ceil(r.y));y<Math.min(a.height,b.height,Math.floor(r.y+r.height));y++)
 for(let x=Math.max(0,Math.ceil(r.x));x<Math.min(a.width,b.width,Math.floor(r.x+r.width));x++)
 for(let c=0;c<3;c++){sum+=Math.abs(a.data[(y*a.width+x)*4+c]-b.data[(y*b.width+x)*4+c]);n++}
 assert(n>120,"nonempty pixel sample");return sum/n;
}
(async()=>{
 const host=await serveHomeScreen(()=>process.cwd());
 const browser=await(wk?webkit.launch({headless:process.env.EC_QA_HEADED!=="1"}):chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  for(const width of [390,320,430]){
   const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],viewport:{width,height:844},serviceWorkers:"block"});
   await useLocalLibrary(context,"Motion QA",{decks:{[deck.id]:deck}});
   await context.route(url=>url.origin!==new URL(host.base).origin,r=>new URL(r.request().url()).hostname==="cards.scryfall.io"?r.fulfill({path:process.cwd()+"/img/sol-ring.webp",contentType:"image/webp"}):r.abort());
   const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
   // Foreground clock sanity check, independent of the Decklist's rendering load.
   const control=await page.evaluate(()=>new Promise(resolve=>{const samples=[];function tick(t){samples.push(t);if(samples.length<16)requestAnimationFrame(tick);else resolve(samples.slice(1).map((v,i)=>v-samples[i]).sort((a,b)=>a-b))}requestAnimationFrame(tick)}));
   console.log(width,"blank clock median/p95/max",control[7].toFixed(1),control[14].toFixed(1),control.at(-1).toFixed(1));
   await page.goto(host.base+"#/list/"+deck.id,{waitUntil:"domcontentloaded"});
   const id="sec-Creature",sec=page.locator("#"+id),btn=sec.locator("button.dsec-h"),grid=sec.locator(".grid");
   await btn.waitFor();await page.waitForFunction(()=>document.querySelector("#sec-Creature .cardimg")?.naturalWidth);
   await page.waitForTimeout(500);
   await btn.scrollIntoViewIfNeeded();await page.evaluate(()=>{const h=document.querySelector("#sec-Creature .dsec-h");const m=document.querySelector("#listmain");m.scrollTop+=h.getBoundingClientRect().top-130;});await raf(page);
   const box=await btn.boundingBox();assert(box&&box.y>=0&&box.y+box.height<844);
   const snapshot=()=>page.evaluate(id=>{
     const sec=document.getElementById(id),g=sec.querySelector(".grid"),clip=sec.querySelector(".decklist-section-viewport")||g,heading=sec.querySelector(".dsec-h"),card=g.querySelector(".gc>.open"),last=g.querySelector(".gc:last-child>.open");
     const r=card.getBoundingClientRect(),l=last.getBoundingClientRect(),gr=g.getBoundingClientRect();
    const pose=new DOMMatrixReadOnly(getComputedStyle(heading.querySelector("svg")).transform);
    return {height:clip.getBoundingClientRect().height-(parseFloat(getComputedStyle(clip).clipPath.match(/^inset\(([^)]+)\)/)?.[1]?.split(/\s+/)[2]||0)),full:gr.height,relative:[r.x-gr.x,r.y-gr.y,r.width,r.height,l.x-gr.x,l.y-gr.y,l.width,l.height],rim:getComputedStyle(card).boxShadow,opacity:+getComputedStyle(g).opacity,groupOpacity:+getComputedStyle(clip).opacity,heading:heading.getBoundingClientRect().top,next:sec.nextElementSibling.getBoundingClientRect().top,expanded:heading.getAttribute("aria-expanded"),angle:Math.atan2(pose.b,pose.a)*180/Math.PI,active:clip.getAnimations().length,stable:g.classList.contains("is-section-art-stable"),clipped:clip.classList.contains("is-gliding"),inert:clip.inert,scroll:document.querySelector("#listmain").scrollTop};
   },id);
   const before=await snapshot();assert(before.full>500,"long Creature grid fixture");
   // Capture the first row and both outer hairlines, positioned away from the dock.
   const art=grid.locator(".gc>.open").first(),r=await art.boundingBox();
   assert(r&&r.y+r.height<760);
   const marker={x:r.x-1,y:r.y+3,width:r.width+2,height:r.height-6};
   const shot=async()=>PNG.sync.read(await page.screenshot({scale:"css",animations:"allow"}));
   const baseline=await shot();
   // Pause the *actual* animation at two different heights, so screenshots cannot
   // race the compositor. Cards in the exposed first row retain identical pixels.
   await page.evaluate(id=>{
    const s=document.getElementById(id),c=s.querySelector(".decklist-section-viewport")||s.querySelector(".grid");
    s.querySelector("button").click();const a=c.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.clipPath!==undefined));
    assertAnimation(a);a.pause();a.currentTime=a.effect.getTiming().duration*.22;
    const glyph=s.querySelector("button svg").getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform!==undefined));
    assertAnimation(glyph);glyph.pause();glyph.currentTime=glyph.effect.getTiming().duration*.22;
    for(const effect of s.closest(".decklist-browse").getAnimations({subtree:true}).filter(e=>e.effect.getKeyframes().some(k=>k.translate!==undefined))){effect.pause();effect.currentTime=effect.effect.getTiming().duration*.22;}
    function assertAnimation(a){if(!a)throw Error("no section motion")}
   },id);
   await raf(page);const paused=await snapshot();
   assert(paused.height>r.height+20&&paused.height<before.full-1,JSON.stringify(paused));
   assert.equal(paused.opacity,1,"artwork must stay opaque (old grid fade must fail)");
   assert.equal(paused.groupOpacity,1,"no offscreen group opacity layer");
   assert.deepEqual(paused.relative,before.relative,"every row has intrinsic geometry throughout motion");
   assert.equal(paused.rim,before.rim,"rim never changes style during collapse");
   assert(paused.angle < -3 && paused.angle > -87,"glyph has an intermediate pose with the clip: "+paused.angle);
   const inFlight=await shot(),diff=pixelDelta(baseline,inFlight,marker);
   assert(diff<1.4,"first row including both rim edges must raster identically: "+diff);
   // Reverse while the compositor is paused; no snap, stale callback or duplicate animation.
   const reverse=await page.evaluate(id=>{
    const s=document.getElementById(id),c=s.querySelector(".decklist-section-viewport")||s.querySelector(".grid"),h=c.getBoundingClientRect().height-(parseFloat(getComputedStyle(c).clipPath.match(/^inset\(([^)]+)\)/)?.[1]?.split(/\s+/)[2]||0)),glyph=s.querySelector("button svg");
    const m=new DOMMatrixReadOnly(getComputedStyle(glyph).transform),angle=Math.atan2(m.b,m.a)*180/Math.PI;
    s.querySelector("button").click();const a=c.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.clipPath!==undefined));
    const g=glyph.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform!==undefined));
    return {h,from:c.getBoundingClientRect().height-parseFloat(a.effect.getKeyframes()[0].clipPath.match(/^inset\(([^)]+)\)/)[1].split(/\s+/)[2]),n:c.getAnimations().length,angle,glyphFrom:parseFloat(g.effect.getKeyframes()[0].transform.replace("rotate(","")),glyphAnimations:glyph.getAnimations().length};
   },id);
   assert(Math.abs(reverse.h-reverse.from)<1&&reverse.n===1&&Math.abs(reverse.angle-reverse.glyphFrom)<1&&reverse.glyphAnimations===1,JSON.stringify(reverse));
   await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));assert.equal((await snapshot()).active,0);
   assert.deepEqual((await snapshot()).relative,before.relative);
   assert(pixelDelta(baseline,await shot(),marker)<1.4,"settled row restores exact pixels");
   // Independent low-overhead interaction clock: do not force style and layout
   // on every rAF while judging responsiveness. Geometry is checked separately.
   for(const closed of [true,false]){
    await page.evaluate(id=>{
      const section=document.getElementById(id),h=section.querySelector("button"),c=section.querySelector(".decklist-section-viewport");
      window.sectionClock=new Promise(resolve=>h.addEventListener("click",()=>{
        const t0=performance.now(),o=[];let motion=null,first=null;
        function tick(t){
          if(!motion)motion=c.getAnimations()[0]||null;
          if(first===null&&motion&&Number(motion.currentTime)>0)first=performance.now()-t0;
          o.push(t-t0);
          if(t-t0<320)requestAnimationFrame(tick);else resolve({o,first});
        }requestAnimationFrame(tick);
      },{once:true,capture:true}));
    },id);
    await btn.tap({force:true});const light=await page.evaluate(()=>window.sectionClock);
    await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));
    assert.equal((await snapshot()).expanded,String(!closed));
    const intervals=light.o.slice(1).map((x,i)=>x-light.o[i]).sort((a,b)=>a-b);
    assert(intervals.length>2&&light.first!==null,"native activity clock observed motion");
    console.log(width,closed?"close":"open","light clock first",light.first.toFixed(1),"median",intervals[Math.floor(intervals.length/2)].toFixed(1),"p95",intervals[Math.floor(intervals.length*.95)].toFixed(1),"max",intervals.at(-1).toFixed(1));
   }
   // Native taps with frame timestamp collection; the following section must glide
   // continuously rather than disappear/teleport; preserve the header and scroll.
   for(const closed of [true,false]){
    const from=await snapshot();
    await page.evaluate(id=>{
      const s=document.getElementById(id),g=s.querySelector(".grid"),c=s.querySelector(".decklist-section-viewport")||g,h=s.querySelector("button");
      window.sectionTrace=new Promise(resolve=>h.addEventListener("click",()=>{
        const t0=performance.now(),o=[];
        function tick(t){const m=new DOMMatrixReadOnly(getComputedStyle(h.querySelector("svg")).transform);o.push({t:t-t0,h:c.getBoundingClientRect().height-(parseFloat(getComputedStyle(c).clipPath.match(/^inset\(([^)]+)\)/)?.[1]?.split(/\s+/)[2]||0)),ny:s.nextElementSibling.getBoundingClientRect().top,op:+getComputedStyle(g).opacity,rot:Math.round(Math.atan2(m.b,m.a)*180/Math.PI),top:h.getBoundingClientRect().top});if(t-t0<320)requestAnimationFrame(tick);else resolve(o)}
        requestAnimationFrame(tick);
      },{once:true,capture:true}));
    },id);
    await btn.tap({force:true});const trace=await page.evaluate(()=>window.sectionTrace);await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));const end=await snapshot();
    assert.equal(end.expanded,String(!closed));assert.equal(end.active,0);assert.equal(end.clipped,false);assert.equal(end.stable,false);
    assert.equal(end.inert,closed);assert.equal(end.height,closed?0:before.full);
    const frames=mid(trace.map(x=>x.h),from.height,end.height),below=mid(trace.map(x=>x.ny),from.next,end.next);
    assert(frames>=3&&below>=3,"coherent height and following layout: "+JSON.stringify(trace));
    assert(trace.every(x=>x.op===1));assert(trace.every(x=>Math.abs(x.top-before.heading)<1),"header stable during category motion");
    // The glyph and clip share their sampled progress, including samples near
    // the endpoint. Assert the actual correspondence for every frame rather
    // than an arbitrary angle cutoff (e.g. -87° when a few pixels still move).
    const startAngle=closed?0:-90,endAngle=closed?-90:0;
    assert(trace.every(x=>{const p=Math.max(0,Math.min(1,(x.h-from.height)/(end.height-from.height)));return Math.abs(x.rot-(startAngle+(endAngle-startAngle)*p))<6}),"glyph tracks clip progress for every sampled frame "+JSON.stringify(trace));
    const timings=trace.slice(1).map((x,i)=>x.t-trace[i].t).sort((a,b)=>a-b);
    const first=trace.find(x=>Math.abs(x.h-from.height)>1)?.t;
    console.log(width,closed?"close":"open","first visible",first?.toFixed(1),"median",timings[Math.floor(timings.length/2)].toFixed(1),"p95",timings[Math.floor(timings.length*.95)].toFixed(1),"max",timings.at(-1).toFixed(1),"moving frames",frames,"rim pixel delta",diff.toFixed(3));
   }
   // Repeated alternating taps, including cold hidden → open. Always one owner.
   await page.evaluate(async id=>{
    const s=document.getElementById(id),h=s.querySelector("button"),c=s.querySelector(".decklist-section-viewport");
    for(let i=0;i<9;i++){h.click();if(c.getAnimations().length>1)throw Error("multiple owners");await new Promise(r=>setTimeout(r,34))}
   },id);
   await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));assert.equal((await snapshot()).expanded,"false");assert.equal((await snapshot()).active,0);
   // Rail jump opens collapsed section immediately without waiting on decoration.
   await page.locator('#jump [data-jump="Creature"]').evaluate(e=>e.click());
   assert.equal((await snapshot()).expanded,"true");assert.equal((await snapshot()).active,0);
   await page.waitForTimeout(500);
   // Reset the motion preference during a real in-flight animation.
   await btn.evaluate(e=>e.click());await page.emulateMedia({reducedMotion:"reduce"});
   await page.waitForFunction(()=>matchMedia("(prefers-reduced-motion: reduce)").matches&&!document.querySelector("#sec-Creature .is-gliding"));assert.equal((await snapshot()).height,0);assert.equal((await snapshot()).active,0);
   await btn.evaluate(e=>e.click());assert.equal((await snapshot()).height,before.full);assert.equal((await snapshot()).active,0);
   await page.emulateMedia({reducedMotion:"no-preference"});await page.waitForFunction(()=>!matchMedia("(prefers-reduced-motion: reduce)").matches);
   assert.equal(await page.locator("#jump .ec-jump-indicator").count(),1);
   if(width===390){
    // Actual options handlers for bulk and list mode.
    await page.getByRole("button",{name:"Decklist options"}).evaluate(e=>e.click());
    await page.getByRole("button",{name:"Collapse all",exact:true}).click();await page.waitForFunction(()=>!document.querySelector(".decklist-section-viewport.is-gliding"));
    assert.equal(await page.locator("#decklist-results .dsec:not(.closed) button.dsec-h").count(),0);
    await page.getByRole("button",{name:"Decklist options"}).evaluate(e=>e.click());
    await page.getByRole("button",{name:"Expand all",exact:true}).click();await page.waitForFunction(()=>!document.querySelector(".decklist-section-viewport.is-gliding"));
    assert.equal(await page.locator("#decklist-results .dsec.closed").count(),0);
    await page.getByRole("button",{name:"Decklist options"}).evaluate(e=>e.click());
    await page.locator('[data-a="decklist-layout"][data-v="list"]').click();
    await page.locator('.decklist-option-sheet button[data-a="closesheet"]').click();
    await page.waitForFunction(()=>document.querySelector("#listmain")?.dataset.decklistLayout==="list");
    await btn.evaluate(e=>e.click());await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));assert.equal((await snapshot()).height,0);
    await btn.evaluate(e=>e.click());await page.waitForFunction(()=>!document.querySelector("#sec-Creature .is-gliding"));assert((await snapshot()).height>500);
    // Route departure midflight must not leave an active clip in the fresh route.
    await btn.evaluate(e=>e.click());await page.evaluate(()=>location.hash="#/home");await page.waitForTimeout(300);
    await page.goto(host.base+"#/list/"+deck.id);await btn.waitFor();assert.equal(await page.locator(".decklist-section-viewport.is-gliding").count(),0);
   }
   assert.deepEqual(errors,[]);await context.close();
  }
  console.log("PASS",wk?"webkit":"chromium","section clip, exact pixels, rapid reverse, reduced motion, bulk, list, route");
 }finally{await browser.close();await host.close()}
})().catch(e=>{console.error(e);process.exit(1)});
