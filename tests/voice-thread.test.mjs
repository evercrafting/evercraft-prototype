import test from 'node:test';
import assert from 'node:assert/strict';
import {createVoiceThread} from '../installed-social/installed-ui/voice-thread.mjs';

const thread='10000000-0000-4000-8000-000000000001';
const a='20000000-0000-4000-8000-000000000002';
const b='30000000-0000-4000-8000-000000000003';
const clip='40000000-0000-4000-8000-000000000004';
const make=overrides=>{
  const calls=[];
  const transport={
    async metadata(kind,id,targets){calls.push(['metadata',kind,id,targets]);return targets.map(target=>({target,id:clip,durationMs:900}));},
    async send(...args){calls.push(['send',...args]);return {id:clip,replay:false};},
    async read(...args){calls.push(['read',...args]);return {bytes:new Uint8Array([1])};},
    async revoke(...args){calls.push(['revoke',...args]);},
    ...overrides,
  };
  const lifetime=new AbortController(),changed=[];
  const voice=createVoiceThread({enabled:true,kind:'direct',thread,transport,signal:lifetime.signal,
    makeId:()=>a,onChanged:value=>changed.push(value)});
  return {voice,transport,calls,lifetime,changed};
};

test('default-off thread exposes no transport',()=>{
  assert.equal(createVoiceThread(),null);
});

test('metadata is exact-placeholder only, deduplicated and bounded to forty targets',async()=>{
  const {voice,calls}=make();
  const messages=Array.from({length:43},(_,index)=>({
    id:index===0?a:index===1?b:`${String(index).padStart(8,'0')}-0000-4000-8000-000000000000`,
    body:'Voice message',
  }));
  messages.push({id:a,body:'Voice message'},{id:'50000000-0000-4000-8000-000000000005',body:'voice message'},
    {id:'60000000-0000-4000-8000-000000000006',body:'Voice message',optimistic:true});
  const rows=await voice.sync(messages);
  assert.equal(calls.length,2);
  assert.equal(calls[0][3].length,40);assert.equal(calls[1][3].length,3);
  assert.equal(rows.size,43);assert.deepEqual(voice.get(a),{id:clip,durationMs:900});
});

test('a superseded lookup cannot republish a stale private grant',async()=>{
  let release;
  const first=new Promise(resolve=>{release=resolve;});
  let count=0;
  const {voice}=make({metadata:async(_kind,_thread,targets)=>{
    if(++count===1){await first;return [{target:targets[0],id:clip,durationMs:900}];}
    return [];
  }});
  const old=voice.sync([{id:a,body:'Voice message'}]);
  await voice.sync([{id:b,body:'Voice message'}]);
  release();await old;
  assert.equal(voice.get(a),null);assert.equal(voice.get(b),null);
});

test('same in-memory recording retries with one idempotency key',async()=>{
  let attempts=0;
  const ids=[];
  const {voice}=make({send:async(_kind,_thread,id)=>{ids.push(id);if(++attempts===1)throw Object.assign(Error(),{status:503});return {id:clip,replay:true};}});
  const blob=new Blob(['voice'],{type:'audio/wav'});
  await assert.rejects(voice.send(blob));
  assert.deepEqual(await voice.send(blob),{id:clip,replay:true});
  assert.deepEqual(ids,[a,a]);
});

test('read and revoke require current message metadata and lifetime abort erases it',async()=>{
  const {voice,calls,lifetime}=make();
  await assert.rejects(voice.read(a),error=>error.status===404);
  await voice.sync([{id:a,body:'Voice message'}]);
  await voice.read(a);await voice.revoke(a);
  assert.equal(calls.filter(row=>row[0]==='read').length,1);
  assert.equal(calls.filter(row=>row[0]==='revoke').length,1);
  assert.equal(voice.get(a),null);
  await voice.sync([{id:a,body:'Voice message'}]);
  lifetime.abort();assert.equal(voice.get(a),null);
});

test('authorization loss clears grants while transient failure retains only visible rows',async()=>{
  let status;
  const {voice}=make({metadata:async()=>{if(status)throw Object.assign(Error(),{status});return [{target:a,id:clip,durationMs:900}];}});
  await voice.sync([{id:a,body:'Voice message'}]);
  status=503;await assert.rejects(voice.sync([{id:a,body:'Voice message'}]));assert(voice.get(a));
  status=403;await assert.rejects(voice.sync([{id:a,body:'Voice message'}]));assert.equal(voice.get(a),null);
});

test('thread lifetime cancels a caller-scoped private read',async()=>{
  let readSignal;
  const {voice,lifetime}=make({read:async(_id,{signal})=>{readSignal=signal;await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));throw signal.reason;}});
  await voice.sync([{id:a,body:'Voice message'}]);
  const caller=new AbortController();
  const reading=voice.read(a,{signal:caller.signal});
  await Promise.resolve();lifetime.abort();
  await assert.rejects(reading,error=>error?.name==='AbortError');
  assert.equal(readSignal.aborted,true);
});
