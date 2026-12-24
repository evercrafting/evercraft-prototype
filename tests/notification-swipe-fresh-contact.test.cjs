const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const s=fs.readFileSync(path.join(__dirname,"../app.js"),"utf8");
const a=s.indexOf("function inboxRowsGesture("),b=s.indexOf("function setLocalInbox(",a);
assert(a>=0&&b>a);
function harness(){
  const row={style:{},isConnected:true,setAttribute(){},removeAttribute(){}},handlers=new Map(),hidden=[],revealed=[];
  let hold;
  let owned=0;
  const node={
    addEventListener(name,fn){handlers.set(name,fn)},
    setPointerCapture(id){owned=id},
    hasPointerCapture(id){return owned===id}
  };
  const sheet={isConnected:true,querySelector(){return node}};
  const gesture=vm.runInNewContext(s.slice(a,b)+"\ninboxRowsGesture",{
    matchMedia:()=>({matches:false}),performance:{now:()=>1000},
    setTimeout:fn=>{hold=fn;return 1},clearTimeout:()=>{hold=null},
    revealInboxRow:(host,value)=>{assert.equal(host,sheet);revealed.push(value);if(value)value.style.transform="translateX(-85px)"},
    hideInboxRow:(value,host)=>{assert.equal(host,sheet);hidden.push(value)}
  });
  gesture(sheet);
  const event=(type,x=100,overRow=true,extra={})=>{
    let stopped=false,prevented=false;
    handlers.get(type)({type,pointerId:1,pointerType:"touch",clientX:x,clientY:50,isPrimary:true,
      target:{closest:sel=>overRow&&sel===".notify-row"?row:null},detail:1,preventDefault(){prevented=true},
      stopImmediatePropagation(){stopped=true},...extra});
    return {stopped,prevented};
  };
  return {row,hidden,event,revealed,fireHold:()=>hold?.()};
}
test("take over touch capture without dropping the swipe and suppress only its stale click",()=>{
  const {row,hidden,event}=harness();
  event("pointerdown");
  event("pointermove",34);
  event("lostpointercapture",31);
  assert.equal(row.style.transform,"translateX(-66px)");
  event("pointerup",25);
  assert.equal(hidden.length,1);
  assert.deepEqual(event("click"),{stopped:true,prevented:true});
  event("pointerdown",120,false,{pointerId:2});
  assert.deepEqual(event("click",120,false),{stopped:false,prevented:false});
});
test("release position and cancel retain the row when the swipe is not completed",()=>{
  for(const end of ["pointerup","pointercancel"]){
    const {row,hidden,event}=harness();
    event("pointerdown");event("pointermove",21);event(end,76);
    assert.equal(row.style.transform,"");
    assert.equal(hidden.length,0);
    assert.deepEqual(event("click",76,true,{detail:0}),{stopped:false,prevented:false});
  }
});

test("claim only one active horizontal swipe, never vertical or multi-touch movement",()=>{
  const {event}=harness();
  const move=(touches=1,cancelable=true)=>event("touchmove",34,true,{touches:Array(touches),cancelable}).prevented;
  event("pointerdown");
  event("pointermove",97,true,{clientY:85});
  assert.equal(move(),false);
  event("pointerdown");
  assert.equal(move(),false);
  event("pointermove",34);
  assert.equal(move(),true);
  assert.equal(move(2),false);
  assert.equal(move(1,false),false);
  event("pointerup",25);
  assert.equal(move(),false);
});


test("partial swipe reveals Clear without reading; long press does not activate the row",()=>{
  const {row,hidden,event,revealed,fireHold}=harness();
  event("pointerdown");event("pointermove",56);event("pointerup",56);
  assert.equal(row.style.transform,"translateX(-85px)");
  assert.equal(revealed.at(-1),row);assert.equal(hidden.length,0);
  assert.equal(event("click").prevented,true);
  event("pointerdown");fireHold();event("pointerup");
  assert.equal(revealed.at(-1),row);assert.equal(hidden.length,0);
  assert.equal(event("click").prevented,true);
});
