import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountShellMount} from '../account-sync/shell-mount.mjs';
import {connectInstalledAccountSync} from '../account-sync/installed-shell-bootstrap.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3);
const makeEntry=(name='Account A')=>({deckId:D,state:'cached',summary:{name},editable:true,projection:{
  deck:{id:D,name,cards:{},cmd:[],pr:{}},pinned:true,publicCards:{}
}});
function setup(){
  let scope={subject:A,generation:1},entry=makeEntry(),pending=null,publish=true,editPending=null;
  const history=[],view={seal:()=>history.push('seal'),publish:(library,states)=>{history.push({library,states});return publish;},
    withdraw:()=>history.push('withdraw'),unavailable:()=>history.push('unavailable')};
  const shell={snapshot:async()=>pending?pending():({...scope,entries:[structuredClone(entry)]}),
    isCurrent:s=>s.subject===scope?.subject&&s.generation===scope?.generation,
    beginEdit:async()=>editPending?editPending():{handle:{deckId:D},deck:structuredClone(entry.projection.deck),pinned:true},
    save:async()=>({state:'queued'}),remove:async()=>({state:'delete-pending'})};
  const mount=createAccountShellMount({account:{syncScope:()=>scope},shell,view});
  return {mount,history,scope:s=>scope=s,pending:p=>pending=p,entry:e=>entry=e,publish:p=>publish=p,editPending:p=>editPending=p};
}
test('verified private mount seals once, publishes only the account projection, and never falls back',async()=>{
  const f=setup();assert(await f.mount.refresh());
  assert.equal(f.history[0],'seal');
  assert.equal(f.history[1].library.decks[D].name,'Account A');
  assert.deepEqual(f.history[1].library.pins,[D]);
  const handle=await f.mount.beginEdit(D);
  assert.equal((await f.mount.save(handle.handle,handle.deck)).state,'queued');
  f.scope(null);assert.equal(f.mount.check(),false);
  assert.equal(f.history.at(-1),'withdraw');
  f.scope({subject:B,generation:2});assert.equal(await f.mount.refresh(),false);
  assert.equal(f.history.at(-1),'withdraw');
  await assert.rejects(f.mount.save(handle.handle,handle.deck),/Account library changed/);
});
test('withdraw immediately during delayed snapshot and reject late private publish',async()=>{
  const f=setup();let release;
  f.pending(()=>new Promise(r=>release=r));
  const p=f.mount.refresh();
  assert.deepEqual(f.history,['seal']);
  f.scope({subject:B,generation:2});assert.equal(f.mount.check(),false);
  release({subject:A,generation:1,entries:[makeEntry()]});
  assert.equal(await p,false);assert.deepEqual(f.history,['seal','withdraw']);
});
test('out-of-order refresh and stale displayed edit are rejected',async()=>{
  const f=setup();let release;
  f.pending(()=>new Promise(r=>release=r));
  const first=f.mount.refresh();
  f.pending(null);f.entry(makeEntry('Second'));
  assert(await f.mount.refresh());
  release({subject:A,generation:1,entries:[makeEntry('First')]});
  assert.equal(await first,false);
  assert.equal(f.history.at(-1).library.decks[D].name,'Second');
  f.entry(makeEntry('Remote changed'));
  await assert.rejects(f.mount.beginEdit(D),/refresh before editing/);
});
test('durable editor reload waits for a superseding refresh instead of abandoning Undo',async()=>{
  const f=setup();assert(await f.mount.refresh());
  let finishSave,finishNotification;
  f.pending(()=>new Promise(r=>finishSave=r));
  const reload=f.mount.refresh({settleLatest:true});
  f.pending(()=>new Promise(r=>finishNotification=r));
  const notification=f.mount.refresh();
  let settled=false;void reload.then(()=>{settled=true;});
  finishSave({subject:A,generation:1,entries:[makeEntry('Stale saved display')]});
  // Drain both promises without advancing the newer snapshot.
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(settled,false);
  f.entry(makeEntry('Durably undone'));
  finishNotification({subject:A,generation:1,entries:[makeEntry('Durably undone')]});
  assert(await notification);assert(await reload);
  assert.equal(f.history.at(-1).library.decks[D].name,'Durably undone');
  assert.equal((await f.mount.beginEdit(D)).deck.name,'Durably undone');
  assert.equal(f.history.filter(x=>x.library?.decks[D].name==='Stale saved display').length,0);
});
test('durable reload never treats a superseding rejected or retired refresh as success',async()=>{
  for(const retire of [false,true]){
    const f=setup();assert(await f.mount.refresh());
    let finishSave,finishNotification;
    f.pending(()=>new Promise(r=>finishSave=r));
    const reload=f.mount.refresh({settleLatest:true});
    f.pending(()=>new Promise(r=>finishNotification=r));
    const notification=f.mount.refresh();
    finishSave({subject:A,generation:1,entries:[makeEntry('Stale')]});
    await new Promise(resolve=>setImmediate(resolve));
    if(retire){f.scope({subject:B,generation:2});assert.equal(f.mount.check(),false);}
    else f.publish(false);
    finishNotification({subject:A,generation:1,entries:[makeEntry('Deferred')]});
    assert.equal(await notification,false);assert.equal(await reload,false);
    assert.equal(f.history.filter(x=>x.library?.decks[D].name==='Stale').length,0);
    if(retire)assert.equal(f.history.at(-1),'withdraw');
  }
});
test('unverified or colliding public metadata never publishes; explicit unavailable entry stays visible as state',async()=>{
  const f=setup(),malformed=makeEntry();malformed.projection.publicCards={bad:{s:'different'}};
  f.entry(malformed);assert.equal(await f.mount.refresh(),false);assert.equal(f.history.at(-1),'unavailable');
  f.entry({deckId:D,summary:{name:'Missing print'},state:'catalog-unavailable',editable:false,projection:null});
  assert(await f.mount.refresh());assert.deepEqual(f.history.at(-1).library.decks,{});
  assert.equal(f.history.at(-1).states[0].state,'catalog-unavailable');
});
test('actual bootstrap stays dark without touching account, browser or database ports',async()=>{
  const denied=new Proxy({}, {get(){throw Error('unexpected port access');}});
  assert.equal(await connectInstalledAccountSync({window:denied,account:denied,client:denied}),null);
});
test('history scopes recovery to verified immutable version handles and fences identity during reads and writes',async()=>{
  let scope={subject:A,generation:1},late=null;
  const T=id(8),rev='a'.repeat(64),calls=[];
  const view={seal(){},publish(){},withdraw(){},unavailable(){}};
  const shell={snapshot:async()=>({...scope,entries:[makeEntry(),{deckId:T,state:'deleted',projection:null,editable:false}]}),
    isCurrent:value=>value.subject===scope?.subject&&value.generation===scope?.generation,
    listHistory:async deckId=>late?late():({...scope,deckId,next:null,versions:[{name:'old',captured_at:'2026-12-20T09:00:00Z',revision:rev}]}),
    recover:async(...args)=>{calls.push(args);return {deckId:id(9),state:'recovering'};}};
  const mount=createAccountShellMount({account:{syncScope:()=>scope},shell,view});
  await assert.rejects(mount.listHistory(T),/Account library changed/);
  assert(await mount.refresh());
  await assert.rejects(mount.listHistory(id(7)),/Account library changed/);
  const {versions}=await mount.listHistory(T);
  await assert.rejects(mount.recover({}),/Account library changed/);
  assert.equal((await mount.recover(versions[0].handle)).state,'recovering');
  assert.deepEqual(calls,[[T,rev]]);
  await assert.rejects(mount.recover(versions[0].handle),/Account library changed/);
  const pendingHandle=(await mount.listHistory(D)).versions[0].handle;
  let release;late=()=>new Promise(r=>release=r);
  const pending=mount.listHistory(T);
  scope={subject:B,generation:2};mount.check();
  release({subject:A,generation:1,deckId:T,next:null,versions:[]});
  await assert.rejects(pending,/Account library changed/);
  await assert.rejects(mount.recover(pendingHandle),/Account library changed/);
  assert.equal(calls.length,1);
});

