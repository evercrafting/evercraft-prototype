/* Real DOM and native mutation delivery, deterministic IO delivery for retained
 * target accounting. This is a lifecycle regression, not a physical FPS test. */
const assert=require("node:assert/strict"),fs=require("node:fs");
const {chromium,webkit,devices}=require(process.env.EVERCRAFT_PLAYWRIGHT||"playwright");
const app=fs.readFileSync("app.js","utf8");
const start=app.indexOf("/* Nearby artwork belongs only");
const end=app.indexOf("function enlargedArtwork",start);
assert(start>=0&&end>start);
const wk=process.env.EVERCRAFT_QA_ENGINE==="webkit";
(async()=>{
 const browser=await(wk?webkit.launch():chromium.launch({executablePath:process.env.EVERCRAFT_QA_CHROMIUM,args:["--no-sandbox"]}));
 try{
  const page=await browser.newPage({...devices[wk?"iPhone 13":"Pixel 7"],serviceWorkers:"block"});
  await page.setContent("<main id='root'></main>");
  const result=await page.evaluate(async source=>{
   const root=document.getElementById("root"),active=new Set(),warm=[];
   let io;
   class IO{
    constructor(cb,opts){io=this;this.cb=cb;this.margin=opts.rootMargin}
    observe(node){active.add(node)}
    unobserve(node){active.delete(node)}
    send(entries){this.cb(entries.map(([target,isIntersecting])=>({target,isIntersecting})))}
   }
   const run=new Function("IntersectionObserver","Zn",source+"\nreturn {warmVisibleCardArt,observeCardArt};")(IO,(urls,urgent)=>warm.push({urls,urgent}));
   const settle=async()=>{for(let i=0;i<5;i++)await Promise.resolve()};
   let max=0,retired=0,stale=0;
   const tile=()=>{const i=document.createElement("img");i.className="cardimg";i.loading="lazy";i.setAttribute("src","/exact-art.jpg");return i};
   for(let pass=0;pass<25;pass++){
    const nodes=Array.from({length:24},tile);
    root.append(...nodes);run.warmVisibleCardArt(root);max=Math.max(max,active.size);
    root.replaceChildren();await settle();
    retired+=nodes.filter(n=>!active.has(n)).length;
    io.send(nodes.map(n=>[n,true]));stale+=nodes.filter(n=>n.loading!=="lazy").length;
   }
   const a=tile(),b=tile();root.append(a,b);run.warmVisibleCardArt(root);
   root.prepend(b);await settle();const moved=active.has(b);
   a.remove();await settle();const removed=!active.has(a);
   root.append(a);run.warmVisibleCardArt(root);const rebound=active.has(a);
   io.send([[a,true],[a,true]]);const once=a.loading==="eager"&&!active.has(a)&&active.has(b);
   root.replaceChildren();await settle();
   // Actual MutationObserver delivery with a large offscreen catalogue.
   // Count only own connectivity reads, never infer timing from this fixture.
   const connected=Object.getOwnPropertyDescriptor(Node.prototype,"isConnected").get;
   let reads=0;
   const catalogue=Array.from({length:512},()=>{
    const image=document.createElement("img");image.className="cardimg";image.loading="lazy";
    Object.defineProperty(image,"isConnected",{get(){reads++;return connected.call(this)}});
    return image;
   });
   root.append(...catalogue);run.warmVisibleCardArt(root);await settle();
   reads=0;
   const text=document.createTextNode("label"),label=document.createElement("span");root.append(text,label);
   text.remove();label.remove();await settle();const unrelatedReads=reads;
   reads=0;catalogue[0].remove();await settle();const singleReads=reads;
   const singleRetired=!active.has(catalogue[0])&&catalogue[0].dataset.warmArtwork===undefined;
   const wrapper=document.createElement("div");
   root.append(wrapper);wrapper.append(catalogue[1],catalogue[2],catalogue[3]);await settle();
   reads=0;
   wrapper.remove();
   catalogue[2].remove(); // transient record within the detached subtree
   root.append(catalogue[3]); // same-delivery reparenting stays observed
   await settle();
   const nestedReads=reads,nestedRetired=!active.has(catalogue[1])&&!active.has(catalogue[2]),
     nestedMoved=active.has(catalogue[3]),pendingAfterSmallRemoval=active.size;
   io.send(catalogue.slice(0,3).map(n=>[n,true]));
   // An append rebinds a small new subtree while hundreds of offscreen targets
   // remain pending. Native takeRecords must not read the whole catalogue.
   const appended=document.createElement("div");appended.append(tile());root.append(appended);
   reads=0;run.warmVisibleCardArt(appended);const appendReads=reads;
   const replace=document.createElement("div");replace.append(tile());root.append(replace);
   catalogue[4].remove(); // same task: no mutation callback has run yet
   reads=0;run.warmVisibleCardArt(replace);const rebindReads=reads;
   const rebindRetired=!active.has(catalogue[4])&&catalogue[4].dataset.warmArtwork===undefined,
     rebindObserved=active.has(replace.firstElementChild);
   await settle();const afterDrainReads=reads;
   root.replaceChildren();await settle();
   return {max,retired,stale,moved,removed,rebound,once,remaining:active.size,margin:io.margin,warm,
     unrelatedReads,singleReads,singleRetired,nestedReads,nestedRetired,nestedMoved,pendingAfterSmallRemoval,
     appendReads,rebindReads,rebindRetired,rebindObserved,afterDrainReads};
  },app.slice(start,end));
  assert.equal(result.max,24);assert.equal(result.retired,600);assert.equal(result.stale,0);
  for(const key of ["moved","removed","rebound","once"])assert.equal(result[key],true,key);
  assert.equal(result.remaining,0);assert.equal(result.margin,"150% 0px");
  assert.equal(result.warm.length,1);assert.equal(result.warm[0].urgent,true);
  assert.equal(result.unrelatedReads,0,"unrelated DOM removals cannot rescan the image catalogue");
  assert.equal(result.singleReads,1,"one retirement reads only the detached image");
  assert.equal(result.singleRetired,true);assert.equal(result.nestedRetired,true);assert.equal(result.nestedMoved,true);
  assert.ok(result.nestedReads<=4,"nested/transient removals must be scoped, not a catalogue scan");
  assert.equal(result.pendingAfterSmallRemoval,509);
  assert.equal(result.appendReads,0,"small append must not rescan the existing catalogue");
  assert.equal(result.rebindReads,1,"same-task rebind retires only the removed tile");
  assert.equal(result.rebindRetired,true);assert.equal(result.rebindObserved,true);
  assert.equal(result.afterDrainReads,result.rebindReads,"drained native records must not run twice");
  console.log("CARD_ART_OBSERVER_LIFECYCLE",JSON.stringify({engine:wk?"webkit":"chromium",...result}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
