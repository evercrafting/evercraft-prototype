import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountReleaseAdmission} from '../account-sync/release-admission.mjs';

const A={subject:'a',generation:1},B={subject:'b',generation:2};
const receipt=(scope,mode,isCurrent=()=>true)=>({data:{subject:scope.subject,data:{mode}},isCurrent});
const fixture=({mode='legacy',start=A,readMode,activate,deviceLibraryState,retain,isTransferred}={})=>{
  let scope=start,now=1,reads=0,mounts=0,writes=0,notifications=[];
  const port=createAccountReleaseAdmission({currentScope:()=>scope,now:()=>now,
    readMode:()=>{++reads;return readMode?readMode():receipt(scope,mode);},
    activate:async (...args)=>{++mounts;return activate?activate(...args):{writeSocialProfile:async()=>{++writes;return true;}};},
    notify:value=>notifications.push(value),deviceLibraryState,retain,isTransferred});
  return {port,setScope:value=>scope=value,advance:value=>now+=value,counts:()=>({reads,mounts,writes}),notifications};
};
test('guest remains local; signed-in device writes need exact renewable legacy receipt',async()=>{
  const f=fixture({start:null}),p=f.port;
  assert.equal(p.deviceWritable(),true);
  assert.equal(p.profileWriter(),undefined);
  assert.equal(await p.check(),false);assert.equal(f.counts().reads,0);
  f.setScope(A);assert.equal(p.deviceWritable(),false);
  assert.equal(await p.check(),false);assert.equal(p.deviceWritable(),true);
  assert.equal(p.profileWriter(),undefined);assert.equal(f.counts().mounts,0);
  f.advance(60001);assert.equal(p.deviceWritable(),false);
  f.setScope(B);assert.equal(p.deviceWritable(),false);
});
for(const mode of ['canonical','paused'])test(mode+' mounts exactly once and never falls back',async()=>{
  const f=fixture({mode}),p=f.port;
  assert.equal(p.deviceWritable(),false);
  const first=p.check(),second=p.check();assert.equal(first,second);
  await first;assert.equal(f.counts().mounts,1);assert.equal(await p.profileWriter()({subject:'a'}),true);
  f.setScope(B);assert.equal(p.deviceWritable(),false);
  assert.equal(await p.profileWriter()({subject:'b'}),false);
  f.setScope(null);assert.equal(p.deviceWritable(),false);
  await p.check();assert.deepEqual(f.counts(),{reads:1,mounts:1,writes:1});
});
test('old account response cannot mount or authorize switched account',async()=>{
  let resolve;const f=fixture({readMode:()=>new Promise(r=>resolve=r)}),p=f.port;
  const waiting=p.check();await Promise.resolve();f.setScope(B);
  resolve(receipt(A,'canonical'));assert.equal(await waiting,false);
  assert.equal(f.counts().mounts,0);assert.equal(p.deviceWritable(),false);
});
test('bad or unavailable response never grants device writes',async()=>{
  for(const readMode of [()=>receipt(B,'legacy'),()=>receipt(A,'legacy',()=>false),()=>receipt(A,'unknown'),
    ()=>({data:{subject:'a',data:{mode:'legacy',extra:true}},isCurrent:()=>true}),()=>{throw Error('network');}]){
    const f=fixture({readMode}),p=f.port;assert.equal(await p.check(),false);
    assert.equal(p.deviceWritable(),false);assert.equal(f.counts().mounts,0);assert.equal(f.notifications.length,1);
  }
});
test('failed initialization remains sealed even when account is signed out',async()=>{
  const f=fixture({mode:'canonical',activate:()=>{throw Error('database');}}),p=f.port;
  assert.equal(await p.check(),false);assert.equal(p.deviceWritable(),false);
  f.setScope(null);assert.equal(p.deviceWritable(),false);
  assert.equal(await p.check(),false);assert.equal(f.counts().mounts,1);
});

