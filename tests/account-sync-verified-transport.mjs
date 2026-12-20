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

test('profile CAS sends only the immutable exact revisioned profile and reuses the enrolled device proof',async()=>{
  const profile={name:'Fixture',handle:'fixture',bio:'private',theme:'teal',discoverable:false,acceptsRequests:true};
  const mutation={id:id(8),baseRevision:'a'.repeat(64),profile};
  const receipt={subject:scope.subject,mutationId:mutation.id,status:'applied',revision:'b'.repeat(64)};
  let grant;const calls=[];
  const f=fixture({verifiedSession:()=>new Promise(r=>grant=r),transport:async(...args)=>{calls.push(args);return Response.json(receipt);}});
  const sending=f.send.profile({session:scope,mutation,isCurrent:()=>true});
  mutation.profile.bio='changed during renewal';grant(device);
  assert.deepEqual(await sending,receipt);
  assert.deepEqual(JSON.parse(calls[0][1].body),{subject:scope.subject,mutationId:id(8),baseRevision:'a'.repeat(64),profile:{...profile,bio:'private'}});
  assert.equal(calls[0][1].headers['X-EverCraft-Device'],device.device);
  const input={session:scope,mutation,isCurrent:()=>true};
  for(const bad of [{...mutation,baseRevision:null},{...mutation,profile:{...profile,token:'secret'}},
    {...mutation,profile:{...profile,name:'email@example.invalid'}},{...mutation,profile:{...profile,bio:' trailing'}},
    {...mutation,profile:{...profile,discoverable:'false'}},{...mutation,extra:true}])
    await assert.rejects(f.send.profile({...input,mutation:bad}));
  assert.equal(calls.length,1);
  await assert.rejects(fixture({enabled:false}).send.profile(input));
  for(const bad of [{...receipt,subject:id(99)},{...receipt,profile},{...receipt,revision:null},{...receipt,revision:mutation.baseRevision}])
    await assert.rejects(fixture({transport:async()=>Response.json(bad)}).send.profile(input));
  assert.deepEqual(await fixture({transport:async()=>Response.json({...receipt,status:'conflict'})}).send.profile(input),{...receipt,status:'conflict'});
  const rejected={...receipt,status:'username_taken',revision:mutation.baseRevision};
  assert.deepEqual(await fixture({transport:async()=>Response.json(rejected)}).send.profile(input),rejected);
  for(const bad of [{...rejected,subject:id(99)},{...rejected,mutationId:id(99)},{...rejected,revision:receipt.revision},{...rejected,owner:id(99)}])
    await assert.rejects(fixture({transport:async()=>Response.json(bad)}).send.profile(input));
  await assert.rejects(fixture({transport:async()=>Response.json(rejected)}).send.profile({...input,mutation:{...mutation,profile:{...profile,handle:null}}}));
  let finish;const late=fixture({transport:()=>new Promise(r=>finish=r)});
  const pending=late.send.profile(input);await Promise.resolve();late.switchScope({...scope,generation:3});finish(Response.json(receipt));
  await assert.rejects(pending);
});

test('offline shell pins each static account-sync dependency and rejects unknown integrity-pinned modules',async()=>{
  const {readFile,readdir}=await import('node:fs/promises'),{createHash}=await import('node:crypto'),{runInNewContext}=await import('node:vm');
  const root=new URL('../',import.meta.url),source=await readFile(new URL('sw.js',root),'utf8');
  const {assets,integrity}=runInNewContext(source+'\n({assets:Array.from(SHELL),integrity:SHELL_INTEGRITY})',{self:{addEventListener(){}}});
  const modules=(await readdir(new URL('account-sync/',root))).filter(n=>n.endsWith('.mjs')).map(n=>'account-sync/'+n).sort();
  assert.deepEqual(Array.from(assets.filter(n=>n.startsWith('account-sync/'))).sort(),modules);
  for(const pin of [...modules,...assets.filter(n=>n.startsWith('installed-social/pages-client.mjs?'))]){
    const bytes=await readFile(new URL(pin.split('?')[0],root));
    assert.equal(integrity[pin],'sha256-'+createHash('sha256').update(bytes).digest('base64'));
  }
  assert.match(source,/pinnedAccountSync[^\n]+test\(scopedStatic\)/);
  assert.match(source,/pinnedCommanderPolicy\|\|pinnedAccountSync\)\&\&!SHELL_INTEGRITY\[scopedStatic\]/);
  assert.match(source,/pinnedCommanderPolicy\|\|pinnedAccountSync\?\{integrity:SHELL_INTEGRITY\[scopedStatic\]\}/);
  // Static modules only; no user API responses, identifiers or account bytes
  // belong in the shell manifest or runtime cache.
  assert.ok(!assets.some(n=>n.includes('/account/decks')||n.includes('/account/social/action')));
  assert.match(source,/request\.method!=='GET'\|\|request\.cache==="no-store"\|\|request\.headers\?\.has\("authorization"\)/);
});


test('classic bootstrap digest, manifest URL and service-worker root/index pins refer to exact bytes',async()=>{
  const {readFile}=await import('node:fs/promises'),{createHash}=await import('node:crypto'),{runInNewContext}=await import('node:vm');
  const root=new URL('../',import.meta.url);
  const index=await readFile(new URL('index.html',root),'utf8');
  const scriptManifest=JSON.parse(index.match(/<script type="application\/json" id="ec5-classic-scripts">([\s\S]*?)<\/script>/)[1]);
  const app=scriptManifest.filter(x=>x.startsWith('app.js?v=5.0.release-'));
  assert.equal(app.length,1);
  const appBytes=await readFile(new URL('app.js',root));
  assert.equal(app[0].match(/release-([a-f0-9]{64})-diagnostics1/)[1],createHash('sha256').update(appBytes).digest('hex'));
  const sw=await readFile(new URL('sw.js',root),'utf8'),{assets,integrity}=runInNewContext(sw+'\n({assets:Array.from(SHELL),integrity:SHELL_INTEGRITY})',{self:{addEventListener(){}}});
  assert.deepEqual(Array.from(assets.filter(x=>x.startsWith('app.js?v='))),app);
  const hash=value=>'sha256-'+createHash('sha256').update(value).digest('base64');
  assert.equal(integrity[app[0]],hash(appBytes));
  assert.equal(integrity['./'],hash(index));
  assert.equal(integrity['index.html'],hash(index));
});
