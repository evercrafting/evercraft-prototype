const assert=require("node:assert/strict");
const test=require("node:test");
const vm=require("node:vm");
const fs=require("node:fs");
const app=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const body=app.slice(app.indexOf("function gc(){"),app.indexOf("// The approved cinematic gallery"));
const groups=app.slice(app.indexOf("function deckLibraryRows(){"),app.indexOf("function kr("));
const deck=(id,name,opened,bracket,price,extra={})=>({id,name,opened,created:opened,bracket,price,kind:"custom",...extra});
const first=deck("a","Zulu",30,4,100);
const second=deck("b","Alpha",10,5,300);
const last=deck("c","Mike",20,null,null);
const unpinned=deck("d","Bravo",40,5,400);
function fixture(decks=[first,second,last,unpinned],pins=["a","b","c"]){
 const h={decks:Object.fromEntries(decks.map(d=>[d.id,d])),pins},wt={q:"",sort:"opened"};
 const context=vm.createContext({h,wt,Ae:()=>[],Mn:()=>"d",
  ue:d=>d.bracket!==null||d.historical?{score:d.score===undefined?75:d.score}:null,
  deckCoverState:d=>({complete:!d.draft}),deckTileAssessmentStatus:d=>d.stale?"stale":"current",
  commanderLibraryOrdinal:d=>d.bracket,commanderHistoricalBracket:d=>d.historical?{ordinal:d.historical}:null,
  deckCoverMarketSnapshot:(d,refresh)=>{assert.equal(refresh,false);return d.price===null?null:{priced:1,usd:d.price}}});
 vm.runInContext(body+groups,context);
 return {wt,ids:()=>Array.from(vm.runInContext("deckLibraryRows().decks.map(d=>d.id)",context)),
  rows:()=>vm.runInContext("deckLibraryRows()",context)};
}
test("all four sorts order the pinned group as well as unpinned decks; pin storage does not change",()=>{
 const pins=["a","b","c"],f=fixture([first,second,last,unpinned],pins);
 const orders={opened:["a","c","b","d"],name:["b","c","a","d"],bracket:["b","a","c","d"],price:["b","a","c","d"]};
 for(const [sort,expected] of Object.entries(orders)){f.wt.sort=sort;assert.deepEqual(f.ids(),expected,sort)}
 assert.equal(f.rows().pinned,3);assert.deepEqual(pins,["a","b","c"]);
 f.wt.q="alpha";assert.deepEqual(f.ids(),["b"]);
 f.wt.q="bravo";assert.deepEqual(f.ids(),["d"]);assert.equal(f.rows().pinned,0);
});
test("brackets use exact displayed verified or historical receipts, never stale, invalid, draft or unassessed guesses",()=>{
 const decks=[deck("historical","Historical",1,null,0,{historical:5}),deck("current","Current",2,4,0),
  deck("stale","Stale",3,5,0,{stale:true}),deck("draft","Draft",4,5,0,{draft:true}),
  deck("no-score","No Score",5,5,0,{score:null}),deck("unknown","Unknown",6,null,0)];
 const f=fixture(decks,decks.map(d=>d.id));f.wt.sort="bracket";
 assert.deepEqual(f.ids(),["historical","current","stale","draft","no-score","unknown"]);
});
test("price rank uses the displayed market snapshot, with real zero before unknown or draft",()=>{
 const decks=[deck("unknown","Unknown",1,null,null),deck("zero","Zero",2,null,0),
  deck("known","Known",3,null,12),deck("draft","Draft",4,null,800,{draft:true})];
 const f=fixture(decks,decks.map(d=>d.id));f.wt.sort="price";
 assert.deepEqual(f.ids(),["known","zero","unknown","draft"]);
});

test("settled market changes notify only the mounted route subscriber, never during drag or unchanged quotes",()=>{
 const body=app.slice(app.indexOf("let deckCoverPriceObserver,"),app.indexOf("function overviewMarketMarkup("));
 let now=100,quote="$100",calls=0,updates=0;
 const node={dataset:{deckCoverValue:"a"},isConnected:true,textContent:"—",title:"",setAttribute(){}};
 const context=vm.createContext({performance:{now:()=>now},h:{decks:{a:{id:"a"}}},M:{base:"decks"},node,
  deckCoverMarketSnapshot(){calls++;return quote},deckMarketAmount:value=>value,deckCoverMarketLabel:value=>value,notify:()=>updates++});
 vm.runInContext(body+"\nnearDeckCoverPrices.add(node);deckCoverMarketChangeHandler=notify;",context);
 const update=()=>vm.runInContext("updateRenderedCoverMarkets()",context);
 update();assert.equal(updates,1);assert.equal(node.textContent,"$100");
 update();assert.equal(updates,1,"unmodified quote must not trigger a sort");
 vm.runInContext("deckCoverScrollUntil=200",context);quote="$200";
 update();assert.equal(calls,2);assert.equal(updates,1);
 now=201;update();assert.equal(updates,2);assert.equal(node.textContent,"$200");
 vm.runInContext("deckCoverMarketChangeHandler=null",context);quote="$300";
 update();assert.equal(updates,2,"unmounted route is not notified");assert.equal(node.textContent,"$300");
});

test("compact layout observes the mounted rows while Gallery still observes its visible price chips",()=>{
 const body=app.slice(app.indexOf("let deckCoverPriceObserver,"),app.indexOf("function overviewMarketMarkup("));
 const screen={dataset:{libraryLayout:"list"},addEventListener(){},removeEventListener(){}};
 const rows=[{},{}],nodes=rows.map((row,index)=>({
   dataset:{deckCoverValue:String(index)},isConnected:true,textContent:"—",title:"",setAttribute(){},
   closest(sel){return sel==="main.screen"?screen:sel===".library-cover"?row:null}
 }));
 const instances=[];
 class Observer{
   constructor(callback,options){this.callback=callback;this.options=options;this.targets=[];instances.push(this)}
   observe(node){this.targets.push(node)}
   disconnect(){this.disconnected=true}
 }
 const context=vm.createContext({document:{querySelectorAll:()=>nodes},performance:{now:()=>100},clearTimeout(){},setTimeout(){},
   h:{decks:{"0":{id:"0"},"1":{id:"1"}}},M:{base:"decks"},IntersectionObserver:Observer,
   deckCoverMarketSnapshot:deck=>({priced:1,usd:Number(deck.id)+10}),deckMarketAmount:s=>"$"+s.usd,deckCoverMarketLabel:s=>"$"+s.usd});
 vm.runInContext(body+"\nbindDeckCoverPrices()",context);
 const compact=instances[0];assert.deepEqual(compact.targets,rows);assert.equal(compact.options.root,screen);assert.equal(compact.options.rootMargin,"400px 0px");
 compact.callback([{target:rows[0],isIntersecting:true},{target:rows[1],isIntersecting:false}]);
 assert.equal(nodes[0].textContent,"$10");assert.equal(nodes[1].textContent,"—");
 screen.dataset.libraryLayout="gallery";vm.runInContext("bindDeckCoverPrices()",context);
 assert.equal(compact.disconnected,true);const gallery=instances[1];assert.deepEqual(gallery.targets,nodes);
 gallery.callback([{target:nodes[1],isIntersecting:true}]);assert.equal(nodes[1].textContent,"$11");
});
