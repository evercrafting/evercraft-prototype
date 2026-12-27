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
   return {max,retired,stale,moved,removed,rebound,once,remaining:active.size,margin:io.margin,warm};
  },app.slice(start,end));
  assert.equal(result.max,24);assert.equal(result.retired,600);assert.equal(result.stale,0);
  for(const key of ["moved","removed","rebound","once"])assert.equal(result[key],true,key);
  assert.equal(result.remaining,0);assert.equal(result.margin,"150% 0px");
  assert.equal(result.warm.length,1);assert.equal(result.warm[0].urgent,true);
  console.log("CARD_ART_OBSERVER_LIFECYCLE",JSON.stringify({engine:wk?"webkit":"chromium",...result}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
