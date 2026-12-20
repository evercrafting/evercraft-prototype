import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountLibrary} from '../account-sync/account-library.mjs';
import {createAccountOutbox} from '../account-sync/outbox.mjs';
import {contentFromAccountSnapshot} from '../account-sync/canonical-codec.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),D=id(3);
const rev=n=>String(n).repeat(64),ts='2026-12-20T08:00:00Z';
const summary=(name='remote',deckId=D)=>({id:deckId,name,updated_at:ts});
const snap=(name='remote',revision=rev(1),deckId=D)=>({deck:{...summary(name,deckId),created_at:ts,notes:'private',prefs:{},organization:{},account_sync_details:{},visibility:'private',discover:false,friends:false},cards:[],versions:[],revision});
const intent=(name,deckId=D)=>({kind:'save',snapshot:contentFromAccountSnapshot(snap(name,rev(1),deckId),deckId)});
const clone=structuredClone;
function fixture(){
  let scope={subject:A,generation:1},n=100,remote=snap(),page={decks:[summary()],next:null},fail=false,sendCalls=[];
  const rows=new Map(),key=(s,d)=>JSON.stringify([s,d]);
  const storage={
    async change(s,d,mutate){const k=key(s,d),out=mutate(clone(rows.get(k)??null));if(fail)throw Error('quota');rows.set(k,clone(out));return clone(out);},
    async read(s,d){return clone(rows.get(key(s,d))??null);},
    async deckIds(s){return [...rows.values()].filter(r=>r.subject===s).map(r=>r.deckId);}
  };
  const reader={async listPage(){return {...scope,...clone(page)};},async readDeck(deckId){return {...scope,deckId,snapshot:clone(remote)};}};
  const createLibrary=(extra={})=>createAccountLibrary({enabled:true,storage,reader,currentScope:()=>scope,newId:()=>id(n++),...extra});
  let nextReceipt;
  const createQueue=()=>createAccountOutbox({storage,currentSession:()=>scope,newId:()=>id(n++),send:async input=>{
    sendCalls.push(input);
    return {subject:input.session.subject,deckId:input.deckId,mutationId:input.mutation.id,status:'applied',revision:rev(2),...nextReceipt};
  }});
  return{storage,reader,createLibrary,createQueue,setScope:s=>scope=s,setRemote:s=>remote=s,setPage:p=>page=p,sendCalls,
    setFail:v=>fail=v,setReceipt:r=>nextReceipt=r};
}
test('index is durable and scoped; summary-only must read full deck before edit',async()=>{
  const f=fixture();const a=f.createLibrary(),q=f.createQueue();
  assert.equal((await a.refreshPage()).decks[0].state,'summary-only');
  assert.equal((await f.createLibrary().listCached()).decks[0].summary.name,'remote');
  await assert.rejects(q.enqueue(D,null,intent('would overwrite')));
  const deck=await a.refreshDeck(D);assert.equal(deck.revision,rev(1));assert.equal(deck.content.notes,'private');
  assert.equal((await f.storage.read(A,D)).revision,rev(1));
  await q.enqueue(D,deck.revision,intent('local'));
  assert.equal((await a.getCached(D)).content.name,'local');
});
test('queued changes survive missing remote page and intervening refresh; after ack offline shows saved content',async()=>{
  const f=fixture(),a=f.createLibrary(),q=f.createQueue();
  await a.refreshDeck(D);await q.enqueue(D,rev(1),intent('offline'));
  f.setPage({decks:[],next:null});await a.refreshPage();f.setRemote(null);
  assert.equal((await a.refreshDeck(D)).state,'queued');
  assert.equal((await a.getCached(D)).content.name,'offline');
  assert.equal((await q.flush(D)).state,'synced');
  const saved=await f.createLibrary().getCached(D);
  assert.equal(saved.state,'synced-awaiting-read');assert.equal(saved.content.name,'offline');assert.equal(saved.revision,rev(2));
  await a.refreshDeck(D);
  assert.equal((await a.getCached(D)).content.name,'offline');
  f.setRemote(snap('saved by cloud',rev(2)));
  assert.equal((await a.refreshDeck(D)).state,'cached');
  assert.equal((await a.getCached(D)).content.name,'saved by cloud');
  assert.equal((await f.storage.read(A,D)).lastApplied,null);
});
test('late response cannot rebase a local save that has already been acknowledged',async()=>{
  const f=fixture(),a=f.createLibrary(),q=f.createQueue();
  await a.refreshDeck(D);
  let finish,started;const wait=new Promise(r=>started=r);
  const reader={...f.reader,readDeck:()=>new Promise(r=>{finish=r;started();})};
  const pending=f.createLibrary({reader}).refreshDeck(D);await wait;
  await q.enqueue(D,rev(1),intent('new local'));await q.flush(D);
  finish({subject:A,generation:1,deckId:D,snapshot:snap('stale',rev(1))});
  const result=await pending;assert.equal(result.content.name,'new local');assert.equal(result.revision,rev(2));
});
test('two tabs: older in-flight read cannot overwrite the later-started committed read',async()=>{
  const f=fixture();let finish,started;const wait=new Promise(r=>started=r);
  const first=f.createLibrary({reader:{...f.reader,readDeck:()=>new Promise(r=>{finish=r;started();})}}).refreshDeck(D);await wait;
  f.setRemote(snap('new remote',rev(3)));await f.createLibrary().refreshDeck(D);
  finish({subject:A,generation:1,deckId:D,snapshot:snap('old remote',rev(1))});
  assert.equal((await first).content.name,'new remote');
  assert.equal((await f.storage.read(A,D)).revision,rev(3));
});
test('sign-out and cross-account switch never expose cached deck or accept in-flight foreign receipts',async()=>{
  const f=fixture(),a=f.createLibrary();await a.refreshDeck(D);
  let finish,started;const wait=new Promise(r=>started=r);
  const pending=f.createLibrary({reader:{...f.reader,readDeck:()=>new Promise(r=>{finish=r;started();})}}).refreshDeck(D);await wait;
  f.setScope({subject:B,generation:2});
  assert.deepEqual((await a.listCached()).decks,[]);
  finish({subject:A,generation:1,deckId:D,snapshot:snap('A secret')});
  await assert.rejects(pending);
  f.setRemote(snap('B deck'));await a.refreshDeck(D);
  assert.equal((await a.getCached(D)).content.name,'B deck');
  f.setScope(null);await assert.rejects(a.getCached(D));await assert.rejects(a.listCached());
  f.setScope({subject:A,generation:3});assert.equal((await a.getCached(D)).content.name,'remote');
});
test('absence never deletes; confirmed deletion cannot be overwritten or resurrected',async()=>{
  const f=fixture(),a=f.createLibrary(),q=f.createQueue();await a.refreshDeck(D);
  f.setRemote(null);assert.equal((await a.refreshDeck(D)).state,'cached-unavailable');
  await q.enqueue(D,rev(1),{kind:'delete'});assert.equal((await a.getCached(D)).state,'delete-pending');
  assert.equal((await q.flush(D)).state,'synced');
  assert.equal((await a.getCached(D)).state,'deleted');
  await assert.rejects(q.enqueue(D,rev(2),intent('resurrect')));
  f.setRemote(snap('older still listed'));await a.refreshPage();
  assert.equal((await a.refreshDeck(D)).state,'deleted');
  assert.equal((await a.getCached(D)).content,null);
});
test('conflict keeps latest intent; a rejected or failed cache write never changes base',async()=>{
  const f=fixture(),a=f.createLibrary(),q=f.createQueue();await a.refreshDeck(D);
  await q.enqueue(D,rev(1),intent('first'));await q.enqueue(D,rev(1),intent('last'));
  f.setReceipt({status:'conflict',revision:rev(9)});assert.equal((await q.flush(D)).state,'conflict');
  f.setRemote(snap('someone else',rev(9)));assert.equal((await a.refreshDeck(D)).content.name,'last');
  const fresh=fixture();await fresh.createLibrary().refreshDeck(D);
  fresh.setRemote(snap('new',rev(3)));fresh.setFail(true);
  await assert.rejects(fresh.createLibrary().refreshDeck(D));
  assert.equal((await fresh.createLibrary().getCached(D)).content.name,'remote');
  assert.equal((await fresh.storage.read(A,D)).revision,rev(1));
});
test('strict codec rejects wrong-deck children and nested credentials before durable enqueue',async()=>{
  const f=fixture(),q=f.createQueue();
  const bad=intent('bad');bad.snapshot.prefs={access_token:'not deck data'};
  await assert.rejects(q.enqueue(D,null,bad));assert.equal(await f.storage.read(A,D),null);
  const off=f.createLibrary({enabled:false});await assert.rejects(off.listCached());
  const faulty=f.createLibrary({reader:{...f.reader,listPage:async()=>({subject:B,generation:1,decks:[summary()],next:null})}});
  await assert.rejects(faulty.refreshPage());assert.equal(await f.storage.read(A,D),null);
});

