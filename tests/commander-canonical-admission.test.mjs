import test from 'node:test';
import assert from 'node:assert/strict';
import {connectInstalledCommunityLifecycle} from '../commander-intelligence/community-installed-host.mjs';
const SUBJECT='00000000-0000-4000-8000-000000000001';
const GENERATION='00000000-0000-4000-8000-000000000002';
const DECK='00000000-0000-4000-8000-000000000003';
const bad='00000000-0000--4000--8000-000000000001';
function make({member=false,subject=SUBJECT,generation=GENERATION}={}){
  const window=new EventTarget(),doc=new EventTarget(),app=new EventTarget();
  let observed=0,contexts=[],ownerCalls=[];
  window.location={hash:'#/cards/commanders'};
  window.document=doc;doc.hidden=false;doc.getElementById=id=>id==='app'?app:null;
  app.querySelector=()=>null; // real host initializes; no DOM route slot needed for identity preflight
  window.MutationObserver=class{observe(node){assert.equal(node,app);observed++;}disconnect(){}};
  const account={snapshot:()=>({state:member?'signed-in':'signed-out',generation:1}),
    syncScope:()=>member?{subject,generation:1}:null,localAccess:()=>!member};
  const pagesClient={communityDeckClient:async({enabled,currentContext})=>{
    assert.equal(enabled,true);contexts.push(currentContext());
    return {admission:async()=>({status:'admitted',generation,policyVersion:'verified-policy'}),
      preparePublication:async id=>{ownerCalls.push(id);return {active:false,version:0}}};
  }};
  const lifecycle=connectInstalledCommunityLifecycle({window,account,pagesClient});
  return {lifecycle,contexts,ownerCalls,observed:()=>observed,settle:()=>new Promise(setImmediate)};
}
test('real ordinary guest accepts canonical broker admission generation',async()=>{
  const f=make();try{await f.settle();assert.equal(f.contexts.length,1);assert.equal(f.contexts[0].state,'guest');assert.equal(f.observed(),1);}finally{f.lifecycle.dispose();}
});
test('real ordinary member admits canonical subject and can prepare canonical deck',async()=>{
  const f=make({member:true});try{await f.settle();assert.equal(f.contexts[0]?.subject,SUBJECT);assert.equal(f.observed(),1);await f.lifecycle.prepareOwner(DECK);assert.deepEqual(f.ownerCalls,[DECK]);}finally{f.lifecycle.dispose();}
});
test('malformed doubled-hyphen broker generation cannot create host',async()=>{
  const f=make({generation:bad});try{await f.settle();assert.equal(f.observed(),0);}finally{f.lifecycle.dispose();}
});
test('malformed doubled-hyphen ordinary member subject cannot request or prepare',async()=>{
  const f=make({member:true,subject:bad});try{await f.settle();assert.equal(f.contexts.length,0);await assert.rejects(()=>f.lifecycle.prepareOwner(DECK));}finally{f.lifecycle.dispose();}
});
