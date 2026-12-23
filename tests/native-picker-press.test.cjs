const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const {test}=require("node:test");

const css=readFileSync(join(__dirname,"..","styles.css"),"utf8");
const start="/* Native picker press acknowledgement:";
const end="/* A neutral field behind card browsing only.";
function rules(){
  const i=css.indexOf(start),j=css.indexOf(end,i);
  assert(i>=0&&j>i,"scoped native picker feedback block");
  return [...css.slice(i,j).replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([,selector,body])=>({
    selectors:selector.trim().split(",").map(s=>s.trim()),
    declarations:body.trim().split(";").map(s=>s.trim()).filter(Boolean)
  }));
}
test("only the two native picker triggers get immediate paint-only press feedback",()=>{
  const [rest,press,...extras]=rules();
  assert.equal(extras.length,0);
  assert.deepEqual(rest.selectors,[".deck-masthead .sortsel:has(#dsort)","#listmain #deck-search-mode"]);
  assert.deepEqual(rest.declarations,["transition:background-color var(--ec-motion-feedback) var(--ec-motion-curve)"]);
  assert.deepEqual(press.selectors,[".deck-masthead .sortsel:active:has(#dsort)",".deck-masthead .sortsel:has(#dsort:active)","#listmain #deck-search-mode:active"]);
  assert.deepEqual(press.declarations,["background-color:var(--ec-tonal-control-active)","transition-duration:0ms"]);
});
test("native picker touch responsiveness, focus treatment and reduced motion remain intact",()=>{
  assert.match(css,/\.deck-masthead \.sortsel:has\(#dsort\),\s*#dsort,\s*#listmain #deck-search-mode\{touch-action:manipulation\}/);
  assert.match(css,/:root\[data-ec-input-pointer\] \.deck-masthead \.sortsel:has\(#dsort:focus-visible\),\s*:root\[data-ec-input-pointer\] #listmain #deck-search-mode:focus-visible\{\s*outline:none;box-shadow:none;/);
  assert.match(css,/@media\s*\(prefers-reduced-motion:reduce\)\{\*\{animation:none!important;transition:none!important\}/);
});

const {runInNewContext}=require("node:vm");
const app=readFileSync(join(__dirname,"..","app.js"),"utf8");
function harness(){
  const start=app.indexOf("// Scoped native-picker motion runs at contact");
  const end=app.indexOf("// Text fields normally match :focus-visible",start);
  assert(start>=0&&end>start);
  let reduced=false,visibleScale=".98";
  const play=runInNewContext(app.slice(start,end)+"\nplayNativePickerPress",{
    matchMedia:()=>({matches:reduced}),
    getComputedStyle:()=>({scale:visibleScale})
  });
  const motions=[];
  const face=(hasSort=false)=>({
    querySelector:selector=>hasSort&&selector==="#dsort"?{}:null,
    animate(frames,options){
      let resolve,reject;
      const motion={frames,options,cancelled:0,finished:new Promise((a,b)=>{resolve=a;reject=b;}),complete:()=>resolve(),cancel(){this.cancelled++;reject(new Error("interrupted"));}};
      motions.push(motion);
      return motion;
    }
  });
  const library=face(true),deck=face(),unrelated=face();
  const event=(trigger,overrides={})=>({
    isPrimary:true,button:0,
    target:{closest:selector=>selector===".deck-masthead .sortsel"&&trigger===library?library:
      selector==="#listmain #deck-search-mode"&&trigger===deck?deck:
      selector===".deck-masthead .sortsel"&&trigger===unrelated?unrelated:null},
    preventDefault:()=>assert.fail("native default must never be intercepted"),
    stopPropagation:()=>assert.fail("native events must propagate"),
    ...overrides
  });
  return {play,event,library,deck,unrelated,motions,reduce:()=>{reduced=true;}};
}
test("both exact native triggers start a finite visible scale-and-return on contact",()=>{
  const h=harness();
  for(const target of [h.library,h.deck]){
    h.play(h.event(target));
    const motion=h.motions.at(-1);
    assert.equal(motion.frames[0].scale,"1");
    assert.equal(motion.frames[1].scale,".96");
    assert.equal(motion.frames[2].scale,"1");
    assert.equal(motion.options.duration,230);
    assert.equal(motion.options.fill,undefined);
  }
  assert.equal(h.motions.length,2);
  assert.match(app,/function rememberFieldPointer\(event\)\{[\s\S]*?playNativePickerPress\(event\);\s*\}/);
  assert.match(app,/document\.addEventListener\("pointerdown",rememberFieldPointer,\{capture:true,passive:true\}\)/);
});
test("quick repeated contact reverses from the visible scale and only cancels its own motion",async()=>{
  const h=harness();
  h.play(h.event(h.library));const first=h.motions[0];
  h.play(h.event(h.deck));const deck=h.motions[1];
  h.play(h.event(h.library));const second=h.motions[2];
  assert.equal(first.cancelled,1);
  assert.equal(deck.cancelled,0);
  assert.equal(second.frames[0].scale,".98");
  await Promise.resolve();
  h.play(h.event(h.library));assert.equal(second.cancelled,1);
});
test("reduced motion, unrelated controls and non-primary contacts do not move",()=>{
  const h=harness();
  h.play(h.event(h.unrelated));
  h.play(h.event(h.library,{button:2}));
  h.play(h.event(h.deck,{isPrimary:false}));
  h.reduce();h.play(h.event(h.library));
  assert.equal(h.motions.length,0);
});