test('remote tombstone removes a clean cached deck, never another account, and cannot be resurrected',async()=>{
  const f=fixture();const tombstone={deck_id:D,revision:rev(9),deleted_at:ts};
  const reader={...f.reader,listDeleted:async()=>({subject:A,generation:1,tombstones:[tombstone],next:null})};
  const a=f.createLibrary({reader});await a.refreshDeck(D);
  assert.deepEqual(await a.refreshDeletedPage(),{subject:A,generation:1,next:null,count:1});
  const deleted=await a.getCached(D);assert.equal(deleted.state,'deleted');assert.equal(deleted.revision,rev(9));assert.equal(deleted.content,null);
  f.setRemote(snap('older still listed'));await a.refreshPage();assert.equal((await a.refreshDeck(D)).state,'deleted');
  await assert.rejects(f.createQueue().enqueue(D,rev(9),intent('resurrect')));
  f.setScope({subject:B,generation:2});await assert.rejects(a.refreshDeletedPage());
  assert.deepEqual((await a.listCached()).decks,[]);
});
test('remote tombstone conflicts with pending save and preserves both edits; explicit pending delete awaits actual receipt',async()=>{
  const tombstone={deck_id:D,revision:rev(9),deleted_at:ts};
  const f=fixture(),a=f.createLibrary({reader:{...f.reader,listDeleted:async()=>({subject:A,generation:1,tombstones:[tombstone],next:null})}});
  await a.refreshDeck(D);const q=f.createQueue();await q.enqueue(D,rev(1),intent('first'));await q.enqueue(D,rev(1),intent('latest'));
  await a.refreshDeletedPage();
  const row=await f.storage.read(A,D);
  assert.equal(row.pending.intent.snapshot.name,'first');assert.equal(row.next.snapshot.name,'latest');
  assert.equal(row.conflict.revision,rev(9));assert.equal(row.revision,rev(1));
  assert.equal((await a.getCached(D)).content.name,'latest');
  assert.equal((await q.flush(D)).state,'conflict');assert.equal(f.sendCalls.length,0);
  const g=fixture(),b=g.createLibrary({reader:{...g.reader,listDeleted:async()=>({subject:A,generation:1,tombstones:[tombstone],next:null})}});
  await b.refreshDeck(D);const deleteQueue=g.createQueue();await deleteQueue.enqueue(D,rev(1),{kind:'delete'});
  await b.refreshDeletedPage();assert.equal((await b.getCached(D)).state,'delete-pending');
  g.setReceipt({revision:rev(8)});assert.equal((await deleteQueue.flush(D)).state,'queued');
  assert.ok((await g.storage.read(A,D)).pending);
  g.setReceipt({revision:rev(9)});assert.equal((await deleteQueue.flush(D)).state,'synced');assert.equal((await b.getCached(D)).state,'deleted');
});
