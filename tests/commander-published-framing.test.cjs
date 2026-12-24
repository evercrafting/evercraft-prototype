const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const F=require('../commander-framing.js');
const code=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
const validator=code.slice(code.indexOf('function validateCommanderArtworkFrames('),code.indexOf('function validateCommanderArtworkCatalog('));
const lookup=code.slice(code.indexOf('function commanderFrameImageSource('),code.indexOf('function prepareCommanderFrame('));
const prepared=code.slice(code.indexOf('function prepareCommanderFrame('),code.indexOf('function bindCommanderFullCardFallback('));
const source='https://cards.scryfall.io/art/front/1/2/12abcdef-1234-4000-8000-123456789abc.webp';
const variant=source.replace('/art/','/art_crop/').replace('.webp','.jpg');
const sha='a'.repeat(64),day=20500,now=day*86400000;
const focus={x:.75,y:.3,w:.5,h:.6,z:1,subject:[.45,.14,.95,.75],head:[.66,.16,.85,.4]};
function runtime(){
 const c=vm.createContext({source,variant,sha,day,now,focusJSON:JSON.stringify(focus),window:{ECCommanderFraming:F},
  document:{createElement(){throw Error('published frame must not sample canvas')}}});
 return vm.runInContext(`const commanderArtworkObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
  ${validator}\n${lookup}\n${prepared}
  let commanderArtworkCatalog;const cachedCommanderFrames=new Map();
  function saveCommanderFrame(){throw Error('published frame must not write device cache')}
  const assets=new Map([['binding',{source,sha256:sha}]]),providers=new Map([['p',{source:variant}]]);
  const f=JSON.parse(focusJSON),row=[sha,626,457,day,f];
  function validate(rows){return validateCommanderArtworkFrames({schema:1,algorithm:sha,rows:JSON.parse(JSON.stringify(rows))},assets,providers,now)}
  function image(url,width=626,height=457,original=null){return {naturalWidth:width,naturalHeight:height,getAttribute:()=>url,dataset:{deckDecorationSource:original}}}
  ({validate,row,image,assign(rows){commanderArtworkCatalog={frames:validate(rows)}},lookup:publishedCommanderFrame,
    cacheKey:commanderFrameImageCacheKey,prepare:prepareCommanderFrame})`,c);
}

test('publisher geometry cannot grant artwork rights or cross exact encodings/dimensions',()=>{
 const r=runtime(),row=r.row;
 const unseen=source.replace('12abcdef','12fedcba');
 let rows=r.validate({[source]:row,[unseen]:row,[variant]:[sha,626,457,day,true]});
 assert.deepEqual([...rows.keys()],[source,variant]);
 r.assign({[source]:row,[variant]:[sha,626,457,day,true]});
 assert.deepEqual(JSON.parse(JSON.stringify(r.lookup(r.image(source)))),focus);
 assert.equal(r.lookup(r.image(variant)),true);
 assert.equal(r.lookup(r.image(source,625,457)),null);
 assert.equal(r.lookup(r.image(unseen)),null);
 assert.equal(r.lookup(r.image(source+'?123')),null);
 assert.deepEqual(JSON.parse(JSON.stringify(r.lookup(r.image(source+'?ec_art_retry=1',626,457,source)))),focus);
 assert.notEqual(r.cacheKey(r.image(source),F.artKey(source)),r.cacheKey(r.image(variant),F.artKey(variant)));
});

test('malformed or stale advisory records are ignored without rejecting valid artwork',()=>{
 const r=runtime(),row=r.row;
 for(const invalid of [["b".repeat(64),...row.slice(1)],[sha,39,457,day,focus],
    [sha,626,457,day+2,focus],[sha,626,457,day,{...focus,head:[0,0,2,1]}],
    [sha,626,457,day,{...focus,unsafe:'value'}]])assert.equal(r.validate({[source]:invalid}).size,0);
 assert.equal(r.validate({[variant]:[sha,626,457,day-151,true]}).size,0);
 r.assign({[source]:row});
 assert.deepEqual(JSON.parse(JSON.stringify(r.prepare(r.image(source),F.artKey(source)))),focus);
 const k='front:909e62fa-4585-495e-812b-5df56af24610';
 assert.deepEqual(r.prepare(r.image(source),k),F.explicitFrame(k),'reviewed exact frame must win');
});

test('the same published head remains visible across cinematic and compact ratios',()=>{
 for(const [w,h] of [[360,202.5],[68,68],[84,84],[740,416.25],[390,144]]){
  const out=F.layout(focus,626,457,w,h);
  assert(F.fullCoverage(out));
  const [l,t,r,b]=focus.head;
  assert(out.x+l*out.w>=-1e-7&&out.x+r*out.w<=1+1e-7);
  assert(out.y+t*out.h>=-1e-7&&out.y+b*out.h<=1+1e-7);
 }
 // Newly delivered metadata must not replace the already prepared first-frame node.
 assert.match(code,/img\.ecPreparedCommanderFrameKey===key\?img\.commanderFrame:null\)\|\|prepareCommanderFrame\(img,key\)/);
 assert.doesNotMatch(code,/function runCommanderFrameJobs\(/,'no post-paint idle recrop');
});
