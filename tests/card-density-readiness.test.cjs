const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm");
const {readDensitySnapshot,hasCommittedDensity}=require("./support/card-density-readiness.cjs");
function read({tracks="124px 124px 124px",busy="false",positions=[[0,0],[130,0],[260,0],[0,180]],display="grid",saved=null}={}){
 const results={dataset:{directoryGridColumns:"3"},getAttribute:()=>busy};
 const grid={closest:()=>results,getBoundingClientRect:()=>({width:390,height:360}),
  children:positions.map(([left,top])=>({matches:()=>false,querySelector:()=>({}),getBoundingClientRect:()=>({left,top,width:120,height:170})}))};
 return vm.runInNewContext("("+readDensitySnapshot.toString()+")(grid)",{grid,getComputedStyle:()=>({display,gridTemplateColumns:tracks}),innerWidth:390,document:{readyState:"complete"},localStorage:{ec5:JSON.stringify({prefs:{cxGridColumns:saved}})}});
}
test("committed default grid records CSS tracks and actual separate card coordinates",()=>{
 const a=read();
 assert.equal(a.columns,3);assert.equal(a.actualColumns,3);
 assert.equal(a.rendered,"3");assert.equal(a.saved,null);assert(hasCommittedDensity(a));
});
test("wrong visible layout is committed even when selected density claims three",()=>{
 const a=read({tracks:"390px",positions:[[0,0],[0,180],[0,360]]});
 assert.equal(a.columns,1);assert.equal(a.actualColumns,1);assert.equal(a.rendered,"3");
 assert(hasCommittedDensity(a),"do not wait away a genuine committed one-column regression");
});
test("one-token CSS none is distinguishable from actual three-column geometry",()=>{
 const a=read({tracks:"none"});
 assert.equal(a.columns,1);assert.equal(a.rawTracks,"none");assert.equal(a.actualColumns,3);
 assert(hasCommittedDensity(a));
});
test("independent readiness rejects pending, hidden, or sparse geometry regardless of desired mode",()=>{
 assert.equal(hasCommittedDensity(read({busy:"true"})),false);
 assert.equal(hasCommittedDensity(read({display:"none"})),false);
 assert.equal(hasCommittedDensity(read({positions:[[0,0]]})),false);
});
