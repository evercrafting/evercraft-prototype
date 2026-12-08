import assert from 'node:assert/strict';
import {test} from 'node:test';
import {privateDmMediaTransport} from '../installed-social/installed-ui/dm-media-transport.mjs';

const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const draft={clientId:id(3),file:new File(['GIF89a012'],'private-name.gif'),type:'image/gif'};
const receipt=()=>Response.json({messageId:id(2)});
const gif=(headers={})=>new Response('GIF89a012',{headers:{'Content-Type':'image/gif','Cache-Control':'private, no-store',...headers}});

test('nothing can call the broker unless media is explicitly enabled',()=>{
  assert.equal(privateDmMediaTransport(),null);
  assert.throws(()=>privateDmMediaTransport({enabled:true}),/Verified/);
});

test('sends an immutable explicit retry without handing private filenames to the broker',async()=>{
  const requests=[];
  const c=privateDmMediaTransport({enabled:true,request:async(path,opts)=>{requests.push([path,opts]);return requests.length===1?new Response(null,{status:503}):receipt();}});
  await assert.rejects(c.send(id(1),draft,'Hi'),{status:503});
  assert.equal(requests.length,1);
  assert.equal(await c.send(id(1),draft,'Hi'),id(2));
  for(const [path,q] of requests){
    assert.equal(path,'/account/social/media');
    assert.equal(q.method,'POST');
    assert.equal(q.cache,'no-store');
    assert.equal(q.redirect,'error');
    assert.equal(q.credentials,'omit');
    assert.equal(q.body.get('clientId'),id(3));
    assert.equal(q.body.get('file').type,'image/gif');
    assert.equal(q.body.get('file').name,'attachment.gif');
  }
});

test('reads bounded no-store media only by message ID; honors reduced motion',async()=>{
  const requests=[];
  const c=privateDmMediaTransport({enabled:true,request:async(path,q)=>{requests.push([path,q]);return gif();}});
  await assert.rejects(c.read('https://other.invalid/gif'),{status:404});
  assert.equal(requests.length,0);
  const image=await c.read(id(2));
  assert.equal(await image.blob.text(),'GIF89a012');
  assert.equal(requests[0][0],'/account/social/media/'+id(2));
  assert.deepEqual(await c.read(id(2),{reducedMotion:true}),{type:'image/gif',animated:true,blob:null});
});

test('wrong MIME, caching, over-limit and malformed receipts fail closed',async()=>{
  for(const make of [()=>gif({'Cache-Control':'public'}),()=>gif({'Content-Type':'image/svg+xml'}),()=>gif({'Content-Length':'4194305'}),()=>gif({'Content-Length':'1'})]){
    const c=privateDmMediaTransport({enabled:true,request:async()=>make()});
    await assert.rejects(c.read(id(2)),{status:502});
  }
  const c=privateDmMediaTransport({enabled:true,request:async()=>Response.json({messageId:'not an id'})});
  await assert.rejects(c.send(id(1),draft,''),{status:502});
});
test('an account/view invalidation aborts a response without constructing an attachment',async()=>{
  const a=new AbortController();
  const c=privateDmMediaTransport({enabled:true,request:async()=>{a.abort();return gif();}});
  await assert.rejects(c.read(id(2),{signal:a.signal}),{name:'AbortError'});
});

test('throttled uploads wait for an explicit retry and retain the same attachment ID',async()=>{
  const ids=[];
  const c=privateDmMediaTransport({enabled:true,request:async(_path,{body})=>{
    ids.push(body.get('clientId'));
    return ids.length===1?new Response(null,{status:429}):receipt();
  }});
  await assert.rejects(c.send(id(1),draft,'Caption'),{status:429,message:'Too many uploads. Wait a moment, then try again.'});
  assert.deepEqual(ids,[id(3)]);
  assert.equal(await c.send(id(1),draft,'Caption'),id(2));
  assert.deepEqual(ids,[id(3),id(3)]);
});

test('revokes only an exact message ID and requires a deletion receipt',async()=>{
  const calls=[];
  let status=204;
  const transport=privateDmMediaTransport({enabled:true,request:async(path,options)=>{
    calls.push([path,options.method,options.cache]);
    return new Response(null,{status});
  }});
  await assert.rejects(transport.revoke('../conversation'),{status:404});
  assert.equal(calls.length,0);
  await transport.revoke(id(2));
  assert.deepEqual(calls,[['/account/social/media/'+id(2),'DELETE','no-store']]);
  status=200;
  await assert.rejects(transport.revoke(id(2)),{status:502});
});
