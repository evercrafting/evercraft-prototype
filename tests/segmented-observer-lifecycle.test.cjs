const assert=require("node:assert/strict");
const test=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync(process.env.EC_SEGMENT_SOURCE||"app.js","utf8");
const start=app.indexOf("/* Unified segmented sub-navigation:");
const end=app.indexOf("\n})();",start)+6;
assert(start>=0&&end>start);
const source=app.slice(start,end);

function harness(){
  const rails=[],observed=new Set(),micro=[],frames=new Map(),events=new Map();
  let resize,mutation,id=0;
  function element(kind,parent=null){
    return {
      kind,parentElement:parent,nodeType:1,children:[],dataset:{},style:{},clientLeft:0,clientTop:0,scrollLeft:0,scrollTop:0,offsetWidth:100,
      get isConnected(){return this.parentElement?this.parentElement.isConnected:rails.includes(this)},
      matches(selector){return selector==="a,button"?this.kind==="button":selector===".ec-seg-indicator"?this.kind==="pill":selector.includes(".seg.magic-tabs")&&["magic-tabs","directory-tabs"].includes(this.kind)},
      closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)||null},
      querySelector(selector){return this.children.find(n=>selector.includes("ec-seg-indicator")?n.kind==="pill":n.matches(selector))||null},
      getClientRects(){return this.isConnected?[{}]:[]},
      getBoundingClientRect(){this.reads++;return {left:this.kind==="button"?this.parentElement.children.filter(x=>x.kind==="button").indexOf(this)*100:0,top:0,width:this.kind.endsWith("-tabs")?200:100,height:44}},
      reads:0,
      classList:{contains:name=>name===kind},
      getAttribute(){return null},setAttribute(){},removeAttribute(name){delete this.dataset[name.replace("data-","")]},
      prepend(node){node.parentElement=this;this.children.unshift(node)}
    };
  }
  // Active class belongs to the element, not a test-global selection.
  function make(kind){
    const rail=element(kind);
    rail.classList={contains:name=>name===rail.kind};
    for(let i=0;i<2;i++){
      const item=element("button",rail);
      item.classList={contains:name=>name==="on"&&i===0};
      rail.children.push(item);
    }
    return rail;
  }
  const a=make("magic-tabs"),b=make("directory-tabs");rails.push(a,b);
  runInNewContext(source,{
    document:{readyState:"complete",documentElement:{},querySelectorAll:()=>rails.filter(r=>r.matches(".seg.magic-tabs")),createElement:()=>element("pill"),addEventListener(){}},
    performance:{now:()=>0},matchMedia:()=>({matches:true}),requestAnimationFrame:fn=>{frames.set(++id,fn);return id},cancelAnimationFrame:i=>frames.delete(i),
    ResizeObserver:class{constructor(fn){resize=fn}observe(n){observed.add(n)}unobserve(n){observed.delete(n)}},
    MutationObserver:class{constructor(fn){mutation=fn}observe(){}},addEventListener:(n,fn)=>events.set(n,fn),queueMicrotask:fn=>micro.push(fn)
  });
  const notify=(record)=>{mutation([record]);while(micro.length)micro.shift()()};
  const buttons=rail=>rail.children.filter(n=>n.kind==="button");
  const reset=()=>rails.forEach(r=>r.reads=0);
  const deliver=(...nodes)=>resize(nodes.map(target=>({target})));
  const live=()=>new Set(rails.filter(r=>r.matches(".seg.magic-tabs")).flatMap(r=>[r,...buttons(r)]));
  return {a,b,rails,observed,make,notify,buttons,reset,deliver,live,events};
}
test("only the owner rail is measured once per resize delivery",()=>{
 const h=harness();h.reset();h.deliver(h.a,...h.buttons(h.a));
 assert.equal(h.a.reads,1);assert.equal(h.b.reads,0);
 h.reset();h.events.get("resize")();assert.equal(h.a.reads,1);assert.equal(h.b.reads,1);
});
test("route replacement and rail reclassification retire observations; late deliveries are inert",()=>{
 const h=harness(),root={nodeType:1,matches:()=>false,closest:()=>null};
 let old=h.a;
 for(let i=0;i<24;i++){
  const fresh=h.make("magic-tabs");h.rails.splice(0,1,fresh);
  h.notify({target:root,type:"childList",removedNodes:[old],addedNodes:[fresh]});
  assert.equal(h.observed.size,h.live().size,"observations match mounted owners");assert([...h.live()].every(n=>h.observed.has(n)));
  h.reset();h.deliver(old,...h.buttons(old));assert.equal(fresh.reads+h.b.reads,0);
  old=fresh;
 }
 old.kind="inactive";h.notify({target:old,type:"attributes"});
 assert.equal(h.observed.size,h.live().size,"observations match mounted owners");assert([...h.live()].every(n=>h.observed.has(n)));h.reset();h.deliver(old,...h.buttons(old));assert.equal(h.b.reads,0);
 old.kind="magic-tabs";h.notify({target:old,type:"attributes"});
 assert.equal(h.observed.size,h.live().size,"observations match mounted owners");assert([...h.live()].every(n=>h.observed.has(n)));
 const button=h.buttons(old)[1];old.children.splice(old.children.indexOf(button),1);button.parentElement=null;
 h.notify({target:old,type:"childList",removedNodes:[button],addedNodes:[]});
 assert.equal(h.observed.size,h.live().size,"observations match mounted owners");assert([...h.live()].every(n=>h.observed.has(n)));
 h.reset();h.deliver(button);assert.equal(old.reads+h.b.reads,0);
});
test("a moved control keeps one observation and resizes only its new owner",()=>{
 const h=harness(),button=h.buttons(h.a)[1];
 h.a.children.splice(h.a.children.indexOf(button),1);h.b.children.push(button);button.parentElement=h.b;
 h.notify({target:h.a,type:"childList",removedNodes:[button],addedNodes:[]});
 assert.equal(h.observed.size,h.live().size);assert(h.observed.has(button));
 h.reset();h.deliver(button);assert.equal(h.a.reads,0);assert.equal(h.b.reads,1);
});
