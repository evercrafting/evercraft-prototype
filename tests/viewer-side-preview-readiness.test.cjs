const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");

const app=readFileSync("app.js","utf8");
const css=readFileSync("styles.css","utf8");
const start=app.indexOf("function clearViewerSidePreview(");
const end=app.indexOf("function Rn(offset,settle)",start);
assert(start>=0&&end>start);
const code=app.slice(start,end);

function fixture(){
  const cards=["a","b","c","d","e"].map(s=>({s,n:s}));
  const cache=new Map(),pending=new Map(),grid=new Map();
  const loaded=url=>({complete:true,naturalWidth:488,naturalHeight:680,currentSrc:"https://fixture.test/"+url});
  const cl=()=>{const classes=new Set();return {add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle(x,b){b?classes.add(x):classes.delete(x)}}};
  function slot(k){
    const slide={dataset:{},bitmaps:[],insertBefore(bitmap){this.bitmaps.push(bitmap);bitmap.parent=this;}};
    const hi={dataset:{},classList:cl(),attrs:{},getAttribute(name){return this.attrs[name]||null},removeAttribute(name){delete this.attrs[name]},set src(src){this.attrs.src=src;this.complete=true;this.naturalWidth=488;this.naturalHeight=680}};
    return {k,hi,key:null,el:{dataset:{},classList:cl(),style:{},isConnected:true,setAttribute(){},closest(){return null},querySelector(){return slide}},slide};
  }
  const slots=[-2,-1,0,1,2].map(slot);
  const L={list:cards,i:2,slots,back:false};
  const track={style:{setProperty(){}}};
  const context={
    L,M:{base:"list"},location:{href:"https://fixture.test/"},URL,window:{innerWidth:390},
    readyArtwork:cache,document:{
      getElementById(id){if(id==="track")return track;if(id==="vcount")return {};return grid.has(id)?{querySelector:()=>grid.get(id)}:null},
      querySelector(){return {}},
      createElement(tag){assert.equal(tag,"canvas");return {setAttribute(){},getContext(){return {drawImage:(image)=>{this.drawn=image.currentSrc}}},remove(){if(this.parent)this.parent.bitmaps=this.parent.bitmaps.filter(x=>x!==this)}}}
    },
    $i:k=>L.list[(L.i+k+L.list.length)%L.list.length],Vi:()=>257,ge:()=>null,
    Te:(card,large)=>card.s+(large?"-lg":"")+".webp",Is:url=>url,
    deckTileSource:(_,url)=>({url}),reverseFaceArtwork:()=>null,
    Ps:url=>cache.has(url),Yi:url=>cache.has(url),
    bn:url=>cache.has(url)?Promise.resolve(cache.get(url)):new Promise(resolve=>{const list=pending.get(url)||[];list.push(resolve);pending.set(url,list)}),
    setTimeout,clearTimeout
  };
  runInNewContext(code+"\nthis.paint=ba;this.update=Dd;",context);
  const fill=url=>cache.set(url,loaded(url));
  const release=url=>{fill(url);for(const resolve of pending.get(url)||[])resolve(cache.get(url));pending.delete(url)};
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  return {L,slots,cache,grid,loaded,fill,release,flush,paint:context.paint,update:context.update};
}

test("side artwork is latched at selection, not by asynchronous decode or resize",async()=>{
  const f=fixture();
  f.fill("b-lg.webp");f.fill("c-lg.webp");
  f.paint(true);
  const left=f.slots[1],right=f.slots[3],center=f.slots[2];
  assert.equal(left.slide.dataset.viewerSideReady,"1");
  assert.equal(left.sidePreview.drawn,"https://fixture.test/b-lg.webp");
  assert(!right.sidePreview,"cold side starts without a card surface");
  assert(center.hi.classList.contains("on"),"active image is immediate");
  f.release("d-lg.webp");await f.flush();
  assert(right.hi.classList.contains("on"),"normal preloading must continue");
  assert(!right.sidePreview,"late decode must not admit a side");
  f.paint(true);f.update(right,true);
  assert(!right.sidePreview,"same selection and forced refresh must stay stable");
  f.L.i=1;f.paint(false);
  assert.equal(f.slots[4].sidePreview.drawn,"https://fixture.test/d-lg.webp","new selection can admit newly warm artwork");
});

test("a visible neighbor retains its exact image when promoted and recycled",async()=>{
  const f=fixture();
  f.fill("d-lg.webp");f.fill("c-lg.webp");
  f.paint(true);
  const right=f.slots[3],bitmap=right.sidePreview;
  assert(bitmap);
  // Same slot/card now becomes active, as in the regular carousel rotation.
  f.L.i=3;right.k=0;f.paint(false);
  assert.equal(right.sidePreview,bitmap,"promotion keeps decoded fallback until center paints");
  assert.equal(right.slide.dataset.viewerSideReady,undefined);
  // A new card/printing identity cannot show the old snapshot or an empty rim.
  f.L.i=4;right.k=1;f.paint(false);
  assert.equal(right.sidePreview,null);
  assert.equal(right.slide.bitmaps.length,0);
  assert.equal(right.slide.dataset.viewerSideReady,undefined);
  f.release("a-lg.webp");await f.flush();
  assert.equal(right.sidePreview,null,"recycled cold side never pops in");
});

test("a decoded deck tile is reused only for the exact current card URL",()=>{
  const f=fixture();
  f.grid.set("g-b",f.loaded("b.webp"));
  f.grid.set("g-d",f.loaded("wrong-print.webp"));
  f.paint(true);
  assert.equal(f.slots[1].sidePreview.drawn,"https://fixture.test/b.webp");
  assert(!f.slots[3].sidePreview,"wrong printing must never fill a cold side");
  assert.match(css,/\.viewer \.slot\.side \.slide:not\(\[data-viewer-side-ready\]\)\{visibility:hidden\}/);
  assert.match(css,/\.viewer \.slot\.side \.slide > \.hi\{visibility:hidden\}/);
  assert.match(css,/\.viewer \.slot \.slide > \.viewer-side-preview\{[\s\S]*?pointer-events:none/);
});
