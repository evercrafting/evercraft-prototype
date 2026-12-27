const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const src=fs.readFileSync(process.env.EC_CARD_ART_SOURCE||"app.js","utf8");
function setup({saveData=false,mutation=true,io=true,queued=false}={}){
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
   constructor(cb){this.cb=cb;this.records=[];mObservers.push(this);if(queued)this.takeRecords=()=>this.records.splice(0)}
   observe(){this.active=true}
   disconnect(){this.active=false;this.records=[]}
 }
 const sandbox={IntersectionObserver:io?IO:undefined,MutationObserver:mutation?MO:undefined,document:{},navigator:{connection:{saveData}},Zn:(...args)=>warm.push(args)};
 vm.runInNewContext(src.slice(ownership>=0?ownership:start,end),sandbox);
 const image=(opts={})=>({nodeType:1,querySelectorAll:()=>[],dataset:{},isConnected:true,complete:false,naturalWidth:0,currentSrc:"https://cards.example/exact.jpg",getAttribute:key=>key==="src"?"https://cards.example/exact.jpg":null,...opts});
 const bind=(...nodes)=>sandbox.warmVisibleCardArt({querySelectorAll:()=>nodes});
 const notify=(...entries)=>observer.cb(entries.map(([target,isIntersecting])=>({target,isIntersecting})));
 const removal=(...nodes)=>mObservers.filter(o=>o.active).forEach(o=>o.cb(nodes.map(node=>({removedNodes:[node]}))));
 const subtree=(...children)=>({nodeType:1,isConnected:false,querySelectorAll:selector=>{assert.equal(selector,"img");return children}});
 const pend=(...nodes)=>mObservers.filter(o=>o.active).forEach(o=>o.records.push(...nodes.map(node=>({removedNodes:[node]}))));
 return {image,bind,notify,removal,pend,subtree,observed,calls,warm,mObservers,sandbox};
}
test("repeated navigation and filtering retire every unseen target without warming detached artwork",()=>{
 const h=setup();
 for(let n=0;n<30;n++){
  const images=Array.from({length:24},()=>h.image());
  h.bind(...images);assert.equal(h.observed.size,24);
  images.forEach(i=>i.isConnected=false);h.removal(h.subtree(...images));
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
 h.bind(a);h.removal(a);assert(h.observed.has(a));
 a.isConnected=false;h.removal(a);assert(!h.observed.has(a));assert.equal(a.dataset.warmArtwork,undefined);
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

test("unrelated removals and a single failed tile do not revisit the pending artwork catalogue",()=>{
 const h=setup(),counts={reads:0},nodes=Array.from({length:512},()=>h.image());
 for(const node of nodes){let connected=true;Object.defineProperty(node,"isConnected",{get(){counts.reads++;return connected},set(value){connected=value}})}
 h.bind(...nodes);counts.reads=0;
 h.removal({nodeType:3},h.subtree());
 assert.equal(counts.reads,0,"unrelated text and label removals never scan pending artwork");
 const removed=nodes[0];removed.isConnected=false;
 h.removal(removed);
 assert.equal(counts.reads,1,"one detached tile needs only its own connectivity check");
 assert.equal(h.observed.size,511);assert(!h.observed.has(removed));assert.equal(removed.dataset.warmArtwork,undefined);
 counts.reads=0;
 const descendant=nodes[1],transient=nodes[2],moved=nodes[3];
 descendant.isConnected=false;transient.isConnected=false;
 // A removed wrapper retains a descendant and loses a second before
 // delivery. The latter is represented by its own native transient record.
 h.removal(h.subtree(descendant,moved),transient);
 assert.equal(counts.reads,3);assert(!h.observed.has(descendant));assert(!h.observed.has(transient));assert(h.observed.has(moved));
 assert.equal(h.observed.size,509);
 h.notify([removed,true],[descendant,true],[transient,true]);assert.equal(h.warm.length,0);
});

test("native synchronous rebind drains only queued removals, preserving exact lifecycle and legacy fallback",()=>{
 const h=setup({queued:true}),nodes=Array.from({length:512},()=>h.image());
 let reads=0;
 for(const node of nodes){let connected=true;Object.defineProperty(node,"isConnected",{get(){reads++;return connected},set(v){connected=v}})}
 h.bind(...nodes);reads=0;const append=h.image();h.bind(append);assert.equal(reads,0,"incremental append must not rescan 512 pending images");
 nodes[0].isConnected=false;nodes[1].isConnected=false;
 h.pend(h.subtree(nodes[0],nodes[2]),nodes[1],{nodeType:3});
 reads=0;const next=h.image();h.bind(next);assert.equal(reads,3);
 assert(!h.observed.has(nodes[0])&&!h.observed.has(nodes[1]));assert(h.observed.has(nodes[2])&&h.observed.has(next));
 assert.equal(h.observed.size,512);assert.equal(nodes[0].dataset.warmArtwork,undefined);
 reads=0;h.bind(h.image());assert.equal(reads,0,"drained records must not be processed again");
 h.notify([nodes[0],true],[nodes[1],true]);assert.equal(h.warm.length,0);
 // Old DOM engines with no record access continue to prune at rebind.
 const legacy=setup(),old=legacy.image(),fresh=legacy.image();legacy.bind(old);old.isConnected=false;legacy.bind(fresh);
 assert.deepEqual([...legacy.observed],[fresh]);
});
