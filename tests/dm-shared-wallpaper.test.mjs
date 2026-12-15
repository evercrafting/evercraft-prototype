import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sharedWallpaperSession} from '../installed-social/installed-ui/dm-shared-wallpaper.mjs';
import {normalizeDmWallpaper} from '../installed-social/installed-ui/dm-wallpaper-messaging.mjs';
const a='40000000-0000-4000-8000-000000000001',b='40000000-0000-4000-8000-000000000002';
const sample=new Blob([new Uint8Array(18)],{type:'image/jpeg'});
const h=v=>({'Cache-Control':'private, no-store','X-Evercraft-Wallpaper-Revision':String(v)});
const selected=(v,body=sample)=>new Response(body,{headers:{...h(v),'Content-Type':'image/jpeg'}});
const blank=v=>new Response(null,{status:204,headers:h(v)});

test('feature is not mounted by default or with an invalid peer',()=>{
 assert.equal(sharedWallpaperSession(),null);
 assert.throws(()=>sharedWallpaperSession({enabled:true,peer:'https://outside.invalid',request(){},show(){}}),/Verified conversation/);
});

test('the same current wallpaper reaches both participants, only after explicit sharing',async()=>{
 let v=0,p=null,writes=0,gets=0;
 const seen=[[],[]];
 const make=(peer,n)=>sharedWallpaperSession({enabled:true,peer,show:x=>seen[n].push(x),request:async(path,options)=>{
  assert.equal(path,'/account/social/wallpaper/'+peer);
  assert.equal(options.credentials,'omit');
  assert.equal(options.cache,'no-store');
  assert.equal(options.redirect,'error');
  if(options.method==='HEAD')return blank(v);
  if(options.method==='GET'){gets++;return p?selected(v,p):blank(v);}
  assert.equal(options.headers['X-Evercraft-Share-Wallpaper'],'yes');
  v++;writes++;
  p=options.method==='PUT'?options.body:null;
  return blank(v);
 }});
 const one=make(b,0),two=make(a,1);
 await one.refresh();await two.refresh();
 await assert.rejects(one.share(sample),/Confirm/);
 assert.equal(writes,0);
 await one.share(sample,{confirmed:true});
 await two.refresh();
 assert.equal(seen[0].at(-1).size,sample.size);assert.equal(seen[1].at(-1).size,sample.size);
 const before=gets;await one.refresh();await two.refresh();assert.equal(gets,before);
 await two.clear({confirmed:true});await one.refresh();
 assert.equal(seen[0].at(-1),null);assert.equal(seen[1].at(-1),null);
 assert.equal(writes,2);
});

test('late older media cannot reappear after clear or access loss',async()=>{
 let settle;const log=[];let first=true;
 const c=sharedWallpaperSession({enabled:true,peer:b,show:x=>log.push(x),request:async(_,q)=>{
  if(q.method==='DELETE')return blank(2);
  if(q.method==='HEAD')return blank(first?1:2);
  if(first){first=false;return new Promise(resolve=>{settle=resolve;});}
  return blank(2);
 }});
 const old=c.refresh();while(!settle)await Promise.resolve();await c.clear({confirmed:true});
 settle(selected(1));await old;assert.deepEqual(log,[null]);
 let revoked=false;
 const d=sharedWallpaperSession({enabled:true,peer:b,show:x=>log.push(x),request:async(_path,q)=>revoked?new Response(null,{status:404}):q.method==='HEAD'?blank(3):selected(3)});
 await d.refresh();revoked=true;
 await assert.rejects(d.refresh(),{status:404});assert.equal(log.at(-1),null);
});

test('account invalidation suppresses an in-flight wallpaper response',async()=>{
 const a=new AbortController(), seen=[];let resolve;
 const s=sharedWallpaperSession({enabled:true,peer:b,signal:a.signal,show:x=>seen.push(x),request:()=>new Promise(r=>{resolve=r;})});
 const p=s.refresh();a.abort();resolve(selected(3));
 await p;assert.deepEqual(seen,[null]);
});
test('uses a separate group route; never accepts mixed peer/group identifiers',async()=>{
 let seen;
 const create={enabled:true,group:a,show(){},request:async path=>{seen=path;return blank(0);}};
 const c=sharedWallpaperSession(create);
 await c.refresh();
 assert.equal(seen,'/account/social/group-wallpaper/'+a);
 assert.throws(()=>sharedWallpaperSession({...create,peer:b}),/Verified conversation/);
});


test('large square photos fit the shared server pixel cap and retry at half size if needed',async()=>{
 const size=2400, pixels=1024*1024, maxBytes=512*1024;
 const header=new Uint8Array(24);
 header.set([137,80,78,71,13,10,26,10],0);
 header.set([73,72,68,82],12);
 const view=new DataView(header.buffer);
 view.setUint32(16,size);
 view.setUint32(20,size);
 const photo=new Blob([header],{type:'image/png'});
 const attempts=[],revoked=[];
 const canvas={getContext:()=>({fillRect(){},drawImage(){}}),toBlob(done,type){
  attempts.push([this.width,this.height]);
  const n=this.width>=1024?maxBytes+1:32;
  done(new Blob([new Uint8Array(n)],{type}));
 }};
 const env={
  URL:{createObjectURL:()=> 'blob:fixture',revokeObjectURL:u=>revoked.push(u)},
  Image:class{
   naturalWidth=size;
   naturalHeight=size;
   set src(_){queueMicrotask(()=>this.onload?.());}
   removeAttribute(){}
  },
  document:{createElement:()=>canvas}
 };
 const output=await normalizeDmWallpaper(photo,{env,maxOutputBytes:maxBytes,maxOutputPixels:pixels});
 assert.equal(output.size,32);
 assert.deepEqual(attempts,[[1024,1024],[1024,1024],[1024,1024],[512,512]]);
 assert.deepEqual([canvas.width,canvas.height],[0,0]);
 assert.deepEqual(revoked,['blob:fixture']);
 attempts.length=0;
 await normalizeDmWallpaper(photo,{env});
 assert.deepEqual(attempts,[[1280,1280]]);
});
