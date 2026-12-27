const assert=require("node:assert/strict");
const test=require("node:test");
const vm=require("node:vm");
const fs=require("node:fs");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
function extract(start,end){
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert(a>=0&&b>a);return source.slice(a,b);
}
function target(){
  const listeners=new Map();
  const node={
    addEventListener(name,fn,options={}){
      if(options.signal?.aborted)return;
      const handlers=listeners.get(name)||new Map();
      listeners.set(name,handlers);handlers.set(fn,options);
      options.signal?.addEventListener("abort",()=>handlers.delete(fn),{once:true});
    },
    removeEventListener(name,fn){listeners.get(name)?.delete(fn)},
    count(name){return listeners.get(name)?.size||0},
    blocking(name){return [...(listeners.get(name)?.values()||[])].filter(o=>o.passive===false).length},
    emit(name,props={}){
      const event={cancelable:true,prevented:false,stopped:false,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...props};
      for(const [fn] of [...(listeners.get(name)||[])])if(listeners.get(name).has(fn)){fn(event);if(event.stopped)break}
      return event;
    }
  };
  return node;
}
function edge(){
  const doc=target(),win=target(),sourceNode={isConnected:true,closest:()=>null},location={hash:"#/deck/gisa"};
  let canGoBack=true,overlay=false,social=false,now=1000,backs=0,serial=0;
  const timers=new Map();
  doc.querySelector=selector=>selector==="#staging-friends[open]"?(social?{}:null):(overlay?{}:null);
  win.visualViewport={scale:1};
  const sandbox={document:doc,window:win,location,routeVisits:{has:()=>canGoBack},routeVisit:{parent:1},
    AbortController,performance:{now:()=>now},setTimeout(fn){timers.set(++serial,fn);return serial},clearTimeout(id){timers.delete(id)},
    internalRouteBack(){backs++}};
  vm.runInNewContext(extract("const backSwipeExcluded=", "function skipsDismissRoute"),sandbox);
  function touch(name,x=32,y=200,extra={}){
    const finger={identifier:1,clientX:x,clientY:y};
    const touches=name==="touchend"?[]:[finger];
    return doc.emit(name,{target:sourceNode,touches,changedTouches:[finger],...extra});
  }
  return {doc,win,location,sourceNode,touch,timers,get backs(){return backs},
    noParent(){canGoBack=false},openOverlay(){overlay=true},openSocial(){social=true},time(v){now=v}};
}
test("ordinary center scrolling, system edge and excluded controls never arm a blocking listener",()=>{
  const h=edge();
  assert.equal(h.doc.blocking("touchmove"),0);
  for(const x of [0,23,55,150,300]){h.touch("touchstart",x);assert.equal(h.doc.blocking("touchmove"),0);assert.equal(h.touch("touchmove",x,260).prevented,false)}
  h.sourceNode.closest=()=>({});h.touch("touchstart");assert.equal(h.doc.blocking("touchmove"),0);
  h.sourceNode.closest=()=>null;h.noParent();h.touch("touchstart");assert.equal(h.doc.blocking("touchmove"),0);
  assert.equal(h.doc.blocking("touchend"),0);
});
test("eligible edge back, vertical rejection, reversal and overlay priority retain existing semantics",()=>{
  const h=edge();h.touch("touchstart");
  assert.equal(h.doc.blocking("touchmove"),1);
  assert.equal(h.touch("touchmove",34,235).prevented,false);
  assert.equal(h.doc.blocking("touchmove"),0);
  h.touch("touchstart");assert.equal(h.touch("touchmove",65,201).prevented,true);
  assert.equal(h.touch("touchend",115,202).stopped,true);
  assert.equal(h.backs,1);assert.equal(h.doc.blocking("touchmove"),0);assert.equal(h.timers.size,0);
  h.touch("touchstart");h.touch("touchmove",90,200);h.touch("touchend",38,200);
  assert.equal(h.backs,1,"reversed pull never commits");
  h.noParent();h.openOverlay();h.touch("touchstart");h.touch("touchmove",70,200);h.touch("touchend",120,200);
  assert.equal(h.backs,2,"overlay remains dismissible");
  h.openSocial();h.touch("touchstart");assert.equal(h.doc.blocking("touchmove"),0);
});
test("route/visibility/cancel/timeout/multitouch revoke contact-scoped interceptors",()=>{
  for(const leave of [
    h=>h.win.emit("hashchange"),h=>h.win.emit("pagehide"),h=>h.doc.emit("visibilitychange"),
    h=>h.touch("touchcancel"),h=>[...h.timers.values()][0](),
    h=>h.touch("touchstart",32,200,{touches:[{},{}]}),
    h=>h.touch("touchmove",75,200,{cancelable:false})
  ]){
    const h=edge();h.touch("touchstart");leave(h);
    assert.equal(h.doc.blocking("touchmove"),0);assert.equal(h.doc.blocking("touchend"),0);assert.equal(h.timers.size,0);
    h.touch("touchend",120,200);assert.equal(h.backs,0);
  }
});
function browse({saved=0,saveData=false,observer=true,near=false}={}){
  const scroll=target(),root=target(),advances=[],observed=new Set(),mutation=[];
  let reads=0,frames=0,disposeCount=0,offset=saved,tail;
  function newTail(top=near?300:2000){return {top,hasAttribute:()=>false,getBoundingClientRect(){reads++;return {top:this.top}}}}
  tail=newTail();
  root.isConnected=true;root.toggleAttribute=()=>{};root.querySelector=()=>tail;root.contains=()=>true;
  Object.defineProperty(scroll,"scrollTop",{get(){reads++;return offset},set(v){offset=v}});
  scroll.getBoundingClientRect=()=>{reads++;return {bottom:600}};
  let io;
  class IO{
    constructor(cb,opts){this.cb=cb;assert.equal(opts.root,scroll);assert.equal(opts.rootMargin,"600px 0px");io=this}
    observe(t){observed.add(t)} unobserve(t){observed.delete(t)} disconnect(){observed.clear()}
    enter(t){this.cb([{target:t,isIntersecting:true}])}
  }
  class MO{constructor(cb){this.cb=cb;mutation.push(this)}observe(){}disconnect(){}}
  const bind=vm.runInNewContext(extract("function bindProgressiveBrowse(","function bindDirectorySearch")+"\nbindProgressiveBrowse",{
    AbortController,IntersectionObserver:observer?IO:undefined,MutationObserver:MO,navigator:{connection:{saveData}},
    document:{body:{}},Bt:null,requestAnimationFrame(){frames++;return frames},cancelAnimationFrame(){}
  });
  const dispose=bind(root,scroll,(t,manual)=>advances.push({t,manual}),()=>disposeCount++);
  return {root,scroll,advances,observed,dispose,get reads(){return reads},get frames(){return frames},get disposeCount(){return disposeCount},
    get tail(){return tail},enter(t=tail){io.enter(t)},replace(t=newTail()){const old=tail;tail=t;mutation[0].cb();return old},
    remove(){root.isConnected=false;mutation[1].cb()}};
}
test("near-tail initial intersection waits for contact; later scrolls do no pagination layout work",()=>{
  const h=browse({near:true});h.enter();assert.equal(h.advances.length,0);
  h.scroll.scrollTop=10;h.scroll.emit("scroll");assert.equal(h.advances.length,1);
  const reads=h.reads;
  for(let i=0;i<200;i++){h.scroll.scrollTop=20+i;h.scroll.emit("scroll");h.scroll.emit("touchmove");h.scroll.emit("wheel")}
  assert.equal(h.reads,reads);assert.equal(h.frames,0);assert.equal(h.scroll.count("scroll"),0);
  h.enter();assert.equal(h.advances.length,1);
});
test("far tail, replacement, stale callback, manual fallback and disposal are safe",()=>{
  const h=browse();h.scroll.scrollTop=10;h.scroll.emit("scroll");assert.equal(h.advances.length,0);
  h.enter();assert.equal(h.advances.length,1);
  const old=h.replace();assert.equal(h.observed.has(old),false);
  h.enter(old);assert.equal(h.advances.length,1);
  h.enter();assert.equal(h.advances.length,2);
  h.remove();h.enter();h.dispose();assert.equal(h.disposeCount,1);assert.equal(h.advances.length,2);
  for(const opts of [{saveData:true},{observer:false}]){
    const manual=browse(opts);assert.equal(manual.scroll.count("scroll"),0);
    const button={closest:()=>manual.tail};manual.root.emit("click",{target:{closest:()=>button}});
    assert.deepEqual(manual.advances,[{t:manual.tail,manual:true}]);manual.dispose();
  }
});
test("restored positive offset needs no per-scroll probes; later intersection still appends",()=>{
  const h=browse({saved:150});assert.equal(h.scroll.count("scroll"),0);
  h.enter();assert.equal(h.advances.length,1);h.dispose();
});
