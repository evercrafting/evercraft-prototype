const {test} = require("node:test");
const assert = require("node:assert/strict");
const {triggerOrder,gandalfTriggers} = require("../rules-interactions");
const snapshot = require("../rules5.json");
const oracle = "If a legendary permanent or an artifact entering or leaving the battlefield causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.";

test("orders triggers for the same controller, turn order, and the two passes",()=>{
  function check(seatA,groupA,seatB,groupB,expected){
    assert.equal(triggerOrder(snapshot,{seatA,groupA,seatB,groupB}).title,expected);
  }
  check(0,"ordinary",3,"ordinary","Trigger B resolves ahead of trigger A");
  check(5,"ordinary",2,"ordinary","Trigger A resolves ahead of trigger B");
  check(2,"ordinary",2,"ordinary","The controller chooses the order");
  check(1,"triggering",1,"ordinary","Trigger A resolves ahead of trigger B");
  check(0,"triggering",7,"ordinary","Trigger A resolves ahead of trigger B");
  check(1,"triggering",3,"triggering","Trigger B resolves ahead of trigger A");
  assert.match(triggerOrder(snapshot,{seatA:NaN,seatB:2,groupA:"ordinary",groupB:"ordinary"}).error,/Choose both/);
  assert.match(triggerOrder({sha256:"changed"},{}).error,/needs review/);
});

test("Gandalf adds one only for a qualifying event and a permanent you control",()=>{
  for(const event of ["enter","leave"])for(const qualifying of ["yes","no"])for(const controls of ["yes","no"]){
    const result=gandalfTriggers(snapshot,oracle,{event,qualifying,controls});
    assert.equal(result.title,qualifying==="yes"&&controls==="yes"?"The ability triggers twice":"The ability triggers once");
    assert.equal(result.citations.includes("603.10a"),event==="leave");
  }
  const facts={event:"leave",qualifying:"yes",controls:"yes"};
  assert.match(gandalfTriggers(snapshot,null,facts).error,/could not be verified/);
  assert.match(gandalfTriggers(snapshot,oracle.replace("an additional time","two additional times"),facts).error,/could not be verified/);
  assert.match(gandalfTriggers({sha256:"changed"},oracle,facts).error,/needs review/);
});
