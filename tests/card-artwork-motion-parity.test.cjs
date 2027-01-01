const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const app=readFileSync("app.js","utf8");
const slice=(start,end)=>{const a=app.indexOf(start),b=app.indexOf(end,a);assert(a>=0&&b>a);return app.slice(a,b);};
const source=slice("function cardFlightHandoff(","function animateSharedCard(");
const exportsText=";({profile:CARD_ARTWORK_FLIGHT,duration:cardFlightDuration,foreground:cardFlightForegroundStartFrames,opacity:cardFlightOpacityFrames,handoff:cardFlightHandoff,pull:cardFlightPullLayers})";
const api=runInNewContext(source+exportsText);
test("Directory, Decklist and enlarged-card motion consume a shared tuning policy without changing reviewed nominal durations",()=>{
  const deck=slice("/* Decklist card detail:","/* The shared card detail uses");
  const dir=slice("/* The shared card detail uses","  // The actual sheet stays mounted");
  for(const adapter of [deck,dir]){
    assert.match(adapter,/OPEN_MS=205,CLOSE_MS=175,EASE=CARD_ARTWORK_FLIGHT\.curve/);
    assert.match(adapter,/function flight\([\s\S]*?const duration=cardFlightDuration\(/);
    assert.match(adapter,/returningPull\?CARD_ARTWORK_PULL_RETURN_CURVE:EASE/);
    assert.match(adapter,/clock\.onfinish=finish/);
  }
  assert.match(slice("function startSharedEntry(","function syncSharedReturn("),/cardFlightDuration\(205,"open"\)/);
  assert.match(slice("function en(fromHistory", 'addEventListener("popstate"'),/cardFlightDuration\(nominalDuration,"close"\)/);
  assert.match(slice("function animateSharedCard(","function completeSharedEntry("),/returningSwipe\?CARD_ARTWORK_PULL_RETURN_CURVE:CARD_ARTWORK_FLIGHT\.curve/);
  assert.match(slice("function settleCardPull(","function bindViewerPullToClose("),/cardFlightDuration\(nominalDuration,dismiss\?"close":"pullCancel"\)/);
  assert.equal(api.duration(205,"open"),205);assert.equal(api.duration(175,"close"),175);assert.equal(api.duration(160,"pullCancel"),160);
  // A future policy-only tuning changes every caller's duration; the original
  // reviewed per-route baselines need not be independently edited.
  const tuned=runInNewContext(source.replace("openScale:1,closeScale:1,pullCancelScale:1","openScale:1.2,closeScale:.8,pullCancelScale:1.1")+exportsText);
  assert.equal(tuned.duration(205,"open"),246);
  assert.equal(tuned.duration(175,"close"),140);
  assert.equal(tuned.duration(160,"pullCancel"),176);
});
test("opaque carousel foreground uses the Directory content boundary, including interrupted reversal",()=>{
  for(const matte of [0,.25,.65,1]){
    const handoff=api.handoff(true,matte,0);
    const detail=api.opacity(0,1,"content",true,handoff);
    const side=[...api.foreground("translate3d(-300px,0,0) scale(.9)",handoff),{offset:1,transform:"scale(.9)"}];
    assert.equal(side.at(-2).offset,detail.at(-2).offset);
    assert.equal(side.at(-2).easing,detail.at(-2).easing);
    assert.equal(side[0].transform,side.at(-2).transform);
    assert.notEqual(side[0].transform,side.at(-1).transform);
    assert(side.every(frame=>!Object.hasOwn(frame,"opacity")));
  }
  assert(api.opacity(1,0,"content",false,0).every(frame=>frame.opacity===0));
  assert.match(slice("/* Decklist card detail:","/* The shared card detail uses"),/cardFlightForegroundStartFrames\(neighborFrom\?\.\[i\]\?\?exitTransform\(el,viewer\),handoff\)/);
  assert.match(slice("function paintCardPull(","function readCardPull("),/decklistPullSidePose\(side,frame\.chrome\?\?frame\.shade\)/);
  // Pull cancel returns side previews on the same eased keys as the center card spring-back.
  assert.match(slice("function settleCardPull(","function bindViewerPullToClose("),/const level=sideFrom\+\(sideTo-sideFrom\)\*ease;/);
});
test("the existing single-owner lifecycle keeps both adapters' cancellation and interrupted returns intact",()=>{
  for(const adapter of [slice("/* Decklist card detail:","/* The shared card detail uses"),slice("/* The shared card detail uses","  // The actual sheet stays mounted")]){
    assert.match(adapter,/clock\.onfinish=finish/);
    assert.match(adapter,/clock\.playState==="paused"/);
    assert.match(adapter,/state!==s\|\|s\.motion!==motion\|\|motion\.handingOff/);
  }
  assert.equal(api.pull(76).shade,0);
});
