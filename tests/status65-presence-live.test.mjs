import test from 'node:test';
import assert from 'node:assert/strict';
import {mountPresenceLifecycle} from '../installed-social/installed-ui/presence-lifecycle.mjs';
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
test('admission, invalidation and liveness use push, not polling; sign out fences later results',async()=>{
 let now=0,serial=0,reads=0;let data=[{peer:id,state:'online'}];
 const timers=new Map(), document=new EventTarget(),window=new EventTarget(),ac=new AbortController(),ws=new EventTarget();
 Object.assign(window,{navigator:{onLine:true},setTimeout(fn,ms){timers.set(++serial,[now+ms,fn]);return serial;},clearTimeout(id){timers.delete(id);}});
 const sent=[];
 Object.assign(ws,{readyState:1,close(){this.readyState=3;},send(s){sent.push(JSON.parse(s));}});
 const frame=(kind,revision)=>ws.dispatchEvent(new MessageEvent('message',{data:JSON.stringify({kind,revision})}));
 const seen=[];
 const source=mountPresenceLifecycle({client:{presence:{ticket:async()=>'a'.repeat(43),openSocket:()=>ws,readPeers:async()=>{reads++;return await data;},readSelf:async()=>'invisible',setSelf:async()=>true}},
  session:{signal:ac.signal,isCurrent:()=>!ac.signal.aborted},document,window,now:()=>now});
 const availability=[];
 source.subscribeAvailability(on=>availability.push(on));
 source.subscribe(id,v=>seen.push(v?.status??null));
 await flush();assert.equal(reads,0);
 ws.dispatchEvent(new Event('open'));assert.deepEqual(sent[0],{t:'admit',ticket:'a'.repeat(43)});
 frame('ready',0);await flush();assert.equal(reads,1);assert.equal(seen.at(-1),'online');
 assert.equal(await source.readSelf(),'invisible');assert.equal(await source.setSelf('invisible'),'saved');
 now=12000;
 for(const [k,[at,fn]] of [...timers])if(at<=now){timers.delete(k);fn();}
 assert.deepEqual(sent.at(-1),{t:'beat'});
 frame('alive',0);await flush();assert.equal(reads,1);assert.equal(seen.at(-1),'online');
 let deadline;source.subscribe(id,v=>{deadline=v?.expiresAt;})();assert.equal(deadline,24_000);
 data=[];frame('changed',1);assert.equal(seen.at(-1),null);await flush();assert.equal(reads,2);
 let resolve;
 data=new Promise(r=>{resolve=r;});frame('changed',2);await flush();
 ac.abort();resolve([{peer:id,state:'dnd'}]);await flush();assert.equal(seen.at(-1),null);assert.equal(ws.readyState,3);
 assert.deepEqual(availability,[false,true,false]);
});
