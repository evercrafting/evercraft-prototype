import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {projectRetainedMainDeck,createRetainedDeckDocument} from "../collections/retained-deck-document.mjs";
import {createRetainedCollectionsSurface} from "../collections/collection-installed-surface.mjs";

const id=n=>"60000000-0000-4000-8000-"+String(n).padStart(12,"0");
const owner={subject:id(1),generation:1},oracle=id(2),printing=id(3),foil=id(4);
const card={s:"example",n:"Example card",sid:printing,oid:oracle,fin:["nonfoil","foil"],set:"TEST",cn:"7"};
const deck=()=>({id:"native-deck",cards:{example:2},pr:{},cmd:["example"]});
const lookup=s=>s===card.s?card:null;
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const row=(o=oracle)=>({id:printing,name:card.n,oracle_id:o,games:["paper"],finishes:["nonfoil","foil"],set:"test",collector_number:"7"});

test("actual retained deck projection respects stored quantity, finish and printing",()=>{
 const d=deck();
 assert.deepEqual(projectRetainedMainDeck(d,lookup),[{board:"main",qty:2,name:card.n,printing_id:printing,oracleHint:oracle,finish:"nonfoil",set_code:"test",collector_number:"7"}]);
 d.pr.example={id:foil,finish:"foil",set:"ALT",cn:"9"};
 assert.deepEqual(projectRetainedMainDeck(d,lookup),[{board:"main",qty:2,name:card.n,printing_id:foil,oracleHint:oracle,finish:"foil",set_code:"alt",collector_number:"9"}]);
 d.pr.example={id:foil};
 assert.equal(projectRetainedMainDeck(d,lookup)[0].finish,null);
 d.pr.example=null;
 assert.equal(projectRetainedMainDeck(d,lookup)[0].printing_id,null);
 d.cards.unknown=1;
 assert.equal(projectRetainedMainDeck(d,lookup)[1].printing_id,null);
 d.unresolved=[{name:"unknown"}];
 assert.throws(()=>projectRetainedMainDeck(d,lookup),{code:"collection-deck-changed"});
});
test("native renderer document is fenced on edit, replacement, route exit and close",()=>{
 const d=deck();
 let active=d,visible=true;
 const port=createRetainedDeckDocument({readDeck:()=>active,readCard:lookup,isVisible:()=>visible});
 const token=port.readCurrentDeck().documentToken;
 assert(port.isCurrentDeck(token));
 d.cards.example=3;assert(!port.isCurrentDeck(token));assert(!port.isProjectionCurrent());
 d.cards.example=2;assert(port.isCurrentDeck(token));
 active={...d};assert.equal(port.readCurrentDeck(),null);assert(!port.isCurrentDeck(token));
 active=d;visible=false;assert(!port.isVisible());assert.equal(port.readCurrentDeck(),null);
 visible=true;port.close();assert(!port.isCurrentDeck(token));assert.equal(port.readCurrentDeck(),null);
});
// Minimal native element event harness. Exercises actual installed route,
// verified read envelope and shared disclosure, not a live browser test.
class Element extends EventTarget{
 constructor(tag,doc){super();this.tag=tag;this.ownerDocument=doc;this.children=[];this.dataset={};this.attrs={};this.textContent="";}
 get isConnected(){return this.root===true||this.parent?.isConnected===true;}
 appendChild(el){el.parent=this;this.children.push(el);return el;}
 replaceChildren(){for(const child of this.children)child.parent=null;this.children=[];this.textContent="";}
 remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null;}}
 setAttribute(k,v){this.attrs[k]=v;}
 get text(){return [this.textContent,...this.children.map(c=>c.text)].join(" ");}
 find(f){return f(this)?this:this.children.map(c=>c.find(f)).find(Boolean);}
}
function fixture({resolve=async()=>row(),cached=null,readPending}={}){
 let scope=owner,active=deck(),reads=0,queries=0,mutations=0;
 const doc={createElement:tag=>new Element(tag,doc)};
 const host=new Element("section",doc);host.root=true;
 const controller=new AbortController();
 const inventory=()=>({...owner,version:1,binders:[],cards:[{printing,finish:"nonfoil",binder:null,quantity:1,oracle,set:"test",collector:"7",language:"en"}]});
 const catalog={describeExactPrinting:()=>cached,resolveExactPrinting:async(...args)=>{queries++;return resolve(...args);}};
 const surface=createRetainedCollectionsSurface({enabled:true,account:{syncScope:()=>scope},client:{accountDeckSender(){return {
  inventory(){mutations++;throw Error("must not write");},prepareInventory(){mutations++;throw Error("must not prepare");}
 };}},createInventoryReader:()=>async()=>{reads++;return readPending?readPending:inventory();},catalog});
 const port=surface.createRetainedDeckDocument({readDeck:()=>active,readCard:lookup,isVisible:()=>!controller.signal.aborted});
 assert.equal(surface.mountOwnership(host,{signal:controller.signal,deckId:owner.subject}),false);
 assert(surface.mountRetainedOwnership(host,{signal:controller.signal,document:port}));
 const details=host.find(e=>e.tag==="details");
 return {host,surface,port,details,controller,inventory,
  open(){details.open=true;details.dispatchEvent(new Event("toggle"));},setScope(x){scope=x;},counts:()=>({reads,queries,mutations}),active:()=>active};
}
test("installed retained route uses one verified inventory, only on opening, no write or adoption",async()=>{
 const f=fixture({cached:row()});
 assert.equal(f.counts().reads,0);
 f.open();await tick();
 assert.match(f.host.text,/1 of 2 needed copies covered · 1 confirmed missing/);
 assert.deepEqual(f.counts(),{reads:1,queries:0,mutations:0});
 const match=f.host.find(e=>e.tag==="select"&&e.children.some(c=>c.value==="exact"));
 match.value="exact";match.dispatchEvent(new Event("change"));
 assert.match(f.host.text,/TEST · #7 · nonfoil/);
 assert.equal(f.host.find(e=>e.tag==="select"&&e.children.some(c=>c.value==="side")),undefined);
 assert.deepEqual(f.active().cards,{example:2});
 f.controller.abort();assert.equal(f.host.children.length,0);
});
test("mismatched oracle is unverified, not a confirmed shortage",async()=>{
 const f=fixture({resolve:async()=>row(id(9))});
 f.open();await tick();
 assert.match(f.host.text,/0 of 2 needed copies covered · 0 confirmed missing · 2 unverified/);
 assert.equal(f.counts().mutations,0);
 f.surface.close();assert.equal(f.host.children.length,0);
});
test("withdrawal during private inventory read clears disclosure and cannot inherit another owner",async()=>{
 let resolve;
 const f=fixture({readPending:new Promise(r=>resolve=r)});
 f.open();await tick();assert.equal(f.counts().reads,1);
 f.setScope({subject:id(9),generation:2});
 assert(!f.surface.available());assert.equal(f.host.children.length,0);
 resolve(f.inventory());await tick();assert.equal(f.host.children.length,0);assert.equal(f.counts().queries,0);
 f.setScope(owner);assert(!f.surface.available());
});
test("retained ownership modules and changed shell files are pinned exactly",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url));
 const html=String(read("index.html")),worker=String(read("sw.js"));
 const app=html.match(/"(app\.js\?v=[^"]+)"/)?.[1];
 for(const key of [app,"index.html","collections/collection-installed-surface.mjs","collections/collection-deck-ownership-preview.mjs","collections/retained-deck-document.mjs","collections/retained-deck-coverage.mjs"]){
  assert(key);
  if(key!=="index.html")assert(worker.split("const SHELL_INTEGRITY = {")[0].includes("'"+key+"',"));
  assert(worker.includes(JSON.stringify(key)+": "+JSON.stringify("sha256-"+createHash("sha256").update(read(key.split("?")[0])).digest("base64"))),"Incorrect pin: "+key);
 }
});
