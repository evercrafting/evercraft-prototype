const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function bindNonCardSheetPull("),app.indexOf("function oa(){"));
assert(source.length>500);
function harness({full=true,chromeOnly=false,reduced=false,origin=0,alpha=1}={}){
 let time=0,id=0,closes=0,pointId=1;
 const frames=new Map(),timers=new Map(),listeners=new Map(),media=new Set(),classes=new Set();
 const chrome={scrollTop:0,contains:n=>n===head||n===button||n===input};
 const head={scrollTop:0,parentElement:chrome,closest:()=>null};
 const button={scrollTop:0,parentElement:chrome,closest:s=>s.includes("button")?button:null};
 const input={scrollTop:0,parentElement:chrome,closest:s=>s.includes("input")?input:null};
 const body={scrollTop:0,closest:()=>null};
 const backdrop={style:{},getAnimations:()=>[]};
 const sheet={dataset:full?{sheetMotion:"notifications"}:{},style:{},isConnected:true,previousElementSibling:backdrop,
  classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},
  querySelector:()=>chrome,addEventListener:(n,f)=>listeners.set(n,f),getAnimations:()=>[],
 };
 chrome.parentElement=sheet;body.parentElement=sheet;
 const preference={get matches(){return reduced},addEventListener:(n,f)=>media.add(f),removeEventListener:(n,f)=>media.delete(f)};
 const bind=runInNewContext(source+"\nbindNonCardSheetPull",{
  performance:{now:()=>time},matchMedia:()=>preference,
  getComputedStyle:n=>n===sheet?{transform:origin?"matrix(1,0,0,1,0,"+origin+")":"none"}:n===chrome?{paddingTop:"18px"}:{opacity:String(alpha)},
  DOMMatrixReadOnly:class{constructor(s){this.m42=Number(s.split(",").at(-1).replace(")",""))}},
  requestAnimationFrame:f=>(frames.set(++id,f),id),cancelAnimationFrame:n=>frames.delete(n),
  setTimeout:f=>(timers.set(++id,f),id),clearTimeout:n=>timers.delete(n),
  dismissSheet:s=>{assert.equal(s,sheet);closes++;s.dataset.dismissing="true"}
 });
 bind(sheet,{chrome,chromeOnly});
 function event(type,y,x=0,{target=head,dt=20,cancelable=true,touches=1}={}){
   time+=dt;
   const p={identifier:pointId,clientX:x,clientY:y};
   let prevented=false;
   listeners.get("touch"+type)({target,touches:/end|cancel/.test(type)?[]:Array(touches).fill(p),changedTouches:[p],cancelable,preventDefault(){prevented=true}});
   return prevented;
 }
 function tick(){for(const [n,f] of [...frames]){frames.delete(n);f(time)}}
 function settle(){for(const [n,f] of [...timers]){timers.delete(n);f()}}
 return {sheet,backdrop,frames,timers,media,classes,head,button,input,body,event,tick,settle,get closes(){return closes},
  presented(y,a=1){origin=y;alpha=a;pointId++},reduce(){reduced=true;for(const f of [...media])f()}};
}
test("direct first motion, coalesced subsequent frames, release-only coordinate and scrim",()=>{
 const h=harness();
 h.event("start",0);assert(h.event("move",12));assert.equal(h.sheet.style.transform,"translate3d(0,12px,0)");
 h.event("move",35);h.event("move",52);assert.equal(h.frames.size,1);
 h.tick();assert.equal(h.sheet.style.transform,"translate3d(0,52px,0)");
 h.event("end",116);assert.equal(h.closes,1);assert.equal(h.sheet.style.transform,"translate3d(0,116px,0)");
 assert.equal(h.backdrop.style.opacity,"0.38");assert.equal(h.sheet.style.clipPath,undefined);assert.equal(h.frames.size,0);
});
test("cancel, regrab from presented position, then cancel and settle without idle work",()=>{
 const h=harness();h.event("start",0);h.event("move",116);h.event("cancel",116);
 assert.equal(h.closes,0);assert.equal(h.timers.size,1);assert(h.classes.has("sheet-dragging"));
 h.presented(42,.67);h.event("start",0);h.event("move",20);
 assert.equal(h.sheet.style.transform,"translate3d(0,62px,0)");assert.equal(h.timers.size,0);
 h.event("cancel",20);h.settle();assert.equal(h.sheet.style.transform,"");assert.equal(h.backdrop.style.opacity,"");
 assert(!h.classes.has("sheet-dragging"));assert.equal(h.media.size,0);assert.equal(h.frames.size,0);
});
test("a late reversal is not dismissed on its earlier velocity",()=>{
 const h=harness();h.event("start",0);h.event("move",150,0,{dt:20});h.event("move",150,0,{dt:150});h.event("move",80,0,{dt:25});h.event("end",75,0,{dt:10});
 assert.equal(h.closes,0);h.settle();
});
test("non-card compact pulls preserve form/scroll/horizontal ownership and reduced motion",()=>{
 const h=harness({full:false});
 h.body.scrollTop=50;h.event("start",0,0,{target:h.body});assert.equal(h.event("move",120),false);
 h.event("end",120);h.event("start",0,0,{target:h.input});assert.equal(h.event("move",120),false);
 h.event("end",120);h.event("start",0);assert.equal(h.event("move",15,80),false);h.event("end",15,80);
 h.event("start",0);h.event("move",20);h.event("cancel",20);h.reduce();
 assert.equal(h.sheet.style.transform,"");assert.equal(h.timers.size,0);
 h.event("start",0);h.event("move",120);assert.equal(h.sheet.style.transform,"");h.event("end",120);assert.equal(h.closes,1);
});
test("multi-touch and loss of cancelability yield ownership instead of dismissing",()=>{
 for(const action of [{touches:2},{cancelable:false}]){
  const h=harness();h.event("start",0);h.event("move",65);h.event("move",110,0,action);
  h.event("end",110);assert.equal(h.closes,0);h.settle();assert.equal(h.frames.size,0);
 }
});
test("new gesture is explicit and never modifies existing card/deck selectors",()=>{
 assert.match(app,/if\(nonCardMotion\)\{sheet\.dataset\.nonCardMotion="true";bindNonCardSheetPull/);
 const optIns=app.split("\n").filter(s=>s.includes("nonCardMotion:true"));
 assert.equal(optIns.length,10);
 for(const line of optIns)assert.match(line,/(notification-sheet|profile-menu|profile-discard-sheet|profile-exposure-sheet|settings-deletion-sheet|settings-cache-sheet|>Done<|Keep the original app)/);
});