test('canonical coverage lease is tied to exact visible clean document and cannot borrow a new lease with same revision',async()=>{
  let scope={subject:A,generation:1},document={},dirty=false,late=null;
  const rev='c'.repeat(64),projection=makeEntry(),canonical={deck:{id:D},revision:rev,cards:[{deck_id:D,board:'main',name:'Sol Ring',qty:1,printing_id:null,set_code:null,collector_number:null,finish:null}]};
  projection.canonicalDeck=canonical;
  const view={seal(){},publish(){},withdraw(){},unavailable(){},
    currentDeck:()=>dirty?null:{document,base:JSON.stringify(projection.projection.deck),pinned:true}};
  const shell={snapshot:async()=>({...scope,entries:[structuredClone(projection)]}),isCurrent:()=>true,
    readCanonicalDeck:async()=>late?late():({...scope,...structuredClone(canonical)})};
  const mount=createAccountShellMount({account:{syncScope:()=>scope},shell,view});
  assert.equal(await mount.readCanonicalDeck(D),null);
  assert(await mount.refresh());
  const first=await mount.readCanonicalDeck(D);
  assert.deepEqual(first.cards,canonical.cards);
  assert.equal(mount.isCurrentDeckRevision(D,rev,first.documentToken),true);
  assert.equal(mount.isCurrentDeckRevision(D,rev),false);
  dirty=true;
  assert.equal(mount.isCurrentDeckRevision(D,rev,first.documentToken),false);
  assert.equal(await mount.readCanonicalDeck(D),null);
  dirty=false;document={};
  const second=await mount.readCanonicalDeck(D);
  assert.equal(mount.isCurrentDeckRevision(D,rev,first.documentToken),false);
  assert.equal(mount.isCurrentDeckRevision(D,rev,second.documentToken),true);
  let resolve;
  late=()=>new Promise(r=>resolve=r);
  const inFlight=mount.readCanonicalDeck(D);
  document={};resolve({...scope,...canonical});
  assert.equal(await inFlight,null);
  late=null;
  const abort=new AbortController(),third=await mount.readCanonicalDeck(D,{signal:abort.signal});abort.abort();
  assert.equal(mount.isCurrentDeckRevision(D,rev,third.documentToken),false);
  const fourth=await mount.readCanonicalDeck(D);
  scope={subject:B,generation:2};
  assert.equal(mount.isCurrentDeckRevision(D,rev,fourth.documentToken),false);
  assert.equal(await mount.readCanonicalDeck(D),null);
});

