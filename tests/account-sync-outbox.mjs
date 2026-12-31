import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountOutbox,openAccountOutbox} from '../account-sync/outbox.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1),b=id(2),d=id(3);
const r1='1'.repeat(64),r2='2'.repeat(64),r9='9'.repeat(64);
const intent=(name,deckId=d)=>({kind:'save',snapshot:{name,notes:null,prefs:{},organization:{},details:{},versions:[],cards:[{deck_id:deckId,board:'main',name:'Plains',qty:30,commander:false,printing_id:null,finish:null,set_code:null,collector_number:null,tags:[],role_add:[],role_remove:[],marks:[]}]}});
function fixture(send,remoteRead,analyzedPublicationEnabled=false,creationVisibilityEnabled=false) {
  const records=new Map();let n=10;
  let session={subject:a,generation:1},failMany=false;
  const key=(s,d)=>JSON.stringify([s,d]);
  const storage={
    async change(s,d,mutate){const k=key(s,d);const out=mutate(structuredClone(records.get(k)??null));records.set(k,structuredClone(out));return structuredClone(out);},
    async changeMany(s,ids,mutate){const rows=mutate(ids.map(d=>structuredClone(records.get(key(s,d))??null)));
      if(failMany)throw Error('quota');for(const row of rows)records.set(key(s,row.deckId),structuredClone(row));return structuredClone(rows);},
    async read(s,d){return structuredClone(records.get(key(s,d))??null);},
    async deckIds(s){return [...records.values()].filter(row=>row.subject===s).map(row=>row.deckId);}
  };
  const create=(creationEnabled=creationVisibilityEnabled)=>createAccountOutbox({storage,currentSession:()=>session,send,readConflictDeck:remoteRead&&((deckId)=>remoteRead(session,deckId)),analyzedPublicationEnabled,creationVisibilityEnabled:creationEnabled,newId:()=>id(n++)});
  return {create,storage,setSession:s=>session=s,failMany:value=>failMany=value};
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

const ts='2026-12-20T08:00:00Z';
const remote=(scope,deckId,name='other device')=>({...scope,deckId,snapshot:{
  deck:{id:deckId,name,created_at:ts,updated_at:ts,notes:'cloud note',prefs:{},organization:{},
    account_sync_details:{},visibility:'link',discover:false,friends:false},cards:[],versions:[],revision:r9}});
const confirmed=(q,plan)=>q.confirmConflict(plan.handle,'preserve-private-copies');
const conflict=i=>({...applied(i,r9),status:'conflict'});
test('conflict review is read-only; atomic keep-both preserves every distinct unsent edit with fresh canonical history IDs',async()=>{
  const f=fixture(async i=>conflict(i),(scope,deckId)=>remote(scope,deckId));
  const q=f.create(),first=intent('first'),latest=intent('last');
  first.snapshot.details={version:1,native:{notes:[{text:'local private note'}],pinned:true}};
  first.snapshot.versions=[{id:id(500),deck_id:d,version:1,created_at:ts,payload:{name:'original history'},bracket:null,score:null,tier:null,tier_label:null,craft_score:null,craft_label:null}];
  first.snapshot.cards[0].finish='foil';first.snapshot.cards[0].printing_id=id(501);
  latest.snapshot.versions=structuredClone(first.snapshot.versions);
  latest.snapshot.cards.push({...latest.snapshot.cards[0],name:'Island',board:'side'});
  await q.enqueue(d,r1,first);await q.enqueue(d,r1,latest);await q.flush(d);
  const before=await f.storage.read(a,d);
  const review=await q.prepareConflict(d);
  assert.deepEqual(review.local.map(l=>l.name),['first','last']);assert.equal(review.cloud.name,'other device');
  assert.deepEqual(await f.storage.read(a,d),before);
  assert.deepEqual(await f.storage.deckIds(a),[d]);
  await assert.rejects(q.confirmConflict({},'preserve-private-copies'));
  await assert.rejects(q.confirmConflict(review.handle,'overwrite'));
  f.failMany(true);await assert.rejects(confirmed(q,review),/quota/);
  assert.deepEqual(await f.storage.read(a,d),before);assert.deepEqual(await f.storage.deckIds(a),[d]);
  f.failMany(false);const result=await confirmed(q,review);
  assert.equal(result.state,'resolved-locally');assert.equal(result.copies.length,2);
  const source=await f.storage.read(a,d);
  assert.equal(source.pending,null);assert.equal(source.next,null);assert.equal(source.conflict,null);
  assert.equal(source.cachedSnapshot.deck.visibility,'link');assert.equal(source.revision,r9);
  const rows=await Promise.all(result.copies.map(deckId=>f.storage.read(a,deckId)));
  for(const [i,row] of rows.entries()){
    const original=[first,latest][i].snapshot,content=row.pending.intent.snapshot;
    assert.equal(row.pending.baseRevision,null);assert.equal(row.revision,null);
    assert.deepEqual(content.cards,original.cards.map(c=>({...c,deck_id:row.deckId})));
    assert.deepEqual(content.details,original.details);
    assert.equal(content.versions[0].deck_id,row.deckId);
    assert.notEqual(content.versions[0].id,original.versions[0].id);
    assert.deepEqual(content.versions[0].payload,original.versions[0].payload);
    assert(!Object.hasOwn(content,'visibility'));
  }
  assert.notEqual(rows[0].pending.intent.snapshot.versions[0].id,rows[1].pending.intent.snapshot.versions[0].id);
  await assert.rejects(confirmed(q,review));
});
test('two reviews cannot fork twice; stale row, canceled plan, account switch and unavailable remote fail closed',async()=>{
  let readMode='good';
  const f=fixture(async i=>conflict(i),(scope,deckId)=>readMode==='missing'?{...scope,deckId,snapshot:null}:
    remote(readMode==='wrong'?{subject:b,generation:scope.generation}:scope,deckId));
  const q=f.create();await q.enqueue(d,r1,intent('local'));await q.flush(d);
  const before=await f.storage.read(a,d);
  readMode='wrong';await assert.rejects(q.prepareConflict(d));readMode='missing';await assert.rejects(q.prepareConflict(d));
  assert.deepEqual(await f.storage.read(a,d),before);readMode='good';
  const canceled=await q.prepareConflict(d);q.cancelConflict(canceled.handle);await assert.rejects(confirmed(q,canceled));
  const switched=await q.prepareConflict(d);f.setSession({subject:b,generation:2});await assert.rejects(confirmed(q,switched));
  assert.deepEqual(await f.storage.deckIds(b),[]);assert.deepEqual(await f.storage.read(a,d),before);
  f.setSession({subject:a,generation:3});
  const stale=await q.prepareConflict(d);await f.storage.change(a,d,row=>({...row,readTicket:id(999)}));
  await assert.rejects(confirmed(q,stale),/Conflict changed/);
  const [one,two]=await Promise.all([q.prepareConflict(d),f.create().prepareConflict(d)]);
  const another=f.create(); // use the exact owner of the second review below
  const second=await another.prepareConflict(d);
  const firstResult=await confirmed(q,one);
  await assert.rejects(confirmed(another,second),/Conflict changed/);
  await assert.rejects(confirmed(q,two)); // handles cannot be used across resolver instances
  assert.equal(firstResult.copies.length,1);assert.equal((await f.storage.deckIds(a)).length,2);
});
test('confirmed tombstone keeps original deleted; pending save moves to a new private ID only after review',async()=>{
  const f=fixture(async i=>conflict(i),(scope,deckId)=>({...scope,deckId,snapshot:null}));
  const q=f.create();await q.enqueue(d,r1,intent('offline edit'));await q.flush(d);
  await f.storage.change(a,d,row=>({...row,remoteTombstone:{deck_id:d,revision:r9,deleted_at:ts}}));
  const review=await q.prepareConflict(d);assert.equal(review.cloud.kind,'deleted');
  const result=await confirmed(q,review);const source=await f.storage.read(a,d);const local=await f.storage.read(a,result.copies[0]);
  assert.equal(source.remoteTombstone.revision,r9);assert.equal(source.pending,null);
  assert.equal(local.pending.intent.snapshot.name,'offline edit');assert.equal(local.pending.baseRevision,null);
  await assert.rejects(q.enqueue(d,r9,intent('resurrection')));
});
test('explicit review cancels conflicting deletion without deleting cloud or dropping an earlier unsent save',async()=>{
  const f=fixture(async i=>conflict(i),(scope,deckId)=>remote(scope,deckId));
  const q=f.create();await q.enqueue(d,r1,intent('unsent edit'));await q.enqueue(d,r1,{kind:'delete'});await q.flush(d);
  const review=await q.prepareConflict(d);assert.equal(review.cancelsDeletion,true);
  const result=await confirmed(q,review);assert.equal(result.copies.length,1);
  assert.equal((await f.storage.read(a,d)).cachedSnapshot.deck.name,'other device');
  assert.equal((await f.storage.read(a,result.copies[0])).pending.intent.snapshot.name,'unsent edit');
});
test('conflicting restore can be requeued against fresh private target; never overwrite occupied cloud ID',async()=>{
  const f=fixture(async i=>conflict(i),(scope,deckId)=>remote(scope,deckId));
  const q=f.create(),restore={kind:'restore',sourceDeckId:id(800),restoreRevision:r1};
  await q.enqueue(d,null,restore);await q.flush(d);
  const review=await q.prepareConflict(d);assert.deepEqual(review.local,[{kind:'restore'}]);
  const result=await confirmed(q,review);
  assert.deepEqual((await f.storage.read(a,result.copies[0])).pending.intent,restore);
  assert.equal((await f.storage.read(a,d)).cachedSnapshot.deck.name,'other device');
});

const fullDeck=()=>{const p=intent('Complete');
  p.snapshot.cards[0].qty=99;
  p.snapshot.cards.push({...p.snapshot.cards[0],name:'King',qty:1,commander:true});
  return p;
};
function withAnalysis(p,at=1){
  const copy=structuredClone(p);
  copy.snapshot.details={version:1,native:{runs:[{manual:true,from:'engine',incomplete:false,count:100,at,score:70,engine:{score:70}}]}};
  return copy;
}
const cloudReadback=(f,revision)=>f.storage.change(a,d,row=>{
  row.lastApplied=null;row.cachedSnapshot={revision};return row;
});
test('analysis marker is dark by default; ordinary save and imported analysis never create one',async()=>{
  const prior=fullDeck(),analyzed=withAnalysis(prior);
  for(const [enabled,explicit,base] of [[false,true,r1],[true,false,r1],[true,true,null]]){
    const f=fixture(async input=>applied(input),undefined,enabled);const q=f.create();
    if(base)await f.storage.change(a,d,()=>({subject:a,deckId:d,revision:r1,pending:null,next:null,conflict:null,
      lastApplied:{revision:r1,intent:prior}}));
    await q.enqueue(d,base,analyzed,{analysisCompleted:explicit,expectedContent:base?prior.snapshot:null});
    await q.flush(d);assert.equal((await f.storage.read(a,d)).analysisDelivery,undefined);
  }
});
test('exact analysis waits for applied receipt AND confirmed cloud readback; same revision survives failure and restart',async()=>{
  const prior=fullDeck(),analyzed=withAnalysis(prior),sent=[],published=[];
  const f=fixture(async input=>{sent.push(input.mutation);return applied(input);},undefined,true);
  await f.storage.change(a,d,()=>({subject:a,deckId:d,revision:r1,pending:null,next:null,conflict:null,lastApplied:{revision:r1,intent:prior}}));
  const q=f.create();
  await q.enqueue(d,r1,analyzed,{analysisCompleted:true,expectedContent:prior.snapshot});
  const deliver=async input=>{published.push([input.deckId,input.revision]);return {status:'published'};};
  await q.flushAnalyzedPublications(deliver);assert.equal(published.length,0);
  await q.flush(d);
  assert.deepEqual(Object.keys(sent[0]).sort(),['baseRevision','id','intent']);
  assert.deepEqual((await f.storage.read(a,d)).analysisDelivery,{revision:r2,mutationId:sent[0].id});
  await q.flushAnalyzedPublications(deliver);assert.equal(published.length,0);
  await cloudReadback(f,r2);
  await q.flushAnalyzedPublications(async input=>{published.push([input.deckId,input.revision]);throw Error('network');});
  assert.ok((await f.storage.read(a,d)).analysisDelivery);
  await f.create().flushAnalyzedPublications(async input=>{published.push([input.deckId,input.revision]);return {status:'retry-required',reason:'publication-not-confirmed'};});
  assert.ok((await f.storage.read(a,d)).analysisDelivery);
  await f.create().flushAnalyzedPublications(deliver);
  assert.deepEqual(published,[[d,r2],[d,r2],[d,r2]]);
  assert.equal((await f.storage.read(a,d)).analysisDelivery,undefined);
  await q.flushAnalyzedPublications(deliver);assert.equal(published.length,3);
});
test('a newer edit, conflict, deletion or remote revision never republishes a stale analysis',async()=>{
  for(const mode of ['queued edit','remote change','conflict','delete']){
    const prior=fullDeck(),analyzed=withAnalysis(prior);
    const f=fixture(async input=>mode==='conflict'?({...applied(input,r9),status:'conflict'}):applied(input),undefined,true);
    await f.storage.change(a,d,()=>({subject:a,deckId:d,revision:r1,pending:null,next:null,conflict:null,lastApplied:{revision:r1,intent:prior}}));
    const q=f.create();await q.enqueue(d,r1,analyzed,{analysisCompleted:true,expectedContent:prior.snapshot});
    if(mode==='queued edit')await q.enqueue(d,r1,{...analyzed,snapshot:{...analyzed.snapshot,name:'newer'}});
    await q.flush(d);
    if(mode==='remote change')await f.storage.change(a,d,row=>{row.revision=r9;row.lastApplied=null;row.cachedSnapshot={revision:r9};return row;});
    if(mode==='delete')await q.enqueue(d,r2,{kind:'delete'});
    await q.flushAnalyzedPublications(()=>assert.fail('stale completion dispatched'));
    assert.equal((await f.storage.read(a,d)).analysisDelivery,undefined);
  }
});
test('queued reanalysis uses the acknowledged new revision, never the prior save revision',async()=>{
  const prior=fullDeck(),analyzed=withAnalysis(prior,2),sent=[];
  const f=fixture(async input=>{sent.push(input);return applied(input,String(sent.length+1).repeat(64));},undefined,true);
  const q=f.create();
  await q.enqueue(d,null,prior);
  await q.enqueue(d,null,analyzed,{expectedContent:prior.snapshot,analysisCompleted:true});
  await q.flush(d);assert.equal((await f.storage.read(a,d)).analysisDelivery,undefined);
  await q.flush(d);assert.equal((await f.storage.read(a,d)).analysisDelivery.revision,'3'.repeat(64));
  await cloudReadback(f,'3'.repeat(64));
  await q.flushAnalyzedPublications(async x=>{assert.equal(x.revision,'3'.repeat(64));return {status:'not-published',reason:'public-intent-absent'};});
  assert.equal((await f.storage.read(a,d)).analysisDelivery,undefined);
});
test('account switch during delivery cannot acknowledge old or new account marker',async()=>{
  const prior=fullDeck(),analyzed=withAnalysis(prior);
  const f=fixture(async input=>applied(input),undefined,true);
  await f.storage.change(a,d,()=>({subject:a,deckId:d,revision:r1,pending:null,next:null,conflict:null,lastApplied:{revision:r1,intent:prior}}));
  const q=f.create();await q.enqueue(d,r1,analyzed,{analysisCompleted:true,expectedContent:prior.snapshot});
  await q.flush(d);await cloudReadback(f,r2);
  let resolve,entered;const waiting=new Promise(r=>entered=r);
  const pending=q.flushAnalyzedPublications(()=>new Promise(r=>{resolve=r;entered();}));await waiting;
  f.setSession({subject:b,generation:2});resolve({status:'published'});await pending;
  assert.ok((await f.storage.read(a,d)).analysisDelivery);
  assert.equal(await f.storage.read(b,d),null);
  await q.flushAnalyzedPublications(()=>assert.fail('another account delivery'));
});

test('disclosed creation persists exact intent for retry and pause, never inherits into edits or legacy saves',async()=>{
 const attempts=[];
 const f=fixture(async input=>{attempts.push(input.mutation);if(attempts.length===1)throw Error('lost');return applied(input,attempts.length===2?r2:r9);},null,true,true);
 const x=f.create(),choice={visibility:'public',disclosure:'public-after-analysis-v1'};
 await assert.rejects(f.create(false).enqueue(d,null,intent('disabled'),{expectedContent:null,creationVisibility:choice}),/Invalid disclosed/);
 await x.enqueue(d,null,intent('new'),{expectedContent:null,creationVisibility:choice});
 choice.visibility='private';
 assert.equal((await x.flush(d)).state,'queued');
 assert.equal((await f.create(false).flush(d)).state,'queued');assert.equal(attempts.length,1);
 await x.enqueue(d,null,intent('edit'));
 await assert.rejects(x.enqueue(d,null,intent('invalid'),{expectedContent:null,creationVisibility:choice}),/Creation requires a new deck/);
 assert.equal((await f.create().flush(d)).state,'queued');
 assert.deepEqual(attempts[0],attempts[1]);assert.equal(attempts[0].creationVisibility.visibility,'public');
 assert.equal((await x.flush(d)).state,'synced');assert.equal(attempts[2].baseRevision,r2);assert(!Object.hasOwn(attempts[2],'creationVisibility'));
 await x.enqueue(id(7),null,intent('legacy',id(7)),{expectedContent:null});assert(!Object.hasOwn((await f.storage.read(a,id(7))).pending,'creationVisibility'));
 await assert.rejects(x.enqueue(id(8),null,{kind:'restore',sourceDeckId:d,restoreRevision:r2},{expectedContent:null,creationVisibility:choice}),/Invalid disclosed/);
});

test('verified transport forwards the creation envelope only for exact fresh save, without mutating canonical intent',async()=>{
 const {createVerifiedDeckTransport}=await import('../account-sync/verified-transport.mjs');
 const session={subject:a,generation:1},sent=[];
 const sender=createVerifiedDeckTransport({enabled:true,brokerURL:'https://broker.example',appOrigin:'https://app.example',currentScope:()=>session,
  verifiedSession:async()=>({access:'a'.repeat(43),device:'b'.repeat(43)}),sameSession:()=>true,
  transport:async(url,opts)=>{const body=JSON.parse(opts.body);sent.push(body);return Response.json({subject:a,deckId:d,mutationId:body.mutationId,status:'applied',revision:r2});}});
 const mutation={id:id(10),baseRevision:null,intent:intent('new'),creationVisibility:{visibility:'private',disclosure:'public-after-analysis-v1'}};
 await sender({session,deckId:d,mutation,isCurrent:()=>true});
 assert.deepEqual(sent[0].intent.creationVisibility,mutation.creationVisibility);
 assert(!Object.hasOwn(mutation.intent,'creationVisibility'));
 await assert.rejects(sender({session,deckId:d,mutation:{...mutation,baseRevision:r1},isCurrent:()=>true}),e=>e.status===400);
 await assert.rejects(sender({session,deckId:d,mutation:{...mutation,intent:{...mutation.intent,creationVisibility:mutation.creationVisibility}},isCurrent:()=>true}),e=>e.status===400);
 assert.equal(sent.length,1);
});
