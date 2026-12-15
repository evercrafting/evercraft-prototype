import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pagesClient} from '../installed-social/pages-client-avatar.mjs';
import {peerAvatarShareSession} from '../installed-social/installed-ui/peer-avatar-share.mjs';
const appURL='https://phone.fixture.invalid/';
const brokerURL='https://broker.fixture.invalid/';
const route='/account/social/peer-avatar';
const asset='50000000-0000-4000-8000-000000000005';
const jpeg=(size=64)=>{const b=new Uint8Array(size);b[0]=0xff;b[1]=0xd8;b[2]=0xff;return new Blob([b],{type:'image/jpeg'});};
const gif=(size=64)=>{const b=new Uint8Array(size);b.set([71,73,70,56,57,97]);b[size-1]=0x3b;return new Blob([b],{type:'image/gif'});};
const sharedGif=()=>new Response(JSON.stringify({kind:'uploaded_gif',asset_ref:asset}),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
const shared=()=>new Response(JSON.stringify({kind:'photo',asset_ref:asset}),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'private, no-store'}});
const cleared=()=>new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}});

test('the owner share route opens only with the avatar bundle, only for an explicit JPEG or GIF share or an empty stop-sharing',async()=>{
  let session=JSON.stringify({access:'c'.repeat(43),expires:Date.now()+60000});
  const calls=[];
  const options={appURL,brokerURL,keys:{},
    browser:{location:{href:appURL},localStorage:{getItem:()=>session}},
    transport:async(url,q)=>{calls.push([url,q]);return q.method==='PUT'?shared():cleared();}};
  assert.equal(pagesClient(options).avatarShareRequest,undefined);
  const {avatarShareRequest}=pagesClient({...options,enablePeerAvatar:true});
  const confirmation={'X-EverCraft-Share-Avatar':'yes'};
  for(const [method,init] of [
    ['PUT',{body:jpeg()}],                                            // no explicit confirmation
    ['PUT',{body:gif()}],                                             // no explicit confirmation for a GIF either
    ['PUT',{headers:confirmation,body:new Blob(['png'],{type:'image/png'})}],  // the phone prepares a JPEG or sends a GIF
    ['PUT',{headers:confirmation,body:new Blob(['x'],{type:'image/gif; x=1'})}],
    ['PUT',{headers:confirmation,body:'not a blob'}],
    ['PUT',{headers:confirmation}],
    ['DELETE',{}],                                                    // stop sharing is explicit too
    ['DELETE',{headers:confirmation,body:jpeg()}],                    // no body on stop sharing
    ['GET',{headers:confirmation}],['HEAD',{}],['POST',{headers:confirmation,body:jpeg()}],
  ]){
    await assert.rejects(avatarShareRequest({method,...init}),{status:400},method);
  }
  assert.equal(calls.length,0);
  await avatarShareRequest({method:'PUT',headers:{...confirmation,Authorization:'spoof'},body:jpeg()});
  await avatarShareRequest({method:'DELETE',headers:confirmation});
  await avatarShareRequest({method:'PUT',headers:confirmation,body:gif()});
  assert.equal(calls.length,3);
  for(const [url,q] of calls){
    assert.equal(url.href,new URL(route,brokerURL).href);
    assert.equal(q.headers.Authorization,'Bearer '+'c'.repeat(43));
    assert.equal(q.headers['X-EverCraft-Share-Avatar'],'yes');
    assert.equal(q.cache,'no-store');assert.equal(q.credentials,'omit');assert.equal(q.redirect,'error');
  }
  assert.equal(calls[0][1].method,'PUT');assert.equal(calls[0][1].headers['Content-Type'],'image/jpeg');
  assert.equal(calls[1][1].method,'DELETE');assert.equal(calls[1][1].body,undefined);assert.equal(calls[1][1].headers['Content-Type'],undefined);
  assert.equal(calls[2][1].method,'PUT');assert.equal(calls[2][1].headers['Content-Type'],'image/gif');assert.equal(calls[2][1].body.type,'image/gif');
  session=null;
  await assert.rejects(avatarShareRequest({method:'DELETE',headers:confirmation}),{status:401});
  assert.equal(calls.length,3);
});

