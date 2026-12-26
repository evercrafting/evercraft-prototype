import test from 'node:test';
import assert from 'node:assert/strict';
import {createGuestAdoption} from '../account-sync/guest-adoption.mjs';
import {createAccountOutbox} from '../account-sync/outbox.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),P=id(10);
const deck=(name='Private device deck')=>({id:'guest-local',name,kind:'built',cmd:[],cards:{plains:30},
  pr:{plains:{id:P,set:'abc',cn:'42',finish:'foil'}},notes:[{text:'private note'}],plan:'tokens',planOk:true,
  visibility:'link',audiences:{friends:true,pods:['not copied'],discover:true},status:'draft',opened:13,unresolved:[]});
const resolveCard=(slug,chosen)=>slug==='plains'?{name:'Plains',printingId:chosen.id,setCode:chosen.set,collectorNumber:chosen.cn,finish:chosen.finish}:null;
function fixture(){
  let scope={subject:A,generation:1},n=30,fail=false;
  const sources=new Map([['guest-local',{deck:deck(),pinned:true}]]),rows=new Map();
  const storage={async change(s,d,mutate){const key=s+d,row=mutate(structuredClone(rows.get(key)??null));
    if(fail)throw Error('quota');rows.set(key,structuredClone(row));return structuredClone(row);},
    async read(s,d){return structuredClone(rows.get(s+d)??null);},async deckIds(s){return [...rows.values()].filter(x=>x.subject===s).map(x=>x.deckId);}};
  const currentScope=()=>scope,newId=()=>id(n++);
  const queue=createAccountOutbox({storage,currentSession:currentScope,newId,send:async()=>{throw Error('offline');}});
  const controller=(verifyGuestCopies)=>createGuestAdoption({verifyGuestCopies,currentScope,newId,resolveCard,readGuestDeck:s=>sources.get(s),enqueueGuestCopy:queue.enqueueGuestCopy});
  return {storage,rows,sources,queue,controller,setScope:s=>scope=s,setFail:b=>fail=b};
}
const confirm=(controller,preview)=>controller.confirm({confirmationId:preview.confirmationId,choice:'copy-privately'});
test('review is read-only; explicit private copy preserves selected printing and private content, not sharing or source mutation',async()=>{
  const f=fixture(),c=f.controller(),original=structuredClone(f.sources.get('guest-local'));
  const preview=await c.prepare(['guest-local']);
  assert.equal(f.rows.size,0);assert.deepEqual(preview.decks,[{sourceId:'guest-local',name:'Private device deck',cards:30}]);
  await assert.rejects(c.confirm({confirmationId:preview.confirmationId,choice:'automatic'}));assert.equal(f.rows.size,0);
  const [{state,deckId}]=(await confirm(c,preview)).results;assert.equal(state,'queued');
  const row=await f.storage.read(A,deckId),payload=row.pending.intent.snapshot;
  assert.equal(row.pending.baseRevision,null);assert.equal(payload.cards[0].deck_id,deckId);
  assert.equal(payload.cards[0].printing_id,P);assert.equal(payload.cards[0].finish,'foil');assert.equal(payload.cards[0].qty,30);
  assert.equal(payload.details.native.notes[0].text,'private note');assert.equal(payload.details.native.planOk,true);assert.equal(payload.details.native.pinned,true);
  assert(!JSON.stringify(payload).includes('not copied'));assert(!Object.hasOwn(payload,'visibility'));
  assert.deepEqual(f.sources.get('guest-local'),original);
  await assert.rejects(confirm(c,preview));
});
test('same selected source on two tabs is one deterministic private deck and one immutable create intent',async()=>{
  const f=fixture(),one=f.controller(),two=f.controller();
  const [p,q]=await Promise.all([one.prepare(['guest-local']),two.prepare(['guest-local'])]);
  const [a,b]=await Promise.all([confirm(one,p),confirm(two,q)]);
  assert.equal(a.results[0].deckId,b.results[0].deckId);
  assert.deepEqual([a.results[0].state,b.results[0].state].sort(),['already-queued','queued']);
  assert.equal(f.rows.size,1);const row=[...f.rows.values()][0];assert.equal(row.next,null);
  f.setScope({subject:B,generation:2});const other=f.controller();
  const different=(await confirm(other,await other.prepare(['guest-local']))).results[0];
  assert.notEqual(different.deckId,row.deckId);assert.equal(f.rows.size,2);
});
test('review cannot be reused across account replacement or after a local deck edit',async()=>{
  const f=fixture(),c=f.controller(),p=await c.prepare(['guest-local']);
  f.setScope({subject:A,generation:2});await assert.rejects(confirm(c,p));assert.equal(f.rows.size,0);
  const second=await c.prepare(['guest-local']);f.sources.get('guest-local').deck.name='Changed after preview';
  await assert.rejects(confirm(c,second),/changed since review/);assert.equal(f.rows.size,0);
  f.setScope(null);await assert.rejects(c.prepare(['guest-local']));
});
test('unknown/unresolved device fields fail closed instead of silently dropping content',async()=>{
  const f=fixture(),c=f.controller();
  f.sources.get('guest-local').deck.unresolved=[{name:'Unresolved printing'}];
  await assert.rejects(c.prepare(['guest-local']),/Resolve/);assert.equal(f.rows.size,0);
  f.sources.get('guest-local').deck.unresolved=[];
  f.sources.get('guest-local').deck.unknownSavedData={value:1};
  await assert.rejects(c.prepare(['guest-local']),/Unknown device deck field/);assert.equal(f.rows.size,0);
});
test('quota failure remains unavailable; retry retains original and creates only once',async()=>{
  const f=fixture(),c=f.controller(),p=await c.prepare(['guest-local']);
  f.setFail(true);assert.equal((await confirm(c,p)).results[0].state,'unavailable');assert.equal(f.rows.size,0);
  f.setFail(false);assert.equal((await confirm(c,p)).results[0].state,'queued');assert.equal(f.rows.size,1);
  const sameCopy=f.controller(),preview=await sameCopy.prepare(['guest-local']);
  const row=[...f.rows.values()][0];
  await f.storage.change(A,row.deckId,x=>({...x,conflict:{revision:'f'.repeat(64)}}));
  assert.equal((await confirm(sameCopy,preview)).results[0].state,'conflict');assert.equal(f.rows.size,1);
});

