const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const slice=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a);assert(a>=0&&b>a);return app.slice(a,b);};
const src=slice("function cardFlightHandoff(","function cardFlightPullLayers(");
const sandbox={};
const api=runInNewContext(src+"\n({profile:CARD_ARTWORK_FLIGHT,timing:cardFlightGeometryTiming,matrix:cardFlightMatrix,foreground:cardFlightForegroundTransformFrames,opacity:cardFlightOpacityFrames,handoff:cardFlightHandoff,watch:watchCardFlight})",sandbox);
test("Directory, Decklist and enlarged-card motion share a single artwork timing policy",()=>{
  const deck=slice("/* Decklist card detail:","/* The shared card detail uses");
  const dir=slice("/* The shared card detail uses","  // The actual sheet stays mounted");
  for(const adapter of [deck,dir]){
    assert.match(adapter,/CARD_ARTWORK_FLIGHT\.open:CARD_ARTWORK_FLIGHT\.close/);
    assert.match(adapter,/cardFlightGeometryTiming\(duration,returningPull\)/);
    assert.match(adapter,/cardFlightMatrix\(from,frame\)/);
    assert.match(adapter,/cardFlightSnapshot\(image,/);
    assert.match(adapter,/watchCardFlight\(motion,/);
  }
  assert.match(slice("function startSharedEntry(","function syncSharedReturn("),/CARD_ARTWORK_FLIGHT\.open/);
  assert.match(slice("function animateSharedCard(","function completeSharedEntry("),/cardFlightGeometryTiming\(duration,returningSwipe\)/);
  assert.equal(api.timing(api.profile.open).duration,205);
  assert.equal(api.timing(api.profile.close,true).easing,api.profile.returnCurve);
  assert.equal(api.matrix({left:15,top:20,width:50,height:70},{left:5,top:10,width:100,height:140}),
    "translate3d(10px,10px,0) scale(0.5,0.5)");
});
test("opaque carousel foreground only joins at the Directory content handoff, including reversal",()=>{
  for(const matte of [0,.25,.65,1]){
    const handoff=api.handoff(true,matte,0);
    const detail=api.opacity(0,1,"content",true,handoff);
    const side=api.foreground("translate3d(-300px,0,0) scale(.9)","scale(.9)",handoff);
    assert.equal(side.at(-2).offset,detail.at(-2).offset);
    assert.equal(side.at(-2).easing,detail.at(-2).easing);
    assert.equal(side[0].transform,side.at(-2).transform);
    assert.notEqual(side[0].transform,side.at(-1).transform);
    assert(side.every(frame=>!Object.hasOwn(frame,"opacity")));
  }
  assert(api.opacity(1,0,"content",false,0).every(frame=>frame.opacity===0));
  assert.match(slice("function paintCardPull(","function readCardPull("),/decklistPullSidePose\(side,frame\.chrome\?\?frame\.shade\)/);
});
test("one completion watchdog honors pause and retires a stale transaction",()=>{
  let now=0,seq=0,calls=0,active=true;
  const timers=new Map();
  Object.assign(sandbox,{performance:{now:()=>now},setTimeout(fn,ms){const id=++seq;timers.set(id,{fn,ms});return id;}});
  const advance=(motion,time)=>{now=time;const timer=timers.get(motion.timer);assert(timer);timers.delete(motion.timer);timer.fn();};
  const motion={},clock={playState:"paused",finish(){this.playState="finished";this.onfinish?.();}};
  api.watch(motion,clock,205,()=>active,()=>{calls++;active=false;});
  advance(motion,250);assert.equal(calls,0);
  clock.playState="running";advance(motion,450);
  assert.equal(calls,1,"native completion and the fallback cannot both retire a transaction");
  const stale={},staleClock={playState:"finished"};
  api.watch(stale,staleClock,205,()=>false,()=>calls++);
  advance(stale,700);assert.equal(calls,1);
});
