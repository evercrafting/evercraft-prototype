const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const F=require('../commander-framing.js');
const code=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const start=code.indexOf('function layoutAutomaticCommanderCover(');
const end=code.indexOf('function paintCommanderFrame(',start);
assert(start>=0&&end>start,'shared runtime geometry must be present');
const layout=vm.runInNewContext(code.slice(start,end)+';layoutAutomaticCommanderCover');
const key='front:76b6c35a-bb92-4ad3-8f85-88b9bafc6266';
const nearTop={x:.58,y:.22,w:.35,h:.46,z:1,subject:[.46,.04,.71,.52],head:[.48,.04,.67,.25]};
const lowerHead={x:.58,y:.72,w:.35,h:.46,z:1,subject:[.45,.56,.73,.97],head:[.48,.57,.67,.91]};
const uncertain={x:.58,y:.72,w:.35,h:.46,z:1,subject:[.46,.38,.71,.97]};
const contrastOnly={x:.58,y:.72,w:.35,h:.46,z:1};
function solve(frame,d,options={surface:'tile'},artKey=key){
 return layout(F,artKey,frame,...d,options);
}
test('neutral, incomplete silhouette and contrast-only frames keep available upper art on the real automatic deck surfaces',()=>{
 for(const surface of ['tile','overview','decklist','thumbnail-box']){
  for(const d of [[626,457,360,202.5],[626,457,390,144],[626,650,360,202.5],[626,457,84,84]]){
   const [iw,ih,w,h]=d;
   for(const frame of [null,uncertain,contrastOnly]){
    const old=F.layout(frame,...d,{surface});
    const next=solve(frame,d,{surface});
    assert(F.fullCoverage(next));
    assert(Math.abs(next.w*w/(next.h*h)-iw/ih)<1e-8,'no distortion');
    assert.equal(next.x,old.x);assert.equal(next.w,old.w);assert.equal(next.h,old.h);
    if(next.h>1+1e-8){assert.equal(next.y,0);assert.equal(next.py,0);}
    else assert.equal(next.y,old.y);
   }
  }
 }
 const d=[626,457,360,202.5];
 assert(F.layout(null,...d,{surface:'tile'}).y<-.25,'reproduce the old upper crop');
 assert.equal(solve(null,d).y,0);
});
test('preserve both upper source and a usable detected head; do not discard a legitimate lower head',()=>{
 for(const d of [[626,457,360,202.5],[626,457,390,144],[626,457,1000,130]]){
  const frame=nearTop,old=F.layout(frame,...d,{surface:'tile'}),next=solve(frame,d);
  assert(F.fullCoverage(next));assert(next.y>=old.y);
  assert(next.y+frame.head[1]*next.h>=-1e-7||frame.head[3]*next.h>1);
  if(frame.head[3]*next.h<=1)assert(next.y+frame.head[3]*next.h<=1+1e-7);
 }
 const d=[626,457,360,202.5];
 const old=F.layout(lowerHead,...d,{surface:'tile'}),next=solve(lowerHead,d);
 for(const p of ['x','y','w','h','py'])assert.equal(next[p],old[p]);
});
test('reviewed exact art, manual framing, source window, and unrelated thumbnail are unchanged',()=>{
 const d=[626,457,360,202.5],reviewedKey='front:91a7f124-79af-45c2-a43d-7004bbda3045',frame=F.explicitFrame(reviewedKey);
 for(const [f,opts,k] of [[frame,{surface:'tile'},reviewedKey],[uncertain,{surface:'tile',crop:{x:.1,y:-.05,z:1.2}},key],[null,{surface:'tile',nudge:[0,-1]},key],[uncertain,{surface:'tile',window:[0,.1,1,1]},key],[uncertain,{surface:'thumbnail',thumbnail:true},key]]){
  const old=F.layout(f,...d,opts),next=solve(f,d,opts,k);
  for(const p of ['x','y','w','h','px','py'])assert.equal(next[p],old[p]);
 }
 assert.match(code,/const framed=layoutAutomaticCommanderCover\(framing,img\.dataset\.commanderFrame/);
});
