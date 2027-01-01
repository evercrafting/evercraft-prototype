const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8"),css=fs.readFileSync(path.join(__dirname,"../styles.css"),"utf8");
const start=source.indexOf("function syncSearchClearButton("),end=source.indexOf("var deckSearchOpen",start);
function fixture(value="typed",focus="input"){
  assert.ok(start>=0&&end>start,"shared clear behavior exists");
  const doc={activeElement:null};
  const target=extra=>({listeners:{},addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)},fire(type,props={}){const e={button:0,detail:1,prevented:false,preventDefault(){this.prevented=true},...props};for(const fn of this.listeners[type]||[])fn(e);return e},...extra});
  const input=target({value,disabled:false,readOnly:false,isConnected:true,ownerDocument:doc,focusCount:0,focus(){this.focusCount++;doc.activeElement=this}});
  const button=target({disabled:false,hidden:false});
  doc.activeElement=focus==="input"?input:focus==="button"?button:null;
  const updates=[];
  vm.runInNewContext(source.slice(start,end)+"\nbindSearchClearButton(input,button,()=>updates.push(input.value))",{input,button,updates});
  return {input,button,updates,doc};
}
test("clear is synchronous, one query update, preserves focused field and cancels pointer focus transfer",()=>{
 const f=fixture();assert.equal(f.button.hidden,false);
 assert.equal(f.button.fire("pointerdown").prevented,true);
 assert.equal(f.button.fire("mousedown").prevented,true);
 f.button.fire("click");assert.equal(f.input.value,"");assert.deepEqual(f.updates,[""]);assert.equal(f.doc.activeElement,f.input);assert.equal(f.input.focusCount,0);assert.equal(f.button.hidden,true);
 f.button.fire("click");assert.deepEqual(f.updates,[""]);
});
test("clearing an inactive field does not reopen the keyboard",()=>{
 const f=fixture("query","none");f.button.fire("pointerdown");f.button.fire("click");
 assert.equal(f.input.value,"");assert.equal(f.doc.activeElement,null);assert.equal(f.input.focusCount,0);
});
test("keyboard-activated clear restores field focus before hiding",()=>{
 const f=fixture("query","button");f.button.fire("click",{detail:0});
 assert.equal(f.doc.activeElement,f.input);assert.equal(f.input.focusCount,1);assert.equal(f.button.hidden,true);
});
test("empty fields, retyping and composition maintain correct affordance",()=>{
 const f=fixture("");assert.equal(f.button.hidden,true);f.input.value="new";f.input.fire("input");assert.equal(f.button.hidden,false);f.button.fire("click");
 f.input.value="再";f.input.fire("compositionend");assert.equal(f.button.hidden,false);assert.deepEqual(f.updates,[""]);
});
test("disabled, read-only and detached fields cannot be cleared",()=>{
 for(const mutation of [{disabled:true},{readOnly:true},{isConnected:false}]){
  const f=fixture();Object.assign(f.input,mutation);f.button.fire("click");assert.equal(f.input.value,"typed");assert.equal(f.updates.length,0);
 }
});
test("Library uses existing query path, and Deck Edit reuses existing clear with stale request abort",()=>{
 assert.match(source,/class="ec-search-clear" data-ec-search-clear="library" aria-label="Clear search"/);
 assert.match(source,/const update=\(\)=>\{wt.q=t.value;renderDeckLibraryResults\(\)\};t.oninput=update;bindSearchClearButton\(t,/);
 assert.match(source,/bindSearchClearButton\(input,clear,search\);/);
 assert.match(source,/const query=input.value.trim\(\),current=\+\+generation;\s*clearTimeout\(timer\);clearTimeout\(commitTimer\);state.committing=false;request\?\.abort\(\)/);
 assert.match(css,/\.search\.library-search input::-webkit-search-cancel-button\{display:none\}/);
 assert.match(css,/\.search>\.ec-search-clear\{[^}]*flex:0 0 44px;min-width:44px;height:44px/);
});
