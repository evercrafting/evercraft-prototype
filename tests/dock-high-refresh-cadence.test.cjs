const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync(process.env.EC_DOCK_SOURCE||"app.js","utf8");
const start=app.indexOf("function motionSurfaceChanged(");
const end=app.indexOf("/* Decklist section tabs:",start);
assert(start>=0&&end>start);
const source=app.slice(start,end);

function harness(){
 let now=0,id=0,observer,reduced=false;
 const frames=new Map(),timers=new Map(),micro=[];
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
 const frame=target=>{
  advanceTimers(target);
  const pending=[...frames];frames.clear();
  for(const [,fn] of pending)fn(now);
 };
 let pill=null,paintCount=0;
 const dock={contains:()=>true};
 const rail={children:[],parentElement:{classList:{contains:()=>true}},clientLeft:0,clientTop:0,scrollTop:0,scrollLeft:0,
  getClientRects:()=>[{}],getBoundingClientRect:()=>({left:0,top:0,width:300,height:50}),
  querySelector:()=>pill,prepend(node){pill=node;this.children.unshift(node)}};
 for(let i=0;i<3;i++){
  const item={on:i===0,matches:()=>true,getAttribute:()=>"#/tab"+i,
   getBoundingClientRect:()=>({left:100*i,top:0,width:100,height:50})};
  item.classList={contains:()=>item.on};
  rail.children.push(item);
 }
 const items=rail.children.slice();
 const document={readyState:"complete",documentElement:{},getElementById:()=>dock,querySelector:()=>rail,
  createElement(){return {dataset:{},style:new Proxy({},{set(target,key,value){if(key==="transform")paintCount++;target[key]=value;return true}}),isConnected:true,offsetWidth:100,matches:()=>false,
    setAttribute(){},removeAttribute(name){if(name==="data-still")delete this.dataset.still}}}};
 runInNewContext(source,{document,performance:{now:()=>now},requestAnimationFrame:request,cancelAnimationFrame:cancel,
  setTimeout:(f,d)=>timer(f,d),clearTimeout:clear,setInterval:(f,d)=>timer(f,d,true),clearInterval:clear,
  matchMedia:()=>({matches:reduced}),addEventListener(){},queueMicrotask:f=>micro.push(f),
  MutationObserver:class{constructor(fn){observer=fn}observe(){}}});
 const x=()=>Number(pill.style.transform.match(/translate3d\(([^p]+)/)[1]);
 const activate=i=>{items.forEach((item,n)=>item.on=n===i);observer([{target:items[i],type:"attributes"}]);while(micro.length)micro.shift()()};
 return {x,activate,frame,advanceTimers,get paints(){return paintCount},get now(){return now},get idle(){return frames.size+timers.size},reduce(){reduced=true}};
}
for(const hz of [60,90,120])test("shared dock advances each "+hz+"Hz RAF; reversal, watchdog and reduced motion settle",()=>{
 const h=harness(),step=1000/hz;
 assert.equal(h.x(),0);
 h.activate(1);
 let previous=0,count=0;
 for(let n=1;n*step<250-1e-6;n++){
  h.frame(n*step);
  const x=h.x();assert(x>previous&&x<100,"stale dock position: "+previous+" -> "+x+" at "+n*step+"ms");
  previous=x;count++;
 }
 h.frame(250);assert.equal(h.x(),100);assert.equal(h.idle,0);
 h.activate(2);h.frame(250+step);
 const interrupted=h.x();assert(interrupted>100&&interrupted<200);
 h.activate(0);assert.equal(h.x(),interrupted);
 h.frame(250+2*step);assert(h.x()>0&&h.x()<interrupted);
 h.frame(500+step);assert.equal(h.x(),0);assert.equal(h.idle,0);
 const stalled=h.now;h.activate(2);h.advanceTimers(stalled+250);
 assert.equal(h.x(),200);assert.equal(h.idle,0);
 h.reduce();h.activate(1);assert.equal(h.x(),100);assert.equal(h.idle,0);
 console.log(hz+"Hz: "+(count+1)+" advancing samples through the 250ms trajectory (simulated cadence, not device FPS)");
});

test("shared dock never repaints the same timestamp or duplicates a watchdog frame",()=>{
 const h=harness();h.activate(1);
 const initial=h.paints;
 h.frame(0);assert.equal(h.paints,initial,"zero elapsed time cannot paint");
 h.frame(8.3333333333);assert.equal(h.paints,initial+1,"120Hz must still advance");
 const pose=h.x(),count=h.paints;
 h.frame(8.3333333333);
 assert.equal(h.paints,count,"duplicate timestamp cannot repaint");assert.equal(h.x(),pose);
 // Stalled RAF lets the assist paint once at 34ms. The coincident RAF
 // must not duplicate that exact transform/width/height write.
 h.frame(34);assert.equal(h.paints,count+1,"watchdog + RAF must paint once");
 h.frame(250);assert.equal(h.x(),100);assert.equal(h.idle,0);
});
