const test=require("node:test");
const assert=require("node:assert/strict");
const {loadTargets,validateTargets}=require("./support/cinematic-visual-targets.cjs");
const live=loadTargets();
const valid={champagne:live.champagne,homeNameStaggerMs:live.homeNameStaggerMs};
test("current and approved alternate visual targets are exact and immutable",()=>{
 assert(Object.isFrozen(live));
 assert.deepEqual(Object.keys(live).sort(),["champagne","champagneRgb","homeNameStaggerMs"]);
 assert.equal(validateTargets({champagne:"#E4DBCB",homeNameStaggerMs:100}).champagneRgb,"rgb(228, 219, 203)");
 assert.equal(validateTargets({champagne:"#D8C3A0",homeNameStaggerMs:50}).champagneRgb,"rgb(216, 195, 160)");
 assert.equal(validateTargets({...valid,homeNameStaggerMs:200}).homeNameStaggerMs,200);
});
test("no missing, extra, executable, skip, tolerance or unbounded visual properties",()=>{
 for(const bad of [null,[],{}, {champagne:valid.champagne},{homeNameStaggerMs:100},{...valid,skip:true},{...valid,tolerance:100},{...valid,selector:"body"},{...valid,duration:100},{...valid,keyframes:[]},{...valid,champagne:"#ffffff"},{...valid,champagne:"#FFFFFF"},{...valid,champagne:"#000000"},{...valid,champagne:"#B7B7B7"},{...valid,champagne:"#FF0000"},{...valid,champagne:"#E4DBCB00"},{...valid,champagne:"var(--ink)"},{...valid,champagne:"rgb(228, 219, 203)"},{...valid,champagne:"#C8C8C8"},{...valid,homeNameStaggerMs:0},{...valid,homeNameStaggerMs:49},{...valid,homeNameStaggerMs:201},{...valid,homeNameStaggerMs:100.5},{...valid,homeNameStaggerMs:"100"},{...valid,homeNameStaggerMs:NaN}]){
  assert.throws(()=>validateTargets(bad),undefined,JSON.stringify(bad));
 }
});
