const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const app=require('node:fs').readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('let primaryEntrance=null;'),app.indexOf('function finishPrimaryMotionOnHide'));
function fixture({covered=false,hidden=false,reduced=false}={}){
 const h={isConnected:true},subtitle={},plans=[{element:h},{element:subtitle}],reveals=[];
 let observer,primed=0,cleaned=0,assetReads=0,timeout;
 const launch={};
 const banner={querySelector(selector){
  if(selector.includes('h1'))return h;
  if(selector==='.primary-banner-caption')return {};
  assetReads++;throw Error('The entry clock must not inspect artwork or cover readiness');
 }};
 const document={hidden,fonts:{check(){throw Error('Font readiness must not control the cue')}},
  documentElement:{},getElementById:()=>launch,querySelector:()=>null,addEventListener(){}};
 const M={base:'home'};
 const context={document,M,AbortController,Promise,
  Bt:{querySelector:()=>banner},textMotionPreference:{matches:reduced},
  primaryHeaderCovering:'.overlay',primaryCaptionPlans:()=>plans,
  primePrimaryCaption:(p,signal)=>{primed++;signal.addEventListener('abort',()=>cleaned++)},
  playTextReveal:plan=>reveals.push(plan),
  MutationObserver:class{constructor(fn){observer=fn}observe(){}disconnect(){}},
  getComputedStyle:()=>({display:covered?'grid':'none'}),
  setTimeout:callback=>{timeout=callback;return 1},clearTimeout(){}};
 const f=vm.runInNewContext(source+';({revealPrimaryDestination,cancelPrimaryEntrance})',context);
 return {f,document,M,reveals,plans,get primed(){return primed},get cleaned(){return cleaned},get assetReads(){return assetReads},
  uncover(){covered=false;observer?.()},expire(){timeout?.()}};
}
test('visible destination commits approved cue synchronously before artwork, font or policy reads',async()=>{
 const x=fixture(),pending=x.f.revealPrimaryDestination({base:'home'},0);
 assert.deepEqual(x.reveals,x.plans);
 assert.equal(x.assetReads,0);assert.equal(x.primed,0);
 await pending;
});
test('only the actual covering launch overlay holds the first pose; release advances exactly once',async()=>{
 const x=fixture({covered:true}),pending=x.f.revealPrimaryDestination({base:'home'},0);
 assert.equal(x.primed,1);assert.equal(x.reveals.length,0);
 x.uncover();await pending;
 assert.deepEqual(x.reveals,x.plans);assert.equal(x.cleaned,1);
 x.uncover();assert.equal(x.reveals.length,2);
});
test('interruption, timeout, hidden launch, restored scroll and reduced motion cannot replay a stranded cue',async()=>{
 for(const cancel of [x=>x.f.cancelPrimaryEntrance(),x=>x.expire(),x=>{x.M.base='decks';x.uncover()}]){
  const x=fixture({covered:true}),pending=x.f.revealPrimaryDestination({base:'home'},0);
  cancel(x);await pending;x.uncover();
  assert.equal(x.reveals.length,0);assert.equal(x.cleaned,1);
 }
 for(const [options,scroll] of [[{hidden:true},0],[{reduced:true},0],[{},25]]){
  const x=fixture(options);await x.f.revealPrimaryDestination({base:'home'},scroll);assert.equal(x.reveals.length,0);
 }
});
test('Explore reversal keeps the same title clock; a fresh panel enters independently',()=>{
 const source=app.slice(app.indexOf('function exploreEnter('),app.indexOf('function exploreReveal('));
 const revealed=[],enter=vm.runInNewContext(source+';exploreEnter',{playTextReveal:x=>revealed.push(x),illustratedTitlePlan:x=>x});
 const panel=()=>({node:{classList:new Set(),querySelector:()=>({})}});
 const x=panel();enter(x);x.node.classList.delete('explore-open');enter(x);assert.equal(revealed.length,1);
 enter(panel());assert.equal(revealed.length,2);
});
