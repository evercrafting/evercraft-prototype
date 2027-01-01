import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {runInNewContext} from "node:vm";
import {createDeckVisibilityUI} from "../deck-visibility/visibility-ui.mjs";

class ElementFixture {
  constructor(tagName="DIV",attrs={}) {
    this.tagName=tagName;this.attrs=new Map(Object.entries(attrs));this.dataset={};this.matches=new Map();this.nodes=new Map();this.children=new Set();this.classes=new Set();
    this.classList={add:name=>this.classes.add(name),remove:name=>this.classes.delete(name),toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};
  }
  getAttribute(n){return this.attrs.get(n)??null}
  setAttribute(n,v){this.attrs.set(n,String(v))}
  removeAttribute(n){this.attrs.delete(n)}
  hasAttribute(n){return this.attrs.has(n)}
  closest(n){return this.matches.get(n)??null}
  querySelector(n){return this.nodes.get(n)??null}
  querySelectorAll(n){const v=this.nodes.get(n);return Array.isArray(v)?v:v?[v]:[]}
  contains(n){return this===n||this.children.has(n)}
  remove(){this.removed=true;this.onRemove?.()}
}
function harness(){
  const old={document:globalThis.document,Element:globalThis.Element,MutationObserver:globalThis.MutationObserver};
  let sheet=null,scope=true,openings=0,resume,reads=0;
  let waiting=false;
  const main=new ElementFixture(),row=new ElementFixture(),list=new ElementFixture(),tile=new ElementFixture(),hit=new ElementFixture("A",{href:"#/list/abc","aria-label":"Open the exact deck",tabindex:"-1",role:"link"});
  const observers=[],listeners=new Map();
  tile.id="dt-abc";tile.nodes.set(".dt-hit",hit);
  main.nodes.set(".library-view-row",row);main.nodes.set("#dlist",list);main.nodes.set("#dlist .library-cover",[tile]);main.children.add(tile);main.children.add(hit);
  row.insertAdjacentHTML=()=>{
    const t=new ElementFixture("BUTTON");t.matches.set("main.decks-screen",main);t.matches.set("[data-library-select]",t);
    t.onRemove=()=>{row.nodes.delete("[data-library-select]");main.children.delete(t)};row.nodes.set("[data-library-select]",t);main.children.add(t);
  };
  list.insertAdjacentHTML=()=>{
    const bar=new ElementFixture(),controls=["[data-library-selection-count]","[data-library-selection-visibility]","[data-library-select-all]","[data-library-select-clear]"];
    for(const key of controls)bar.nodes.set(key,new ElementFixture("BUTTON"));
    bar.onRemove=()=>{main.nodes.delete("[data-library-selection-bar]");main.children.delete(bar)};main.nodes.set("[data-library-selection-bar]",bar);main.children.add(bar);
  };
  const doc={body:main,querySelector:n=>n==="main.decks-screen"?main:n.startsWith(".sheet.ec-visibility-sheet")?sheet:null,getElementById:()=>main,
    addEventListener:(n,fn)=>{if(!listeners.has(n))listeners.set(n,new Set());listeners.get(n).add(fn)},
    removeEventListener:(n,fn)=>listeners.get(n)?.delete(fn)};
  globalThis.document=doc;globalThis.Element=ElementFixture;
  globalThis.MutationObserver=class{constructor(fn){this.fn=fn;this.active=false;observers.push(this)}observe(){this.active=true}disconnect(){this.active=false}};
  const host={accountCurrent:()=>()=>scope,openSheet:()=>{openings++;sheet=new ElementFixture();return sheet},closeSheet:()=>{sheet=null},deckName:()=>"Exact deck",libraryDecks:()=>[{id:"abc"}]};
  const port={prepareVisibility:()=>{reads++;return waiting?new Promise(r=>resume=r):Promise.resolve({visibility:"private",active:false})}};
  const ui=createDeckVisibilityUI({port,host});
  return {ui,main,row,hit,tile,observers,listeners,host,port,retire:()=>scope=false,defer:()=>waiting=true,resolve:()=>resume({visibility:"public",active:true}),get openings(){return openings},get reads(){return reads},
    clickSelect:()=>{const target=row.querySelector("[data-library-select]");for(const fn of [...listeners.get("click")])fn({target,preventDefault(){},stopPropagation(){}})},
    cleanup:()=>{ui.dispose?.();Object.assign(globalThis,old)}};
}
test("repeated selection refresh preserves the exact original link and accessibility state",()=>{
  const h=harness();
  try{
    assert.equal(h.ui.start(),true);assert.equal(h.ui.start(),true);
    assert.equal(h.listeners.get("click").size,1);
    h.clickSelect();assert.equal(h.hit.getAttribute("href"),null);
    h.ui.syncLibrary();h.ui.syncLibrary();
    h.clickSelect();
    assert.equal(h.hit.getAttribute("href"),"#/list/abc");
    assert.equal(h.hit.getAttribute("aria-label"),"Open the exact deck");
    assert.equal(h.hit.getAttribute("tabindex"),"-1");
    assert.equal(h.hit.getAttribute("role"),"link");
  }finally{h.cleanup()}
});
test("retirement disposes listeners, restores selection, and cannot revive queued observation",async()=>{
  const h=harness();
  try{
    h.ui.start();h.clickSelect();assert.equal(h.hit.getAttribute("href"),null);
    const observer=h.observers[0];observer.fn();
    h.retire();h.ui.dispose();
    await Promise.resolve();
    assert.equal(h.listeners.get("click").size,0);assert.equal(h.listeners.get("keydown").size,0);
    assert.equal(observer.active,false);assert.equal(h.hit.getAttribute("href"),"#/list/abc");
    assert.equal(h.row.querySelector("[data-library-select]"),null);
    assert.deepEqual(h.ui.selectedIds(),[]);
    assert.equal(await h.ui.openSingle("abc"),false);
    assert.equal(h.reads,0);
  }finally{h.cleanup()}
});
test("a pending visibility read cannot replace a newer sheet after account retirement",async()=>{
  const h=harness();
  try {
    h.ui.start();h.defer();const pending=h.ui.openSingle("abc");
    assert.equal(h.openings,1);h.retire();h.ui.dispose();h.resolve();
    assert.equal(await pending,false);assert.equal(h.openings,1);
  }finally{h.cleanup()}
});
test("installed loader attaches only the exact live account, retires the previous controller, and fences calls",async()=>{
  const source=readFileSync(new URL("../app.js",import.meta.url),"utf8");
  const start=source.indexOf("(function installDeckVisibilityUI(){");
  const end=source.indexOf("\n})();\n})();",start);
  assert.ok(start>=0&&end>start);
  const code=source.slice(start,end+6).replace('import("./deck-visibility/visibility-ui.mjs")','loadModule()');
  let resolve,checks=[],started=[],disposed=[],calls=[];
  const account=(name)=>({state:"ready",guard:()=>true,states:[],actions:{prepareVisibility:id=>{calls.push([name,id]);return name}}});
  const a=account("a"),b=account("b"),c=account("c");
  const ctx={accountShellDocument:a,document:{readyState:"complete",documentElement:{},addEventListener(){},querySelectorAll(){return []}},window:{addEventListener(){}},
    MutationObserver:class{constructor(fn){checks.push(fn)}observe(){}},loadModule:()=>new Promise(r=>resolve=r),m:{},h:{decks:{}},wt:{q:""}};
  runInNewContext(code,ctx);
  ctx.accountShellDocument=b;checks[0]();
  resolve({createDeckVisibilityUI:args=>({start(){started.push(args);return true},dispose(){disposed.push(args)},canSingle:true})});
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(started.length,1);assert.equal(started[0].port.prepareVisibility("deck"),"b");
  ctx.accountShellDocument=c;checks[0]();
  assert.throws(()=>started[0].port.prepareVisibility("retired"),/Account changed/);
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(disposed.length,1);assert.equal(started.length,2);assert.equal(started[1].port.prepareVisibility("deck"),"c");
  assert.deepEqual(calls,[["b","deck"],["c","deck"]]);
  ctx.accountShellDocument=null;checks[0]();assert.equal(disposed.length,2);
});
test("visibility UI is an exact integrity-pinned shell dependency and unknown aliases are denied",()=>{
  const sw=readFileSync(new URL("../sw.js",import.meta.url),"utf8");
  const {assets,pins}=runInNewContext(sw+"\n({assets:Array.from(SHELL),pins:SHELL_INTEGRITY})",{self:{addEventListener(){}}});
  const path="deck-visibility/visibility-ui.mjs";
  assert.ok(assets.includes(path));
  assert.equal(pins[path],"sha256-"+createHash("sha256").update(readFileSync(new URL("../"+path,import.meta.url))).digest("base64"));
  const classifier=sw.match(/const pinnedAccountSync=(.*);/)[1];
  assert.equal(runInNewContext(classifier,{scopedStatic:path}),true);
  assert.equal(runInNewContext(classifier,{scopedStatic:path+"?v=unreviewed"}),true);
  assert.equal(pins[path+"?v=unreviewed"],undefined);
});
