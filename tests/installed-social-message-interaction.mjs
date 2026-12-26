import test from 'node:test';
import assert from 'node:assert/strict';
import {messageOutbox,privateThreadMemory,conversationPreview,timeLabel} from '../installed-social/installed-ui/message-interaction-messaging.mjs';
test('same retry key until acknowledgement and exact reconciliation omit duplicates',()=>{
  let created=0;
  const box=messageOutbox({newId:()=>String(++created),now:()=>'2026-12-05T10:00:00Z'});
  const draft=box.add(' hello ');
  assert.equal(draft.body,'hello');
  assert.equal(draft.state,'pending');
  assert.equal(box.pending(draft),false);
  box.failed(draft);
  assert.equal(draft.state,'error');
  assert.equal(box.pending(draft),true);
  assert.equal(draft.key,'1');
  box.complete(draft,'id-1');
  assert.equal(draft.state,'sent');
  assert.deepEqual(box.visible([{id:'id-1'}]),[]);
  const concurrent=box.add('hello');
  assert.notEqual(concurrent.key,draft.key);
  assert.deepEqual(box.visible([{id:'id-2',client_id:concurrent.key}]),[]);
});
test('private memory requires signed-in exact generation and expires in seconds',()=>{
  let time=100;
  const m=privateThreadMemory(2,()=>time);
  const a={state:'signed-in',generation:1}, b={state:'signed-in',generation:2};
  m.put(a,'peer','real memory');
  m.writeList(a,['row']);
  const out=m.outbox(a,'peer');out.add('temporary private text');
  assert.equal(m.get(a,'peer'),'real memory');
  assert.deepEqual(m.list(a),['row']);
  assert.equal(m.get({state:'signed-out',generation:1},'peer'),undefined);
  assert.deepEqual(out.visible([]),[]);
  m.put(a,'peer','another');
  assert.equal(m.get(b,'peer'),undefined);
  m.put(b,'peer','another');
  time+=21000;
  assert.equal(m.get(b,'peer'),undefined);
  m.put({state:'checking',generation:3},'peer','private');
  assert.equal(m.get({state:'signed-in',generation:3},'peer'),undefined);
});
test('format only authoritative snippet and timestamp fields',()=>{
  assert.equal(conversationPreview({body:'hello\n  there',mine:true}),'You: hello there');
  assert.equal(conversationPreview({}),'Start a conversation');
  assert.equal(timeLabel('bad'),'');
  assert.match(timeLabel('2026-12-05T12:40:00Z','en-US'),/:40/);
});

test('message transport preserves the real send acknowledgement and does not broaden its fields',async()=>{
  const {installedSocialTransport}=await import('../installed-social/installed-ui/installed-transport.mjs');
  const id='00000000-0000-4000-8000-000000000001',peer='00000000-0000-4000-8000-000000000002';
  const calls=[];
  const client={login(){},async action(name,payload){calls.push([name,payload]);return id;}};
  const request=installedSocialTransport({client});
  const payload={operation:'send',peer,body:'just this',id};
  assert.deepEqual(await request.api('/api/home-screen/social?view=thread',payload),{data:id});
  await assert.rejects(request.api('/api/home-screen/social?view=thread',{...payload,recipient:'unknown'}),{status:400});
  assert.deepEqual(calls,[['messages.send',{peer,body:'just this',id}]]);
});


test('block transport is explicit, strictly validated and self-scoped',async()=>{
  const {installedSocialTransport,targetCoverage}=await import('../installed-social/installed-ui/installed-transport.mjs');
  const peer='00000000-0000-4000-8000-000000000002';
  const calls=[];
  const blocked=[{peer,display_name:'Private Player',handle:'private_player'}];
  const client={login(){},async action(name,payload){
    calls.push([name,payload]);
    if(name==='friends.blocks')return blocked;
    if(name==='friends.block')return null;
    throw Error('unexpected action');
  }};
  const request=installedSocialTransport({client,coverage:targetCoverage});
  assert.deepEqual(await request.api('/api/home-screen/social?view=blocks'),{data:blocked});
  assert.deepEqual(await request.api('/api/home-screen/social',{operation:'block',peer,blocked:true}),{});
  await assert.rejects(request.api('/api/home-screen/social',{operation:'block',peer,blocked:true,restoreFriendship:true}),{status:400});
  assert.deepEqual(calls,[['friends.blocks',{}],['friends.block',{peer,blocked:true}]]);
});
