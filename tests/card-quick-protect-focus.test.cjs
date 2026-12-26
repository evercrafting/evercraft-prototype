const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const code=readFileSync("app.js","utf8");
const ids=code.slice(code.indexOf("function deckDraftCommanderIds"),code.indexOf("function deckDraftFields"));
const handler=code.slice(code.indexOf('I["deck-card-protect"]='),code.indexOf('I["deck-card-remove"]='));
function fixture({protectedCard=false,write=true,route="list",commander=false,draftCommander=false}={}){
  const I={},E={id:"test",cmd:commander?["sol-ring"]:["gandalf-the-white"],protect:protectedCard?["sol-ring","dispatch"]:["dispatch"]};
  const calls=[];
  runInNewContext(ids+handler,{accountShellDocument:null,I,E,M:{base:route},F:{"sol-ring":{n:"Sol Ring"}},b:{id:"test",qty:{"sol-ring":1},cmd:draftCommander?["sol-ring"]:null},
    decklistProtected:()=>protectedCard,P:()=>{calls.push("write");return write},K:(...options)=>calls.push(["close",...options]),
    confirmSuccess:message=>calls.push(["success",message]),A:message=>calls.push(["notice",message])});
  I["deck-card-protect"]({s:"sol-ring"});
  return {calls,protected:[...E.protect]};
}
test("successful Protect and Unprotect restore the original modal trigger without refreshing Decklist",()=>{
  const added=fixture();
  assert.deepEqual(added.calls,["write",["close",true,false],["success","Card protected"]]);
  assert.deepEqual(added.protected,["dispatch","sol-ring"]);
  const removed=fixture({protectedCard:true});
  assert.deepEqual(removed.calls,["write",["close",true,false],["success","Card unprotected"]]);
  assert.deepEqual(removed.protected,["dispatch"]);
});
test("a failed write keeps the sheet open and protection unchanged, while other routes and commanders cannot mutate it",()=>{
  const failed=fixture({write:false});
  assert.deepEqual(failed.calls,["write",["notice","Couldn’t save card protection."]]);
  assert.deepEqual(failed.protected,["dispatch"]);
  for(const controls of [{route:"cards"},{commander:true},{draftCommander:true}])assert.deepEqual(fixture(controls).calls,[]);
});
