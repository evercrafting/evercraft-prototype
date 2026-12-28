import test from 'node:test';
import assert from 'node:assert/strict';
import {createInstalledSocialProfileWriter} from '../account-sync/profile-sync.mjs';
import {commitVerifiedSocialProfile} from '../installed-social/installed-ui/profile-account-avatar.mjs';

const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const old={name:'Verified player',handle:'player_one',bio:'About me',theme:'teal',discoverable:true,acceptsRequests:true};
const desired={...old,acceptsRequests:false};
function fixture({state='checked',before=old,after=desired,editState='cached',afterState='checked',switchAt}={}){
  let scope={subject:A,generation:1},wakes=0,saves=0,cancels=0;
  const handle={};
  const profile={
    async wake(){wakes++;if(switchAt==='wake'&&wakes===1)scope={subject:B,generation:2};return {state:wakes===1?state:afterState};},
    async beginEdit(){return {...scope,state:editState,profile:before,handle};},
    async save(h,value){assert.equal(h,handle);assert.deepEqual(value,desired);saves++;if(switchAt==='save')scope={subject:B,generation:2};return {subject:A,generation:1,state:'queued'};},
    async readCached(){return {...scope,state:'cached',profile:after};},
    cancel(h){assert.equal(h,handle);cancels++;}
  };
  return {write:createInstalledSocialProfileWriter({currentScope:()=>scope,profile}),counts:()=>({wakes,saves,cancels})};
}
const call=(fixture,overrides={})=>fixture.write({subject:A,previous:old,desired,live:()=>true,...overrides});
test('ordinary Social privacy edits use the exact canonical handle and confirmed readback',async()=>{
  const f=fixture();assert.equal(await call(f),true);assert.deepEqual(f.counts(),{wakes:2,saves:1,cancels:1});
});
test('stale or unconfirmed profile, rejected pending intent and wrong actor never write',async()=>{
  for(const f of [fixture({state:'unavailable'}),fixture({before:{...old,bio:'Remote edit'}}),fixture({editState:'rejected'}),fixture({switchAt:'wake'})]){
    await assert.rejects(call(f));assert.equal(f.counts().saves,0);
  }
  const f=fixture();await assert.rejects(call(f,{subject:B}));assert.equal(f.counts().wakes,0);
});
test('a durable local receipt is not a confirmed Social save',async()=>{
  for(const f of [fixture({afterState:'queued'}),fixture({after:old}),fixture({switchAt:'save'})]){
    await assert.rejects(call(f));assert.equal(f.counts().saves,1);
  }
});
test('legacy Social UI uses the canonical bridge when present and never falls back on an error',async()=>{
  const data={id:A,relationship:'self',display_name:old.name,handle:old.handle,bio:old.bio,theme:old.theme,discoverable:true,accepts_requests:true};
  const settings={operation:'profile',name:old.name,handle:old.handle,bio:old.bio,theme:old.theme,discoverable:true,requests:false};
  let writes=0,reads=0,bridge=0;
  const api=async(path,body)=>{if(body)writes++;else reads++;return {data:{...data,accepts_requests:false}};};
  const args={api,data,settings,live:()=>true};
  assert.equal(await commitVerifiedSocialProfile({...args,accountWriter:async input=>{bridge++;assert.equal(input.subject,A);assert.deepEqual(input.previous,old);assert.deepEqual(input.desired,desired);return true;}}),true);
  assert.deepEqual({writes,reads,bridge},{writes:0,reads:1,bridge:1});
  await assert.rejects(commitVerifiedSocialProfile({...args,accountWriter:async()=>{throw Error('unavailable');}}));assert.equal(writes,0);
  assert.equal(await commitVerifiedSocialProfile(args),true);assert.equal(writes,1);
});
test('first-time onboarding can correct only its rejected username draft on the exact verified revision',async()=>{
  const previous={...old,handle:null},wanted={...previous,handle:'available_name',discoverable:false};
  const scope={subject:A,generation:1},revision='a'.repeat(64),handle={};
  let wakes=0,saves=0,draft={...previous,handle:'taken_name',discoverable:false};
  const profile={
    async wake(){return {state:++wakes===1?'rejected':'checked'};},
    async beginEdit(){return {...scope,revision,state:'rejected',rejectedValue:'taken_name',profile:draft,handle};},
    async save(h,value){assert.equal(h,handle);assert.deepEqual(value,wanted);saves++;return {...scope,state:'queued'};},
    async readCached(){return {...scope,revision:'b'.repeat(64),state:'cached',profile:wanted};},
    cancel(){}
  };
  const writer=createInstalledSocialProfileWriter({currentScope:()=>scope,profile,readVerified:async()=>({...scope,revision,profile:previous,isCurrent:()=>true})});
  const request={subject:A,previous,desired:wanted,onboarding:true};
  assert.equal(await writer(request),true);assert.equal(saves,1);
  wakes=0;draft={...draft,bio:'Unrelated rejected edit'};await assert.rejects(writer(request));assert.equal(saves,1);
  wakes=0;draft={...previous,handle:'taken_name'};await assert.rejects(writer({...request,desired:{...wanted,handle:'taken_name'}}),e=>e.status===409);assert.equal(saves,1);
});
