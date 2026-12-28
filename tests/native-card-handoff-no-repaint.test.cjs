const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

const app=fs.readFileSync("app.js","utf8");
const source=app.slice(app.indexOf("function Ud(e){"),app.indexOf("function enlargedReverse(view){"));
assert(source.startsWith("function Ud(e){"));

function mountedGesture(){
  let clock=1000, paints=0, settled=0, swaps=0;
  const pending=[],listeners={};
  const img={closest:()=>null};
  const stage={style:{}},shade={style:{}};
  const view={img,phase:"open",s:1,tx:0,ty:0,red:true,requestedIndex:null,dragging:false};
  const overlay={
    clientHeight:844,querySelector:s=>s===".lb-stage"?stage:shade,querySelectorAll:()=>[],
    hasAttribute:()=>false,addEventListener:(type,fn)=>{(listeners[type]??=[]).push(fn);},
    classList:{contains:()=>false,add(){},remove(){}}
  };
  const context={W:view,performance:{now:()=>clock},matchMedia:()=>({matches:true}),
    queueMicrotask:fn=>pending.push(fn),drainEnlargedSteps:()=>{},settleEnlargedNativePreview:()=>{
      settled++;if(!view.nativeLiftImage)swaps++;
    },
    clearEnlargedDragPreview:()=>{},Ze:()=>{paints++},cancelAnimationFrame(){},
    requestAnimationFrame:()=>1,console,
    en:()=>{throw Error("Stationary image contact must not close viewer")}
  };
  vm.runInNewContext(source+"\nUd(overlay);",{...context,overlay});
  const event=(type,target=img,pointerType="touch",offset=0)=>{for(const fn of listeners[type]||[])fn({
    type,target,pointerId:12,pointerType,isTrusted:true,clientX:100+offset,clientY:200,
    preventDefault(){},stopPropagation(){}
  });};
  return {view,img,event,advance:ms=>clock+=ms,flush:()=>{while(pending.length)pending.shift()()},
    stats:()=>({paints,settled,swaps})};
}
for(const [label,type,elapsed] of [
  ["early cancellation with no contextmenu event","pointercancel",120],
  ["ordinary native cancellation","pointercancel",450],
  ["long release with no contextmenu event","pointerup",450]
]){
  test(label+" freezes the mounted card without a repaint or deferred bitmap swap",()=>{
    const g=mountedGesture();
    g.event("pointerdown");g.advance(elapsed);g.event(type);g.flush();
    assert.equal(g.view.nativeLiftImage,g.img);
    assert.deepEqual(g.stats(),{paints:0,settled:0,swaps:0});
    assert.equal(g.view.dragging,false);
    g.event("click"); // Browser-synthesized click must not change the artwork.
    assert.deepEqual(g.stats(),{paints:0,settled:0,swaps:0});
    g.event("pointerdown");g.advance(30);g.event("pointerup");g.flush();
    assert.equal(g.view.nativeLiftImage,null,"fresh short touch releases the native snapshot owner");
    assert.equal(g.stats().swaps,1);
  });
}
test("short ordinary taps and non-card cancellations preserve prior handling",()=>{
  const g=mountedGesture();
  g.event("pointerdown");g.advance(40);g.event("pointerup");g.flush();
  assert.equal(g.view.nativeLiftImage,undefined);assert.equal(g.stats().swaps,1);
  const other={closest:()=>null};
  g.event("pointerdown",other);g.advance(400);g.event("pointercancel",other);g.flush();
  assert.equal(g.view.nativeLiftImage,undefined);
  assert.equal(g.stats().swaps,2);
});
