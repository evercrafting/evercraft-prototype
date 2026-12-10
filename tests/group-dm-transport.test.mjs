import assert from 'node:assert/strict';
import {test} from 'node:test';
import {groupDmTransport} from '../installed-social/installed-ui/group-dm-transport.mjs';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const stamp='2026-12-07T04:00:00.000Z';
const msg=(seq,body='Hi')=>({seq,author:id(2),body,sent_at:stamp});

test('existing installed chat gets no group transport unless explicitly enabled',()=>{
  assert.equal(groupDmTransport(),null);
  assert.throws(()=>groupDmTransport({enabled:true}),/verified/);
});
test('only display-scoped group and member fields leave the adapter',async()=>{
  const g=groupDmTransport({enabled:true,action:async name=>name==='group.list'
   ?[{group_id:id(1),title:'Friday Commander',owner_id:id(2),email:'not used'}]
   :[{user_id:id(2),display_name:'Rowan',email:'not used'}]});
  assert.deepEqual(await g.list(),[{id:id(1),title:'Friday Commander',owner:id(2)}]);
  assert.deepEqual(await g.members(id(1)),[{id:id(2),name:'Rowan'}]);
});
test('history is bounded, chronological for the UI, and preserves paragraph breaks',async()=>{
  const g=groupDmTransport({enabled:true,action:async(name,params)=>{
    assert.equal(name,'group.read');assert.deepEqual(params,{group_id:id(1),before:100});
    return Array.from({length:41},(_,i)=>msg(String(99-i),'First\n\nSecond'));
  }});
  const page=await g.read(id(1),{before:100});
  assert.equal(page.more,true);assert.equal(page.messages.length,40);
  assert.equal(page.messages[0].seq,60);
  assert.equal(page.messages.at(-1).seq,99);
  assert.equal(page.messages[0].body,'First\n\nSecond');
});
test('nonmembers are denied, and duplicate or future message rows fail closed',async()=>{
  const no=groupDmTransport({enabled:true,action:async()=>{throw Object.assign(new Error('No access'),{status:404});}});
  await assert.rejects(no.read(id(1)),{status:404});
  for(const data of [[msg(3),msg(3)],[msg(11)],[msg(3),msg(4)]]){
    const g=groupDmTransport({enabled:true,action:async()=>data});
    await assert.rejects(g.read(id(1),{before:10}),{status:502});
  }
});
test('send uses the original client ID and never retries by itself',async()=>{
  const calls=[];
  const g=groupDmTransport({enabled:true,action:async(name,params)=>{
    calls.push([name,params]);if(calls.length===1)throw Error('offline');return '12';
  }});
  await assert.rejects(g.send(id(1),id(3),'Hi'),/offline/);
  assert.equal(calls.length,1);
  assert.equal(await g.send(id(1),id(3),'Hi'),12);
  assert.deepEqual(calls[0],calls[1]);
  assert.deepEqual(calls[0],['group.send',{group_id:id(1),client_id:id(3),body:'Hi'}]);
});
test('an obsolete account/thread cannot receive an async invite or group result',async()=>{
  const scope=new AbortController();
  const g=groupDmTransport({enabled:true,action:async(name,params)=>{
    assert.equal(name,'group.accept');assert.deepEqual(params,{invite_id:id(4)});
    scope.abort();return id(1);
  }});
  await assert.rejects(g.accept(id(4),{signal:scope.signal}),{name:'AbortError'});
});
test('deleted senders do not prevent active members from opening the group',async()=>{
  const g=groupDmTransport({enabled:true,action:async()=>[{...msg(2),author:null}]});
  assert.equal((await g.read(id(1))).messages[0].author,null);
});
test('group creation submits selected friends exactly once and rejects duplicate selections',async()=>{
 const calls=[];
 const g=groupDmTransport({enabled:true,action:async (name,p)=>{calls.push([name,p]);return id(4);}});
 assert.equal(await g.create('Friday Pod',{peers:[id(2),id(3)]}),id(4));
 assert.deepEqual(calls,[['group.create',{title:'Friday Pod',peers:[id(2),id(3)]}]]);
 await assert.rejects(g.create('Friday Pod',{peers:[id(2),id(2)]}),{status:400});
 assert.equal(calls.length,1);
});
