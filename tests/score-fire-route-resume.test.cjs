const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const lifecycle=app.slice(app.indexOf("const animatedScoreDials=new WeakSet();"),app.indexOf("function charredDialTrack(){"));

test("shared Score renderer re-presents on the first compositor frame after route or visibility restoration and stops when hidden",()=>{
 let now=100,serial=0,frameQueue=new Map(),documentEvents=new Map(),windowEvents=new Map(),observers=[],draws=[],created=0,current;
 const listener=(map)=>({addEventListener:(n,f)=>map.set(n,f),removeEventListener:(n,f)=>{if(map.get(n)===f)map.delete(n)}});
 const document={hidden:false,...listener(documentEvents),getElementById:id=>id.endsWith("rating")?current.number:current.arc};
 const window={...listener(windowEvents),IntersectionObserver:true};
 const context={document,window,performance:{now:()=>now},devicePixelRatio:2,
  requestAnimationFrame:f=>{frameQueue.set(++serial,f);return serial},cancelAnimationFrame:id=>frameQueue.delete(id),setTimeout:()=>0,clearTimeout:()=>{},
  matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),analysisReveal:null,E:{id:"gisa"},
  IntersectionObserver:class{constructor(cb){this.cb=cb;observers.push(this)}observe(){}unobserve(){}disconnect(){this.disconnected=true}},
  createAnalysisFire:canvas=>{created++;return (...args)=>draws.push({canvas,args})}
 };
 vm.createContext(context);vm.runInContext(lifecycle,context);
 const run=script=>vm.runInContext(script,context);
 const makeMount=(width)=>{
   const classes=new Set(),canvas={hidden:false,getBoundingClientRect:()=>({width}),addEventListener(){},remove(){this.removed=true},replaceWith(x){this.replacement=x;x.removed=false}};
   const dial={classList:{toggle:(x,on)=>on?classes.add(x):classes.delete(x),add:x=>classes.add(x),remove:(...xs)=>xs.forEach(x=>classes.delete(x))},querySelector:()=>canvas};
   const art={parentElement:dial,querySelectorAll:()=>[]},arc={closest:()=>art,setAttribute(){},style:{}},number={dataset:{score:"75.8"},firstChild:{data:"75.8"},hasAttribute:()=>false,isConnected:true};
   return {dial,arc,number,canvas};
 };
 function step(t){now=t;const frames=[...frameQueue.values()];frameQueue.clear();frames.forEach(f=>f(now))}
 current=makeMount(100);run('animateScoreDial("overview","ovrating")');
 assert.equal(created,1);assert.equal(draws.at(-1).args[4],true);assert.equal(frameQueue.size,1);
 step(116);assert.equal(draws.at(-1).args[4],true,"first compositor frame is re-presented, even before the ordinary 30ms cadence");
 step(132);assert.equal(draws.length,2);step(150);assert.equal(draws.at(-1).args[4],false);
 const shared=draws[0].canvas;
 run('disposeScoreDial()');assert.equal(frameQueue.size,0);assert.equal(windowEvents.size,0);assert(observers[0].disconnected);
 current=makeMount(145);now=200;run('animateScoreDial("analysis","anrating")');
 assert.equal(created,1);assert.equal(current.canvas.replacement,shared);assert.equal(draws.at(-1).canvas,shared);assert.equal(draws.at(-1).args[4],true);
 step(216);assert.equal(draws.at(-1).args[4],true);assert.equal(draws.at(-1).args[1],216);
 windowEvents.get("pagehide")();const paused=draws.length;step(400);assert.equal(draws.length,paused);
 windowEvents.get("pageshow")();step(416);assert.equal(draws.at(-1).args[4],true);
 observers.at(-1).cb([{isIntersecting:false}]);const out=draws.length;step(500);assert.equal(draws.length,out);
 observers.at(-1).cb([{isIntersecting:true}]);step(516);assert.equal(draws.at(-1).args[4],true);
 run('disposeScoreDial()');current=makeMount(100);now=600;run('animateScoreDial("overview","ovrating")');step(616);
 assert.equal(created,1);assert.equal(draws.at(-1).canvas,shared);assert.equal(draws.at(-1).args[4],true);assert.equal(current.number.firstChild.data,"75.8");
 run('disposeScoreDial()');assert.equal(frameQueue.size,0);assert.equal(windowEvents.size,0);
});
