const test=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync(path.join(__dirname,"..","app.js"),"utf8");

test("retired Test Next shortcuts cannot start or update a saved idea",()=>{
  const options=[
    /Save to Test Next/i,/Saved to Test Next/i,/deck-card-test/,/data-a="uptest"/,
    /\bI\.fittest\b/,/\bfunction testNextHas\(/,/if\(v==="trec"\)/,
  ];
  for(const exit of options)assert.doesNotMatch(source,exit);
});

test("Overview keeps old test records readable without modifying them",()=>{
  const previous=Object.freeze([{out:"Old card",inn:"Pinned fixture",why:"Existing note",status:"testing",at:42,
    printing:Object.freeze({id:"exact-fixture",set:"2x2",cn:"421",finish:"foil"})}]);
  const a=source.indexOf("function cd(){");const b=source.indexOf("function deckGridFinish",a);
  assert(a>=0&&b>a);
  const sandbox=vm.createContext({E:{tests:previous},Oe:()=> "Recorded earlier",o:s=>String(s)});
  vm.runInContext(source.slice(a,b),sandbox);
  const markup=sandbox.cd();
  assert.match(markup,/Saved test notes/);
  assert.match(markup,/Old card → Pinned fixture/);
  assert.match(markup,/Existing note/);
  assert.match(markup,/not applied/);
  assert.doesNotMatch(markup,/<button|data-a=/);
  assert.equal(previous[0].printing.finish,"foil");
  sandbox.E={tests:[]};
  assert.equal(sandbox.cd(),"");
});
