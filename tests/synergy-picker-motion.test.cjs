const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const app=readFileSync('app.js','utf8');
test("Synergy's compact glass picker reverses without stretching geometry or animating corners",()=>{
 const first=app.indexOf('function animateInstantPicker('),last=app.indexOf('function closeInstantPicker(',first);
 let current={opacity:'.6',transform:'matrix(.95, 0, 0, .95, 0, -2)',borderRadius:'28px',getPropertyValue:()=>''};
 const motions=[],panel={animate(frames,timing){const motion={frames,timing,finished:new Promise(()=>{}),cancel(){this.cancelled=true}};motions.push(motion);return motion}};
 const state={panel,compact:true,open:true,animation:null,anchorTransform:'translateY(-6px) scale(.92)',anchorRadius:'28px'};
 const animate=runInNewContext(app.slice(first,last)+'\nanimateInstantPicker',{instantPickerSession:state,matchMedia:()=>({matches:false}),compactPopupTiming:()=>({timing:{duration:180},scale:'scale(.92)'}),getComputedStyle:()=>current,retireInstantPicker:()=>assert.fail('unexpected retirement')});
 animate(state,true);assert.equal(motions[0].frames[0].transform,state.anchorTransform);
 state.open=false;animate(state,false);assert.equal(motions[1].frames[0].transform,current.transform);
 assert.equal(motions[0].cancelled,true);
 state.open=true;animate(state,true);assert.equal(motions[2].frames[0].opacity,current.opacity);
 assert.equal(motions[1].cancelled,true);
 for(const m of motions)for(const frame of m.frames)assert.deepEqual(Object.keys(frame).sort(),['opacity','transform']);
});
