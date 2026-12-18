const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const s=readFileSync("app.js","utf8");
const fn=s.slice(s.indexOf("async function copyDeckShareLink("),s.indexOf("function Ec("));
function fixture({write,exec=()=>false}={}){
  const events=[],modal={dataset:{}},text="https://example.invalid/#/share/fixture-only";
  const field={value:text,isConnected:true,closest:()=>modal,focus:()=>events.push("field"),select:()=>events.push("select")};
  const button={focus:()=>events.push("button")};
  const run=runInNewContext(fn+";copyDeckShareLink",{
    navigator:{clipboard:write&&{writeText:write}},document:{execCommand:exec},
    confirmSuccess:m=>events.push(m),A:m=>events.push({...m})
  });
  return {events,field,text,modal,run:()=>run(field,button)};
}
test("no false confirmation when both clipboard methods decline",async()=>{
  const f=fixture({write:async()=>{throw Error("denied")}});
  await f.run();
  assert.deepEqual(f.events,["field","select",{title:"Select the text and copy it.",tone:"warning"}]);
});
test("confirmed platform clipboard and confirmed fallback use shared success",async()=>{
  let actual;
  const modern=fixture({write:async text=>{actual=text}});
  await modern.run();
  assert.equal(actual,modern.text);
  assert.deepEqual(modern.events,["Link copied."]);
  const legacy=fixture({exec:action=>action==="copy"});
  await legacy.run();
  assert.deepEqual(legacy.events,["field","select","button","Link copied."]);
});
test("late clipboard results cannot announce over another sheet",async()=>{
  let done;
  const f=fixture({write:()=>new Promise(r=>{done=r})});
  const pending=f.run();
  assert.deepEqual(f.events,[]);
  f.modal.dataset.dismissing="1";
  done();
  await pending;
  assert.deepEqual(f.events,[]);
});
