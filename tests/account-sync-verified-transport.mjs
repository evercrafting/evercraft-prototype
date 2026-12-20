import test from 'node:test';
import assert from 'node:assert/strict';
import {createVerifiedDeckTransport} from '../account-sync/verified-transport.mjs';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scope={subject:id(1),generation:1},device={access:'a'.repeat(43),device:'b'.repeat(43)};
const input={session:scope,deckId:id(2),mutation:{id:id(3),baseRevision:'1'.repeat(64),intent:{kind:'delete'}},isCurrent:()=>true};
const receipt={subject:scope.subject,deckId:input.deckId,mutationId:input.mutation.id,status:'applied',revision:'2'.repeat(64)};
function fixture(extra={}){
  let current=scope,active=device;const calls=[];
  const send=createVerifiedDeckTransport({enabled:true,brokerURL:'https://account.example/',appOrigin:'https://joinevercraft.com',
    verifiedSession:async()=>active,sameSession:s=>active===s,currentScope:()=>current,
    transport:async(...args)=>{calls.push(args);return Response.json(receipt);},...extra});
  return {send,calls,switchScope:s=>current=s,switchDevice:d=>active=d};
}
test('default off; only secure exact dedicated route with enrolled bearer and stable ID',async()=>{
  const off=fixture({enabled:false});await assert.rejects(off.send(input));assert.equal(off.calls.length,0);
  const f=fixture();assert.deepEqual(await f.send(input),receipt);
  const [url,init]=f.calls[0];assert.equal(url.href,'https://account.example/account/decks/mutate');
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store');
  assert.equal(init.headers.Authorization,'Bearer '+device.access);assert.equal(init.headers['X-EverCraft-Device'],device.device);
  assert.deepEqual(JSON.parse(init.body),{subject:scope.subject,deckId:input.deckId,mutationId:input.mutation.id,baseRevision:input.mutation.baseRevision,intent:input.mutation.intent});
});
test('account changed during renewal never dispatches; wrong or revoked device never dispatches',async()=>{
  let finish;const f=fixture({verifiedSession:()=>new Promise(resolve=>finish=resolve)});
  const sending=f.send(input);f.switchScope({subject:id(99),generation:2});finish(device);
  await assert.rejects(sending);assert.equal(f.calls.length,0);
  const noDevice=fixture({verifiedSession:async()=>({access:device.access}),sameSession:()=>true});
  await assert.rejects(noDevice.send(input));assert.equal(noDevice.calls.length,0);
});
test('logout or device switch while request is in flight prevents acknowledgement',async()=>{
  let finish;const f=fixture({transport:()=>new Promise(resolve=>finish=resolve)});
  const sending=f.send(input);await Promise.resolve();f.switchDevice({...device});
  finish(Response.json(receipt));await assert.rejects(sending);
});
test('wrong scope/receipt and HTTP failure do not acknowledge or auto-retry',async()=>{
  for(const row of [{...receipt,subject:id(4)},{...receipt,mutationId:id(9)},{...receipt,revision:input.mutation.baseRevision}]){
    const f=fixture({transport:async()=>Response.json(row)});await assert.rejects(f.send(input));
  }
  let attempts=0;const f=fixture({transport:async()=>{attempts++;return new Response(null,{status:429});}});
  await assert.rejects(f.send(input),e=>e.status===429);assert.equal(attempts,1);
});

test('preferences share the same device transport but use a separate strict envelope',async()=>{
  const preferences={target:3,noInfinite:false,budget:20};
  const prefInput={session:scope,mutation:{id:id(8),baseRevision:null,preferences},isCurrent:()=>true};
  const answer={subject:scope.subject,mutationId:id(8),status:'applied',revision:'3'.repeat(64)};
  const calls=[];
  const f=fixture({transport:async(...args)=>{calls.push(args);return Response.json(answer);}});
  assert.deepEqual(await f.send.preferences(prefInput),answer);
  assert.equal(calls[0][0].href,'https://account.example/account/decks/mutate');
  assert.deepEqual(JSON.parse(calls[0][1].body),{subject:scope.subject,mutationId:id(8),baseRevision:null,preferences});
  assert.equal(calls[0][1].headers['X-EverCraft-Device'],device.device);
  for(const bad of [{...preferences,owner:'x'},{...preferences,budget:10},{...preferences,target:'3'}])
    await assert.rejects(f.send.preferences({...prefInput,mutation:{...prefInput.mutation,preferences:bad}}));
  assert.equal(calls.length,1);
  await assert.rejects(fixture({enabled:false}).send.preferences(prefInput));
  for(const invalid of [{...answer,subject:id(99)},{...answer,deckId:id(2)},{...answer,revision:null}])
    await assert.rejects(fixture({transport:async()=>Response.json(invalid)}).send.preferences(prefInput));
});
test('preference acknowledgement is fenced on device/account changes; a null conflict is explicit',async()=>{
  const request={session:scope,isCurrent:()=>true,mutation:{id:id(8),baseRevision:'a'.repeat(64),preferences:{target:4,noInfinite:true,budget:null}}};
  const reply={subject:scope.subject,mutationId:id(8),revision:null,status:'conflict'};
  assert.deepEqual(await fixture({transport:async()=>Response.json(reply)}).send.preferences(request),reply);
  let finish;const f=fixture({transport:()=>new Promise(resolve=>finish=resolve)});
  const sending=f.send.preferences(request);await Promise.resolve();f.switchScope({...scope,generation:3});
  finish(Response.json(reply));await assert.rejects(sending);
});
