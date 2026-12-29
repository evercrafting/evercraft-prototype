const assert=require('node:assert/strict'),{test}=require('node:test'),{readFileSync}=require('node:fs'),{runInNewContext}=require('node:vm');
const app=readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('function cancelSharedTapPress('),app.indexOf('function moveSharedTapPress('))+app.slice(app.indexOf('function presentDecklistAcceptedPress('),app.indexOf('function openCardQuickActions('));
function fixture({decklist=true,reduced=false}={}){
  let declaration='',priority='',next=0;
  const frames=new Map(),animations=[];
  const style={getPropertyValue:k=>k==='scale'?declaration:'',getPropertyPriority:()=>priority,
    setProperty(k,v,p=''){assert.equal(k,'scale');declaration=String(v);priority=p;},removeProperty(k){assert.equal(k,'scale');declaration='';priority='';}};
  const svg={style,animate(keyframes,options){
    let resolve,reject;
    const anim={keyframes,options,playState:'running',pauses:0,plays:0,cancels:0,finished:new Promise((yes,no)=>{resolve=yes;reject=no;}),
      pause(){this.pauses++;this.playState='paused';},play(){this.plays++;this.playState='running';},
      cancel(){this.cancels++;this.playState='idle';reject(Error('cancelled'));},finish(){this.playState='finished';resolve();}};
    animations.push(anim);return anim;
  }};
  const face={isConnected:true,matches:s=>decklist&&s==='.ec-card-quick-trigger[data-quick-from="decklist"]',querySelector:()=>svg,animate(){assert.fail('must not animate the menu button');}};
  const context={sharedTapPress:null,sharedTapReduced:{matches:reduced},sharedEllipsisGlyph:()=>svg,
    sharedTapMotionTiming:()=>({press:80,feedback:150,curve:'ease-out',scale:'.97',opacity:.96}),AbortController,
    requestAnimationFrame(fn){const id=++next;frames.set(id,fn);return id;},cancelAnimationFrame(id){frames.delete(id);},
    getComputedStyle(){assert.fail('accepted feedback must not force layout');}};
  const api=runInNewContext(source+';({playSharedTapPress,cancelSharedTapPress,presentDecklistAcceptedPress})',context);
  const frame=()=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn());};
  return {api,face,frames,animations,frame,style,scale:()=>declaration,active:()=>context.sharedTapPress};
}
test('deck menu accepts the tap immediately, paints the compressed glyph before resuming rebound, then restores inline style',async()=>{
  const f=fixture();f.api.presentDecklistAcceptedPress(f.face);
  const [a]=f.animations;
  assert.equal(f.scale(),'.84');assert.equal(a.pauses,1);assert.equal(a.plays,0);assert.equal(f.frames.size,1);
  f.frame();assert.equal(f.scale(),'.84');assert.equal(a.plays,0);assert.equal(f.frames.size,1);
  f.frame();assert.equal(a.plays,1);assert.equal(f.frames.size,0);
  assert.equal(a.options.duration,240);assert.equal(a.keyframes.at(-1).scale,'1');
  a.finish();await new Promise(resolve=>setImmediate(resolve));assert.equal(f.scale(),'');assert.equal(f.active(),null);
});
test('dismissal, interrupted/rapid taps and detached nodes cannot restart stale paint-aligned feedback',async()=>{
  const f=fixture();f.style.setProperty('scale','1','important');
  f.api.presentDecklistAcceptedPress(f.face);f.frame();const a=f.animations[0];
  f.api.presentDecklistAcceptedPress(f.face);const b=f.animations[1];assert.equal(a.playState,'idle');assert.equal(f.frames.size,1);
  f.frame();f.api.cancelSharedTapPress();assert.equal(f.frames.size,0);f.frame();assert.equal(a.plays,0);assert.equal(b.plays,0);
  await new Promise(resolve=>setImmediate(resolve));assert.equal(f.scale(),'1');assert.equal(f.style.getPropertyPriority('scale'),'important');
  f.api.presentDecklistAcceptedPress(f.face);f.face.isConnected=false;f.frame();f.frame();
  assert.equal(f.animations[2].plays,0);assert.equal(f.active(),null);assert.equal(f.frames.size,0);
});
test('leave other accepted controls and reduced motion unchanged',async()=>{
  const normal=fixture({decklist:false});normal.api.playSharedTapPress(null,normal.face);
  assert.equal(normal.animations[0].pauses,0);assert.equal(normal.frames.size,0);
  normal.api.cancelSharedTapPress();await new Promise(resolve=>setImmediate(resolve));
  const reduced=fixture({reduced:true});reduced.api.presentDecklistAcceptedPress(reduced.face);
  assert.equal(reduced.scale(),'');assert.equal(reduced.animations.length,0);assert.equal(reduced.frames.size,0);
});
