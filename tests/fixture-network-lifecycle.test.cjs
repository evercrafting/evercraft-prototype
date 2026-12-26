const assert=require('node:assert/strict');
const {test}=require('node:test');
const {EventEmitter}=require('node:events');
const {fixtureNetworkLifecycle}=require('./support/fixture-network-lifecycle.cjs');

function fixture(){
  const context=new EventEmitter();let time=0,step=()=>{};
  const tracker=fixtureNetworkLifecycle(context,{now:()=>time,wait:async ms=>{time+=ms;await step(time)}});
  const request={url:()=> 'https://api.example.test/test?private=discard',method:()=> 'GET'};
  return {context,tracker,request,time:()=>time,onStep:f=>{step=f}};
}
test('drain waits for protocol completion and a fresh quiet interval',async()=>{
  const f=fixture();f.context.emit('request',f.request);
  f.onStep(t=>{if(t===50)f.context.emit('requestfinished',f.request)});
  await f.tracker.waitForQuiet({quietMs:100,timeoutMs:500,pollMs:25});
  assert.equal(f.time(),150);assert.equal(f.tracker.snapshot().pending,0);
});
test('failed requests settle, but never conceal a stuck request or URL query',async()=>{
  const f=fixture();f.context.emit('request',f.request);
  await assert.rejects(f.tracker.waitForQuiet({quietMs:100,timeoutMs:100,pollMs:25}),err=>
    err.message.includes('GET https://api.example.test/test')&&!err.message.includes('private='));
  f.context.emit('requestfailed',f.request);
  await f.tracker.waitForQuiet({quietMs:100,timeoutMs:500,pollMs:25});
  assert.equal(f.tracker.snapshot().pending,0);
});
test('interception stays active until its own promise resolves; rejection propagates',async()=>{
  const f=fixture();let release;
  const routed=f.tracker.wrap(()=>new Promise(resolve=>{release=resolve}))({request:()=>f.request});
  f.onStep(t=>{if(t===50)release()});
  await f.tracker.waitForQuiet({quietMs:100,timeoutMs:500,pollMs:25});await routed;
  assert.equal(f.time(),150);assert.equal(f.tracker.snapshot().handlers,0);
  await assert.rejects(f.tracker.wrap(()=>{throw Error('fixture route failed')})({request:()=>f.request}),/fixture route failed/);
  assert.equal(f.tracker.snapshot().handlers,0);
});
