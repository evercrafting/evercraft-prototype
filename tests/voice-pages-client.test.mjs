import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-avatar.mjs';

const app='https://joinevercraft.com/',broker='https://evercraft-owner-social.evercraft-app.workers.dev/';
const access='a'.repeat(43),peer='40000000-0000-4000-8000-000000000001';
const client='40000000-0000-4000-8000-000000000003',clip='40000000-0000-4000-8000-000000000009';
const session=value=>JSON.stringify({access:value,expires:Date.now()+60000});
function fixture(enabled=true){
  let value=session(access),release;
  const calls=[];
  const browser={location:{href:app},localStorage:{getItem:()=>value}};
  const transport=async(url,options)=>{
    calls.push([url.href,options]);
    if(release)await new Promise(resolve=>release=resolve);
    return new Response(null,{status:204});
  };
  return {calls,browser,set:value2=>value=value2,wait:()=>release=true,
    client:pagesClient({browser,appURL:app,brokerURL:broker,keys:{},transport,enableVoice:enabled})};
}

test('voice capability is absent by default and sends no request',()=>{
  const f=fixture(false);
  assert.equal(f.client.voiceRequest,undefined);
  assert.equal(f.calls.length,0);
});

test('voice request permits only the fixed private paths and verified current session',async()=>{
  const f=fixture();
  const headers={'Content-Type':'audio/wav','X-Content-Sha256':'a'.repeat(64)};
  const body=new Blob([new Uint8Array(8044)],{type:'audio/wav'});
  await f.client.voiceRequest('/account/social/voice/send/direct/'+peer+'/'+client,{method:'POST',body,headers});
  await f.client.voiceRequest('/account/social/voice/metadata',{method:'POST',body:'{"kind":"direct"}',headers:{'Content-Type':'application/json'}});
  await f.client.voiceRequest('/account/social/voice/'+clip,{method:'GET'});
  await f.client.voiceRequest('/account/social/voice/'+clip,{method:'DELETE'});
  assert.deepEqual(f.calls.map(([url,options])=>[url,options.method,options.headers.Authorization,options.credentials,options.redirect]),[
    ['https://evercraft-owner-social.evercraft-app.workers.dev/account/social/voice/send/direct/'+peer+'/'+client,'POST','Bearer '+access,'omit','error'],
    ['https://evercraft-owner-social.evercraft-app.workers.dev/account/social/voice/metadata','POST','Bearer '+access,'omit','error'],
    ['https://evercraft-owner-social.evercraft-app.workers.dev/account/social/voice/'+clip,'GET','Bearer '+access,'omit','error'],
    ['https://evercraft-owner-social.evercraft-app.workers.dev/account/social/voice/'+clip,'DELETE','Bearer '+access,'omit','error'],
  ]);
  await assert.rejects(f.client.voiceRequest('https://outside.invalid/account/social/voice/'+clip,{method:'GET'}),{status:400});
  await assert.rejects(f.client.voiceRequest('/account/social/voice/send/direct/'+peer+'/'+client,{method:'POST',body,headers:{...headers,Authorization:'attacker'}}),{status:400});
  await assert.rejects(f.client.voiceRequest('/account/social/voice/'+clip+'?lease=private',{method:'GET'}),{status:400});
  assert.equal(f.calls.length,4);
  f.set(null);
  await assert.rejects(f.client.voiceRequest('/account/social/voice/'+clip,{method:'GET'}),{status:401});
  assert.equal(f.calls.length,4);
});

test('account change during a voice download invalidates the response body',async()=>{
  let value=session(access),controller;
  const clientApi=pagesClient({
    browser:{location:{href:app},localStorage:{getItem:()=>value}},appURL:app,brokerURL:broker,keys:{},enableVoice:true,
    transport:async()=>new Response(new ReadableStream({start(value){controller=value;}})),
  });
  const response=await clientApi.voiceRequest('/account/social/voice/'+clip,{method:'GET'});
  const content=response.arrayBuffer();
  value=session('b'.repeat(43));
  controller.enqueue(new Uint8Array([1]));controller.close();
  await assert.rejects(content,{status:401});
});
