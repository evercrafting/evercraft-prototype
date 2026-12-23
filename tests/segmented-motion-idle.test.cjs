const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {test}=require("node:test");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const start=app.indexOf("/* Unified segmented sub-navigation:");
assert(start>=0);
const end=app.indexOf("\n})();",start);
assert(end>start);
const source=app.slice(start,end+6);

// Execute the actual shared controller with a deterministic frame/geometry
// harness. Simulate only the selection, DOM replacement and paint lifecycle;
// real compositor smoothness still belongs to mobile WebKit/Chromium QA.
function harness(){
  let now=0,id=0,rail=null,mutate,preferenceChanged,reduced=false,reads=0,forcedLayouts=0;
  const frames=new Map(),micro=[];
  const media={get matches(){return reduced},addEventListener(type,fn){preferenceChanged=fn}};
  const createPill=()=>{
    const data={},style={};
    let target=0,from=0,at=0,width=100,height=44;
    const position=()=>data.still==="1"||reduced?target:from+(target-from)*Math.min(1,Math.max(0,(now-at)/220));
    Object.defineProperties(style,{
      transform:{set(value){from=position();target=Number(value.match(/translate3d\(([^p]+)/)[1]);at=now;if(data.still==="1"||reduced)from=target;},get(){return "translate3d("+target+"px,0px,0)";}},
      width:{set(value){width=parseFloat(value)},get(){return width+"px"}},
      height:{set(value){height=parseFloat(value)},get(){return height+"px"}}
    });
    return {dataset:data,style,isConnected:true,get offsetWidth(){forcedLayouts++;return 100},setAttribute(){},
      removeAttribute(key){delete data[key.replace(/^data-/,"")]},
      getBoundingClientRect(){return {left:position(),top:0,width,height};}};
  };
  const makeRail=selected=>{
    let pill=null;
    const r={nodeType:1,matches:s=>s!==".ec-seg-indicator",closest:()=>null,selected,isConnected:true,clientLeft:0,clientTop:0,scrollLeft:0,scrollTop:0,
      classList:{contains:s=>s==="magic-tabs"},getClientRects:()=>[1],
      getBoundingClientRect:()=>{reads++;return {left:0,top:0,width:300,height:44}},
      querySelector:()=>pill,prepend(p){pill=p;},
      getAttribute:()=>null,
      get children(){return [0,1,2].map(k=>({matches:()=>true,classList:{contains:s=>s==="on"&&k===r.selected},
        getAttribute:()=>null,getBoundingClientRect:()=>({left:k*100,top:0,width:100,height:44})}));}};
    return r;
  };
  const flush=()=>{while(micro.length)micro.shift()()};
  const tick=(time=16)=>{now+=time;const pending=[...frames.values()];frames.clear();for(const fn of pending)fn(now);flush();};
  const settle=()=>{for(let k=0;k<35;k++)tick();};
  const change=()=>{mutate([rail?{type:"attributes",target:rail}:{type:"childList",target:{nodeType:1,matches:()=>false,closest:()=>null},addedNodes:[],removedNodes:[]}]);flush();};
  rail=makeRail(0);
  runInNewContext(source,{
    document:{readyState:"complete",documentElement:{},querySelectorAll:()=>rail?[rail]:[],createElement:createPill,addEventListener(){},fonts:null},
    addEventListener(){},performance:{now:()=>now},matchMedia:()=>media,
    requestAnimationFrame(fn){frames.set(++id,fn);return id;},
    cancelAnimationFrame(id){frames.delete(id);},
    queueMicrotask(fn){micro.push(fn);},
    MutationObserver:class{constructor(fn){mutate=fn}observe(){}},
    ResizeObserver:class{observe(){}}
  });
  return {tick,settle,change,get reads(){return reads},get forcedLayouts(){return forcedLayouts},unrelated(){const target={nodeType:1,matches:()=>false,closest:()=>null,querySelector:()=>null};mutate([{type:"attributes",target},{type:"childList",target,addedNodes:[target],removedNodes:[]}]);flush();},select(k){rail.selected=k;change()},
    replace(k){rail.isConnected=false;rail.querySelector().isConnected=false;rail=makeRail(k);change()},
    get x(){return rail.querySelector().getBoundingClientRect().left;},
    get target(){return Number(rail.querySelector().style.transform.match(/translate3d\(([^p]+)/)[1]);},
    get opacity(){return rail.querySelector().style.opacity},
    get pending(){return rail.querySelector().dataset.pending},
    get frames(){return frames.size},
    reduce(){reduced=true;preferenceChanged?.();},
    leave(){rail.isConnected=false;rail.querySelector().isConnected=false;rail=null;change()}
  };
}

test("shared segmented controller has no frame polling when settled or unmounted",()=>{
  const h=harness();h.settle();
  assert.equal(h.frames,0,"idle has zero controller callbacks");
  h.select(2);h.tick(80);
  assert(h.x>0&&h.x<200,"actual motion starts");
  h.settle();assert.equal(h.x,200);assert.equal(h.frames,0);
  h.select(0);h.tick();h.leave();h.settle();assert.equal(h.frames,0);
});
test("replacement during glide starts at last painted geometry and settles",()=>{
  const h=harness();h.settle();h.select(2);h.tick(80);
  const painted=h.x;assert(painted>0&&painted<200);
  h.replace(1);assert.equal(h.x,painted,"no teleport to stale destination");
  h.tick();h.tick();h.settle();assert.equal(h.x,100);assert.equal(h.frames,0);
});
test("rapid selection while a replacement is pending uses latest target",()=>{
  const h=harness();h.settle();h.replace(2);
  assert.equal(h.pending,"1");h.select(1);
  h.tick();h.tick();
  assert.equal(h.target,100,"release uses latest selected tab");
  h.settle();assert.equal(h.x,100);assert.equal(h.frames,0);
});
test("reduce motion immediately settles and cancels sampling; no selection recovers",()=>{
  const h=harness();h.settle();h.select(2);h.tick(80);h.reduce();
  assert.equal(h.x,200);h.settle();assert.equal(h.frames,0);
  h.select(-1);assert.equal(h.opacity,"0");
  h.select(1);assert.equal(h.opacity,"");assert.equal(h.x,100);
  h.settle();assert.equal(h.frames,0);
});

test("unrelated subtree updates never resample a settled segmented rail",()=>{const h=harness();h.settle();const before=h.reads;for(let i=0;i<100;i++)h.unrelated();assert.equal(h.reads,before);assert.equal(h.frames,0);h.select(2);h.settle();assert.equal(h.x,200);});

 test("new release rail mounts with a complete painted pose without a synchronous pill layout flush",()=>{const h=harness();assert.equal(h.forcedLayouts,0);assert.equal(h.target,0);h.settle();h.replace(2);assert.equal(h.forcedLayouts,0);assert.equal(h.x,0);h.tick();h.tick();h.settle();assert.equal(h.x,200);assert.equal(h.frames,0);});
