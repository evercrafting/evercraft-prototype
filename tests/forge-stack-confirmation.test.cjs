const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const s=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const a=s.indexOf("function fs(card,options={}"),z=s.indexOf("function stackOracleChecks(",a);
assert(a>=0&&z>a);
const manual=(saved,quiet,guided=false)=>{
  const stack={items:[],log:[],ap:"You",guided},output=[];
  const context=vm.createContext({te:{},je:()=>stack,us:()=>[],singleFaceLand:()=>false,stackSpellText:()=>"",
    P:()=>saved,Qe:()=>{},updateStackOracle:()=>{},confirmSuccess:message=>output.push(["success",message]),
    A:({tone,message})=>output.push([tone,message]),queueGuidedCard:()=>output.push(["guided"]),saveStackView:()=>{}});
  vm.runInContext(s.slice(a,z),context);
  context.fs({s:"sol-ring",n:"Sol Ring"},{quiet});
  return {output,items:stack.items.length};
};
test("manual addition uses the shared success only after a local write",()=>{
  assert.deepEqual(manual(true,false),{output:[["success","Added to stack"]],items:1});
  const failed=manual(false,false);
  assert.equal(failed.items,1);
  assert.equal(failed.output[0][0],"error");
  assert.match(failed.output[0][1],/this session only.*save the stack/i);
});
test("scanner and guided mode keep their own feedback",()=>{
  assert.deepEqual(manual(true,true),{output:[],items:1});
  assert.deepEqual(manual(false,true),{output:[],items:1});
  assert.deepEqual(manual(true,false,true),{output:[["guided"]],items:0});
});