test('ownership registration captures current cached document before any coverage read and retires on dirty/republish/scope changes',async()=>{
  let scope={subject:A,generation:1},document={},dirty=false,reads=0,captured;
  const entry=makeEntry();entry.canonicalDeck={deck:{id:D},revision:'c'.repeat(64),cards:[]};
  const view={seal(){},publish(){},withdraw(){},unavailable(){},
    currentDeck:()=>dirty?null:{document,base:JSON.stringify(entry.projection.deck),pinned:true},
    registerOwnershipControls(value){captured=value;return ()=>{};}};
  const shell={snapshot:async()=>({...scope,entries:[structuredClone(entry)]}),isCurrent:()=>true,
    readCanonicalDeck:async()=>{reads++;return {...scope,...entry.canonicalDeck};}};
  const mount=createAccountShellMount({account:{syncScope:()=>scope},shell,view});
  const input={deckId:D,host:{},controls:[{}],document:{foreign:true}};
  assert.equal(mount.registerOwnershipControls(input),null);
  assert(await mount.refresh());
  assert.equal(typeof mount.registerOwnershipControls(input),'function');
  assert.equal(captured.document,document);assert.notEqual(captured.document,input.document);
  assert.equal(captured.isCurrent(),true);assert.equal(reads,0);
  dirty=true;assert.equal(captured.isCurrent(),false);assert.equal(mount.registerOwnershipControls(input),null);
  dirty=false;document={};assert.equal(captured.isCurrent(),false);
  assert.equal(typeof mount.registerOwnershipControls(input),'function');
  assert.equal(captured.isCurrent(),true);
  await mount.refresh();assert.equal(captured.isCurrent(),false);
  assert.equal(typeof mount.registerOwnershipControls(input),'function');
  scope={subject:B,generation:2};assert.equal(captured.isCurrent(),false);
  assert.equal(mount.registerOwnershipControls(input),null);assert.equal(reads,0);
});
test('external deck edits share the exact displayed account writer and reject stale review or route',async()=>{
  const f=setup();assert(await f.mount.refresh());
  const expected=f.history.at(-1).library.decks[D],next={...expected,name:'External edit'};
  await assert.rejects(f.mount.mutateDisplayedDeck({id:D,expected:{...expected,name:'Stale'},next}),/Account library changed/);
  await assert.rejects(f.mount.mutateDisplayedDeck({id:D,expected,next:{...next,id:id(99)}}),/Account library changed/);
  let release,active=true;
  f.editPending(()=>new Promise(r=>release=r));
  const pending=f.mount.mutateDisplayedDeck({id:D,expected,next,isCurrent:()=>active});
  active=false;release({handle:{deckId:D},deck:makeEntry().projection.deck,pinned:true});
  await assert.rejects(pending,/Account library changed/);
  f.editPending(null);
  assert.equal((await f.mount.mutateDisplayedDeck({id:D,expected,next})).state,'queued');
  f.scope({subject:B,generation:2});
  await assert.rejects(f.mount.mutateDisplayedDeck({id:D,expected,next}),/Account library changed/);
});

test('display-only deck fields and key order do not block an external add, but a changed deck still does',async()=>{
  const f=setup();assert(await f.mount.refresh());
  const expected=f.history.at(-1).library.decks[D];
  const next={...expected,cards:{...expected.cards,'sol-ring':1}};
  const opened={...expected,opened:Date.now(),visibility:'private'};
  assert.equal((await f.mount.mutateDisplayedDeck({id:D,expected:opened,next:{...next,opened:opened.opened}})).state,'queued');
  const reordered=Object.fromEntries(Object.keys(expected).reverse().map(key=>[key,expected[key]]));
  assert.equal((await f.mount.mutateDisplayedDeck({id:D,expected:reordered,next})).state,'queued');
  const runs={...expected,runs:[{score:60,from:'engine'}]};
  assert.equal((await f.mount.mutateDisplayedDeck({id:D,expected:runs,next:{...next,runs:runs.runs}})).state,'queued');
  const extra={...expected,art:'display-only'};
  assert.equal((await f.mount.mutateDisplayedDeck({id:D,expected:extra,next:{...next,art:'display-only'}})).state,'queued');
  await assert.rejects(f.mount.mutateDisplayedDeck({id:D,expected:{...expected,name:'Changed elsewhere'},next}),/Account library changed/);
  await assert.rejects(f.mount.mutateDisplayedDeck({id:D,expected:{...expected,notes:'changed'},next}),/Account library changed/);
});

