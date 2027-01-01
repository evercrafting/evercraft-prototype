import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import * as mod from "../collections/binder-preview.mjs";
function setup(value="typed",focus="input"){
  assert.equal(typeof mod.bindCollectionSearchClear,"function");
  const doc={activeElement:null,defaultView:{Event}};
  const mock=extra=>({listeners:new Map(),addEventListener(type,fn){const list=this.listeners.get(type)||[];list.push(fn);this.listeners.set(type,list)},dispatchEvent(e){for(const fn of this.listeners.get(e.type)||[])fn(e);return !e.defaultPrevented},fire(type,props={}){const e={type,button:0,detail:1,defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...props};this.dispatchEvent(e);return e},...extra});
  const input=mock({value,disabled:false,readOnly:false,isConnected:true,ownerDocument:doc,focusCount:0,focus(){this.focusCount++;doc.activeElement=this}});
  const button=mock({isConnected:true,disabled:false,hidden:false});
  doc.activeElement=focus==="input"?input:focus==="button"?button:null;
  const updates=[];let active=true;
  input.addEventListener("input",()=>updates.push(input.value));
  mod.bindCollectionSearchClear(input,button,()=>active);
  return {input,button,doc,updates,retire(){active=false}};
}
test("pointer clear immediately dispatches one existing input event and preserves focus",()=>{
  const f=setup();assert.equal(f.button.hidden,false);assert.equal(f.button.fire("pointerdown").defaultPrevented,true);
  assert.equal(f.button.fire("mousedown").defaultPrevented,true);
  f.button.fire("click");assert.equal(f.input.value,"");assert.deepEqual(f.updates,[""]);assert.equal(f.doc.activeElement,f.input);
  assert.equal(f.input.focusCount,0);assert.equal(f.button.hidden,true);f.button.fire("click");assert.deepEqual(f.updates,[""]);
});
test("inactive field does not reopen keyboard; keyboard action returns focus",()=>{
  const inactive=setup("x","none");inactive.button.fire("click");assert.equal(inactive.doc.activeElement,null);
  const keyboard=setup("x","button");keyboard.button.fire("click",{detail:0});assert.equal(keyboard.doc.activeElement,keyboard.input);assert.equal(keyboard.input.focusCount,1);
});
test("initial empty, IME end and rapid retype synchronize visibility",()=>{
  const f=setup("");assert.equal(f.button.hidden,true);f.input.value="再";f.input.fire("compositionend");assert.equal(f.button.hidden,false);
  f.button.fire("click");f.input.value="again";f.input.fire("input");assert.equal(f.button.hidden,false);f.button.fire("click");
  assert.deepEqual(f.updates,["","again",""]);
});
test("retired, detached, disabled and readonly fields never emit a query change",()=>{
  for(const mutate of [f=>f.retire(),f=>f.input.isConnected=false,f=>f.button.isConnected=false,f=>f.input.disabled=true,f=>f.button.disabled=true,f=>f.input.readOnly=true]){const f=setup();mutate(f);f.button.fire("click");assert.equal(f.input.value,"typed");assert.deepEqual(f.updates,[]);}
});
test("all three existing search constructors use registered native controls and retain existing query callbacks",()=>{
  const source=readFileSync(new URL("../collections/binder-preview.mjs",import.meta.url),"utf8");
  assert.match(source,/const make=\(tag,text\)=>[^\n]*registerControl\?\.\(node\)/);
  assert.match(source,/function searchClear\(input,field\)\{[\s\S]*?const clear=add\(field,"button"\)/);
  assert.match(source,/input.addEventListener\("input",\(\)=>change\(input.value\)\);searchClear\(input,field\)/);
  assert.match(source,/wrapEntrySearch\(term\)/);assert.match(source,/wrapEntrySearch\(filter\)/);
  assert.match(source,/function invalidateEntry\(\)\{\s*epoch\+\+;scanAbort\?\.abort\(\);scanAbort=null;clearTimeout\(lookupTimer\);lookupTimer=null;\s*lookupAbort\?\.abort\(\)/);
  assert.match(source,/term.addEventListener\("input",\(\)=>\{\s*const token=invalidateEntry\(\),query=term.value.trim\(\)/);
  assert.match(source,/filter\?\.addEventListener\("input",showOptions\)/);
});
test("clear visual is 18px, minimum hit area 44px, hidden empty and no duplicate native control",()=>{
  const css=readFileSync(new URL("../collections/binder-preview.css",import.meta.url),"utf8");
  assert.match(css,/\.collection-search-clear-host>input::-webkit-search-cancel-button\{display:none\}/);
  assert.match(css,/\.collection-search-clear-host>\.collection-search-clear\{[\s\S]*?flex:0 0 44px;inline-size:44px;block-size:44px/);
  assert.match(css,/\.collection-search-clear\[hidden\]\{display:none\}/);
  assert.match(css,/\.collection-search-clear>svg\{inline-size:18px;block-size:18px\}/);
});
