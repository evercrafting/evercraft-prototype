import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-messaging.mjs';
const appURL='https://phone.fixture.invalid/';
const brokerURL='https://broker.fixture.invalid/';
const path='/account/social/media/10000000-0000-4000-8000-000000000001';
const session=access=>JSON.stringify({access:access.repeat(43),expires:Date.now()+60000});

test('draft media requester is off by default and scopes upload, read, and delete to the verified session',async()=>{
  let value=session('a');
  const calls=[];
  const browser={location:{href:appURL},localStorage:{getItem:()=>value}};
  const transport=async(url,options)=>{
    calls.push([url.href,options]);
    return new Response(null,{status:204});
  };
  const client=enableDmMedia=>pagesClient({browser,appURL,brokerURL,keys:{},transport,enableDmMedia});
  assert.equal(client(false).mediaRequest,undefined);
  const request=client(true).mediaRequest;
  await assert.rejects(request('https://outside.invalid'+path,{method:'GET'}),{status:400});
  await assert.rejects(request(path+'?id=another',{method:'DELETE'}),{status:400});
  await assert.rejects(request(path,{method:'POST',body:new FormData()}),{status:400});
  assert.equal(calls.length,0);
  await request(path,{method:'GET'});
  await request(path,{method:'DELETE'});
  await request('/account/social/media',{method:'POST',body:new FormData()});
  assert.deepEqual(calls.map(([url,options])=>[new URL(url).origin,options.method,options.headers.Authorization,
    options.credentials,options.redirect,options.cache]),['GET','DELETE','POST'].map(method=>
    [new URL(brokerURL).origin,method,'Bearer '+'a'.repeat(43),'omit','error','no-store']));
  value=null;
  await assert.rejects(request(path,{method:'GET'}),{status:401});
  assert.equal(calls.length,3);
});

test('account switch during a private media download rejects the old response body',async()=>{
  let value=session('a'), source;
  const client=pagesClient({
    browser:{location:{href:appURL},localStorage:{getItem:()=>value}},appURL,brokerURL,keys:{},enableDmMedia:true,
    transport:async()=>new Response(new ReadableStream({start(controller){source=controller;}})),
  });
  const response=await client.mediaRequest(path,{method:'GET'});
  const content=response.arrayBuffer();
  value=session('b');
  source.enqueue(new Uint8Array([1,2,3]));
  source.close();
  await assert.rejects(content,{status:401});
});
