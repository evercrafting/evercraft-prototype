import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createAccountFeatureRuntime} from '../account-sync/feature-runtime.mjs';
const A={subject:'account-A',generation:1},B={subject:'account-B',generation:2};
test('one verified account source, independent feature wake, duplicate/disabled registration',async()=>{
 let scope=A,created=0,closed=0;
 const core=createAccountFeatureRuntime({currentScope:()=>scope});
 const make=({capture,assertCurrent})=>{created++;return {wake(){const s=capture();assertCurrent(s);return {state:'checked',private:'not in summary'};},dispose(){closed++;}}};
 assert.equal(core.register({id:'collections',mode:'account',enabled:false,create:make}),null);
 core.register({id:'decks',mode:'account',enabled:true,create:make});
 core.register({id:'device-ui',mode:'device',enabled:true,create:make});
 assert.throws(()=>core.register({id:'decks',mode:'account',enabled:true,create:make}),/duplicate/);
 assert.equal(created,2);
 assert.deepEqual(await core.wakeAll(),[{id:'decks',mode:'account',state:'checked'},{id:'device-ui',mode:'device',state:'device'}]);
 assert.deepEqual(core.describe(),[{id:'decks',mode:'account'},{id:'device-ui',mode:'device'}]);
 scope=B;core.close();core.close();assert.equal(closed,2);
 assert.deepEqual(await core.wakeAll(),[]);
});
test('same-scope foreground wakes coalesce, account switches invalidate old results and failed feature cannot stop others',async()=>{
 let scope=A,release,calls=0,other=0,context;
 const core=createAccountFeatureRuntime({currentScope:()=>scope});
 core.register({id:'deck-library',mode:'account',enabled:true,create:c=>{context=c;return {wake(){calls++;if(calls===1)return new Promise(resolve=>release=resolve);return {state:'checked'};},dispose(){}}}});
 core.register({id:'broken-feature',mode:'account',enabled:true,create:()=>({wake(){throw Error('offline');},dispose(){}})});
 core.register({id:'profile',mode:'account',enabled:true,create:()=>({wake(){other++;return {state:'checked'};},dispose(){}})});
 const captured=context.capture(),first=core.wakeAll(),same=core.wake('deck-library');await Promise.resolve();assert.equal(calls,1);
 scope=B;assert.throws(()=>context.assertCurrent(captured),/unavailable/);
 const next=await core.wakeAll();assert.equal(calls,2);assert.equal(next.find(r=>r.id==='profile').state,'checked');assert.equal(next.find(r=>r.id==='broken-feature').state,'unavailable');
 release({state:'checked',content:'old-account private'});
 const old=await same;assert.equal(old.state,'account-changed');assert.equal((await first)[0].state,'account-changed');assert.ok(other>=2);
 core.close();assert.throws(()=>context.capture(),/unavailable/);
});

test('synchronous reentrant wake reuses the scheduled promise',async()=>{
 const core=createAccountFeatureRuntime({currentScope:()=>A});
 let calls=0,reentrant;
 core.register({id:'reentrant',mode:'account',enabled:true,create:()=>({
  wake(){calls++;reentrant=core.wake('reentrant');return {state:'checked'};},dispose(){}
 })});
 const first=core.wake('reentrant');
 assert.equal((await first).state,'checked');
 assert.equal(reentrant,first);assert.equal(calls,1);
});
