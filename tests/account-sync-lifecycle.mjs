// Actual installed account state machine + pages-client + reader + writer +
// durable-library lifecycle. Only the broker and storage are synthetic here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pagesClient} from '../installed-social/pages-client.mjs';
import {createAppAccount} from '../installed-social/auth/app-account.mjs';
import {createAccountSyncLifecycle,bindAccountSyncLifecycle} from '../account-sync/lifecycle.mjs';
import {createAccountPreferenceSync} from '../account-sync/preference-sync.mjs';
import {contentFromAccountSnapshot} from '../account-sync/canonical-codec.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3),ts='2026-12-20T09:00:00Z';
const rev=n=>String(n).repeat(64);
const snapshot=(name,revision=rev(1))=>({deck:{id:D,name,created_at:ts,updated_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision});
const content=name=>contentFromAccountSnapshot(snapshot(name),D);
const key='evercraft:installed-pilot:v1:session';
const token=c=>c.repeat(43),sessions={a:{subject:A,access:token('a'),device:token('d'),keyId:'a'},b:{subject:B,access:token('b'),device:token('e'),keyId:'b'},a2:{subject:A,access:token('c'),device:token('f'),keyId:'c'}};
const clone=structuredClone;
function fixture({analyzedPublicationEnabled=false,communityHandler}={}){
  const rows=new Map(),remote=new Map([[A,snapshot('A cloud')],[B,snapshot('B cloud')]]),receipts=new Map(),calls=[],events=[];
  const storage={async change(s,d,mutate){const k=s+d,value=mutate(clone(rows.get(k)??null));rows.set(k,clone(value));return clone(value);},
    async read(s,d){return clone(rows.get(s+d)??null);},async deckIds(s){return [...rows.values()].filter(r=>r.subject===s).map(r=>r.deckId);}};
  const cache=new Map(),localStorage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
  const browser={location:{href:'https://app.example/'},localStorage,navigator:{}};
  let offline=false,lost=false,hold=null,wrongActor=false,nextId=20;
  const transport=async(url,init)=>{
    const path=url.pathname,b=JSON.parse(init.body),bearer=init.headers.Authorization;
    const grant=Object.values(sessions).find(s=>'Bearer '+s.access===bearer);
    calls.push({path,b,bearer,device:init.headers['X-EverCraft-Device']});
    if(offline)throw Error('offline');
    if(!grant)return new Response(null,{status:401});
    const subject=grant.subject;
    if(path==='/account/community/decks'){
      assert(communityHandler);assert.equal(init.headers['X-EverCraft-Device'],grant.device);
      return communityHandler({b,subject,remote});
    }
    if(path==='/account/social/action'){
      if(b.action==='profile.read')return Response.json({data:[{id:subject,relationship:'self',display_name:'Player',handle:'tester',email:'shared@example.test'}]});
      assert.equal(b.device,grant.device);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');
      const snap=remote.get(subject);
      let data;
      if(b.action==='accountDecks.deleted')data={tombstones:[],next:null};
      else if(b.action==='accountDecks.list')data={decks:snap?[{id:D,name:snap.deck.name,updated_at:ts}]:[],next:null};
      else if(b.action==='accountDecks.read'){assert.equal(b.deckId,D);data=snap??null;}
      else throw Error('unexpected read');
      return Response.json({data:{subject:wrongActor?B:subject,data}});
    }
    assert.equal(path,'/account/decks/mutate');assert.equal(init.headers['X-EverCraft-Device'],grant.device);
    assert.equal(b.subject,subject);assert.equal(b.deckId,D);
    let receipt=receipts.get(subject+b.mutationId);
    if(!receipt){
      const snap=remote.get(subject);
      const applied=b.baseRevision===snap?.revision;
      receipt={subject,deckId:D,mutationId:b.mutationId,status:applied?'applied':'conflict',revision:applied?rev(2):snap.revision};
      if(applied){
        const saved=b.intent.snapshot,cloud=snapshot(saved.name,receipt.revision);
        cloud.deck={...cloud.deck,notes:saved.notes,prefs:saved.prefs,organization:saved.organization,account_sync_details:saved.details};
        cloud.cards=saved.cards;cloud.versions=saved.versions;
        remote.set(subject,cloud);
      }
      receipts.set(subject+b.mutationId,receipt);
    }
    if(hold)await hold();
    if(lost){lost=false;throw Error('response lost after commit');}
    return Response.json(receipt);
  };
  const client=pagesClient({browser,appURL:'https://app.example/',brokerURL:'https://broker.example',transport,keys:{remove:async()=>{}}});
  const account=createAppAccount({client,storage:localStorage,notify:x=>events.push(x)});
  const lifecycle=createAccountSyncLifecycle({enabled:true,analyzedPublicationEnabled,account,client,storage,newId:()=>id(nextId++),notify:x=>events.push(x)});
  function install(s,device=true){const {subject,...session}=sessions[s];if(!device)delete session.device;
    localStorage.setItem(key,JSON.stringify({...session,expires:Date.now()+600000}));}
  return {storage,remote,receipts,calls,events,client,account,lifecycle,install,localStorage,
    offline:x=>offline=x,lost:()=>lost=true,hold:f=>hold=f,wrongActor:x=>wrongActor=x};
}
test('actual account scope only from a checked device-bound self profile; session switch withdraws before UI refresh',async()=>{
  const f=fixture();
  assert.equal((await f.account.getStatus()).state,'signed-out');assert.equal(f.account.syncScope(),null);
  f.install('a',false);await f.account.getStatus({force:true});
  assert.equal(f.account.snapshot().state,'signed-in');assert.equal(f.account.syncScope(),null);
  f.install('a');await f.account.getStatus({force:true});
  const first=f.account.syncScope();assert.equal(first.subject,A);assert.deepEqual(Object.keys(first).sort(),['generation','subject']);
  await f.account.getStatus({force:true});assert.deepEqual(f.account.syncScope(),first);
  assert(!Object.hasOwn(f.account.snapshot(),'subject'));
  f.install('a2');assert.equal(f.account.syncScope(),null);
  await f.account.getStatus({force:true});assert.equal(f.account.syncScope().subject,A);
  assert(f.account.syncScope().generation>first.generation);
  f.install('b');assert.equal(f.account.syncScope(),null);
  await f.account.getStatus({force:true});assert.equal(f.account.syncScope().subject,B);
  f.localStorage.removeItem(key);assert.equal(f.account.syncScope(),null);
  await assert.rejects(f.lifecycle.listCached());
});
test('default-dark lifecycle sends and reads nothing even after verified sign-in',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  const off=createAccountSyncLifecycle({account:f.account,client:f.client,storage:f.storage});
  const before=f.calls.length;assert.deepEqual(await off.wake(),{state:'unavailable'});
  await assert.rejects(off.listCached());await assert.rejects(off.save(D,rev(1),content('never')));
  assert.equal(f.calls.length,before);assert.equal(await f.storage.read(A,D),null);
});
test('actual ports hydrate, persist offline, retry identical receipt after lost response, and isolate another account',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'A cloud');
  f.offline(true);
  assert.equal((await f.lifecycle.save(D,rev(1),content('offline edit'))).state,'queued');
  assert.equal((await f.lifecycle.wake()).state,'unavailable');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'offline edit');
  const pending=(await f.storage.read(A,D)).pending.id;
  f.offline(false);f.lost();
  assert.equal((await f.lifecycle.wake()).state,'pending');
  assert.equal(f.remote.get(A).deck.name,'offline edit');
  assert.equal((await f.storage.read(A,D)).pending.id,pending);
  assert.equal((await f.lifecycle.wake()).state,'checked');
  const mutations=f.calls.filter(c=>c.path==='/account/decks/mutate');
  assert.equal(mutations.length,2);assert.deepEqual(mutations[0].b,mutations[1].b);
  assert.equal(mutations[0].b.mutationId,pending);assert.equal(f.receipts.size,1);
  f.install('b');await assert.rejects(f.lifecycle.getCached(D));
  await f.account.getStatus({force:true});
  assert.deepEqual((await f.lifecycle.listCached()).decks,[]);
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'B cloud');
  f.install('a2');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.getCached(D)).content.name,'offline edit');
});
test('wrong actor receipts and delayed old mutations cannot expose or acknowledge another account',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});
  f.wrongActor(true);assert.equal((await f.lifecycle.wake()).state,'unavailable');assert.equal(await f.storage.read(A,D),null);
  f.wrongActor(false);await f.lifecycle.wake();
  let release,entered;const wait=new Promise(r=>entered=r);
  f.hold(()=>new Promise(r=>{release=r;entered();}));
  await f.lifecycle.save(D,rev(1),content('late A'));await wait;
  const old=f.lifecycle.wake();
  f.install('b');await assert.rejects(f.lifecycle.getCached(D));
  await f.account.getStatus({force:true});assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'B cloud');
  release();assert.equal((await old).state,'account-changed');
  assert.equal((await f.storage.read(A,D)).pending.intent.snapshot.name,'late A');
  assert.equal((await f.storage.read(B,D)).cachedSnapshot.deck.name,'B cloud');
  f.hold(null);f.install('a2');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.wake()).state,'checked');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'late A');
});
test('ordinary profile actions still return original payload and a disposed lifecycle withdraws cached scope',async()=>{
  const f=fixture();f.install('a');
  const profiles=await f.client.action('profile.read');assert.equal(profiles[0].id,A);
  await f.account.getStatus({force:true});await f.lifecycle.wake();f.lifecycle.dispose();
  assert.equal(f.lifecycle.currentScope(),null);await assert.rejects(f.lifecycle.listCached());
});

