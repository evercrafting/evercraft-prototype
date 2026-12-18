const {strict:assert}=require("node:assert");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const test=require("node:test");
const app=readFileSync("app.js","utf8");
const action=app.slice(app.indexOf("async function runDeckExportAction("),app.indexOf("function Qc("));
function fixture({write,exec=()=>false,share}={}){
  const feedback=[],success=[],actions=[],announcer={},anchor={};
  const field={value:"Commander\n1 Example\n\nDeck\n1 Plains",focus:()=>actions.push("focus-field"),
    select:()=>actions.push("select-field")};
  const sheet={isConnected:true,dataset:{},querySelector:selector=>selector==="#extext"?field:selector===".deck-export-actions"?anchor:announcer};
  const button={closest:()=>sheet,focus:()=>actions.push("focus-button")};
  const result=runInNewContext(action+";runDeckExportAction",{
    navigator:{clipboard:write&&{writeText:write},share},
    document:{execCommand:exec},
    deckExportBusy:new WeakSet(),
    confirmSuccess:(message,options)=>success.push([message,options.anchor,options.announcer]),
    setDeckExportFeedback:(_,message)=>feedback.push(message),
    floatingNotice:null
  });
  return {run:(isShare=false)=>result(button,isShare),field,sheet,feedback,success,actions,announcer,anchor};
}
test("only completed clipboard writes produce an announced shared confirmation above visible export controls",async()=>{
  let resolve;
  const calls=[];
  const f=fixture({write:text=>{calls.push(text);return new Promise(r=>resolve=r)}});
  const pending=f.run();
  await f.run();
  assert.deepEqual(calls,[f.field.value]);
  assert.deepEqual(f.success,[]);
  resolve();
  await pending;
  assert.deepEqual(f.success,[["Decklist copied",f.anchor,f.announcer]]);
  assert.deepEqual(f.feedback,[""]);
  assert.deepEqual(f.actions,[]);
});
test("the export retains useful failure feedback, and successful fallback restores focus",async()=>{
  const failed=fixture({write:()=>Promise.reject(Error("denied"))});
  await failed.run();
  assert.deepEqual(failed.success,[]);
  assert.equal(failed.feedback.at(-1),"Select the text and copy it.");
  assert.deepEqual(failed.actions,["focus-field","select-field"]);
  const fallback=fixture({exec:action=>action==="copy"});
  await fallback.run();
  assert.deepEqual(fallback.actions,["focus-field","select-field","focus-button"]);
  assert.deepEqual(fallback.success,[["Decklist copied",fallback.anchor,fallback.announcer]]);
});
test("share and a late clipboard result after closing never show copy success",async()=>{
  let resolve;
  const shared=[];
  const f=fixture({write:()=>new Promise(r=>resolve=r),share:data=>shared.push(data.text)});
  await f.run(true);
  assert.deepEqual(shared,[f.field.value]);
  const pending=f.run();
  f.sheet.isConnected=false;
  resolve();
  await pending;
  assert.deepEqual(f.success,[]);
});
