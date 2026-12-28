const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const lifecycle=app.slice(app.indexOf("const animatedScoreDials=new WeakSet();"),app.indexOf("function charredDialTrack(){"));

test("shared detached shader presents into route-owned canvases, resumes promptly without clearing, and stops when hidden",()=>{
 let now=100,serial=0,frameQueue=new Map(),documentEvents=new Map(),windowEvents=new Map(),observers=[],draws=[],copies=[],created=0,current,sources=[];
 const listener=(map)=>({addEventListener:(n,f)=>map.set(n,f),removeEventListener:(n,f)=>{if(map.get(n)===f)map.delete(n)}});
 const document={hidden:false,...listener(documentEvents),getElementById:id=>id.endsWith("rating")?current.number:current.arc,
  createElement(tag){assert.equal(tag,"canvas");const source={isConnected:false,addEventListener(){}};sources.push(source);return source}};
 const window={...listener(windowEvents),IntersectionObserver:true};
 const context={document,window,performance:{now:()=>now},devicePixelRatio:2,
  requestAnimationFrame:f=>{frameQueue.set(++serial,f);return serial},cancelAnimationFrame:id=>frameQueue.delete(id),setTimeout:()=>0,clearTimeout:()=>{},
  matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),analysisReveal:null,E:{id:"gisa"},
  IntersectionObserver:class{constructor(cb){this.cb=cb;observers.push(this)}observe(){}unobserve(){}disconnect(){this.disconnected=true}},
  createAnalysisFire:(canvas,width)=>{created++;assert(width>0);return (...args)=>draws.push({canvas,args})}
 };
 vm.createContext(context);vm.runInContext(lifecycle,context);
 const run=script=>vm.runInContext(script,context);
 const makeMount=(width)=>{
   let w=300,h=150,resizes=0;
   const classes=new Set(),canvas={hidden:false,isConnected:true,getBoundingClientRect:()=>({width}),get resizeCount(){return resizes},
    get width(){return w},set width(v){w=v;resizes++},get height(){return h},set height(v){h=v;resizes++},
    remove(){throw Error("presentation must remain with its mount")},replaceWith(){throw Error("presentation must not be reparented")},
    getContext(kind){assert.equal(kind,"2d");return {globalCompositeOperation:"source-over",drawImage(source,x,y,width,height){assert.equal(this.globalCompositeOperation,"copy");copies.push({canvas,source,x,y,width,height})}}}};
   const dial={classList:{toggle:(x,on)=>on?classes.add(x):classes.delete(x),add:x=>classes.add(x),remove:(...xs)=>xs.forEach(x=>classes.delete(x))},querySelector:()=>canvas};
   const art={parentElement:dial,querySelectorAll:()=>[]},arc={closest:()=>art,setAttribute(){},style:{}},number={dataset:{score:"75.8"},firstChild:{data:"75.8"},hasAttribute:()=>false,isConnected:true};
   return {dial,arc,number,canvas};
 };
 function step(t){now=t;const frames=[...frameQueue.values()];frameQueue.clear();frames.forEach(f=>f(now))}
 current=makeMount(100);const first=current.canvas;run('animateScoreDial("overview","ovrating")');
 assert.equal(created,1);assert.equal(sources.length,1);assert.equal(sources[0].isConnected,false);assert.equal(copies.at(-1).canvas,first);assert.equal(frameQueue.size,1);
 const resized=first.resizeCount;
 step(116);assert.equal(draws.at(-1).args[1],116,"first compositor frame is presented immediately");
 step(132);assert.equal(draws.length,2);step(150);assert.equal(draws.at(-1).args[1],150);
 assert.equal(first.resizeCount,resized,"ordinary animation never clears the backing store");
 const shared=draws[0].canvas;
 run('disposeScoreDial()');assert.equal(frameQueue.size,0);assert.equal(windowEvents.size,0);assert(observers[0].disconnected);
 current=makeMount(145);const second=current.canvas;now=200;run('animateScoreDial("analysis","anrating")');
 assert.equal(created,1);assert.notEqual(second,first);assert.equal(copies.at(-1).canvas,second);assert.equal(copies.at(-1).source,shared);
 step(216);assert.equal(draws.at(-1).args[1],216);
 const secondResizes=second.resizeCount;
 windowEvents.get("pagehide")();const paused=draws.length;step(400);assert.equal(draws.length,paused);
 windowEvents.get("pageshow")();step(416);assert.equal(draws.at(-1).args[1],416);assert.equal(second.resizeCount,secondResizes);
 observers.at(-1).cb([{isIntersecting:false}]);const out=draws.length;step(500);assert.equal(draws.length,out);
 observers.at(-1).cb([{isIntersecting:true}]);step(516);assert.equal(draws.at(-1).args[1],516);assert.equal(second.resizeCount,secondResizes,"visibility restoration must not clear the visible buffer");
 run('disposeScoreDial()');current=makeMount(100);now=600;run('animateScoreDial("overview","ovrating")');step(616);
 assert.equal(created,1);assert.equal(draws.at(-1).canvas,shared);assert.equal(copies.at(-1).canvas,current.canvas);assert.notEqual(current.canvas,first);assert.equal(current.number.firstChild.data,"75.8");
 assert.equal(copies.length,draws.length,"every GPU draw is synchronously presented to its own surface");
 run('disposeScoreDial()');assert.equal(frameQueue.size,0);assert.equal(windowEvents.size,0);
});
