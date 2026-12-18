import assert from 'node:assert/strict';
import {mountPresenceLifecycle} from '../installed-social/installed-ui/presence-lifecycle.mjs';
const peer='11111111-1111-4711-8111-111111111111', other='22222222-2222-4722-8222-222222222222', fixtureToken='A'.repeat(43), snapshot='B'.repeat(42)+'A';
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
class Wire extends EventTarget{constructor(){super();this.readyState=1;this.sent=[];}send(x){this.sent.push(JSON.parse(x));}close(){this.readyState=3;this.dispatchEvent(new Event('close'));}receive(packet){this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(packet)}));}}
async function fixture(){let now=10000,serial=0,seq=[],timers=new Map(),requests=0,states={state:'online',effective:'idle'};const doc=new EventTarget(); doc.hidden=false;const win=new EventTarget();win.navigator={onLine:true};win.crypto=crypto;win.btoa=btoa;win.setTimeout=(fn,delay)=>{const id=++serial;timers.set(id,[now+delay,fn]);return id;};win.clearTimeout=id=>timers.delete(id);
 const clock=async delay=>{const end=now+delay;for(;;){const d=[...timers].filter(x=>x[1][0]<=end).sort((a,b)=>a[1][0]-b[1][0])[0];if(!d)break;timers.delete(d[0]);now=d[1][0];d[1][1]();await flush();}now=end;await flush();};
 const controller=new AbortController();let current=true;
 const src=mountPresenceLifecycle({now:()=>now,session:{signal:controller.signal,isCurrent:()=>current},client:{presence:{ticket:async()=>fixtureToken,openSocket:()=>{const wire=new Wire();seq.push(wire);return wire;},readPeers:()=>{requests++;return new Promise(resolve=>req.push(resolve));},readSelf:async()=>states,setSelf:async state=>{states={state,effective:state};return true;}}},document:doc,window:win});
 const req=[],visible=[],selves=[]; src.subscribe(peer,v=>visible.push(v?.status??null));src.subscribeSelf(v=>selves.push(v)); await flush(); const ready=async()=>{const ws=seq.at(-1);ws.dispatchEvent(new Event('open'));ws.receive({kind:'ready',revision:0});await flush();return ws;};
 return {req,visible,selves,clock,seq,ready,controller,expireSession:()=>{current=false;controller.abort();},src,get requests(){return requests}};
}
(async()=>{
 let f=await fixture(),ws=await f.ready(); f.req.shift()({rows:[{peer,state:'online'}],snapshot});await flush();assert.equal(f.visible.at(-1),'online');assert.deepEqual(f.selves.at(-1),{state:'online',effective:'idle'});
 await f.clock(12000); const offer=ws.sent.at(-1).proof;assert.equal(offer.snapshot,snapshot);ws.receive({kind:'projection-current',...offer,maxAgeMs:20000});await flush();await f.clock(9000);assert.equal(f.visible.at(-1),'online');
 ws.receive({kind:'changed',revision:1});assert.equal(f.visible.at(-1),null);f.req.shift()({rows:[],snapshot});await flush();assert.equal(f.visible.at(-1),null);assert.equal(f.requests,2);
 ws.receive({kind:'changed',revision:2});const late=f.req.shift();f.expireSession();late({rows:[{peer,state:'dnd'}],snapshot});await flush();assert.equal(f.visible.at(-1),null);
 f=await fixture();ws=await f.ready();f.req.shift()([{peer,state:'online'}]);await flush();assert.ok(!f.visible.includes('online'));assert.equal(ws.readyState,3);
 f=await fixture();ws=await f.ready();f.req.shift()({rows:[{peer,state:'online'}],snapshot});await flush();await f.clock(12000);ws.receive({kind:'alive',revision:0});await f.clock(8000);assert.equal(f.visible.at(-1),null);assert.equal(f.requests,1);
 f=await fixture();ws=await f.ready();f.req.shift()({rows:[{peer,state:'invisible'},{peer:other,state:'idle'}],snapshot});await flush();assert.ok(f.visible.every(x=>x===null));assert.equal(ws.readyState,3);
 f=await fixture();ws=await f.ready();f.req.shift()({rows:[{peer,state:'online'}],snapshot});await flush();await f.clock(12000);ws.receive({kind:'projection-current',revision:0,nonce:fixtureToken,snapshot,maxAgeMs:20000});assert.equal(f.visible.at(-1),null);assert.equal(ws.readyState,3);
 console.log('PASS checked initial read + matched proof, expiry after plain alive, changed/unfriend withdrawal, session-generation invalidation, legacy array rejection, Invisible-row rejection, nonce-mismatch close, effective/explicit owner state');
})().catch(e=>{console.error(e);process.exitCode=1})
