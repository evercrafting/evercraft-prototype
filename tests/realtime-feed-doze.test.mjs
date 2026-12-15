// Idle doze for the private event long-poll: an untouched open chat backs off to one long-poll per ~minute,
// any input wakes it at once with a 'connect' catch-up, and active use is unchanged.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createActivityFeed} from '../installed-social/installed-ui/realtime-feed.mjs';

function rig({idleMs=300000,dozeGapMs=40000}={}){
  const clock={t:0}, listeners=new Map(), gaps=[], calls=[];
  const doc={visibilityState:'visible',addEventListener:(type,fn)=>listeners.set(type,fn)};
  const env={document:doc,navigator:{onLine:true},addEventListener(){}};
  let pending=[];
  const sleep=(ms,abort)=>new Promise(resolve=>{
    gaps.push(ms);
    const entry={ms,resolve};pending.push(entry);
    abort?.addEventListener('abort',()=>{pending=pending.filter(e=>e!==entry);resolve();},{once:true});
  });
  let cursor=0, changeNext=false;
  // Each long-poll "holds" 20 s of fake time, then answers.
  // Requests stay open until the test answers them (answer() = the server's 20 s hold elapsing).
  let open=null;
  const request=({cursor:sent})=>{calls.push({at:clock.t,cursor:sent});return new Promise(resolve=>{open=resolve;});};
  const answer=async()=>{const fn=open;open=null;assert.ok(fn,'a long-poll is open');clock.t+=20000;
    if(changeNext){changeNext=false;cursor++;fn(Response.json({cursor:String(cursor),changed:true}));}
    else fn(Response.json({cursor:String(cursor),changed:false}));
    for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
  const stop=new AbortController();
  const feed=createActivityFeed({request,signal:stop.signal,env,sleep,now:()=>clock.t,idleMs,dozeGapMs});
  const tick=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setImmediate(r));};
  const releaseGap=async()=>{const e=pending.shift();if(e){clock.t+=e.ms;e.resolve();}await tick();};
  return {clock,listeners,gaps,calls,feed,stop,tick,releaseGap,answer,polling:()=>!!open,pendingCount:()=>pending.length,
    change:()=>{changeNext=true;},input:type=>listeners.get(type)?.()};
}

test('active use: back-to-back long-polls, no doze gaps',async()=>{
  const r=rig();const kinds=[];r.feed.subscribe(k=>kinds.push(k));
  await r.tick();
  // 30 polls = 10 minutes; the user taps once a minute, so idle never reaches 5 minutes.
  for(let i=0;i<30;i++){if(i%3===0)r.input('pointerdown');await r.answer();assert.equal(r.polling(),true,'next poll starts at once');}
  assert.equal(r.feed.dozing,false);
  assert.equal(r.gaps.length,0,'no waiting between polls while the user is active');
  assert.equal(r.calls.length,31);assert.equal(kinds[0],'connect');
  r.stop.abort();await r.tick();
});

test('untouched for 5 min: dozes with a 40 s gap between polls, still delivers changes, input wakes with connect',async()=>{
  const r=rig();const kinds=[];r.feed.subscribe(k=>kinds.push(k));
  await r.tick();
  let polls=0;while(!r.pendingCount()){await r.answer();polls++;assert.ok(polls<40);}
  assert.equal(r.feed.dozing,true);assert.equal(r.feed.connected,true,'still connected while dozing');
  assert.equal(r.clock.t,300000,'doze starts exactly when 5 idle minutes have passed');
  assert.equal(r.polling(),false,'no request open during the gap');
  assert.deepEqual(r.gaps,[40000]);
  const before=r.calls.length;
  r.change();await r.releaseGap();
  assert.equal(r.calls.length,before+1,'one long-poll per gap');
  await r.answer();
  assert.equal(kinds.at(-1),'change','changes still arrive while dozing');
  assert.equal(r.pendingCount(),1,'back in the next gap');
  // Over an idle hour: 60 s per cycle (20 s held + 40 s gap) = 60 polls/h instead of 180.
  const start={t:r.clock.t,n:r.calls.length};
  while(r.clock.t-start.t<3600000){await r.releaseGap();await r.answer();}
  const perHour=(r.calls.length-start.n)*3600000/(r.clock.t-start.t);
  assert.equal(perHour,60,'60 long-polls per idle hour');
  const n=r.calls.length;const connects=kinds.filter(k=>k==='connect').length;
  r.input('touchstart');await r.tick();
  assert.equal(r.feed.dozing,false,'input ends the doze');
  assert.equal(r.calls.length,n+1,'input reconnects immediately, without waiting out the gap');
  assert.equal(r.calls[n].cursor,null,'the reconnect is a fresh connect');
  await r.answer();
  assert.equal(kinds.filter(k=>k==='connect').length,connects+1,'subscribers catch up via connect');
  assert.equal(r.polling(),true,'and polling continues back-to-back');
  r.stop.abort();await r.tick();
});

test('hidden page or unsubscribe stops the loop even mid-doze',async()=>{
  const r=rig({idleMs:0});const off=r.feed.subscribe(()=>{});
  await r.tick();await r.answer();await r.answer();
  assert.equal(r.pendingCount(),1);assert.equal(r.feed.dozing,true);
  off();await r.tick();
  assert.equal(r.pendingCount(),0,'gap cancelled');
  assert.equal(r.polling(),false,'no more polls');
  assert.equal(r.feed.dozing,false);assert.equal(r.feed.connected,false);
});
