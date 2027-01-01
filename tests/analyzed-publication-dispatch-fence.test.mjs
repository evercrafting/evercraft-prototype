// Real scoped lifecycle, durable outbox, canonical reader and community
// transport. Only the storage and authorized broker responses are synthetic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountSyncLifecycle} from '../account-sync/lifecycle.mjs';
import {createAccountOutbox} from '../account-sync/outbox.mjs';
import {createCommunityDeckClient} from '../installed-social/community-decks-client.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3),time='2026-12-20T09:00:00Z';
const rev=n=>String(n).repeat(64);
const clone=structuredClone;
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const tick=()=>new Promise(r=>setImmediate(r));
async function until(check){
 for(let i=0;i<100;i++){if(await check())return;await tick()}
 assert.fail('publication did not reach expected state');
}
const card=(name,qty,commander)=>({deck_id:D,board:'main',name,qty,commander,printing_id:null,finish:null,set_code:null,collector_number:null,tags:[],role_add:[],role_remove:[],marks:[]});
function fixture({enabled=true}={}){
 let scope={subject:A,generation:1},seq=20,revision=1,authReleased=false,guardReads=0,failGuard=false;
 const rows=new Map(),requests=[],writes=[],entered=defer(),resume=defer();
 let pauseAuth=true;
 const remote={deck:{id:D,name:'Complete deck',created_at:time,updated_at:time,notes:null,prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},
  cards:[card('King',1,true),card('Plains',99,false)],versions:[],revision:rev(1)};
 const storage={
  async change(s,d,mutate){const k=s+d,value=mutate(clone(rows.get(k)??null));rows.set(k,clone(value));return clone(value)},
  async read(s,d){if(authReleased){guardReads++;if(failGuard){failGuard=false;throw Error('read temporarily unavailable')}}return clone(rows.get(s+d)??null)},
  async deckIds(s){return [...rows.values()].filter(r=>r.subject===s).map(r=>r.deckId)}
 };
 const send=async({session,deckId,mutation})=>{
  assert.equal(session.subject,A);assert.equal(deckId,D);assert.equal(mutation.baseRevision,remote.revision);
  assert.equal(mutation.intent.kind,'save');
  const saved=mutation.intent.snapshot;writes.push(clone(mutation));
  Object.assign(remote,{deck:{...remote.deck,name:saved.name,notes:saved.notes,prefs:saved.prefs,organization:saved.organization,account_sync_details:saved.details},
   cards:saved.cards,versions:saved.versions,revision:rev(++revision)});
  return {subject:A,deckId:D,mutationId:mutation.id,status:'applied',revision:remote.revision};
 };
 const client={
  async action(name,params){
   let data;
   if(name==='accountDecks.deleted')data={tombstones:[],next:null};
   else if(name==='accountDecks.list')data={decks:[{id:D,name:remote.deck.name,updated_at:time}],next:null};
   else if(name==='accountDecks.read'){assert.equal(params.deckId,D);data=clone(remote)}
   else assert.fail('unexpected account action '+name);
   return {subject:scope.subject,data};
  },
  accountDeckSender:()=>send,
  async communityDeckClient({enabled,currentContext}){
   return createCommunityDeckClient({enabled,currentContext,brokerURL:'https://broker.invalid/',appOrigin:'https://app.invalid/',
    verifiedSession:async()=>{
     if(pauseAuth){entered.resolve();await resume.promise;authReleased=true;pauseAuth=false}
     return {access:'a'.repeat(43),device:'b'.repeat(43)};
    },sameSession:()=>true,
    transport:async(_url,opts)=>{
     requests.push(JSON.parse(opts.body));
     assert.equal(opts.headers.Authorization,'Bearer '+'a'.repeat(43));
     return Response.json({data:{status:'published'}});
    }});
  }
 };
 const lifecycle=createAccountSyncLifecycle({enabled:true,analyzedPublicationEnabled:enabled,account:{syncScope:()=>scope},client,storage,newId:()=>id(seq++)});
 // Another tab shares the durable records but has no active network wake.
 const other=createAccountOutbox({storage,currentSession:()=>scope,send,analyzedPublicationEnabled:enabled,newId:()=>id(seq++)});
 async function analyze(){
  assert.equal((await lifecycle.wake()).state,'checked');
  const prior=(await lifecycle.getCached(D)).content;
  const snapshot={...prior,details:{version:1,native:{runs:[{manual:true,from:'engine',incomplete:false,count:100,at:123,score:70,engine:{score:70}}]}}};
  assert.equal((await lifecycle.save(D,rev(1),snapshot,{expectedContent:prior,analysisCompleted:true})).state,'queued');
  await lifecycle.wake();
  if(enabled)await entered.promise;
  return snapshot;
 }
 return {lifecycle,storage,other,requests,writes,remote,analyze,release:()=>resume.resolve(),
  marker:()=>rows.get(A+D)?.analysisDelivery,
  guardReads:()=>guardReads,failGuard:()=>failGuard=true,
  switchScope:()=>scope={subject:B,generation:2}};
}
test('same verified revision is delivered exactly once after asynchronous session resolution',async()=>{
 const f=fixture();
 try{
  await f.analyze();assert.equal(f.requests.length,0);assert.equal(f.marker().revision,rev(2));
  f.release();await until(()=>!f.marker());
  assert.deepEqual(f.requests,[{action:'communityDecks.analyzeComplete',deckId:D,confirmedRevision:rev(2)}]);
  assert.equal(f.writes.length,1);
  await f.lifecycle.wake();await tick();assert.equal(f.requests.length,1);
 }finally{f.release();f.lifecycle.dispose()}
});
test('a later local edit during token resolution cancels the undelivered old analysis even before the server revision changes',async()=>{
 const f=fixture();
 try{
  const analyzed=await f.analyze();
  await f.other.enqueue(D,rev(2),{kind:'save',snapshot:{...analyzed,name:'Newer unreviewed edit'}},{expectedContent:analyzed});
  assert.equal(f.marker(),undefined);assert.equal(f.remote.revision,rev(2));
  f.release();await until(()=>f.guardReads()>0||f.requests.length>0);await tick();await tick();
  assert.equal(f.requests.length,0,'stale revision must never be sent merely because it is still canonical on the server');
  assert.equal(f.writes.length,1,'the newer edit remains durable but is not forced to upload by publication');
  assert.equal((await f.storage.read(A,D)).pending.intent.snapshot.name,'Newer unreviewed edit');
 }finally{f.release();f.lifecycle.dispose()}
});
test('a pending canonical refresh blocks publication until the exact marker can be read back again',async()=>{
 const f=fixture();
 try{
  await f.analyze();
  await f.storage.change(A,D,row=>({...row,readTicket:id(99)}));
  f.release();await until(()=>f.guardReads()>0||f.requests.length>0);await tick();await tick();
  assert.equal(f.requests.length,0);assert.equal(f.marker().revision,rev(2));
  assert.equal((await f.lifecycle.wake()).state,'checked');
  await until(()=>!f.marker());
  assert.deepEqual(f.requests,[{action:'communityDecks.analyzeComplete',deckId:D,confirmedRevision:rev(2)}]);
 }finally{f.release();f.lifecycle.dispose()}
});
test('readback storage failure does not send or lose the marker; next real wake retries it',async()=>{
 const f=fixture();
 try{
  await f.analyze();f.failGuard();f.release();
  await until(()=>f.guardReads()>0||f.requests.length>0);await tick();await tick();
  assert.equal(f.requests.length,0);assert.equal(f.marker().revision,rev(2));
  await f.lifecycle.wake();await until(()=>!f.marker());assert.equal(f.requests.length,1);
  assert.equal(f.writes.length,1);
 }finally{f.release();f.lifecycle.dispose()}
});
test('retired account generation during authentication cannot dispatch or clear the old durable receipt',async()=>{
 const f=fixture();
 try{
  await f.analyze();f.switchScope();f.release();await tick();await tick();
  assert.equal(f.requests.length,0);assert.equal(f.marker().revision,rev(2));
  assert.equal(await f.storage.read(B,D),null);
 }finally{f.release();f.lifecycle.dispose()}
});
test('disabled feature never creates or dispatches a publication marker',async()=>{
 const f=fixture({enabled:false});
 try{await f.analyze();assert.equal(f.marker(),undefined);assert.equal(f.requests.length,0);assert.equal(f.writes.length,1)}
 finally{f.release();f.lifecycle.dispose()}
});
test('transport repeats the verified-session fence after awaiting the local guard',async()=>{
 let ctx={state:'member',subject:A,generation:1},requests=0;
 const waiting=defer(),entered=defer();
 const client=createCommunityDeckClient({enabled:true,brokerURL:'https://broker.invalid/',appOrigin:'https://app.invalid/',currentContext:()=>ctx,
  verifiedSession:async()=>({access:'a'.repeat(43),device:'b'.repeat(43)}),sameSession:()=>true,
  transport:async()=>{requests++;return Response.json({data:{status:'published'}})}});
 const call=client.analyzeComplete(D,rev(2),{beforeDispatch:async()=>{entered.resolve();await waiting.promise;return true}});
 await entered.promise;ctx={state:'member',subject:B,generation:2};waiting.resolve();
 await assert.rejects(call,{status:401});assert.equal(requests,0);
});
