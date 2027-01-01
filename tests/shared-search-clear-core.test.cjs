const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const css=fs.readFileSync(path.join(__dirname,"../styles.css"),"utf8");
const start=app.indexOf("function syncSearchClearButton("),end=app.indexOf("function deckSearch(",start);
assert(start>=0&&end>start,"shared core search clear component");
function setup({value="Sol Ring",focused=true,disabled=false,readOnly=false,detach=false}={}){
 const calls={input:0,focus:0,prevent:0,stop:0,listeners:[]},doc={activeElement:null,addEventListener:(...a)=>calls.listeners.push(a)};
 let generation=1;
 const field={value,disabled,readOnly,ownerDocument:doc,isConnected:true,focus(){calls.focus++;doc.activeElement=field},dispatchEvent(event){
  assert.equal(event.type,"input");assert.equal(event.bubbles,true);
  assert.equal(field.value,"","input is already cleared before the route sees the event");
  calls.input++;generation++;
  if(detach){field.isConnected=false;doc.activeElement=null;}
 }};
 const button={disabled:false,matches:s=>s==="button.ec-search-clear",parentElement:{matches:s=>s===".ec-search-clear-host",querySelector:selector=>{assert.match(selector,/input\[type="search"\]/);return field}}};
 doc.activeElement=focused?field:null;
 const context={document:doc,Event,accountShellDocument:null,accountEditorControls:()=>false};
 vm.createContext(context);vm.runInContext(app.slice(start,end),context);
 const event=(detail=1,match=true)=>({detail,button:0,target:{closest:()=>match?button:null},preventDefault(){calls.prevent++},stopPropagation(){calls.stop++}});
 return {field,button,doc,calls,context,event,generation:()=>generation};
}
test("clear mutates the native value and delivers one synchronous bubbling input event without losing active focus",()=>{
 const f=setup();
 f.context.preserveSearchClearFocus(f.event());
 assert.equal(f.calls.prevent,1);
 f.context.activateSharedSearchClear(f.event());
 assert.equal(f.field.value,"");assert.equal(f.calls.input,1);assert.equal(f.generation(),2);
 assert.equal(f.doc.activeElement,f.field);assert.equal(f.calls.focus,0);assert.equal(f.calls.stop,0);
 f.context.activateSharedSearchClear(f.event());assert.equal(f.calls.input,1,"repeat clear cannot trigger another search");
});
test("pointer clear on a closed keyboard does not open it; keyboard activation restores the field",()=>{
 const pointer=setup({focused:false});
 pointer.context.preserveSearchClearFocus(pointer.event());assert.equal(pointer.calls.prevent,1);
 pointer.context.activateSharedSearchClear(pointer.event());assert.equal(pointer.calls.focus,0);
 const keyboard=setup({focused:false});keyboard.doc.activeElement=keyboard.button;
 keyboard.context.activateSharedSearchClear(keyboard.event(0));
 assert.equal(keyboard.doc.activeElement,keyboard.field);assert.equal(keyboard.calls.focus,1);
});
test("disabled/read-only/empty fields and unrelated controls cannot initiate a search or navigate a parent",()=>{
 for(const options of [{disabled:true},{readOnly:true},{value:""}]){
  const f=setup(options);f.context.activateSharedSearchClear(f.event());assert.equal(f.calls.input,0);
 }
 const f=setup();f.context.activateSharedSearchClear(f.event(1,false));assert.equal(f.calls.input,0);assert.equal(f.calls.stop,0);
 const blocked=setup();blocked.context.accountShellDocument={};blocked.context.activateSharedSearchClear(blocked.event());assert.equal(blocked.calls.input,0,"mounted account guard must admit the actual control");
 const authorized=setup();authorized.context.accountShellDocument={};authorized.context.accountEditorControls=()=>true;authorized.context.activateSharedSearchClear(authorized.event());assert.equal(authorized.calls.input,1);
 const detached=setup({detach:true});detached.context.activateSharedSearchClear(detached.event());assert.equal(detached.calls.focus,0);
});
test("all explicit app-shell native search fields have one clear control; Deck Edit retains its original",()=>{
 const fields=[...app.matchAll(/<input\b[^>]*type="search"[^>]*>/g)];
 assert(fields.length>=19,"check the actual shell routes, not one synthetic field");
 for(const f of fields){
  const after=app.slice(f.index+f[0].length,f.index+f[0].length+190);
  const before=app.slice(Math.max(0,f.index-500),f.index);
  if(f[0].includes('id="deck-quick-query"'))assert(after.includes("decklist-clear-find"),f[0]);
  else if(f[0].includes('id="dq"'))assert(after.includes('data-ec-search-clear="library"'),f[0]);
  else{
   assert(before.includes("ec-search-clear-host"),f[0]);
   assert(after.includes("sharedSearchClearMarkup()"),f[0]);
  }
 }
 assert(!app.includes('data-a="cxclear">Clear search</button>'),"no duplicate empty-state X action");
 assert(!app.includes('data-a="magic-clear-search">Clear search</button>'),"no duplicate release search action");
 assert(css.includes("::-webkit-search-cancel-button"));
 assert.match(app,/if\(node.matches\?\.\("\.ec-search-clear-host>button\.ec-search-clear"\)\)\{\s*const field=sharedSearchClearField\(node\);\s*return !!field\?\.isConnected&&accountEditorControls\(field\)/);
 assert.match(app,/document\.addEventListener\("click",activateSharedSearchClear\);/);
 assert.match(css,/\.ec-search-clear-host>\.ec-search-clear\{[\s\S]*?inline-size:44px;block-size:44px/);
});
test("filter-backed and community searches bypass typing debounce only on an empty query",()=>{
 assert(app.includes("update(input.value.trim()?130:0)"));
 assert(app.includes("if(input.value.trim())timer=setTimeout(sync,140);else sync()"));
 assert(app.includes("if(input.value.trim())timer=setTimeout(()=>search(false),350);else search(false);"));
});
