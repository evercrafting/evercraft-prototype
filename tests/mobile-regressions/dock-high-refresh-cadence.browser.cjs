/* Deterministic cadence test of the shipped shared dock controller in a real
 * browser DOM. This is not a claim of display scanout or physical device FPS.
 * Existing installed-route dock, scroll, navigation and raster tests remain.
 */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const app=readFileSync(process.env.EC_DOCK_SOURCE||"app.js","utf8");
const start=app.indexOf("function motionSurfaceChanged(");
const end=app.indexOf("/* Decklist section tabs:",start);
assert(start>=0&&end>start,"test must use the actual shared controller");
const source=app.slice(start,end);
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
// WebKit may serialize the exact CSS target through float32 geometry
// (e.g. 199.99998474121094). Accept only a thousandth of a CSS pixel at
// endpoints; every moving RAF must still strictly advance, and idle is exact.
const endpoint=(actual,expected,label)=>assert(Math.abs(actual-expected)<0.001,label+": "+actual+" vs "+expected);
(async()=>{
 const browser=await (wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  const page=await context.newPage();
  const results=[];
  for(const hz of [60,90,120]){
   await page.setContent('<style>.cap-in{position:relative;display:flex;width:300px;height:50px}.cap-in>a{display:block;width:100px;height:50px}.ec-dock-indicator{position:absolute;left:0;top:0}</style><div id="dock"><nav class="cap tabs"><div class="cap-in"><a class="on" href="#/home">Home</a><a href="#/decks">Decks</a><a href="#/cards">Cards</a></div></nav></div>');
   const result=await page.evaluate(async ({source,hz})=>{
    let now=0,id=0,reduced=false;
    const frames=new Map(),timers=new Map();
    const request=fn=>{frames.set(++id,fn);return id};
    const cancel=id=>frames.delete(id);
    const timer=(fn,delay,repeat=false)=>{timers.set(++id,{fn,at:now+delay,delay,repeat});return id};
    const clear=id=>timers.delete(id);
    const advanceTimers=target=>{
     for(;;){
      const due=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!due||due[1].at>target+1e-7)break;
      const [key,t]=due;now=t.at;
      if(t.repeat)t.at+=t.delay;else timers.delete(key);
      t.fn();
     }
     now=target;
    };
    const flushFrame=target=>{
     advanceTimers(target);
     const pending=[...frames];frames.clear();
     for(const [,fn] of pending)fn(now);
    };
    const rail=document.querySelector(".cap-in");
    const pill=()=>rail.querySelector(".ec-dock-indicator");
    const x=()=>new DOMMatrixReadOnly(pill().style.transform).m41;
    const active=async index=>{
     [...rail.querySelectorAll("a")].forEach((a,i)=>a.classList.toggle("on",i===index));
     // Mutations are delivered first, the controller then queues its sync.
     for(let i=0;i<4;i++)await Promise.resolve();
    };
    const events=new Map();
    // Isolate clocks, resize/font wakeups and window listeners so this test
    // measures exact animation decisions, not CI scheduling variance.
    // DOM, mutations, geometry and transform serialization remain real.
    const fn=new Function("performance","requestAnimationFrame","cancelAnimationFrame","setTimeout","clearTimeout","setInterval","clearInterval","matchMedia","ResizeObserver","addEventListener","document",source);
    const docProxy=new Proxy(document,{get(target,key){
     if(key==="fonts")return null;
     const value=Reflect.get(target,key,target);return typeof value==="function"?value.bind(target):value;
    }});
    fn({now:()=>now},request,cancel,(f,d)=>timer(f,d),clear,(f,d)=>timer(f,d,true),clear,()=>({matches:reduced}),undefined,(name,fn)=>events.set(name,fn),docProxy);
    const initial=x();
    await active(1);
    const step=1000/hz,samples=[];
    for(let n=1;n*step<250-1e-6;n++){flushFrame(n*step);samples.push(x())}
    flushFrame(250);
    const settled=x(),idle=frames.size+timers.size;
    // Reversal starts from the last presented transform, never snaps to its
    // previously requested target; the 250ms deadline clears all work.
    await active(2);
    flushFrame(250+step);
    const interrupted=x();
    await active(0);
    const reboundStart=x();
    flushFrame(250+2*step);
    const reboundFirst=x();
    flushFrame(500+step);
    const reversalEnd=x(),reversalIdle=frames.size+timers.size;
    // A throttled RAF still settles using the bounded assist/deadline.
    const stalledStart=now;
    await active(2);
    advanceTimers(stalledStart+250);
    const stalledEnd=x(),stalledIdle=frames.size+timers.size;
    // Reduced motion is immediate and does not create a frame/timer loop.
    reduced=true;await active(1);
    return {hz,initial,samples,settled,idle,interrupted,reboundStart,reboundFirst,reversalEnd,reversalIdle,stalledEnd,stalledIdle,reduced:x(),reducedIdle:frames.size+timers.size};
   },{source,hz});
   endpoint(result.initial,0,"initial target");
   endpoint(result.settled,100,"settled target");
   assert(result.samples.length>=Math.floor(hz/4)-1);
   let previous=result.initial;
   for(const x of result.samples){
    assert(x>previous&&x<100,hz+"Hz: every supplied RAF must advance the actual dock position; stale "+previous+" -> "+x);
    previous=x;
   }
   assert.equal(result.idle,0);
   assert(result.interrupted>100&&result.interrupted<200);
   assert.equal(result.reboundStart,result.interrupted);
   assert(result.reboundFirst<result.reboundStart&&result.reboundFirst>0);
   endpoint(result.reversalEnd,0,"reversal target");assert.equal(result.reversalIdle,0);
   endpoint(result.stalledEnd,200,"stalled RAF target");assert.equal(result.stalledIdle,0);
   endpoint(result.reduced,100,"reduced-motion target");assert.equal(result.reducedIdle,0);
   results.push({hz,advancingFrames:result.samples.length+1});
   // New document prevents previous controller observers surviving a sample.
   await page.goto("about:blank");
  }
  console.log((wk?"WebKit":"Chromium")+" dock cadence simulation: "+JSON.stringify(results)+", reversible, deadline and reduced motion passed; not physical FPS.");
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
