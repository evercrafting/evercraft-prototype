"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const app=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const css=fs.readFileSync(path.join(__dirname,"../styles.css"),"utf8");
const action=app.slice(app.indexOf("I.ptmdfc=function()"),app.indexOf("\nfunction playtestUnpaired("));
const bind=app.slice(app.indexOf("function Bu(){"),app.indexOf("}st.play=Au,Me.play=Bu")+1);
assert(action.startsWith("I.ptmdfc=")&&bind.startsWith("function Bu()"));

function harness(){
  const S={mdfc:true,expanded:new Set(["odds"])};
  let focus=null,refreshes=0,generated=null;
  const makeDetails=()=>{
    const element={open:true,isConnected:true,dataset:{playtestDetail:"odds"},handlers:[],
      addEventListener(name,listener){assert.equal(name,"toggle");this.handlers.push(listener)},
      replaceChildren(...nodes){assert.deepEqual(nodes,["summary","switch","calculated odds"]);refreshes++},
      querySelector(selector){assert.equal(selector,"input");return {focus(options){focus={element,preventScroll:options.preventScroll}}}},
      toggle(open){this.open=open;for(const listener of this.handlers)listener()},
    };
    // Replacing the root retires the only listener, as happens in the browser.
    Object.defineProperty(element,"outerHTML",{set(value){assert.equal(value,generated);this.isConnected=false;current=makeDetails();refreshes++}});
    return element;
  };
  let current=makeDetails();
  const I={};
  const document={
    getElementById(id){return id==="ptodds"?current:null},
    querySelectorAll(selector){assert.equal(selector,"[data-playtest-detail]");return [current]},
    querySelector(selector){if(selector==="#ptodds input")return current.querySelector("input");return null},
    createElement(tag){assert.equal(tag,"template");return {content:{firstElementChild:{childNodes:["summary","switch","calculated odds"]}},set innerHTML(value){assert.equal(value,generated)}}}
  };
  const sandbox={S,I,document,Jo(){generated="updated:"+S.mdfc;return generated},revealPlaytestHand(){},zo(){},Ra(){},Uo(){}};
  vm.runInNewContext(action+"\n"+bind+"\nBu();",sandbox);
  return {S,I,get current(){return current},get focus(){return focus},get refreshes(){return refreshes},get generated(){return generated}};
}

test("MDFC calculation refresh keeps the actual mounted disclosure and focus",()=>{
  const h=harness(), mounted=h.current;
  h.I.ptmdfc();
  assert.equal(h.S.mdfc,false);
  assert.equal(h.generated,"updated:false");
  assert.equal(h.current,mounted,"native details listener must survive the calculation refresh");
  assert.equal(h.current.open,true);
  assert.equal(h.current.handlers.length,1);
  assert.equal(h.focus.element,mounted);
  assert.equal(h.focus.preventScroll,true);
  assert.equal(h.refreshes,1);
});

test("close and reopen after changing MDFC continues updating saved presentation state",()=>{
  const h=harness();
  h.I.ptmdfc();
  h.current.toggle(false);
  assert.equal(h.S.expanded.has("odds"),false,"the next Playtest render must keep the disclosure closed");
  h.current.toggle(true);
  assert.equal(h.S.expanded.has("odds"),true);
  h.I.ptmdfc();
  h.current.toggle(false);
  assert.equal(h.S.expanded.has("odds"),false,"the second switch change must also retain the native listener");
  assert.equal(h.S.mdfc,true);
});

test("Mana draw odds inherits the shared 44px native summary floor",()=>{
  assert.match(css,/\.pt-extra summary\{[^}]*min-height:44px/);
  assert.doesNotMatch(css,/\.pt-mana-odds\s+summary\s*\{[^}]*min-height\s*:\s*(?:[0-3]?\d|4[0-3])px/);
});
