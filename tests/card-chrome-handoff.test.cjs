const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {runInNewContext}=require("node:vm");
const {test}=require("node:test");
const app=readFileSync(process.env.EC_CARD_CHROME_APP||"app.js","utf8");
const css=readFileSync(process.env.EC_CARD_CHROME_CSS||"styles.css","utf8");
const take=(start,end)=>app.slice(app.indexOf(start),app.indexOf(end,app.indexOf(start)));

function flight(attribute,opening,shadeFrom=0){
  const calls=[];
  function node(name){
    return {name,style:{},matches:selector=>selector.split(",").includes(name),
      animate(frames,timing){const animation={cancel(){},playState:"running"};
        calls.push({name,frames,timing});return animation;}};
  }
  const bg=node(".lb-bg"),img=node(".lb-img"),source=node(".v-content");
  const grip=node(".card-viewer-grip"),close=node(".lb-x"),flip=node(".lb-flip");
  const classes=new Set();
  const view={img,sourceContent:source,f:{x:10,y:100,w:370,h:515},d:{
    querySelector:()=>bg,querySelectorAll:()=>[grip,close,flip],
    hasAttribute:key=>key===attribute,
    classList:{add:key=>classes.add(key),toggle:(key,value)=>value?classes.add(key):classes.delete(key)}
  }};
  const sandbox={view,W:view,clearTimeout(){},setTimeout(){return 1}};
  const sourceCode=take("function sharedCardMatrix(","function completeSharedEntry(");
  runInNewContext(sourceCode+"\nanimateSharedCard(view,options)",{
    ...sandbox,options:{from:{x:90,y:130,w:210,h:293},to:view.f,shadeFrom,
      shadeTo:opening?1:0,surfaceFrom:1-shadeFrom,surfaceTo:opening?0:1,
      controlFrom:[.4,.4,.4],duration:opening?205:175,done(){}}
  });
  return {calls,grip,close,classes};
}
test("all fullscreen entry paths paint one stationary fully visible pair from frame zero",()=>{
  for(const path of ["data-shared-decklist","data-shared-detail","data-steady-matte","direct-card"]){
    for(const shade of [0,.24,.85]){
      const {calls,grip,close,classes}=flight(path,true,shade);
      assert.equal(close.style.opacity,"1",path+" close must be visible immediately");
      assert.equal(grip.style.opacity,"1",path+" grip must be visible immediately");
      assert(!calls.some(c=>[".lb-x",".card-viewer-grip"].includes(c.name)),path+" top chrome must not run a competing fade or transform");
      assert(calls.some(c=>c.name===".lb-img"&&c.frames[0].transform!==c.frames[1].transform),path+" retain artwork flight");
      assert(calls.some(c=>c.name===".lb-flip"),path+" retain separate face control clock");
      assert(!classes.has("card-flight-return"));
    }
  }
});
test("a committed return still retires fullscreen chrome immediately",()=>{
  for(const path of ["data-shared-detail","data-shared-decklist"]){
    const {calls,classes}=flight(path,false,1);
    assert(classes.has("card-flight-return"));
    for(const name of [".lb-x",".card-viewer-grip",".lb-flip"]){
      const layer=calls.find(c=>c.name===name);
      assert(layer&&layer.frames.every(k=>k.opacity===0),name+" cannot ghost on return");
    }
  }
  assert.match(css,/\.lb\.card-flight-return :is\(\.lb-x,\.lb-flip,\.card-viewer-grip,\.lb-status\)\{\s*visibility:hidden!important;pointer-events:none!important/);
});
test("detail chrome ownership is retired before entry and restored only after fullscreen stops painting",()=>{
  const open=take("function openDecodedCard(","// Printing holds");
  assert.match(open,/view\.coveredChrome=e\.closest\("\.viewer,\.cdsheet"\);\s*view\.coveredChrome\?\.classList\.add\("card-chrome-covered"\)/);
  assert(open.indexOf('classList.add("card-chrome-covered")')<open.indexOf("startSharedEntry(view,origin)"));
  const restore=take("function promoteSharedReturn(","function finishSharedLightbox(");
  assert.match(restore,/view\.d\.hidden=true;[\s\S]*?view\.d\.style\.display="none";[\s\S]*?view\.coveredChrome\?\.classList\.remove\("card-chrome-covered"\)/);
  assert.match(css,/\.viewer\.card-chrome-covered :is\(\.v-close,\.card-viewer-grip\),\s*\.cdsheet\.card-chrome-covered :is\(\.cdx,\.card-viewer-grip\)\{\s*visibility:hidden!important;pointer-events:none!important/);
});
test("all card viewers consume the shared safe-area chrome anchor, not the generic utility sheet position",()=>{
  assert.match(app.slice(app.indexOf("function le("),app.indexOf("function le(")+9000),/sheet\.classList\.contains\("cdsheet"\)\?cardViewerGrip\(false\):sheetGripMarkup\(\)/);
  assert.match(css,/--ec-card-chrome-close-top:calc\(var\(--sat\) \+ var\(--ec-pull-row-height\) \+ 4px\)/);
  assert.match(css,/\.viewer \.v-content \.v-top\s*\{[\s\S]*?height:calc\(var\(--sat\) \+ 74px\)/);
  assert.match(css,/\.lb :is\(\.lb-x,\.lb-flip\)\{top:var\(--ec-card-chrome-close-top\)\}/);
  assert.match(css,/\.sheet\.picker\.cdsheet:not\(\.sheet-keyboard\)\{\s*top:var\(--sat\)/);
  assert.doesNotMatch(take("function begin(sheet,tapped)","const baseUt=ut;"),/sheet\.style\.height=/);
  assert.match(css,/\.card-viewer-grip::before\{\s*position:absolute;top:calc\(\(var\(--ec-pull-row-height\) - var\(--ec-pull-grip-height\)\)\/2\)/);
  assert.match(take("function markCardViewerSwipe(","function cardPullSample("),/cardViewerLearned=true;[\s\S]*?querySelectorAll\("\.card-viewer-grip \.card-viewer-hint"\)\.forEach\(hint=>hint\.remove\(\)\)/);
});
