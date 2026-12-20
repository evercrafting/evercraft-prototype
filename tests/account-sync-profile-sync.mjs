import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountProfileSync} from '../account-sync/profile-sync.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),r=n=>n.toString(16).padStart(64,'0');
const initial={name:'Fixture',handle:'fixture',bio:'old',theme:'teal',discoverable:false,acceptsRequests:true};
function fixture(){
  let scope={subject:A,generation:1},offline=false,quota=false,lost=false,next=10,rev=2,hold;
  const rows=new Map(),remote=new Map([[A,{revision:r(1),profile:structuredClone(initial)}],[B,{revision:r(1),profile:{...initial,name:'Other'}}]]);
  const receipts=new Map(),calls=[];
  const storage={read:async s=>structuredClone(rows.get(s)??null),change:async(s,fn)=>{
    const row=fn(structuredClone(rows.get(s)??null));if(quota)throw Error('quota');rows.set(s,structuredClone(row));return structuredClone(row);
  }};
  const controller=()=>createAccountProfileSync({enabled:true,currentScope:()=>scope,storage,newId:()=>id(next++),
    readProfile:async()=>{const s={...scope},data=structuredClone(remote.get(s.subject));if(offline)throw Error('offline');if(hold)await hold;return {...s,...data,isCurrent:()=>s.subject===scope.subject&&s.generation===scope.generation};},
    send:async({session,mutation})=>{
      calls.push(structuredClone(mutation));if(offline)throw Error('offline');
      let receipt=receipts.get(mutation.id);
      if(!receipt){const existing=remote.get(session.subject),applied=existing.revision===mutation.baseRevision;
        receipt={subject:session.subject,mutationId:mutation.id,status:applied?'applied':'conflict',revision:applied?r(rev++):existing.revision};
        if(applied)remote.set(session.subject,{revision:receipt.revision,profile:structuredClone(mutation.profile)});receipts.set(mutation.id,receipt);
      }
      if(lost){lost=false;throw Error('lost receipt');}return structuredClone(receipt);
    }});
  return {controller,rows,remote,calls,offline:v=>offline=v,quota:v=>quota=v,lost:v=>lost=v,
    other:()=>scope={subject:B,generation:2},hold:v=>hold=v,changeCloud:fields=>remote.set(A,{revision:r(rev++),profile:{...remote.get(A).profile,...fields}})};
}
test('profile survives offline controller restart and replays one identical receipt after lost acknowledgement',async()=>{
  const f=fixture();let c=f.controller();assert.equal((await c.wake()).state,'checked');
  f.offline(true);const edit=await c.beginEdit();assert.equal((await c.save(edit.handle,{...edit.profile,bio:'new',discoverable:true})).state,'queued');
  await c.wake();const pending=f.rows.get(A).pending;c.dispose();
  c=f.controller();assert.equal((await c.readCached()).profile.bio,'new');assert.equal(f.remote.get(A).profile.bio,'old');
  f.offline(false);f.lost(true);assert.equal((await c.wake()).state,'unavailable');
  assert.deepEqual(f.rows.get(A).pending,pending);assert.equal(f.remote.get(A).profile.bio,'new');
  assert.equal((await c.wake()).state,'checked');assert.deepEqual(f.calls.at(-1),pending);assert.equal(f.rows.get(A).pending,null);
  f.other();assert.equal((await c.readCached()).profile,null);await c.wake();assert.equal((await c.readCached()).profile.name,'Other');
});
test('review preserves unedited cloud fields and only applies explicitly changed local fields',async()=>{
  const f=fixture(),c=f.controller();await c.wake();f.offline(true);
  const edit=await c.beginEdit();await c.save(edit.handle,{...edit.profile,bio:'my bio'});await c.wake();
  f.changeCloud({name:'Cloud name',acceptsRequests:false});f.offline(false);assert.equal((await c.wake()).state,'conflict');
  const review=await c.prepareConflict();assert.equal(review.local.bio,'my bio');assert.equal(review.cloud.name,'Cloud name');
  const result=await c.confirmConflict(review.handle,'keep-local');assert.deepEqual(result.profile,{...initial,bio:'my bio',name:'Cloud name',acceptsRequests:false});
  await c.wake();assert.deepEqual(f.remote.get(A).profile,result.profile);
});
test('quota failure preserves draft and no write; old account handles and late reads are fenced',async()=>{
  const f=fixture(),c=f.controller();await c.wake();const edit=await c.beginEdit();
  f.quota(true);await assert.rejects(c.save(edit.handle,{...edit.profile,bio:'new'}));assert.equal(f.calls.length,0);
  f.quota(false);let release;f.hold(new Promise(resolve=>release=resolve));const reading=c.wake();await new Promise(resolve=>setImmediate(resolve));f.other();release();assert.equal((await reading).state,'account-changed');
  await assert.rejects(c.save(edit.handle,{...edit.profile,bio:'new'}));assert.equal(f.calls.length,0);
  await c.wake();assert.equal((await c.readCached()).profile.name,'Other');
});
