import assert from 'node:assert/strict';
import {test} from 'node:test';
import {groupMediaPath,isGroupMediaRequest,verifiedGroupMediaMetadata,groupMediaFormData,privateGroupMediaTransport} from '../installed-social/installed-ui/group-media-transport.mjs';
import {mountGroupMediaPreview} from '../installed-social/installed-ui/group-media-preview.mjs';
const id=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const group=id(1),other=id(2),clientId=id(3);
const jpeg=new Blob([Uint8Array.from([255,216,255,217])],{type:'image/jpeg'});
const gif=new Blob(['GIF89a012'],{type:'image/gif'});
const draft={clientId,type:'image/gif',file:gif,thumb:jpeg};
const meta={groupId:group,seq:12,type:'image/gif',width:320,height:240};
const headers={'Cache-Control':'private, no-store'};
const receipt=(value={groupId:group,seq:12})=>Response.json(value,{headers});
const image=(blob=gif,extra={})=>new Response(blob,{headers:{...headers,'Content-Type':blob.type,...extra}});
const consent=request=>privateGroupMediaTransport({enabled:true,request});
const denied=status=>Object.assign(new Error('Denied'),{status});

test('transport and preview cannot activate accidentally',()=>{
 assert.equal(privateGroupMediaTransport(),null);
 assert.throws(()=>privateGroupMediaTransport({enabled:true}),/verified/i);
 assert.equal(mountGroupMediaPreview(null),null);
 assert.equal(mountGroupMediaPreview(null,{enabled:true}),null);
 const a=new AbortController();a.abort();
 assert.equal(mountGroupMediaPreview(null,{enabled:true,signal:a.signal}),null);
});

test('group transport grammar rejects direct, cross-origin, ambiguous and duplicate requests',async()=>{
 const base='/account/social/group-media/'+group;
 assert.equal(groupMediaPath(group),base);
 assert.equal(groupMediaPath(group,12,true),base+'/12?rendition=thumb');
 assert(isGroupMediaRequest(base+'/12',{method:'GET'}));
 assert(isGroupMediaRequest(base+'/12?rendition=thumb',{method:'GET'}));
 assert(isGroupMediaRequest(base+'/12',{method:'DELETE'}));
 for(const path of ['https://broker.example'+base+'/12','/account/social/media/'+group,base+'/0',base+'/01',base+'/1.0',base+'/9007199254740992',base+'/12/extra',base+'/12?rendition=thumb&x=1',base+'/12??rendition=thumb',base+'/12?rendition=thumb?',base+'/%31',base+'/../12'])
   assert(!isGroupMediaRequest(path,{method:'GET'}),path);
 assert(!isGroupMediaRequest(base+'/12?rendition=thumb',{method:'DELETE'}));
 assert(!isGroupMediaRequest(base+'/12',{method:'GET',body:null}));
 assert.throws(()=>groupMediaPath(group,0),{status:400});
 assert.throws(()=>groupMediaPath(group,undefined,true),{status:400});
 const form=await groupMediaFormData(draft,' Caption ');
 assert(isGroupMediaRequest(base,{method:'POST',body:form}));
 assert.deepEqual([...form.keys()],['clientId','caption','file','thumb']);
 assert.equal(form.get('caption'),'Caption');
 assert.equal(form.get('file').name,'attachment.gif');
 for(const [key,value] of [['peer',other],['groupId',other],['objectKey','group/other'],['clientId',clientId]]){
  form.append(key,value);
  assert(!isGroupMediaRequest(base,{method:'POST',body:form}),key);
  form.delete(key);if(key==='clientId')form.set(key,clientId);
 }
 assert(!isGroupMediaRequest(base+'/12',{method:'POST',body:form}));
 await assert.rejects(groupMediaFormData({...draft,type:'image/jpeg'}),{status:400});
 await assert.rejects(groupMediaFormData({...draft,file:new Blob(['invalid'],{type:'image/gif'})}),{status:415});
 await assert.rejects(groupMediaFormData(draft,'a'.repeat(2001)),{status:400});
});

test('scope and dimensions must match authoritative group metadata exactly',async()=>{
 assert.deepEqual(verifiedGroupMediaMetadata(group,meta),meta);
 assert(Object.isFrozen(verifiedGroupMediaMetadata(group,meta)));
 for(const bad of [{...meta,groupId:other},{...meta,seq:'12'},{...meta,width:0},{...meta,width:100000,height:100000},{...meta,type:'image/svg+xml'},{...meta,url:'https://example.invalid/image'},{...meta,storageKey:'other'}])
  assert.throws(()=>verifiedGroupMediaMetadata(group,bad),{status:502});
 let called=0;
 const c=consent(async()=>{called++;return image();});
 await assert.rejects(c.read(other,meta),{status:502});
 await assert.rejects(c.readThumb(other,meta),{status:502});
 await assert.rejects(c.revoke(other,meta),{status:502});
 assert.equal(called,0);
});