test('missing remote row is partial, never an inferred deletion; foreground binding only wakes and disposes',async()=>{
  const f=fixture();f.install('a');await f.account.getStatus({force:true});await f.lifecycle.wake();
  f.remote.delete(A);
  assert.equal((await f.lifecycle.wake()).state,'partial');
  assert.equal((await f.lifecycle.getCached(D)).content.name,'A cloud');
  assert.deepEqual(await f.lifecycle.wakeAll(),[{id:'decks',mode:'account',state:'partial'}]);
  const win=new EventTarget(),doc=new EventTarget();doc.hidden=true;
  let wakes=0,disposed=false;
  const cleanup=bindAccountSyncLifecycle({window:win,document:doc,lifecycle:{wakeAll(){wakes++;},dispose(){disposed=true;}}});
  assert.equal(wakes,1);
  win.dispatchEvent(new Event('online'));win.dispatchEvent(new Event('evercraft:account-changed'));
  doc.dispatchEvent(new Event('visibilitychange'));assert.equal(wakes,3);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));assert.equal(wakes,4);
  cleanup();win.dispatchEvent(new Event('pageshow'));assert.equal(wakes,4);assert(disposed);
});

// Account recommendation preferences share the existing workflow's tested
// lifecycle entry, without an infrastructure/workflow edit.
{
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),revision=n=>n.toString(16).padStart(64,'0');
const defaults={target:4,noInfinite:true,budget:null},first={target:3,noInfinite:false,budget:20},latest={target:2,noInfinite:true,budget:50};
const clone=structuredClone;
function fixture(){
  const rows=new Map(),cloud=new Map(),receipts=new Map(),writes=[],reads=[],reports=[];
  let scope={subject:A,generation:1},offline=false,lost=false,blockedWrite=null,blockedRead=null,invalidReceipt=false,n=20,r=1,quota=false;
  const storage={
    async read(subject){return clone(rows.get(subject)??null);},
    async change(subject,fn){const old=clone(rows.get(subject)??null),next=fn(old);if(quota)throw Error('quota');if(next)rows.set(subject,clone(next));return clone(next);}
  };
  const get=subject=>clone(cloud.get(subject)??{revision:null,preferences:defaults});
  function make(enabled=true){
    return createAccountPreferenceSync({enabled,currentScope:()=>scope,storage,newId:()=>id(n++),notify:value=>reports.push(value),
      async readPreferences(){
        const s=clone(scope);reads.push(s);if(offline)throw Error('offline');
        const record=get(s.subject);if(blockedRead)await blockedRead();
        return {...s,...record};
      },
      async send(input){
        const {session,mutation}=input;writes.push(clone({session,mutation}));if(offline)throw Error('offline');
        const key=session.subject+mutation.id;let receipt=receipts.get(key);
        if(!receipt){
          const current=get(session.subject),applied=current.revision===mutation.baseRevision;
          receipt={subject:session.subject,mutationId:mutation.id,status:applied?'applied':'conflict',revision:applied?revision(r++):current.revision};
          receipts.set(key,receipt);
          if(applied)cloud.set(session.subject,{revision:receipt.revision,preferences:clone(mutation.preferences)});
        }
        if(blockedWrite)await blockedWrite();
        if(lost){lost=false;throw Error('receipt lost');}
        return invalidReceipt?{...receipt,subject:B}:clone(receipt);
      }
    });
  }
  return {make,rows,cloud,receipts,writes,reads,reports,storage,get,
    offline:v=>offline=v,lost:()=>lost=true,quota:v=>quota=v,invalidReceipt:v=>invalidReceipt=v,
    switchTo:s=>scope=s,holdWrite:fn=>blockedWrite=fn,holdRead:fn=>blockedRead=fn,
    otherEdit:(subject,preferences)=>cloud.set(subject,{revision:revision(r++),preferences:clone(preferences)})};
}
const ready=async f=>{const q=f.make();assert.equal((await q.wake()).state,'checked');return q;};
test('disabled cannot access storage/network, defaults virtual, unknown offline cannot enqueue',async()=>{
  const f=fixture(),off=f.make(false);
  assert.equal((await off.wake()).state,'unavailable');await assert.rejects(off.readCached());
  assert.equal(f.reads.length,0);assert.equal(f.rows.size,0);
  const q=f.make();f.offline(true);assert.equal((await q.wake()).state,'unavailable');await assert.rejects(q.beginEdit());
  f.offline(false);assert.equal((await q.wake()).state,'checked');
  assert.deepEqual((await q.readCached()).preferences,defaults);assert.equal(f.writes.length,0);
  assert.equal(f.cloud.size,0);
});
test('offline local intent persists through reopen and identical receipt retry; newer edit waits',async()=>{
  const f=fixture();let q=await ready(f);
  f.offline(true);
  const edit=await q.beginEdit();assert.equal((await q.save(edit.handle,first)).state,'queued');
  await q.wake();const pending=clone(f.rows.get(A).pending);
  const second=await q.beginEdit();assert.deepEqual(second.preferences,first);
  assert.equal((await q.save(second.handle,latest)).state,'queued');await q.wake();
  assert.deepEqual(f.rows.get(A).pending,pending);assert.deepEqual(f.rows.get(A).next,latest);
  q.dispose();q=f.make();assert.deepEqual((await q.readCached()).preferences,latest);
  f.offline(false);f.lost();assert.equal((await q.wake()).state,'unavailable');
  assert.deepEqual(f.rows.get(A).pending,pending);assert.deepEqual(f.get(A).preferences,first);
  assert.equal((await q.wake()).state,'checked');assert.deepEqual(f.get(A).preferences,latest);
  const sent=f.writes.filter(x=>x.mutation.id===pending.id);assert.deepEqual(sent.at(-1),sent.at(-2));
  assert.equal(f.receipts.size,2);assert.equal(f.rows.get(A).pending,null);
});
test('concurrent tabs cannot overwrite newer local edits at the same cloud revision; quota retry preserves handle',async()=>{
  const f=fixture(),a=await ready(f),b=f.make();
  f.offline(true);const one=await a.beginEdit(),two=await b.beginEdit();
  f.quota(true);await assert.rejects(a.save(one.handle,first),/quota/);assert.equal(f.rows.get(A).pending,null);
  f.quota(false);await a.save(one.handle,first);
  await assert.rejects(b.save(two.handle,latest),/changed/);assert.deepEqual((await b.readCached()).preferences,first);
  await assert.rejects(a.save(one.handle,latest));
});
test('a stale remote read cannot erase a concurrent local write or stale account',async()=>{
  const f=fixture(),a=await ready(f),b=f.make();let release,entered;
  const started=new Promise(r=>entered=r);f.holdRead(()=>{entered();return new Promise(r=>release=r);});
  const refresh=a.wake();await started;
  f.offline(true);const edit=await b.beginEdit();await b.save(edit.handle,latest);
  release();f.holdRead(null);await refresh;
  assert.deepEqual((await a.readCached()).preferences,latest);
  assert(f.rows.get(A).pending);
  f.switchTo({subject:B,generation:2});assert.equal((await a.readCached()).preferences,null);
  await assert.rejects(a.save(edit.handle,first));
  f.offline(false);assert.equal((await a.wake()).state,'checked');assert.deepEqual((await a.readCached()).preferences,defaults);
  assert.deepEqual(f.rows.get(A).pending.preferences,latest);
});
test('receipt lost or account replacement in-flight cannot acknowledge on another scope',async()=>{
  const f=fixture(),a=await ready(f);f.invalidReceipt(true);
  const edit=await a.beginEdit();await a.save(edit.handle,first);assert.equal((await a.wake()).state,'unavailable');
  const original=clone(f.rows.get(A).pending);assert(original);
  f.invalidReceipt(false);let release,entered;const started=new Promise(r=>entered=r);
  f.holdWrite(()=>{entered();return new Promise(r=>release=r);});
  const active=a.wake();await started;f.switchTo({subject:B,generation:2});release();
  assert.equal((await active).state,'account-changed');assert.deepEqual(f.rows.get(A).pending,original);
  f.holdWrite(null);await a.wake();assert.deepEqual((await a.readCached()).preferences,defaults);
  f.switchTo({subject:A,generation:3});await a.wake();assert.equal(f.rows.get(A).pending,null);
  assert.deepEqual((await a.readCached()).preferences,first);assert.equal(f.receipts.size,1);
});
test('explicit conflict review, revalidation and keep-local CAS; no silent overwrite',async()=>{
  const f=fixture(),a=await ready(f);f.offline(true);
  const e=await a.beginEdit();await a.save(e.handle,first);await a.wake();
  f.otherEdit(A,latest);f.offline(false);assert.equal((await a.wake()).state,'conflict');
  assert.deepEqual(f.get(A).preferences,latest);await assert.rejects(a.beginEdit());
  const review=await a.prepareConflict();assert.deepEqual(review.local,first);assert.deepEqual(review.cloud,latest);
  f.otherEdit(A,{...latest,budget:5});await assert.rejects(a.confirmConflict(review.handle,'keep-local'),/changed/);
  assert.deepEqual(f.rows.get(A).pending.preferences,first);
  const fresh=await a.prepareConflict(),base=f.get(A).revision;
  const saved=await a.confirmConflict(fresh.handle,'keep-local');assert.equal(saved.state,'queued');
  await a.wake();assert.deepEqual(f.get(A).preferences,first);
  assert.equal(f.writes.at(-1).mutation.baseRevision,base);await assert.rejects(a.confirmConflict(fresh.handle,'keep-local'));
});
test('keep-cloud is explicit, local conflict resolution CAS prevents concurrent stale review',async()=>{
  const f=fixture(),a=await ready(f),b=f.make();
  f.offline(true);const e=await a.beginEdit();await a.save(e.handle,first);await a.wake();
  f.otherEdit(A,latest);f.offline(false);assert.equal((await a.wake()).state,'conflict');
  const one=await a.prepareConflict(),two=await b.prepareConflict(),writes=f.writes.length;
  const result=await a.confirmConflict(one.handle,'keep-cloud');assert.equal(result.state,'cached');
  await assert.rejects(b.confirmConflict(two.handle,'keep-local'),/changed/);
  await a.wake();assert.deepEqual((await a.readCached()).preferences,latest);assert.equal(f.writes.length,writes);
});
test('an unexpected virtual default cannot erase a previously confirmed account preference',async()=>{
  const f=fixture();f.otherEdit(A,first);const a=await ready(f);
  f.cloud.delete(A);assert.equal((await a.wake()).state,'unavailable');
  assert.deepEqual((await a.readCached()).preferences,first);
});
}

