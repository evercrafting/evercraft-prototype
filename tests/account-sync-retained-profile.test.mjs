import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountReleaseAdmission} from '../account-sync/release-admission.mjs';
import {createInstalledSocialProfileWriter} from '../account-sync/profile-sync.mjs';

const A={subject:'45454545-4545-4545-8545-454545454545',generation:1};
const B={subject:'56565656-5656-4565-8565-565656565656',generation:2};
const previous={name:'QA Owner',bio:'',handle:'qa_owner',theme:'teal',discoverable:false,acceptsRequests:true};
const desired={...previous,acceptsRequests:false};
const request={subject:A.subject,previous,desired,live:()=>true};
function fixture(){
  let current=A,mode='canonical',now=0,guard,writes=0,closes=0,release;
  const port=createAccountReleaseAdmission({currentScope:()=>current,now:()=>now,deviceLibraryState:()=> 'present',
    readMode:async()=>({data:{subject:current.subject,data:{mode}},isCurrent:()=>true}),
    activate:()=>assert.fail('Deck shell must remain unmounted'),
    retain:async(scope,isCurrent)=>{
      assert.deepEqual(scope,A);guard=isCurrent;
      return {async writeSocialProfile(input){
        assert.equal(input.subject,A.subject);assert.deepEqual(input.desired,desired);
        assert(input.live());writes++;
        if(release)await release;return input.live();
      },close(){closes++;}};
    }});
  return {port,setScope:value=>current=value,setMode:value=>mode=value,advance:()=>now+=60001,hold:p=>release=p,
    guard:()=>guard(),counts:()=>({writes,closes})};
}
test('retained canonical profile writes use the verified independent port, never activate device decks',async()=>{
  const f=fixture();await f.port.check();
  assert.equal(f.port.deviceWritable(),true);
  assert.equal(await f.port.profileWriter()(request),true);
  assert.equal(await f.port.profileWriter()({...request,subject:B.subject}),false);
  assert.equal(await f.port.profileWriter()({...request,live:()=>false}),false);
  assert.deepEqual(f.counts(),{writes:1,closes:0});
  f.advance();assert.equal(f.guard(),false);
  assert.equal(await f.port.profileWriter()(request),true); // fresh canonical lease
  f.setMode('paused');assert.equal(await f.port.profileWriter()(request),false);
  assert.deepEqual(f.counts(),{writes:2,closes:1});
});
test('an in-flight retained profile save cannot confirm after sign-out/account switch',async()=>{
  const f=fixture();await f.port.check();
  let resolve;f.hold(new Promise(r=>resolve=r));
  const save=f.port.profileWriter()(request);
  while(f.counts().writes===0)await new Promise(r=>setImmediate(r));
  f.setScope(B);await f.port.check();resolve();
  assert.equal(await save,false);assert.deepEqual(f.counts(),{writes:1,closes:1});
});
test('an already-applied retry confirms only the exact full canonical desired profile',async()=>{
  let latest=desired,cancels=0;
  const handle={};
  const profile={wake:async()=>({state:'checked'}),beginEdit:async()=>({...A,state:'cached',handle,profile:latest}),
    save:()=>assert.fail('already applied mutation must not be duplicated'),cancel(h){assert.equal(h,handle);cancels++;}};
  const write=createInstalledSocialProfileWriter({currentScope:()=>A,profile});
  assert.equal(await write(request),true);
  latest={...desired,bio:'Different remote change'};
  await assert.rejects(write(request));
  assert.equal(cancels,2);
});
