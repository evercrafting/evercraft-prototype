const test=require('node:test'),assert=require('node:assert/strict');
const {createBoundedArtworkLookahead:create}=require('./support/bounded-artwork-lookahead.cjs');
function fixture(){
 let observer,handler,id=0,paused=false;const warmed=[];
 class IO {get scrollMargin(){return '50% 0px'} constructor(fn,opts){this.fn=fn;this.opts=opts;this.targets=new Set();observer=this}observe(i){this.targets.add(i)}unobserve(i){this.targets.delete(i)}disconnect(){this.targets.clear()}}
 const controller=create({Observer:IO,requestIdle:f=>{handler=f;return ++id},cancelIdle:()=>handler=null,warm:u=>warmed.push(u),isPaused:()=>paused});
 const image=(i,opts={})=>({isConnected:true,loading:'lazy',currentSrc:'normal-'+i,complete:false,naturalWidth:0,getAttribute:()=>null,...opts});
 const tick=(budget=8)=>{const f=handler;handler=null;f?.({timeRemaining:()=>budget})};
 const notify=(images,isIntersecting=true)=>observer.fn(images.map(target=>({target,isIntersecting})));
 return {controller,observer,warmed,image,tick,notify,pause:v=>paused=v};
}
test('bounded native lookahead, low-priority one-image idle drain, no eager/source changes',()=>{
 const f=fixture(),items=Array.from({length:40},(_,i)=>f.image(i));
 items.forEach(i=>f.controller.observe(i));f.notify(items);
 assert.deepEqual(f.observer.opts,{rootMargin:'0px',scrollMargin:'50% 0px'});
 assert.equal(f.controller.stats().queued,6);f.tick();assert.deepEqual(f.warmed,['normal-0']);
 assert.equal(f.controller.stats().queued,5);assert.equal(items[0].loading,'lazy');assert.equal(items[0].currentSrc,'normal-0');
 for(let i=0;i<10;i++)f.tick();assert.equal(f.warmed.length,6);
});
test('paused, stale, decoded, unresolved responsive and retired images never warm',()=>{
 const f=fixture(),stale=f.image(1),outside=f.image(2),decoded=f.image(3,{complete:true,naturalWidth:488}),
  responsive=f.image(4,{currentSrc:'',getAttribute:k=>k==='srcset'?'a 300w,b 600w':'a'}),visible=f.image(5);
 const items=[stale,outside,decoded,responsive,visible];items.forEach(i=>f.controller.observe(i));
 f.pause(true);f.notify(items);f.tick();assert.deepEqual(f.warmed,[]);
 stale.isConnected=false;f.notify([outside],false);f.controller.retire(visible);
 f.pause(false);f.controller.resume();f.tick();assert.deepEqual(f.warmed,[]);
 assert(!f.observer.targets.has(stale));assert(!f.observer.targets.has(visible));
});
test('insufficient idle budget and unsupported native features are safe no-ops',()=>{
 const f=fixture(),i=f.image(1);f.controller.observe(i);f.notify([i]);f.tick(0);
 assert.deepEqual(f.warmed,[]);assert.equal(f.controller.stats().idle,false);
 f.controller.dispose();f.tick();assert.equal(f.observer.targets.size,0);
 assert.equal(create({Observer:class{},requestIdle:()=>1,cancelIdle:()=>{},warm:()=>{throw Error('unexpected')}}),null);
});
