import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountOutbox,openAccountOutbox} from '../account-sync/outbox.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1),b=id(2),d=id(3);
const r1='1'.repeat(64),r2='2'.repeat(64),r9='9'.repeat(64);
const intent=(name,deckId=d)=>({kind:'save',snapshot:{name,notes:null,prefs:{},organization:{},details:{},versions:[],cards:[{deck_id:deckId,board:'main',name:'Plains',qty:30,commander:false,printing_id:null,finish:null,set_code:null,collector_number:null,tags:[],role_add:[],role_remove:[],marks:[]}]}});
function fixture(send) {
  const records=new Map();let n=10;
  let session={subject:a,generation:1};
  const key=(s,d)=>JSON.stringify([s,d]);
  const storage={
    async change(s,d,mutate){const k=key(s,d);const out=mutate(structuredClone(records.get(k)??null));records.set(k,structuredClone(out));return structuredClone(out);},
    async read(s,d){return structuredClone(records.get(key(s,d))??null);},
    async deckIds(s){return [...records.values()].filter(row=>row.subject===s).map(row=>row.deckId);}
  };
  const create=()=>createAccountOutbox({storage,currentSession:()=>session,send,newId:()=>id(n++)});
  return {create,storage,setSession:s=>session=s};
}
const applied=({session,deckId,mutation},revision=r2)=>({subject:session.subject,deckId,mutationId:mutation.id,status:'applied',revision});
test('persist before network, interrupted save retries identical mutation after reopening',async()=>{
  let attempts=[];
  const f=fixture(async input=>{attempts.push(input.mutation);if(attempts.length===1)throw Error('offline');return applied(input);});
  const x=f.create();await x.enqueue(d,r1,intent('first'));
  assert.equal(attempts.length,0);
  assert.equal((await x.flush(d)).state,'queued');
  assert.equal((await f.create().flush(d)).state,'synced');
  assert.deepEqual(attempts[0],attempts[1]);
  assert.equal((await f.storage.read(a,d)).pending,null);
});
test('newer edits wait for first receipt and receive its new base revision',async()=>{
  const sent=[];const f=fixture(async input=>{sent.push(input.mutation);return applied(input,String(sent.length+1).repeat(64));});
  const x=f.create();await x.enqueue(d,r1,intent('first'));await x.enqueue(d,r1,intent('latest'));
  assert.equal((await x.flush(d)).state,'queued');
  assert.equal((await x.flush(d)).state,'synced');
  assert.equal(sent[0].intent.snapshot.name,'first');
  assert.equal(sent[1].baseRevision,r2);
  assert.equal(sent[1].intent.snapshot.name,'latest');
  assert.notEqual(sent[0].id,sent[1].id);
});
test('account switch before response never acknowledges another account or loses old queue',async()=>{
  let finish;const f=fixture(input=>new Promise(resolve=>finish=()=>resolve(applied(input))));
  const x=f.create();await x.enqueue(d,r1,intent('account A'));
  const flushing=x.flush(d);await new Promise(r=>setImmediate(r));
  f.setSession({subject:b,generation:2});await x.enqueue(d,null,intent('account B'));
  finish();assert.equal((await flushing).state,'account-changed');
  assert.equal((await f.storage.read(a,d)).pending.intent.snapshot.name,'account A');
  assert.equal((await f.storage.read(b,d)).pending.intent.snapshot.name,'account B');
});
test('conflicting remote revision preserves pending and waiting changes without automatic overwrite',async()=>{
  const f=fixture(async input=>({...applied(input,r9),status:'conflict'}));
  const x=f.create();await x.enqueue(d,r1,intent('old'));await x.enqueue(d,r1,intent('new'));
  assert.equal((await x.flush(d)).state,'conflict');
  const row=await f.storage.read(a,d);
  assert.equal(row.pending.intent.snapshot.name,'old');
  assert.equal(row.next.snapshot.name,'new');
  assert.equal(row.conflict.revision,r9);
  assert.equal((await x.flush(d)).state,'conflict');
  await assert.rejects(x.enqueue(d,r1,intent('overwrite')));
});
test('wrong-account, wrong-mutation and unchanged-revision receipts cannot clear queue',async()=>{
  let attempt=0;
  const f=fixture(async i=>[ {...applied(i),subject:b},{...applied(i),mutationId:id(99)},applied(i,r1),applied(i)][attempt++]);
  const x=f.create();await x.enqueue(d,r1,intent('first'));
  for(let i=0;i<3;i++){assert.equal((await x.flush(d)).state,'queued');assert.ok((await f.storage.read(a,d)).pending);}
  assert.equal((await x.flush(d)).state,'synced');
});
test('a delete is explicitly queued and not inferred from missing or empty list',async()=>{
  const f=fixture(async input=>{assert.deepEqual(input.mutation.intent,{kind:'delete'});return applied(input);});
  const x=f.create();await x.enqueue(d,r1,{kind:'delete'});assert.equal((await x.flush(d)).state,'synced');
});
test('invalid account, stale base and unsupported raw storage inputs are rejected',async()=>{
  const f=fixture(async()=>assert.fail('no network'));
  const x=f.create();
  await x.enqueue(d,r1,intent('first'));
  await assert.rejects(x.enqueue(d,'old',intent('stale')));
  await assert.rejects(x.enqueue(d,r1,{kind:'save',snapshot:{},localStorage:{token:'no'}}));
  f.setSession(null);await assert.rejects(x.enqueue(d,r1,intent('guest')));
  await assert.rejects(openAccountOutbox(null));
});

test('startup and reconnect enumerate only currently verified account pending entries',async()=>{
  const sent=[];const f=fixture(async input=>{sent.push(input);return applied(input);});
  const x=f.create();await x.enqueue(d,null,intent('account A'));await x.enqueue(id(4),null,intent('another A deck',id(4)));
  f.setSession({subject:b,generation:2});await x.enqueue(id(5),null,intent('account B',id(5)));
  assert.deepEqual((await x.flushAll()).results.map(r=>r.deckId),[id(5)]);
  assert.ok((await f.storage.read(a,d)).pending);
  f.setSession({subject:a,generation:3});
  assert.deepEqual((await x.flushAll()).results.map(r=>r.deckId),[d,id(4)]);
  assert.deepEqual(sent.map(i=>i.session.subject),[b,a,a]);
});
test('pending deletion cannot become an implicit resurrection',async()=>{
  const f=fixture(async input=>applied(input));const x=f.create();
  await x.enqueue(d,r1,{kind:'delete'});
  await assert.rejects(x.enqueue(d,r1,intent('stale save')));
  assert.equal((await x.flush(d)).state,'synced');
});

test('restore requires new target and source revision; no implicit deletion or overwrite',async()=>{
  const f=fixture(async input=>applied(input));const x=f.create();
  await assert.rejects(x.enqueue(d,null,{kind:'delete'}));
  await assert.rejects(x.enqueue(d,null,{kind:'restore',sourceDeckId:d,restoreRevision:r1}));
  await assert.rejects(x.enqueue(d,r1,{kind:'restore',sourceDeckId:id(8),restoreRevision:r1}));
  const change={kind:'restore',sourceDeckId:id(8),restoreRevision:r1};
  await x.enqueue(d,null,change);
  assert.deepEqual((await f.storage.read(a,d)).pending.intent,change);
  await assert.rejects(x.enqueue(d,null,intent('overwrite restore')));
  assert.equal((await x.flush(d)).state,'synced');
});
