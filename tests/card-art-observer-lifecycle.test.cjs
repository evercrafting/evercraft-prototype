const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=fs.readFileSync(process.env.EC_CARD_ART_SOURCE||"app.js","utf8");
function setup({saveData=false,mutation=true,io=true}={}){
 const start=src.indexOf("var cardArtObserver=typeof IntersectionObserver");
 const ownership=src.lastIndexOf("/* Nearby artwork belongs only",start);
 const end=src.indexOf("function enlargedArtwork",start);
 assert(start>=0&&end>start);
 const observed=new Set(),calls=[],warm=[],mObservers=[];
 let observer;
 class IO {
   constructor(cb,opts){this.cb=cb;observer=this;assert.equal(opts.rootMargin,"150% 0px")}
   observe(image){observed.add(image);calls.push(["observe",image])}
   unobserve(image){observed.delete(image);calls.push(["unobserve",image])}
 }
 class MO{
   constructor(cb){this.cb=cb;mObservers.push(this)}
   observe(){this.active=true}
   disconnect(){this.active=false}
 }
 const sandbox={IntersectionObserver:io?IO:undefined,MutationObserver:mutation?MO:undefined,document:{},navigator:{connection:{saveData}},Zn:(...args)=>warm.push(args)};
 vm.runInNewContext(src.slice(ownership>=0?ownership:start,end),sandbox);
 const image=(opts={})=>({dataset:{},isConnected:true,complete:false,naturalWidth:0,currentSrc:"https://cards.example/exact.jpg",getAttribute:key=>key==="src"?"https://cards.example/exact.jpg":null,...opts});
 const bind=(...nodes)=>sandbox.warmVisibleCardArt({querySelectorAll:()=>nodes});
 const notify=(...entries)=>observer.cb(entries.map(([target,isIntersecting])=>({target,isIntersecting})));
 const removal=()=>mObservers.filter(o=>o.active).forEach(o=>o.cb([{removedNodes:[{}]}]));
 return {image,bind,notify,removal,observed,calls,warm,mObservers,sandbox};
}
test("repeated navigation and filtering retire every unseen target without warming detached artwork",()=>{
 const h=setup();
 for(let n=0;n<30;n++){
  const images=Array.from({length:24},()=>h.image());
  h.bind(...images);assert.equal(h.observed.size,24);
  images.forEach(i=>i.isConnected=false);h.removal();
  assert.equal(h.observed.size,0);
  h.notify(...images.map(i=>[i,true]));
  assert.equal(h.warm.length,0);
  assert.equal(h.mObservers.filter(o=>o.active).length,0);
 }
});
test("live pending images keep one observation; normal warming remains one-shot and exact",()=>{
 const h=setup(),a=h.image(),b=h.image({complete:true,naturalWidth:488}),c=h.image({currentSrc:"",getAttribute:key=>key==="srcset"?"responsive":null});
 h.bind(a,b,c);h.bind(a,b,c);assert.equal(h.calls.filter(([op])=>op==="observe").length,3);
 h.notify([a,false]);assert.equal(h.observed.size,3);
 h.notify([a,true],[a,true],[b,true],[c,true]);
 assert.equal(h.observed.size,0);assert.equal(h.warm.length,1);
 assert.deepEqual(Array.from(h.warm[0][0]),["https://cards.example/exact.jpg"]);
 assert.equal(h.warm[0][1],true);assert.equal(a.loading,"eager");
 assert.equal(b.loading,"eager");assert.equal(c.loading,"eager");
 assert.equal(h.mObservers.filter(o=>o.active).length,0);
});
test("DOM moves retain ownership; retired nodes can be bound again; direct printing targets use same lifecycle",()=>{
 const h=setup(),a=h.image(),b=h.image();
 h.bind(a);h.removal();assert(h.observed.has(a));
 a.isConnected=false;h.removal();assert(!h.observed.has(a));assert.equal(a.dataset.warmArtwork,undefined);
 a.isConnected=true;h.bind(a);assert(h.observed.has(a));
 h.sandbox.observeCardArt(b);assert(h.observed.has(b));
 b.isConnected=false;h.notify([b,false]);assert(!h.observed.has(b));
 assert(h.observed.has(a));
 assert(!/if\(cardArtObserver\)cardArtObserver\.observe\(image\)/.test(src));
});
test("no observer or data-saver does not schedule work; legacy rebind prunes old targets",()=>{
 for(const opts of [{io:false},{saveData:true}]){
  const h=setup(opts);h.bind(h.image());assert.equal(h.observed.size,0);
 }
 const h=setup({mutation:false}),a=h.image(),b=h.image();
 h.bind(a);a.isConnected=false;h.bind(b);assert.deepEqual([...h.observed],[b]);
});