for(const mode of ['canonical','paused'])test(mode+' keeps preexisting device library before any mount and never admits legacy profile writes',async()=>{
  const f=fixture({mode,deviceLibraryState:()=> 'present'}),p=f.port;
  assert.equal(await p.check(),false);
  assert.equal(p.deviceWritable(),true);assert.equal(f.counts().mounts,0);
  assert.equal(await p.profileWriter()({subject:'a'}),false);assert.equal(f.counts().writes,0);
  f.advance(60001);assert.equal(p.deviceWritable(),false);
  await p.check();assert.equal(p.deviceWritable(),true);
  f.setScope(B);assert.equal(p.deviceWritable(),false);assert.equal(await p.check(),false);
  assert.equal(f.counts().mounts,0);
  f.setScope(null);assert.equal(p.deviceWritable(),false);
});
test('unreadable original storage never mounts or admits device writes',async()=>{
  for(const deviceLibraryState of [()=> 'unknown',()=>{throw Error('storage');}]){
    const f=fixture({mode:'canonical',deviceLibraryState}),p=f.port;
    assert.equal(await p.check(),false);assert.equal(p.deviceWritable(),false);
    assert.equal(f.counts().mounts,0);assert.equal(await p.profileWriter()({subject:'a'}),false);
  }
});
test('deferred document never changes projection when local list later becomes empty',async()=>{
  let state='present';const f=fixture({mode:'canonical',deviceLibraryState:()=>state}),p=f.port;
  await p.check();state='empty';await p.check();
  assert.equal(p.deviceWritable(),true);assert.equal(f.counts().mounts,0);
});

test('retained copy port is once per current canonical receipt and never mounts the canonical view',async()=>{
  let mode='canonical',opens=0,closes=0,guard;
  const f=fixture({deviceLibraryState:()=> 'present',readMode:()=>receipt(A,mode),
    retain:async (scope,isCurrent)=>{assert.deepEqual(scope,A);++opens;guard=isCurrent;return {close(){++closes;}};}});
  const p=f.port;
  await p.check();await p.check();
  assert.equal(opens,1);assert.equal(guard(),true);assert.equal(f.counts().mounts,0);
  f.advance(60001);assert.equal(guard(),false);
  mode='paused';await p.check();assert.equal(closes,1);assert.equal(p.deviceWritable(),true);
  mode='canonical';await p.check();assert.equal(opens,2);
  f.setScope(B);assert.equal(guard(),false);await p.check();assert.equal(closes,2);
  assert.equal(f.counts().mounts,0);
});
test('unknown storage and paused or legacy mode never expose the retained copy port',async()=>{
  for(const [mode,state] of [['canonical','unknown'],['paused','present'],['legacy','present']]){
    const f=fixture({mode,deviceLibraryState:()=>state,retain:()=>{assert.fail('unexpected copy port');}});
    await f.port.check();
  }
});
test('late retained initialization is closed after an actor switch',async()=>{
  let complete,close=0,guard,started;
  const ready=new Promise(r=>started=r);
  const f=fixture({mode:'canonical',deviceLibraryState:()=> 'present',
    retain:(_,current)=>{guard=current;started();return new Promise(r=>complete=r);}});
  const pending=f.port.check();await ready;
  f.setScope(B);await f.port.check();
  assert.equal(guard(),false);complete({close(){++close;}});await pending;assert.equal(close,1);
  assert.equal(f.counts().mounts,0);
});
test('retained initialization failure is bounded and requires a meaningful change',async()=>{
  let opens=0;const f=fixture({mode:'canonical',deviceLibraryState:()=> 'present',
    retain:()=>{++opens;throw Error('asset unavailable');}});
  await f.port.check();await f.port.check();await f.port.check();
  assert.equal(opens,1);assert.equal(f.port.deviceWritable(),true);assert.equal(f.counts().mounts,0);
});

test('only an explicitly transferred exact device library can enter canonical editing on reopen',async()=>{
  const f=fixture({mode:'canonical',deviceLibraryState:()=> 'present',isTransferred:async scope=>scope.subject===A.subject,
    retain:()=>{assert.fail('verified transferred library should not remain deferred');}});
  assert.ok(await f.port.check());
  assert.equal(f.counts().mounts,1);assert.equal(f.port.deviceWritable(),false);
});
test('receipt verification in flight cannot admit a different account',async()=>{
  let finish,started;
  const ready=new Promise(r=>started=r);
  const f=fixture({mode:'canonical',deviceLibraryState:()=> 'present',isTransferred:()=>{started();return new Promise(r=>finish=r);}});
  const pending=f.port.check();await ready;f.setScope(B);finish(true);
  assert.equal(await pending,false);assert.equal(f.counts().mounts,0);
});