test('upload is explicitly retried with the same client ID; exact private receipt only',async()=>{
 const requests=[];
 const c=consent(async(path,opts)=>{requests.push([path,opts]);return requests.length===1?new Response(null,{status:429}):receipt();});
 await assert.rejects(c.send(group,draft,'Hi'),{status:429});
 assert.equal(requests.length,1);
 assert.equal(await c.send(group,draft,'Hi'),12);
 assert.equal(requests.length,2);
 for(const [path,opts] of requests){
  assert.equal(path,groupMediaPath(group));assert.equal(opts.method,'POST');
  assert.equal(opts.body.get('clientId'),clientId);
  assert.equal(opts.body.get('caption'),'Hi');
  assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
 }
 for(const packet of [{groupId:other,seq:12},{groupId:group,seq:'12'},{groupId:group,seq:0},{groupId:group,seq:12,url:'https://example.invalid'}]){
  await assert.rejects(consent(async()=>receipt(packet)).send(group,draft,''),{status:502});
 }
 await assert.rejects(consent(async()=>Response.json({groupId:group,seq:12})).send(group,draft,''),{status:502});
});

test('private images and retries are bounded, verified, and never fetched through the direct lane',async()=>{
 const calls=[];
 const c=consent(async(path,opts)=>{calls.push([path,opts]);return image(path.endsWith('?rendition=thumb')?jpeg:gif);});
 const result=await c.read(group,meta);assert.equal(result.type,'image/gif');assert.equal(await result.blob.text(),'GIF89a012');
 assert.equal((await c.readThumb(group,meta)).type,'image/jpeg');
 assert.deepEqual(await c.read(group,meta,{reducedMotion:true}),{type:'image/gif',blob:null,animated:true});
 assert.deepEqual(calls.map(x=>x[0]),[groupMediaPath(group,12),groupMediaPath(group,12,true),groupMediaPath(group,12)]);
 assert(calls.every(x=>x[1].cache==='no-store'&&x[1].credentials==='omit'));
 for(const make of [
  ()=>image(gif,{'Cache-Control':'public'}),
  ()=>image(gif,{'Cache-Control':'no-store=false'}),
  ()=>image(gif,{'Content-Type':'image/jpeg'}),
  ()=>image(new Blob(['wrong'],{type:'image/gif'})),
  ()=>image(gif,{'Content-Length':'4194305'}),
  ()=>image(gif,{'Content-Length':'1'}),
  ()=>image(new Blob([new Uint8Array(4*1024*1024+1)],{type:'image/gif'}))
 ])await assert.rejects(consent(async()=>make()).read(group,meta),{status:502});
 await assert.rejects(consent(async()=>image(gif)).readThumb(group,meta),{status:502});
 await assert.rejects(consent(async()=>new Response(null,{status:403})).read(group,meta),{status:403});
});

test('abort cancels even a just-arrived response and prevents its consumption',async()=>{
 const a=new AbortController();let cancelled=false;
 const c=consent(async()=>{
  a.abort();
  return new Response(new ReadableStream({cancel(){cancelled=true;}}),{headers:{...headers,'Content-Type':'image/gif'}});
 });
 await assert.rejects(c.read(group,meta,{signal:a.signal}),{name:'AbortError'});
 assert(cancelled);
 const b=new AbortController();let streamCancelled=false;
 const r=consent(async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array([71,73,70]));},cancel(){streamCancelled=true;}}),{headers:{...headers,'Content-Type':'image/gif'}}));
 const pending=r.read(group,meta,{signal:b.signal});await new Promise(resolve=>setTimeout(resolve,0));b.abort();
 await assert.rejects(pending,{name:'AbortError'});assert(streamCancelled);
});

test('delete requires a verified exact group target and 204 no-store receipt',async()=>{
 const calls=[];let status=204;
 const c=consent(async(path,opts)=>{calls.push([path,opts.method]);return new Response(null,{status,headers});});
 await c.revoke(group,meta);
 assert.deepEqual(calls,[[groupMediaPath(group,12),'DELETE']]);
 status=200;await assert.rejects(c.revoke(group,meta),{status:502});
 status=403;await assert.rejects(c.revoke(group,meta),{status:403});
});

