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

test("closing a custom picker immediately removes its input layer, before motion settles",()=>{
  const first=app.indexOf("function closeInstantPicker("),last=app.indexOf("function openInstantPicker(",first);
  let animations=0,focused=0;
  const state={open:true,button:{isConnected:true,disabled:false,setAttribute:(name,value)=>assert.equal(value,"false"),focus:()=>focused++},
    shield:{hidden:false},panel:{inert:false,setAttribute:(name,value)=>assert.equal(value,"true"),classList:{remove:name=>assert.equal(name,"is-open")}}};
  const close=runInNewContext(app.slice(first,last)+"\ncloseInstantPicker",{instantPickerSession:state,animateInstantPicker:(s,open)=>{
    assert.equal(s.open,false);assert.equal(s.shield.hidden,true);assert.equal(s.panel.inert,true);assert.equal(open,false);animations++;
  }});
  close(state);close(state);
  assert.equal(animations,1);assert.equal(focused,1);
  assert.match(css,/\.ec-instant-picker-shield\[hidden\]\{display:none!important;pointer-events:none\}/);
});
test("custom menu reverses an in-flight exit without letting stale promises retire the reopened menu",async()=>{
  const first=app.indexOf("function animateInstantPicker("),last=app.indexOf("function closeInstantPicker(",first);
  let retired=0,visible={opacity:".65",transform:"matrix(.94, 0, 0, .94, 0, 0)",borderRadius:"43px",getPropertyValue:()=>""};
  const motions=[];
  const panel={animate(frames,timing){let resolve,reject;const motion={frames,timing,finished:new Promise((a,b)=>{resolve=a;reject=b;}),finish:()=>resolve(),cancel:()=>reject(new Error("interrupted"))};motions.push(motion);return motion;}};
  const state={panel,open:true,animation:null,anchorTransform:"translate(120px, 3px) scale(.4, .22)",anchorRadius:"28px"};
  const animate=runInNewContext(app.slice(first,last)+"\nanimateInstantPicker",{instantPickerSession:state,matchMedia:()=>({matches:false}),compactPopupTiming:()=>({timing:{duration:140},scale:"scale(.92)"}),getComputedStyle:()=>visible,retireInstantPicker:()=>retired++});
  animate(state,true);assert.equal(motions[0].frames[0].transform,state.anchorTransform);assert.equal(motions[0].frames[0].borderRadius,"50%");state.open=false;animate(state,false);const exit=motions.at(-1);
  assert.equal(exit.frames[0].opacity,".65");
  state.open=true;animate(state,true);const reopen=motions.at(-1);
  assert.equal(reopen.frames[0].transform,visible.transform);assert.equal(reopen.frames[1].transform,"translate(0px, 0px) scale(1, 1)");assert.equal(reopen.frames[0].borderRadius,visible.borderRadius);assert.equal(exit.frames[1].transform,state.anchorTransform);
  exit.finish();await Promise.resolve();assert.equal(retired,0);assert.equal(state.animation,reopen);
  reopen.finish();await Promise.resolve();assert.equal(retired,0);assert.equal(state.animation,null);
  state.open=false;animate(state,false);motions.at(-1).finish();await Promise.resolve();assert.equal(retired,1);
});
test("only exact picker values are enhanced and account controls inherit their original route gate",()=>{
  assert.match(app,/bindInstantPicker\(n\);bindInstantPicker\(document\.getElementById\("deck-search-mode"\)\)/);
  assert.match(app,/const library=select\.id==="dsort"&&select\.closest\("\.deck-masthead \.sortsel"\)/);
  assert.match(app,/pickerOwner\.isConnected&&!pickerOwner\.disabled&&accountEditorControls\(pickerOwner\)/);
  assert.match(app,/select\.value=option\.value;select\.dispatchEvent\(new Event\("change",\{bubbles:true\}\)\)/);
});

test("the two pickers retain translucent glass and the connected expand/return using the canonical popup tokens",()=>{
  const start=css.indexOf(".ec-instant-picker-menu{"),end=css.indexOf(".ec-instant-picker-option:focus-visible",start);
  assert(start>=0&&end>start);
  const material=css.slice(start,end);
  assert.match(material,/--ec-picker-width:248px;--ec-picker-radius:var\(--ec-popup-radius\);--ec-picker-density:var\(--ec-popup-density\);/);
  assert.match(material,/--ec-picker-enter:var\(--ec-popup-enter\);--ec-picker-exit:var\(--ec-popup-exit\);/);
  assert.match(material,/background:var\(--ec-popup-sheen\),rgba\(var\(--ec-popup-rgb\),var\(--ec-picker-density\)\)/);
  assert.match(material,/backdrop-filter:blur\(var\(--ec-popup-blur\)\) saturate\(1\.05\)!important/);
  assert.match(material,/@media\(prefers-reduced-transparency:reduce\)\{\s*\.ec-instant-picker-menu\{\s*background:var\(--ec-popup-matte\);-webkit-backdrop-filter:none!important;backdrop-filter:none!important/);
  assert.match(material,/\.ec-instant-picker-check\{order:-1;/);
  assert.doesNotMatch(material,/\.ec-instant-picker-option\[aria-checked=true\]\{background:/);
  assert.doesNotMatch(material.slice(0,material.indexOf(".ec-instant-picker-option{")),/::before|background:transparent/);
  for(const [token,value] of [["rgb","43,44,47"],["density",".28"],["blur","16px"],["enter","220ms"],["exit","180ms"],["scale",".92"],["curve","cubic-bezier(.22,.8,.25,1)"]]){
    assert(css.includes("--ec-popup-"+token+":"+value+";"),"canonical shared popup token: "+token);
  }
  assert.match(app,/panel\.addEventListener\("click",event=>\{[\s\S]*?state\.anchorRect[\s\S]*?stopImmediatePropagation\(\);closeInstantPicker\(state\)/);
});
