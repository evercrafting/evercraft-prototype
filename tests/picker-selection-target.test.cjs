const {test}=require('node:test');
const assert=require('node:assert/strict');
const {pickerSelectionTarget}=require('./support/picker-selection-target.cjs');

function fixture({rect={left:140,top:150,width:248,height:42},animations=[],inert=false,disabled=false,connected=true,open=true,hit=true}={}){
  const panel={inert,getAnimations:()=>animations},child={};
  const row={isConnected:connected,disabled,closest:()=>open?panel:null,getBoundingClientRect:()=>rect,
    ownerDocument:{elementFromPoint:(x,y)=>hit&&x===264&&y===171?child:null},contains:node=>node===child};
  return {row,anchor:{x:232,y:100,width:150,height:44}};
}
test('an actual settled option outside the dismiss anchor is selectable',()=>{
  assert.equal(pickerSelectionTarget(fixture()),true);
});
test('reject moving, pending, closed, disabled or disconnected option even if center is hittable',()=>{
  for(const patch of [{animations:[{playState:'running'}]},{animations:[{pending:true}]},
    {open:false},{inert:true},{disabled:true},{connected:false},{hit:false}])
    assert.equal(pickerSelectionTarget(fixture(patch)),false,JSON.stringify(patch));
});
test('the original trigger hit target remains reserved for rapid dismissal',()=>{
  const f=fixture();f.anchor={x:230,y:150,width:150,height:44};
  assert.equal(pickerSelectionTarget(f),false);
  const edge=fixture();edge.anchor={x:264,y:171,width:40,height:40};
  assert.equal(pickerSelectionTarget(edge),false);
});