test('activation requires an independent full-content readback and cannot be implied by queue success',async()=>{
  const f=fixture();let checked=0;
  const c=f.controller(async reviewed=>{checked++;assert.equal(reviewed[0].payload.cards[0].qty,30);return false;});
  const p=await c.prepare(['guest-local']);
  const response=await c.confirm({confirmationId:p.confirmationId,choice:'copy-privately',activate:true});
  assert.equal(response.results[0].state,'queued');assert.equal(response.verified,false);assert.equal(checked,1);
  const c2=f.controller(async reviewed=>{assert.equal(reviewed[0].deckId,response.results[0].deckId);return true;});
  const p2=await c2.prepare(['guest-local']);
  assert.equal((await c2.confirm({confirmationId:p2.confirmationId,choice:'copy-privately',activate:true})).verified,true);
  assert.equal(f.rows.size,1);
});
test('receipt cannot be activated without a readback port, and account change during readback fences activation',async()=>{
  const f=fixture(),c=f.controller(),p=await c.prepare(['guest-local']);
  await assert.rejects(c.confirm({confirmationId:p.confirmationId,choice:'copy-privately',activate:true}));
  assert.equal(f.rows.size,0);
  const c2=f.controller(async()=>{f.setScope({subject:B,generation:2});return true;});
  const p2=await c2.prepare(['guest-local']);
  await assert.rejects(c2.confirm({confirmationId:p2.confirmationId,choice:'copy-privately',activate:true}));
});