// A minimal DOM/URL fixture exercises async lifetime and race handling, not
// visual geometry or hardware timing. The separate browser case does that.
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(reduce=false){
 const life=new AbortController(),motion=new EventTarget();motion.matches=reduce;
 const active=new Set(),revoked=[],decodes=[];
 const doc={};
 class Element extends EventTarget{
  constructor(tag){super();this.tag=tag;this.children=[];this.style={};this.dataset={};this.ownerDocument=doc;}
  get isConnected(){return this.tag==='root'||!!this.parent?.isConnected;}
  get firstChild(){return this.children[0]||null;}
  append(el){el.parent=this;this.children.push(el);}
  replaceChildren(...nodes){for(const child of this.children)child.parent=null;this.children=[];nodes.forEach(node=>this.append(node));}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(el=>el!==this);this.parent=null;}}
  setAttribute(){}
  decode(){const d=deferred();decodes.push(d);return d.promise;}
 }
 doc.createElement=tag=>new Element(tag);
 let counter=0;
 const env={matchMedia:()=>motion,URL:{createObjectURL:()=>{const value='blob:'+ ++counter;active.add(value);return value;},revokeObjectURL:value=>{assert(active.delete(value));revoked.push(value);}}};
 const root=new Element('root');
 const queue=[];
 const transport={readThumb:()=>{const d=deferred();queue.push(['thumb',d]);return d.promise;},read:(_group,_meta,opts)=>{const d=deferred();queue.push(['full',d,opts]);return d.promise;}};
 const view=mountGroupMediaPreview(root,{enabled:true,group,metadata:meta,transport,signal:life.signal,env});
 return {life,motion,active,revoked,decodes,queue,view,root};
}
test('thumbnail stays visible through full decode, then swaps without changing reserved dimensions',async()=>{
 const f=fixture();await tick();const box=f.view.element;
 const size={...box.style};
 f.queue[0][1].resolve(jpeg);await tick();f.decodes[0].resolve();await tick();
 assert.equal(box.dataset.state,'preview');const thumb=box.firstChild;
 f.queue[1][1].resolve({blob:gif});await tick();assert.equal(box.firstChild,thumb);
 f.decodes[1].resolve();await f.view.settled();
 assert.equal(box.dataset.state,'ready');assert.notEqual(box.firstChild,thumb);assert.deepEqual(box.style,size);assert.equal(f.active.size,1);
 f.life.abort();assert.equal(f.active.size,0);assert.equal(f.root.children.length,0);
});
test('full authorization denial removes already painted thumbnail and never offers retry',async()=>{
 const f=fixture();await tick();f.queue[0][1].resolve(jpeg);await tick();f.decodes[0].resolve();await tick();
 assert.equal(f.active.size,1);f.queue[1][1].reject(denied(403));await f.view.settled();
 assert.equal(f.view.element.dataset.state,'gone');assert.equal(f.view.element.firstChild.tag,'span');assert.equal(f.active.size,0);f.life.abort();
});
test('late thumbnail cannot replace ready full image, including after disposal',async()=>{
 const f=fixture();await tick();f.queue[0][1].resolve(jpeg);await tick();
 f.queue[1][1].resolve({blob:gif});await tick();f.decodes[1].resolve();await f.view.settled();
 const img=f.view.element.firstChild;f.decodes[0].resolve();await tick();assert.equal(f.view.element.firstChild,img);assert.equal(f.active.size,1);
 f.life.abort();assert.equal(f.active.size,0);
});
test('reduced motion never paints a GIF and responds to preference changes',async()=>{
 const f=fixture(true);await tick();assert.equal(f.queue[1][2].reducedMotion,true);
 f.queue[1][1].resolve({blob:null,type:'image/gif'});await tick();assert.equal(f.view.element.dataset.still,'true');
 f.queue[0][1].resolve(jpeg);await tick();f.decodes[0].resolve();await f.view.settled();
 assert.equal(f.view.element.dataset.state,'preview');assert.equal(f.active.size,1);
 f.motion.matches=false;f.motion.dispatchEvent(new Event('change'));await tick();
 assert.equal(f.active.size,0);assert.equal(f.queue[3][2].reducedMotion,false);
 f.queue[3][1].resolve({blob:gif});await tick();f.life.abort();f.decodes[1].resolve();await f.view.settled();assert.equal(f.active.size,0);
 f.queue[2][1].resolve(jpeg);await tick();assert.equal(f.active.size,0);
});
test('transient failure can retry; stale thumbnail and failed decode cannot leak URLs',async()=>{
 const f=fixture();await tick();
 f.queue[0][1].resolve(jpeg);await tick();f.decodes[0].resolve();await tick();
 f.queue[1][1].reject(denied(503));await f.view.settled();
 assert.equal(f.view.element.dataset.state,'failed');assert.equal(f.view.element.firstChild.tag,'button');assert.equal(f.active.size,0);
 f.view.element.firstChild.dispatchEvent(new Event('click'));await tick();assert.equal(f.queue.length,4);
 f.queue[3][1].resolve({blob:gif});await tick();f.decodes[1].reject(Error('Invalid image'));await f.view.settled();
 assert.equal(f.view.element.dataset.state,'failed');assert.equal(f.active.size,0);
 f.queue[2][1].resolve(jpeg);await tick();assert.equal(f.active.size,0);f.life.abort();
});
