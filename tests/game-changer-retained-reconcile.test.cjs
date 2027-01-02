const assert=require("node:assert/strict"),test=require("node:test"),fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync(require("node:path").join(__dirname,"../app.js"),"utf8");
const reconcile=source.slice(source.indexOf("const reconcileCommanderPolicy="),source.indexOf("void reconcileCommanderPolicy();"));
async function run({dirty=false,viewer=true,hidden=false,route="list",prior=null,key="verified",running=false}={}){
 const calls=[];
 const context={document:{hidden,getElementById:id=>viewer&&id==="vinfo"?{}:null,querySelector:()=>null},L:{list:[{}],i:0},
 M:{base:route},E:{},ot:{running},accountShellDocument:null,commanderRenderedPolicyKey:prior,
 refreshCommanderRuntime:async()=>{},currentCommanderRuntime:()=>key?{policy:{artifactSha256:key}}:null,
 refreshInboxBell(){},refreshOpenInbox(){},refreshDecklistPolicyIndicators(){calls.push("tile");return route==="list"},
 Xt(){calls.push("viewer")},Dt:()=>dirty?1:0,H(){calls.push("full")},refreshDeckTileAssessments(){},
 scheduleCommanderRefresh(){calls.push("scheduled")}};
 vm.createContext(context);
 await vm.runInContext(reconcile+"\nreconcileCommanderPolicy()",context);
 return {calls,key:context.commanderRenderedPolicyKey};
}
test("verified receipt patches mounted retained deck and viewer even with unsaved edits, never full rerender",async()=>{
 assert.deepEqual(await run({dirty:true}),{calls:["tile","viewer","scheduled"],key:"verified"});
 assert.deepEqual(await run({running:true}),{calls:["tile","viewer","scheduled"],key:"verified"});
});
test("revocation removes badges via same verified display path, and suspended view waits for foreground",async()=>{
 assert.deepEqual(await run({key:null,prior:"verified"}),{calls:["tile","viewer","scheduled"],key:null});
 assert.deepEqual(await run({hidden:true}),{calls:["scheduled"],key:null});
});
test("unchanged policy does not churn a mounted viewer; other routes keep original scoped refresh",async()=>{
 assert.deepEqual(await run({key:"verified",prior:"verified"}),{calls:["scheduled"],key:"verified"});
 assert.deepEqual(await run({route:"cards",viewer:false}),{calls:["full","scheduled"],key:"verified"});
 assert.deepEqual(await run({route:"cards",viewer:true}),{calls:["full","scheduled"],key:"verified"});
 assert.deepEqual(await run({route:"home",viewer:false}),{calls:["scheduled"],key:"verified"});
 assert.deepEqual(await run({route:"home",viewer:true}),{calls:["scheduled"],key:"verified"});
});
test("real grid patch is available with viewer open and uses verified card predicate",()=>{
 const fn=source.slice(source.indexOf("function refreshDecklistPolicyIndicators()"),source.indexOf("const reconcileCommanderPolicy="));
 assert.doesNotMatch(fn,/document\.querySelector\("\.viewer"\)/);
 assert.match(fn,/isDeckGameChanger\(card,E\)/);
});