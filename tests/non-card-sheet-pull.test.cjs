const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function bindNonCardSheetPull("),app.indexOf("function oa(){"));
assert(source.length>500);
function harness({full=true,chromeOnly=false,reduced=false,origin=0,alpha=1,radius=0}={}){
 let time=0,id=0,closes=0,pointId=1;
 const frames=new Map(),timers=new Map(),listeners=new Map(),media=new Set(),classes=new Set();
 const chrome={scrollTop:0,contains:n=>n===head||n===button||n===input};
 const head={scrollTop:0,parentElement:chrome,closest:()=>null};
 const button={scrollTop:0,parentElement:chrome,closest:s=>s.includes("button")?button:null};
 const input={scrollTop:0,parentElement:chrome,closest:s=>s.includes("input")?input:null};
 const body={scrollTop:0,closest:()=>null};
 const backdrop={style:{},getAnimations:()=>[]};
 const contour={style:{},getAnimations:()=>[],setAttribute(){}};
 const sheet={dataset:full?{sheetMotion:"notifications"}:{},style:{},isConnected:true,previousElementSibling:backdrop,
  classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)},
  querySelector:()=>chrome,append:el=>assert.equal(el,contour),addEventListener:(n,f)=>listeners.set(n,f),getAnimations:()=>[],
 };
 chrome.parentElement=sheet;body.parentElement=sheet;
 const preference={get matches(){return reduced},addEventListener:(n,f)=>media.add(f),removeEventListener:(n,f)=>media.delete(f)};
 const bind=runInNewContext(source+"\nbindNonCardSheetPull",{
  performance:{now:()=>time},matchMedia:()=>preference,document:{createElement:()=>contour},
  getComputedStyle:n=>n===contour?{transform:"matrix(1,0,0,1,0,"+(radius-24)+")"}:n===sheet?{transform:origin?"matrix(1,0,0,1,0,"+origin+")":"none",borderTopLeftRadius:radius+"px"}:n===chrome?{paddingTop:"18px"}:{opacity:String(alpha)},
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
 return {sheet,contour,backdrop,frames,timers,media,classes,head,button,input,body,event,tick,settle,get closes(){return closes},
  presented(y,a=1,r=24*Math.min(1,y/110)){origin=y;alpha=a;radius=r;pointId++},reduce(){reduced=true;for(const f of [...media])f()}};
}
test("direct first motion, coalesced subsequent frames, release-only coordinate and scrim",()=>{
 const h=harness();
 h.event("start",0);assert(h.event("move",12));assert.equal(h.sheet.style.transform,"translate3d(0,12px,0)");
 h.event("move",35);h.event("move",52);assert.equal(h.frames.size,1);
 h.tick();assert.equal(h.sheet.style.transform,"translate3d(0,52px,0)");
 h.event("end",116);assert.equal(h.closes,1);assert.equal(h.sheet.style.transform,"translate3d(0,116px,0)");
 assert.equal(h.backdrop.style.opacity,"0.38");assert.equal(h.sheet.style.clipPath,undefined);assert.equal(h.contour.style.transform,"translate3d(0,0px,0)");assert.equal(h.frames.size,0);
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

test("full-height upper contour follows distance and reverses without a mask or compact-sheet change",()=>{
 const h=harness();
 const radius=()=>24+Number(h.contour.style.transform.split(",")[1].replace("px",""));
 h.event("start",0);h.event("move",11);assert(Math.abs(radius()-2.4)<.01);
 h.event("move",55);h.tick();assert.equal(radius(),12);
 h.event("move",110);h.tick();assert.equal(radius(),24);
 h.event("move",22);h.tick();assert(Math.abs(radius()-4.8)<.01);
 h.event("move",0);h.tick();assert.equal(radius(),0);
 h.event("cancel",0);h.settle();assert.equal(h.contour.style.transform,"");
 assert.equal(h.sheet.style.clipPath,undefined);
 const compact=harness({full:false});
 compact.event("start",0);compact.event("move",55);assert.equal(compact.contour.style.transform,undefined);
});
test("regrabbing a return samples the presented contour and does not snap",()=>{
 const h=harness();
 h.event("start",0);h.event("move",150);h.event("cancel",150);
 assert.match(h.contour.style.transition,/transform 270ms/);
 h.presented(80,.7,12);h.event("start",0);h.event("move",8);
 // The sampled corner at y=80 is 12, rather than the steady drag target 17.45.
 // Catch up gradually as the finger moves instead of jumping to 24.
 const r=24+Number(h.contour.style.transform.split(",")[1].replace("px",""));assert(r>12&&r<19);
 h.event("move",40);h.tick();assert.equal(h.contour.style.transform,"translate3d(0,0px,0)");
 h.event("cancel",40);h.reduce();assert.equal(h.contour.style.transform,"");
});
