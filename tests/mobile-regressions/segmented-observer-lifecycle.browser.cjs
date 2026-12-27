/* Execute the shipped controller in a real mobile DOM with a deterministic
 * ResizeObserver delivery source. MutationObserver, layout and geometry are
 * native; this verifies ownership/work bounds, not physical display FPS. */
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const app=readFileSync(process.env.EC_SEGMENT_SOURCE||"app.js","utf8");
const start=app.indexOf("/* Unified segmented sub-navigation:");
const end=app.indexOf("\n})();",start)+6;
assert(start>=0&&end>start);
const source=app.slice(start,end);
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";

(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const context=await browser.newContext({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block",reducedMotion:"reduce"});
  const page=await context.newPage();
  await page.setContent('<style>.seg{position:relative;display:flex;width:240px;height:44px}.seg button{width:120px;height:44px;flex:none}.ec-seg-indicator{position:absolute;left:0;top:0;pointer-events:none}</style><main id="root"></main>');
  const result=await page.evaluate(async source=>{
   const root=document.getElementById("root"),owned=new Set(),counts=new Map(),events=new Map();
   let resize;
   const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve()};
   const make=kind=>{
    const rail=document.createElement("nav");rail.className="seg "+kind;
    rail.innerHTML='<button aria-selected="true">First</button><button aria-selected="false">Second</button>';
    const native=rail.getBoundingClientRect.bind(rail);
    rail.getBoundingClientRect=()=>{counts.set(rail,(counts.get(rail)||0)+1);return native()};
    return rail;
   };
   let a=make("magic-tabs");const b=make("directory-tabs");root.append(a,b);
   const buttons=rail=>[...rail.querySelectorAll(":scope > button")];
   const expectOwned=()=>{const expected=[...root.querySelectorAll(".seg.magic-tabs,.seg.directory-tabs")].flatMap(r=>[r,...buttons(r)]);return expected.length===owned.size&&expected.every(x=>owned.has(x))};
   const deliver=(...nodes)=>resize(nodes.map(target=>({target})));
   const clear=()=>counts.clear(),reads=rail=>counts.get(rail)||0;
   class ControlledResizeObserver{
    constructor(fn){resize=fn}
    observe(node){owned.add(node)}
    unobserve(node){owned.delete(node)}
   }
   const doc=new Proxy(document,{get(target,key){if(key==="fonts")return null;const value=Reflect.get(target,key,target);return typeof value==="function"?value.bind(target):value}});
   new Function("ResizeObserver","addEventListener","document",source)(ControlledResizeObserver,(name,fn)=>events.set(name,fn),doc);
   await settle();clear();deliver(a,...buttons(a));
   const scoped=[reads(a),reads(b)];clear();events.get("resize")();
   const global=[reads(a),reads(b)];let bounded=expectOwned(),late=true;
   for(let i=0;i<24;i++){
    const old=a;a=make("magic-tabs");old.replaceWith(a);await settle();
    bounded=bounded&&expectOwned();clear();deliver(old,...buttons(old));late=late&&reads(a)===0&&reads(b)===0;
   }
   a.classList.remove("magic-tabs");await settle();bounded=bounded&&expectOwned();
   clear();deliver(a,...buttons(a));late=late&&reads(b)===0;
   a.classList.add("magic-tabs");await settle();bounded=bounded&&expectOwned();
   const removed=buttons(a)[1];removed.remove();await settle();
   bounded=bounded&&expectOwned();clear();deliver(removed);late=late&&reads(a)===0&&reads(b)===0;
   const second=document.createElement("button");second.textContent="Second";a.append(second);await settle();
   bounded=bounded&&expectOwned();const first=buttons(a)[0];
   first.setAttribute("aria-selected","false");second.setAttribute("aria-selected","true");await settle();
   const pill=a.querySelector(".ec-seg-indicator"),x=new DOMMatrixReadOnly(pill.style.transform).m41;
   const expected=second.getBoundingClientRect().left-a.getBoundingClientRect().left-a.clientLeft+a.scrollLeft;
   return {scoped,global,bounded,late,observed:owned.size,x,expected};
  },source);
  assert.deepEqual(result.scoped,[1,0],"only the affected rail measured once");
  assert.deepEqual(result.global,[1,1],"global viewport changes still sync both rails");
  assert.equal(result.bounded,true,"replaced and reclassified rails and removed controls release observations");
  assert.equal(result.late,true,"retired resize deliveries do not read current rails");
  assert.equal(result.observed,6);
  assert(Math.abs(result.x-result.expected)<0.001&&result.expected>0,"selection still moves to the live control");
  console.log((wk?"WebKit":"Chromium")+" segmented observer lifecycle: "+JSON.stringify(result));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
