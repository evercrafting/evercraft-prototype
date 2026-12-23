const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");

const app=readFileSync("app.js","utf8");
const start=app.indexOf("let deckCoverPriceObserver,");
const end=app.indexOf("function overviewMarketMarkup(",start);
assert(start>=0&&end>start);
const source=app.slice(start,end);

function harness(){
  let now=0,next=0,calculations=0,quote="$100",observer,screen=null;
  const timers=new Map(),nodes=[];
  const makeScreen=()=>{
    const listeners=new Set();
    return {listeners,addEventListener(type,fn,options){assert.equal(type,"scroll");assert.equal(options.passive,true);listeners.add(fn)},
      removeEventListener(type,fn){listeners.delete(fn)},scroll(){listeners.forEach(fn=>fn())}};
  };
  screen=makeScreen();
  function node(id){
    const element={dataset:{deckCoverValue:id},isConnected:true,textContent:"—",title:"",
      closest(){return screen},setAttribute(name,value){this[name]=value}};
    nodes.push(element);return element;
  }
  const decks={x:{id:"x"},y:{id:"y"}},M={base:"home"};
  const context={performance:{now:()=>now},setTimeout(fn,delay){timers.set(++next,{fn,at:now+delay});return next},
    clearTimeout(id){timers.delete(id)},h:{decks},M,document:{querySelectorAll:()=>nodes.filter(n=>n.isConnected)},
    deckCoverMarketSnapshot(deck,refresh){assert.equal(refresh,true);calculations++;return {quote}},
    deckMarketAmount:s=>s.quote,deckCoverMarketLabel:s=>"Market "+s.quote,
    IntersectionObserver:class{constructor(fn){observer=this;this.fn=fn;this.targets=[]}observe(el){this.targets.push(el)}disconnect(){this.targets=[]}},
  };
  context.globalThis=context;
  const api=runInNewContext(source+"\n({bindDeckCoverPrices,updateRenderedCoverMarkets})",context);
  function tick(delta){now+=delta;for(const [id,t] of [...timers])if(t.at<=now){timers.delete(id);t.fn()}}
  function visible(...els){observer.fn(els.map(target=>({target,isIntersecting:true})))}
  return {api,M,node,visible,tick,decks,get calculations(){return calculations},price(value){quote=value},
    scroll(){screen.scroll()},replaceScreen(){screen=makeScreen()},get timers(){return timers.size}};
}

test("live and intersection market updates do zero quote work during a native drag",()=>{
  const h=harness(),a=h.node("x"),b=h.node("y");
  h.api.bindDeckCoverPrices();h.visible(a);
  assert.equal(h.calculations,1);assert.equal(a.textContent,"$100");
  h.price("$200");h.scroll();h.tick(50);h.visible(b);
  for(let n=0;n<20;n++)h.api.updateRenderedCoverMarkets();
  assert.equal(h.calculations,1,"no wasted deck summaries, including quote requests");
  assert.equal(a.textContent,"$100");assert.equal(b.textContent,"—");
  h.scroll();h.tick(244);assert.equal(h.calculations,1);
  h.tick(1);assert.equal(h.calculations,3);
  assert.equal(a.textContent,"$200");assert.equal(b.textContent,"$200");
  assert.equal(b["aria-label"],"Market $200");assert.equal(h.timers,0);
});

test("same-screen rebinding preserves the settle deadline and latest cover quote",()=>{
  const h=harness(),a=h.node("x");
  h.api.bindDeckCoverPrices();h.visible(a);
  h.scroll();h.tick(100);h.price("$300");
  a.isConnected=false;const b=h.node("x");
  h.api.bindDeckCoverPrices();h.visible(b);
  assert.equal(h.calculations,1);assert.equal(h.timers,1);
  h.tick(144);assert.equal(b.textContent,"—");
  h.tick(1);assert.equal(b.textContent,"$300");assert.equal(h.timers,0);
});

test("leaving the route cancels deferred market work; returning does not inherit the scroll pause",()=>{
  const h=harness(),a=h.node("x");h.api.bindDeckCoverPrices();h.visible(a);
  h.scroll();h.M.base="cards";h.api.bindDeckCoverPrices();h.tick(500);
  assert.equal(h.calculations,1);assert.equal(h.timers,0);
  h.M.base="decks";h.replaceScreen();h.price("$400");
  h.api.bindDeckCoverPrices();h.visible(a);
  assert.equal(a.textContent,"$400");
});