test('actual account lifecycle delivers exact analyzed cloud revision, with offline retry independent of ordinary save',async()=>{
  let attempts=0;
  const f=fixture({analyzedPublicationEnabled:true,communityHandler:({b,subject,remote})=>{
    assert.equal(subject,A);
    assert.deepEqual(b,{action:'communityDecks.analyzeComplete',deckId:D,confirmedRevision:rev(2)});
    assert.equal(remote.get(A).revision,b.confirmedRevision);
    assert.equal(remote.get(A).deck.account_sync_details.native.runs.at(-1).count,100);
    attempts++;
    if(attempts===1)return Response.json({error:'unavailable'},{status:503});
    return Response.json({data:{status:'published'}});
  }});
  const full=snapshot('Complete');
  const row=(name,qty,commander)=>({deck_id:D,board:'main',name,qty,commander,printing_id:null,finish:null,set_code:null,collector_number:null,tags:[],role_add:[],role_remove:[],marks:[]});
  full.cards=[row('King',1,true),row('Plains',99,false)];f.remote.set(A,full);
  f.install('a');await f.account.getStatus({force:true});
  assert.equal((await f.lifecycle.wake()).state,'checked');
  const expected=(await f.lifecycle.getCached(D)).content;
  const current={...expected,details:{version:1,native:{runs:[{manual:true,from:'engine',incomplete:false,count:100,at:123,score:70,engine:{score:70}}]}}};
  f.offline(true);
  assert.equal((await f.lifecycle.save(D,rev(1),current,{expectedContent:expected,analysisCompleted:true})).state,'queued');
  await f.lifecycle.wake();assert.equal(attempts,0);
  f.offline(false);
  assert.equal((await f.lifecycle.wake()).state,'checked');
  const eventually=async check=>{for(let i=0;i<100;i++){if(await check())return;await new Promise(r=>setImmediate(r));}assert.fail('delivery did not settle');};
  await eventually(()=>attempts===1);
  assert.equal((await f.lifecycle.getCached(D)).state,'cached');
  assert.equal((await f.storage.read(A,D)).analysisDelivery.revision,rev(2));
  // Ordinary synchronization already succeeded. Reconnect retries only
  // the exact publication action, never rewrites that canonical deck.
  assert.equal((await f.lifecycle.wake()).state,'checked');
  await eventually(async()=>!(await f.storage.read(A,D)).analysisDelivery);
  assert.equal(attempts,2);
  assert.equal(f.calls.filter(c=>c.path==='/account/decks/mutate').length,1);
  const actions=f.calls.filter(c=>c.path==='/account/community/decks');
  assert.deepEqual(actions[0].b,actions[1].b);
  f.lifecycle.dispose();
});

