const assert=require('node:assert/strict');
const {test}=require('node:test');
const vm=require('node:vm');
const app=require('node:fs').readFileSync('app.js','utf8');
const source=app.slice(app.indexOf('let primaryEntrance=null;'),app.indexOf('function finishPrimaryMotionOnHide'));
function fixture({covered=false,overlay=false,hidden=false,reduced=false}={}){
 const h={isConnected:true},subtitle={},plans=[{element:subtitle}],reveals=[];
 let observer,primed=0,cleaned=0,assetReads=0,sequence=0;const frames=new Map();
 const launch={};
 const banner={querySelector(selector){
  if(selector.includes('h1'))return h;
  if(selector==='.primary-banner-caption')return {};
  assetReads++;throw Error('The entry clock must not inspect artwork or cover readiness');
 }};
 const document={hidden,fonts:{check(){throw Error('Font readiness must not control the cue')}},
  documentElement:{},body:{},getElementById:()=>launch,querySelector:()=>overlay?{}:null,addEventListener(){},removeEventListener(){}};
 const M={base:'home'};
 const context={document,M,AbortController,Promise,
  Bt:{querySelector:()=>banner},textMotionPreference:{matches:reduced},
  primaryHeaderCovering:'.overlay',primaryCaptionPlans:()=>plans,
  primePrimaryCaption:(p,signal)=>{primed++;signal.addEventListener('abort',()=>cleaned++)},
  playTextReveal:plan=>reveals.push(plan),
  MutationObserver:class{constructor(fn){observer=fn}observe(){}disconnect(){}},
  getComputedStyle:()=>({display:covered?'grid':'none'}),
  requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence},cancelAnimationFrame:id=>frames.delete(id)};
 const f=vm.runInNewContext(source+';({revealPrimaryDestination,cancelPrimaryEntrance})',context);
 return {f,document,M,reveals,plans,get primed(){return primed},get cleaned(){return cleaned},get assetReads(){return assetReads},
  uncover(){covered=false;overlay=false;observer?.()},frame(){const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn());}};
}
test('visible destination primes before first paint and starts the approved cue only after the shell opens',async()=>{
 const x=fixture(),pending=x.f.revealPrimaryDestination({base:'home'},0);
 assert.equal(x.reveals.length,0);assert.equal(x.primed,1);
 x.frame();assert.equal(x.reveals.length,0,'initial shell paint is not the animation clock');
 x.frame();await pending;
 assert.deepEqual(x.reveals,x.plans);assert.equal(x.assetReads,0);assert.equal(x.cleaned,1);
});
test('covering launch overlay cannot consume the cue; its first visible shell frame precedes one reveal',async()=>{
 const x=fixture({covered:true}),pending=x.f.revealPrimaryDestination({base:'home'},0);
 assert.equal(x.primed,1);assert.equal(x.reveals.length,0);
 x.frame();x.frame();assert.equal(x.reveals.length,0);
 x.uncover();x.frame();assert.equal(x.reveals.length,0);x.frame();await pending;
 assert.deepEqual(x.reveals,x.plans);assert.equal(x.cleaned,1);
 x.uncover();x.frame();assert.equal(x.reveals.length,1);
});
test('a covering route handoff and slow compositor cannot silently discard a fresh cue',async()=>{
 const x=fixture({overlay:true}),pending=x.f.revealPrimaryDestination({base:'home'},0);
 x.frame();x.frame();assert.equal(x.reveals.length,0);
 x.uncover();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(x.reveals.length,0);assert.equal(x.cleaned,0);
 x.frame();x.frame();await pending;assert.deepEqual(x.reveals,x.plans);
});
test('interruption, hidden launch, restored scroll and reduced motion cannot replay a stranded cue',async()=>{
 for(const cancel of [x=>x.f.cancelPrimaryEntrance(),x=>{x.M.base='decks';x.uncover();x.frame();x.frame()}]){
  const x=fixture({covered:true}),pending=x.f.revealPrimaryDestination({base:'home'},0);
  cancel(x);await pending;x.uncover();x.frame();x.frame();
  assert.equal(x.reveals.length,0);assert.equal(x.cleaned,1);
 }
 for(const [options,scroll] of [[{reduced:true},0],[{},25]]){
  const x=fixture(options);await x.f.revealPrimaryDestination({base:'home'},scroll);assert.equal(x.reveals.length,0);
 }
});
test('Explore headings and reversals are static',()=>{
 const source=app.slice(app.indexOf('function exploreEnter('),app.indexOf('function exploreReveal('));
 const enter=vm.runInNewContext(source+';exploreEnter',{playTextReveal(){throw Error('static Explore title must not animate')}});
 const panel={node:{classList:new Set()}};
 enter(panel);panel.node.classList.delete('explore-open');enter(panel);
 assert.equal(panel.node.classList.has('explore-open'),true);
});
test('non-Home route headings are always stationary',async()=>{
 const x=fixture();await x.f.revealPrimaryDestination({base:'cards'},0);
 assert.equal(x.primed,0);assert.equal(x.reveals.length,0);
});
