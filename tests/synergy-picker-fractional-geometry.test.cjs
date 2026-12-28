const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {test}=require('node:test');
const {runInNewContext}=require('node:vm');

const app=readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('function placeInstantPicker('),app.indexOf('function retireInstantPicker('));
function measure(top,naturalHeight,safeTop=0,safeBottom=0){
  const rect={left:16,right:257,top,bottom:top+50,width:241,height:50};
  const panel={style:{},get offsetHeight(){return Math.round(Math.min(naturalHeight,parseFloat(this.style.maxHeight)))},get offsetWidth(){return parseFloat(this.style.width)}};
  const root={};
  const state={button:{getBoundingClientRect:()=>rect},panel,rows:[],select:{matches:()=>false},compact:true,direct:false};
  runInNewContext(source+';placeInstantPicker(state)',{state,window:{visualViewport:{width:390,height:844,offsetLeft:0,offsetTop:0}},document:{documentElement:root,getElementById:()=>null},getComputedStyle:el=>({getPropertyValue:name=>el===root?name==='--sat'?String(safeTop)+'px':String(safeBottom)+'px':name==='--ec-picker-width'?'248px':'28px'}),compactPopupTiming:()=>({scale:'scale(.92)'})});
  return {rect,top:parseFloat(panel.style.top),height:panel.offsetHeight,limit:parseFloat(panel.style.maxHeight)};
}
test('long picker never flips to a smaller side when fractional CSS coordinates round its height up',()=>{
  // Exact fractional geometry reproduced by the Android browser regression.
  const lower=measure(180.359375,1200);
  assert.equal(lower.limit,597);
  assert(lower.top>=lower.rect.bottom+7.9);
  assert(lower.top+lower.height<=836);
  const upper=measure(690.625,1200,47,34);
  assert(upper.top>=55);
  assert(upper.top+upper.height<=upper.rect.top-7.9);
  const normal=measure(180.359375,160);
  assert(normal.top>=normal.rect.bottom+7.9);
});