test('ordinary account composition reads candidate capability only through verified member scope',async()=>{
  const {readAnalyzedPublicationCapabilities}=await import('../account-sync/release-admission.mjs');
  const {createCommunityDeckClient}=await import('../installed-social/community-decks-client.mjs');
  const subject='00000000-0000-4000-8000-000000000099';
  let scope={subject,generation:1},valid=true,requests=0,reply={status:'admitted',generation:subject,policyVersion:'fixture'};
  const account={syncScope:()=>scope};
  const client={communityDeckClient:async({enabled,currentContext})=>createCommunityDeckClient({enabled,currentContext,brokerURL:'https://broker.invalid',appOrigin:'https://app.invalid',
    verifiedSession:async()=>({access:'x'.repeat(43),device:'y'.repeat(43)}),sameSession:()=>valid,
    transport:async(_url,opts)=>{requests++;assert.equal(opts.headers.Authorization,'Bearer '+'x'.repeat(43));assert.equal(JSON.parse(opts.body).action,'communityDecks.admission');return Response.json({data:reply});}})};
  const read=()=>readAnalyzedPublicationCapabilities({account,client,isCurrent:()=>valid});
  const closed={analyzedPublicationEnabled:false,creationVisibilityEnabled:false};
  assert.deepEqual(await read(),closed);
  reply={...reply,capabilities:{analyzedPublication:true,disclosedCreation:false}};
  assert.deepEqual(await read(),{analyzedPublicationEnabled:true,creationVisibilityEnabled:false});
  reply.capabilities.disclosedCreation=true;
  assert.deepEqual(await read(),{analyzedPublicationEnabled:true,creationVisibilityEnabled:true});
  scope=null;assert.deepEqual(await read(),closed);assert.equal(requests,3);
  scope={subject,generation:2};valid=false;assert.deepEqual(await read(),closed);assert.equal(requests,3);
});
test('a retired account generation or failed admission cannot enable the ordinary shell',async()=>{
  const {readAnalyzedPublicationCapabilities}=await import('../account-sync/release-admission.mjs');
  const subject='00000000-0000-4000-8000-000000000099';let scope={subject,generation:1};
  let finish,started;const ready=new Promise(resolve=>{started=resolve;});
  const account={syncScope:()=>scope},client={communityDeckClient:async()=>({admission:async()=>{started();return new Promise(resolve=>{finish=resolve;});}})};
  const closed={analyzedPublicationEnabled:false,creationVisibilityEnabled:false};
  const pending=readAnalyzedPublicationCapabilities({account,client,isCurrent:()=>true});await ready;
  scope={subject,generation:2};finish({status:'admitted',generation:subject,policyVersion:'fixture',capabilities:{analyzedPublication:true,disclosedCreation:true}});
  assert.deepEqual(await pending,closed);
  assert.deepEqual(await readAnalyzedPublicationCapabilities({account,isCurrent:()=>true,client:{communityDeckClient:async()=>{throw Error('offline');}}}),closed);
});

