import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pagesClient} from '../installed-social/pages-client-avatar.mjs';
import {groupDmTransport} from '../installed-social/installed-ui/group-dm-transport.mjs';
import {installedGroupMediaReleased} from '../installed-social/installed-ui/group-dm-release.mjs';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const group=id(1),author=id(2),path='/account/social/group-media/'+group+'/7';
const media={groupId:group,seq:7,type:'image/gif',width:1,height:1};
const entry={seq:7,author,body:'GIF',sent_at:'2026-12-27T01:00:00.000Z'};
const key='evercraft:installed-pilot:v1:session',access='a'.repeat(43);
const appURL='https://evercraft.example/app/',brokerURL='https://broker.example/';
function client(enableGroupDm,enableGroupMedia,transport){
 const values=new Map([[key,JSON.stringify({access,expires:Date.now()+3600000})]]);
 const browser={location:{href:appURL},localStorage:{getItem:k=>values.get(k)||null,removeItem:k=>values.delete(k)}};
 return {values,api:pagesClient({browser,appURL,brokerURL,keys:{},transport,enableGroupDm,enableGroupMedia})};
}
test('the independent group attachment release is dark and requires both capabilities',()=>{
 assert.equal(installedGroupMediaReleased,false);
 for(const [groups,attachments] of [[false,false],[false,true],[true,false]]){
  assert.equal(client(groups,attachments,()=>assert.fail()).api.groupMediaRequest,undefined);
 }
});
test('the actual installed account requester confines group attachments to the existing session and origin',async()=>{
 let calls=0;
 const {api,values}=client(true,true,async(url,options)=>{
  calls++;assert.equal(url.href,brokerURL.slice(0,-1)+path);
  assert.equal(options.headers.Authorization,'Bearer '+access);
  assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
  return new Response(new Uint8Array([71,73,70]),{headers:{'Cache-Control':'no-store','Content-Type':'image/gif'}});
 });
 for(const [target,method] of [['https://other.example'+path,'GET'],['/account/social/media/'+group,'GET'],[path+'?key=private','GET'],[path,'POST']]){
  await assert.rejects(api.groupMediaRequest(target,{method}),{status:400});
 }
 const r=await api.groupMediaRequest(path,{method:'GET'});
 assert.equal(calls,1);values.delete(key);
 await assert.rejects(r.arrayBuffer(),{status:401});
 await assert.rejects(api.groupMediaRequest(path,{method:'GET'}),{status:401});
 assert.equal(calls,1);
});
test('only same group and sequence metadata enters the active authorized timeline',async()=>{
 const read=async(enabled,metadata)=>groupDmTransport({enabled:true,enableMedia:enabled,action:async()=>[{...entry,media:metadata}]}).read(group);
 assert.equal((await read(false,media)).messages[0].media,undefined);
 assert.deepEqual((await read(true,media)).messages[0].media,media);
 for(const value of [{...media,groupId:id(9)},{...media,seq:8},{...media,objectKey:'private'},null]){
  const result=(await read(true,value)).messages[0];assert.equal(result.media,null);assert.equal(result.body,'GIF');
 }
});
