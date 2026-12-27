const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const app=fs.readFileSync("app.js","utf8");
const css=fs.readFileSync("styles.css","utf8");
const fragment=app.slice(app.indexOf("const touchCalloutSurface="),app.indexOf('document.addEventListener("contextmenu",suppressOrdinaryTouchCallout);')+'document.addEventListener("contextmenu",suppressOrdinaryTouchCallout);'.length);
assert(fragment.startsWith("const touchCalloutSurface=")&&fragment.endsWith("suppressOrdinaryTouchCallout);"));
function run({pointerType="touch",sourceCapabilities,defaultPrevented=false,cancelable=true,surface=true,native=false,mounted=true}={}){
  const body={}, listeners=[];
  const document={body,getElementById:()=>mounted?{parentElement:body}:null,
    addEventListener:(type,handler)=>listeners.push({type,handler})};
  vm.runInNewContext(fragment,{document});
  assert.deepEqual(listeners.map(l=>l.type),["contextmenu"],"only the default context event is registered");
  const target={closest(selector){return selector.startsWith("input,")?native?target:null:surface?target:null;}};
  const event={pointerType,sourceCapabilities,defaultPrevented,cancelable,target,
    preventDefault(){this.defaultPrevented=true;this.preventCount=(this.preventCount||0)+1},
    stopPropagation(){assert.fail("other component handlers must still receive the event")},
    stopImmediatePropagation(){assert.fail("other component handlers must still receive the event")}};
  listeners[0].handler(event);
  return event.preventCount||0;
}
test("only a cancelable touch-originated default on a mounted app tap surface is prevented",()=>{
  assert.equal(run(),1);
  assert.equal(run({pointerType:"",sourceCapabilities:{firesTouchEvents:true}}),1);
  for(const options of [{pointerType:"mouse"},{pointerType:"pen"},{pointerType:""},{defaultPrevented:true},{cancelable:false},{surface:false},{native:true},{mounted:false}])
    assert.equal(run(options),0,JSON.stringify(options));
});
test("native image actions are restored on card scans only, excluding app-owned holds and decorative covers",()=>{
  const selector=app.match(/const nativeCardCalloutImage='([^']+)'/)[1];
  for(const token of ["img.lb-img","img.cardimg","img[data-lb]","img[data-directory-art]","img[data-exact-feed-art]",'#decklist-results .gc','#cdimg','#pkgrid','#cdstrip','#pkprev','.dtile','.row-deck','.lay-art','.covuse','.deck-artwork-backdrop','#explore-layer','a[href^="#/"]'])assert(selector.includes(token),token);
  assert(app.includes("+nativeCardCalloutImage;"));
  assert(css.includes(selector+"{\n    -webkit-touch-callout:default;"));
  assert.equal(css.split(selector).length-1,4,"every touch reset excludes exactly the same actual-card selector");
  assert(css.includes("#decklist-results .gc,#decklist-results .gc *"));
  assert(app.includes("if(event.target.closest?.(printingPreviewTargets))event.preventDefault()"));
});
test("touch callout paint is coarse-pointer scoped, covers internal routes and art, and leaves native text/external escape hatches",()=>{
  const start=css.indexOf("/* Installed-shell touch affordances");
  assert(start>=0);
  const block=css.slice(start,css.indexOf(".upgrade-filter-note",start));
  for(const token of ["@media (any-pointer:coarse)","body:has(> #app)",'a[href^="#/"]',"button","summary",'[role="tab"]',"img","input,textarea,select","[contenteditable]",'a[href]:not([href^="#/"])',"[data-ec-native-callout]","-webkit-touch-callout:none","-webkit-user-select:none","-webkit-user-drag:none"])
    assert(block.includes(token),"missing contract: "+token);
  assert(!/touch-action:|pointer-events:|animation:|transition:/.test(block),"do not change gesture, hit testing or motion");
  assert(!/stop(?:Immediate)?Propagation\(|addEventListener\("(?:click|pointer|touch)/.test(fragment),"leave every activation and component hold owner untouched");
});

test("native route drag admission matches Explore without removing real href or intercepting tap/scroll",()=>{
  const start=app.indexOf("const touchRouteDragLink=");
  const end=app.indexOf("// Ordinary taps share Explore",start);
  const source=app.slice(start,end);
  assert(source.includes("link.draggable=false")&&source.includes('attributeFilter:["href"]'));
  assert(source.includes("record.addedNodes")&&source.includes('document.addEventListener("dragstart",suppressTouchRouteLift)'));
  assert(source.includes('document.addEventListener("selectstart",suppressTouchRouteLift)'));
  assert(source.includes('data-ec-input-pointer')&&source.includes('ContextMenu'));
  assert(source.includes("touchCalloutNative")&&source.includes("[download],[target],[data-ec-native-callout]"));
  assert(!/removeAttribute\("href"\)|\.href\s*=|stop(?:Immediate)?Propagation\(|setPointerCapture|addEventListener\("(?:click|touchmove)/.test(source));
  assert(css.includes('body:has(> #app) :is(a[href^="#/"]:not([download],[target],[draggable="true"])'));
  assert(app.includes('class="dt-hit" draggable="false" href=')&&app.includes('a draggable="false" href="#/deck/'));
});
test("ordinary press uses quiet shared tokens and temporary, passive gesture ownership",()=>{
  const start=app.indexOf("const sharedTapControl=");
  const end=app.indexOf('document.addEventListener("keydown",event=>{\n  if(event.key==="Tab")',start);
  const source=app.slice(start,end);
  for(const token of [".recent-deck",".dtile",".home-expansion-art-link",".home-expansion-title-link",".home-coming-banner","button.btn","#dock","#explore-layer",".notification-sheet",".viewer",".ec-floating-control","[data-cxpick]","prefers-reduced-motion: reduce","--ec-motion-press","--ec-motion-feedback","--ec-motion-curve",'"--ec-tap-scale"','"--ec-tap-opacity"','scale:timing.scale,opacity:String(baseOpacity*timing.opacity)',"duration,fill:","AbortController","pointercancel","lostpointercapture","pointerup","signal:scope.signal","Math.hypot","cancelSharedTapPress"])
    assert(source.includes(token)||token==="duration:"&&source.includes("{duration}"),"missing "+token);
  assert(!/preventDefault\(|stop(?:Immediate)?Propagation\(|setTimeout\(|requestAnimationFrame\(|setPointerCapture/.test(source));
  assert(css.includes("--ec-tap-scale:.97;--ec-tap-opacity:.96;")&&css.includes("transform:scale(var(--ec-tap-scale));opacity:var(--ec-tap-opacity);"),"reuse quiet Explore values");
  assert(source.includes('if(control.matches(".recent-deck"))return control;'));
  assert(source.includes('return control.closest(".dtile")')&&source.includes('return control.closest(".home-coming-banner")'));
  assert(!source.includes('querySelector(".recent-deck-art")')&&!source.includes('querySelector(".deck-tile-art")'));
  for(const event of ["hashchange","popstate","pagehide","pageshow","blur"])assert(source.includes('window.addEventListener("'+event+'",cancelSharedTapPress'));
  assert(source.includes('if(animation.playState!=="idle")animation.cancel()')&&source.includes('fill:"none"'));
  assert(app.includes('function H(e){cancelSharedTapPress()')&&source.includes('window.addEventListener("hashchange",cancelSharedTapPress,{capture:true})'));
  assert(!css.includes(".recent-deck:active .recent-deck-art{opacity:.86}"));
  assert(css.includes("@media (hover:hover) and (pointer:fine){.dtile:active{transform:scale(.99)}}"));
});
