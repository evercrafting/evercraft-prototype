// Scope the real Home policy callback and its deferred rendering to the
// currently mounted account. No simulated account is ever published.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const test=require('node:test');
const app=readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const extract=(from,to)=>{
 const i=app.indexOf(from),j=app.indexOf(to,i);assert(i>=0&&j>i);return app.slice(i,j);
};
const refresh=extract('function refreshDeckTileAssessments(){','function pc(');
const reconcile=extract('const reconcileCommanderPolicy=','void reconcileCommanderPolicy();');
function fixture({account=true}={}){
 const calls=[],queue=[],old={outerHTML:'same'},home={isConnected:true,querySelector:()=>old};
 const mounted={state:'ready',primary:'home',guard:()=>true};
 const context={
  accountShellDocument:account?mounted:null,Bt:{querySelectorAll:()=>[],querySelector:()=>home},
  M:{base:'home'},document:{hidden:false,createElement:()=>({content:{firstElementChild:{outerHTML:'same'}}})},
  window:{requestIdleCallback:true},requestIdleCallback:fn=>queue.push(fn),
  refreshCommanderRuntime:()=>Promise.resolve(),currentCommanderRuntime:()=>({policy:{artifactSha256:'verified'}}),
  refreshInboxBell(){},refreshOpenInbox(){},Dt:()=>false,ot:{running:false},
  scheduleCommanderRefresh(){},H:()=>calls.push('remount'),commanderRenderedPolicyKey:'previous',
  updateHomeCardFeed:()=>calls.push('feed'),homeDiscoverCommanders:()=>'',restrictMountedAccountControls:()=>calls.push('controls')
 };
 runInNewContext(refresh+'\n'+reconcile+'\nthis.reconcile=reconcileCommanderPolicy;',context);
 return {context,queue,calls,mounted,home};
}
test('verified account Home policy refresh updates only mounted recommendation regions and reapplies controls',async()=>{
 const f=fixture();await f.context.reconcile();assert.deepEqual(f.calls,[]);assert.equal(f.queue.length,1);
 f.queue.shift()();assert.deepEqual(f.calls,['feed','controls']);
});
test('retired account, account switch, detached Home, and route change fence delayed updates',async()=>{
 for(const invalidate of [f=>f.mounted.guard=()=>false,f=>f.context.accountShellDocument={...f.mounted},
  f=>f.home.isConnected=false,
  f=>f.context.Bt.querySelector=()=>({isConnected:true}),f=>f.context.M.base='decks',f=>f.mounted.state='retired']){
  const f=fixture();await f.context.reconcile();invalidate(f);f.queue.shift()();assert.deepEqual(f.calls,[]);
 }
});
test('guest Home retains scoped update and no account-specific controls',async()=>{
 const f=fixture({account:false});await f.context.reconcile();f.queue.shift()();assert.deepEqual(f.calls,['feed']);
});