test('outbox drain notifies the sync banner and offline changes remain pending',async()=>{
 const f=fixture();f.install('a');await f.account.getStatus({force:true});
 await f.lifecycle.wake();
 const edit=await f.lifecycle.getCached(D);
 let release;const blocked=new Promise(resolve=>{release=resolve;});
 f.hold(()=>blocked);
 f.events.length=0;
 await f.lifecycle.save(D,edit.revision,content('Updated banner deck'),{expectedContent:edit.content});
 assert.equal((await f.lifecycle.getCached(D)).state,'queued');
 assert(!f.events.some(e=>e.state==='outbox-flushed'));
 f.hold(null);release();
 await f.lifecycle.wake();
 const events=f.events.filter(e=>e.state).map(e=>e.state);
 const early=events.indexOf('outbox-flushed');
 assert(early>=0,JSON.stringify(events));
 assert(events.lastIndexOf('checked')>early,JSON.stringify(events));
 assert.equal((await f.lifecycle.getCached(D)).state,'cached');

 f.offline(true);f.events.length=0;
 const latest=await f.lifecycle.getCached(D);
 await f.lifecycle.save(D,latest.revision,content('Offline banner deck'),{expectedContent:latest.content});
 await f.lifecycle.wake();
 assert.equal((await f.lifecycle.getCached(D)).state,'queued');
 assert(!f.events.some(e=>e.state==='outbox-flushed'));
});