test('the share session is off by default and sends nothing before an explicit confirm',async()=>{
  assert.equal(peerAvatarShareSession(),null);
  assert.equal(peerAvatarShareSession({enabled:true,request:async()=>shared(),signal:AbortSignal.abort()}),null);
  const calls=[];
  const s=peerAvatarShareSession({enabled:true,request:async q=>{calls.push(q);return q.method==='PUT'?shared():cleared();}});
  await assert.rejects(s.share(jpeg()),/Confirm/);
  await assert.rejects(s.share(jpeg(),{confirmed:'yes'}),/Confirm/);
  await assert.rejects(s.stop(),/Confirm/);
  await assert.rejects(s.share(new Blob(['x'],{type:'image/png'}),{confirmed:true}),/photo/);
  await assert.rejects(s.share(jpeg(8),{confirmed:true}),/photo/);
  await assert.rejects(s.share(jpeg(512*1024+1),{confirmed:true}),/photo/);
  assert.equal(calls.length,0);
  assert.deepEqual(await s.share(jpeg(),{confirmed:true}),{kind:'photo',asset_ref:asset});
  assert.equal(calls[0].method,'PUT');assert.equal(calls[0].headers['X-EverCraft-Share-Avatar'],'yes');assert.equal(calls[0].body.type,'image/jpeg');
  assert.equal(await s.stop({confirmed:true}),null);
  assert.equal(calls[1].method,'DELETE');assert.equal(calls[1].body,undefined);
});

test('the share session accepts only the private, exact server answer and one write at a time',async()=>{
  const answer=(r)=>peerAvatarShareSession({enabled:true,request:async()=>r});
  const json=(body,headers={'Content-Type':'application/json','Cache-Control':'private, no-store'},status=200)=>new Response(JSON.stringify(body),{status,headers});
  await assert.rejects(answer(json({kind:'photo',asset_ref:asset},{'Content-Type':'application/json'})).share(jpeg(),{confirmed:true}),{status:502}); // cacheable
  await assert.rejects(answer(json({kind:'photo',asset_ref:'../x'})).share(jpeg(),{confirmed:true}),{status:502});
  await assert.rejects(answer(json({kind:'giphy',asset_ref:asset})).share(jpeg(),{confirmed:true}),{status:502});
  await assert.rejects(answer(new Response(null,{status:204,headers:{'Cache-Control':'private, no-store'}})).share(jpeg(),{confirmed:true}),{status:502});
  await assert.rejects(answer(new Response(null,{status:429,headers:{'Retry-After':'60'}})).share(jpeg(),{confirmed:true}),{status:429});
  await assert.rejects(answer(new Response(null,{status:200,headers:{'Cache-Control':'no-store'}})).stop({confirmed:true}),{status:502});
  let release;
  const s=peerAvatarShareSession({enabled:true,request:()=>new Promise(r=>{release=r;})});
  const first=s.share(jpeg(),{confirmed:true});
  await assert.rejects(s.stop({confirmed:true}),/Confirm|progress/);
  release(shared());await first;
  const life=new AbortController();
  const t=peerAvatarShareSession({enabled:true,signal:life.signal,request:()=>new Promise(r=>{release=r;})});
  const late=t.share(jpeg(),{confirmed:true});life.abort();release(shared());
  await assert.rejects(late,{name:'AbortError'});
});

test('an animated picture is sent as the picked GIF only after confirm, bounded, and must come back as uploaded_gif',async()=>{
  const calls=[];
  const s=peerAvatarShareSession({enabled:true,request:async q=>{calls.push(q);return q.body?.type==='image/gif'?sharedGif():shared();}});
  await assert.rejects(s.share(gif()),/Confirm/);
  await assert.rejects(s.share(gif(8),{confirmed:true}),/photo/);
  await assert.rejects(s.share(gif(512*1024+1),{confirmed:true}),/photo/,'the writer admits at most 512 KiB of source');
  assert.equal(calls.length,0);
  const picked=gif(2048);
  assert.deepEqual(await s.share(picked,{confirmed:true}),{kind:'uploaded_gif',asset_ref:asset});
  assert.equal(calls[0].body,picked,'the picked GIF itself: the Worker canonicalizes it and renders the still');
  // The answer must match what was sent.
  const mismatch=(body,answer)=>peerAvatarShareSession({enabled:true,request:async()=>answer}).share(body,{confirmed:true});
  await assert.rejects(mismatch(gif(),shared()),{status:502});
  await assert.rejects(mismatch(jpeg(),sharedGif()),{status:502});
});
