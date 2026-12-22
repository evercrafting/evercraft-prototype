import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandoff,initialRequest,dispatchPagesChild,validateRequest,EVENT} from './pages-recovery-handoff.mjs';
const sha=n=>n.repeat(40),hash=n=>n.repeat(64);
const lease={id:'00000000-0000-4000-8000-000000000001',kind:'recovery',fence:3};
const pins={current:sha('1'),target:sha('2'),setId:hash('1'),releaseId:'10',assetId:'11',archive:hash('2'),index:hash('3'),worker:hash('4'),tar:hash('5')};
function fixture(){
 let n=1,state={version:1,fence:3,frozen:true,holder:lease},request=initialRequest();
 const rev=()=>n.toString(16).padStart(40,'0');
 const read=()=>structuredClone({revision:rev(),state,request});
 const store={read:async()=>read(),compareAndSwap:async(expected,next)=>{if(expected!==rev())throw Error('stale handoff');request=structuredClone(next);n++;return read()}};
 return {handoff:createHandoff(store),read,setState:s=>{state=s;n++;}};
}
test('one parent, one child, exact public pins and verified result, no release side effect',async()=>{
 const f=fixture(),h=f.handoff,r=await h.request(lease,'22',pins);
 assert.deepEqual(r.pins,pins);
 await assert.rejects(h.request(lease,'22',pins),/already exists/);
 await assert.rejects(h.verified(lease,r.id),/not verified/);
 const rival=await Promise.allSettled([h.claim(lease,r.id,'31'),h.claim(lease,r.id,'32')]);
 assert.equal(rival.filter(x=>x.status==='fulfilled').length,1);
 const winner=rival.find(x=>x.status==='fulfilled').value.child,loser=winner==='31'?'32':'31';
 await assert.rejects(h.assertClaim(lease,r.id,loser),/wrong/);
 await assert.rejects(h.complete(lease,r.id,loser,hash('6')),/wrong/);
 await h.assertClaim(lease,r.id,winner);await h.complete(lease,r.id,winner,hash('6'));
 assert.equal((await h.verified(lease,r.id)).receipt,hash('6'));assert.deepEqual(f.read().state.holder,lease);
 await assert.rejects(h.claim(lease,r.id,'33'),/already claimed/);
});
test('unfrozen, stale or normal publisher holder cannot dispatch or claim',async()=>{
 const f=fixture(),h=f.handoff,r=await h.request(lease,'22',pins);
 for(const wrong of [{...lease,fence:2},{...lease,id:'00000000-0000-4000-8000-000000000002'},{...lease,kind:'normal'}])await assert.rejects(h.claim(wrong,r.id,'31'),/active frozen/);
 f.setState({version:1,fence:3,frozen:true,holder:null});
 await assert.rejects(h.claim(lease,r.id,'31'),/active frozen/);
});
test('compromised or incomplete artifact pins refuse before any write',async()=>{
 const f=fixture(),h=f.handoff;
 for(const bad of [{...pins,archive:'broken'},{...pins,target:pins.current},{...pins,releaseId:10},{...pins,untrusted:'x'}])await assert.rejects(h.request(lease,'22',bad),/pins/);
 assert.equal(f.read().request.request,null);
});
test('exact event has only opaque ID and fence; no automatic duplicate dispatch on failure',async()=>{
 const f=fixture(),h=f.handoff,r=await h.request(lease,'22',pins);let count=0;
 await dispatchPagesChild({handoff:h,lease,id:r.id,token:'fake-fixture',fetchImpl:async(url,init)=>{
  count++;assert.equal(url,'https://api.github.com/repos/evercrafting/evercraft-prototype/dispatches');
  assert.deepEqual(JSON.parse(init.body),{event_type:EVENT,client_payload:{id:r.id,fence:3}});return {status:204};
 }});assert.equal(count,1);
 await assert.rejects(dispatchPagesChild({handoff:h,lease,id:r.id,token:'fake-fixture',fetchImpl:async()=>{count++;return {status:503}}}),/not acknowledged/);
 assert.equal(count,2);assert.deepEqual(f.read().state.holder,lease);assert.equal(f.read().request.request.phase,'requested');
 await h.claim(lease,r.id,'31');
 await assert.rejects(dispatchPagesChild({handoff:h,lease,id:r.id,token:'fake-fixture',fetchImpl:()=>assert.fail('must not replay claimed dispatch')}),/already claimed/);
});
test('malformed state cannot hide an unfinished child or fake receipt',()=>{
 assert.throws(()=>validateRequest({version:1,request:{foo:true}}),/invalid/);
});
