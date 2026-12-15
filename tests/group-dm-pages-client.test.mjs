import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-messaging.mjs';
const key='evercraft:installed-pilot:v1:session', app='https://evercraft.example/app/', broker='https://broker.example/';
const access='a'.repeat(43);
function setup(enableGroupDm, transport){
 const values=new Map([[key,JSON.stringify({access,expires:Date.now()+3600000})]]);
 const browser={location:{href:app},localStorage:{getItem:k=>values.get(k)||null,removeItem:k=>values.delete(k)}};
 return {values,client:pagesClient({browser,appURL:app,brokerURL:broker,transport,enableGroupDm,keys:{}})};
}
test('keeps group actions inaccessible until the exact release enables them',()=>{
 const {client}=setup(false,()=>assert.fail('must not fetch'));
 assert.equal(client.groupAction,undefined);
 assert.throws(()=>client.action('group.list'),{status:404});
});
test('uses the exact broker with the verified session and permits only group actions',async()=>{
 let calls=0;const {client}=setup(true,async(url,options)=>{
  calls++;assert.equal(url.href,broker+'account/social/action');assert.equal(options.credentials,'omit');assert.equal(options.headers.Authorization,'Bearer '+access);
  assert.deepEqual(JSON.parse(options.body),{action:'group.list'});
  return Response.json({data:[]});
 });
 assert.deepEqual(await client.groupAction('group.list',{}),[]);
 await assert.rejects(client.groupAction('profile.update',{}),{status:404});
 assert.equal(calls,1);
});
test('account changes and cancellation discard responses in flight',async()=>{
 let go;const waiting=new Promise(resolve=>{go=resolve;});const {client,values}=setup(true,async()=>{await waiting;return Response.json({data:[{title:'private'}]});});
 const p=client.groupAction('group.list',{});await Promise.resolve();values.delete(key);go();
 await assert.rejects(p,{status:401});
 const c=new AbortController();c.abort();
 await assert.rejects(client.groupAction('group.list',{},{signal:c.signal}),{name:'AbortError'});
});
