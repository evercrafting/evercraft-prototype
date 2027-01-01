const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

test("Decklist detail uses one unclipped, short artwork flight", () => {
  const app = readFileSync("app.js", "utf8");
  const css = readFileSync("styles.css", "utf8");
  const motion=app.slice(app.indexOf("/* Decklist card detail: a single unclipped"),app.indexOf("/* The shared card detail uses one independent artwork plane"));
  assert.match(motion, /function begin\(viewer\)/);
  assert.match(motion, /decklist-shared-source-hidden/);
  assert.match(app, /viewer\.classList\.contains\("decklist-shared-viewer"\)\)\{navigate\(\);return;\}/);
  assert.match(motion, /reduced\.matches\|\|!card\.animate/);
  assert.match(motion, /viewer\.append\(art\)/, "bitmap is outside the clipped carousel");
  assert.match(motion, /OPEN_MS=205,CLOSE_MS=175/);
  assert.match(motion, /rectOf\(previous\?\.art\|\|card\)/, "interruptions reverse from the currently painted rect");
  assert.match(motion, /state!==s\|\|s\.motion!==motion/, "stale completion cannot retire a newer animation");
  assert.match(motion, /if\(state&&state\.viewer===document\.querySelector\("\.viewer"\)\)restore\(\);\s*return baseRd/, "restore source before native focus restoration");
  assert.match(css, /\.decklist-shared-source-hidden\{visibility:hidden!important\}/);
  assert.match(css, /\.viewer > \.decklist-shared-flight\{[^}]*position:fixed[^}]*pointer-events:none/);
  assert.match(css,/\.viewer\.decklist-card-viewer \.scrim\{background:rgba\(0,0,0,\.80\)\}/);
  assert.match(css,/\.viewer\.decklist-card-viewer \.scrim\{[^}]*backdrop-filter:blur\(22px\) saturate\(\.7\)!important/);
  assert.match(app,/className="viewer"\+\(listReturn\?" decklist-card-viewer":""\)/);
  assert.match(app,/paintDecklistViewerChrome\(viewer,frame\.chrome\?\?frame\.shade,true\)/);
  assert.match(app,/fadeDecklistViewerChrome\(viewer,0,\(\)=>baseClose\(viewer\)\)/);
  assert.match(motion,/bridge\(card,art\);[\s\S]*flight\(/,"opaque destination is mounted before flight");
  assert.match(motion,/void viewer\.offsetWidth;\s*const landed=rectOf\(card\)\|\|to;/,"open measures the settled viewer card before flight");
  assert.match(motion,/clock.onfinish=finish/,"one artwork geometry clock owns the entire flight");
  assert.doesNotMatch(motion,/borderRadius:radius|radiusOf\(/,"never scale a fixed grid-pixel radius or misread the elliptical shorthand");
  assert.match(css,/border-radius:var\(--cr\);overflow:hidden;\s*box-shadow:var\(--ec-opened-card-rim\)/,"the moving artwork owns its proportional rim and rounded crop");
  assert.match(css,/\.viewer\.decklist-shared-viewer \.slot \.cardimg\{box-shadow:none\}/);
  assert.match(css,/--ec-opened-card-rim:0 0 0 1px rgba\(255,255,255,\.22\)/);
  assert.match(css,/\.lb-img\{[^}]*box-shadow:var\(--ec-opened-card-rim\)/);
  assert.match(motion,/const neighbors=v=>.*\.slot\.side \.slide/);
  assert.match(motion,/sideMotion=opening\?neighbors\(viewer\)\.map/);
  assert.match(motion,/neighborFrom=neighbors\(viewer\)\.map/);
  assert.match(motion,/releaseCoreModal\(viewer,false\)/,"exit admits the very next tap");
  assert.match(motion,/v.resumeCardPresentation\(\)/,"same-card re-tap reverses the live presentation");
  assert.match(css,/\.viewer \.slot \.slide,\s*\.viewer > \.decklist-shared-flight,/,"each moving card owns its rim");
  assert.match(css,/\.directory-card-art:has\(\.discovery-source-hidden\)\{visibility:hidden!important\}/,"departing face leaves no empty rim");
  assert.match(motion,/slot\.hi\.decode\(\)/,"decode the actual destination image");
  assert.match(motion,/motion\.handoffFrame=requestAnimationFrame\(\(\)=>\{\s*motion\.handoffFrame=requestAnimationFrame/);
  assert.match(app,/if\(e\.key!==s\)e\.decklistArtworkBridge\?\.release\(\)/,"recycled slot releases exact-face fallback");
  assert.match(css,/\.decklist-artwork-bridged:not\(\[data-decklist-artwork-ready\]\) > \.hi\{\s*visibility:hidden!important/);
  assert.match(css,/\.viewer\.decklist-shared-viewer \.slot \.slide:not\(\.decklist-shared-art-hidden\)\{transition-property:transform\}/,"handoff cannot trigger carousel opacity transition");
  assert.match(css,/\.viewer\.decklist-shared-transition\{--shell-surface-filter:none\}/,"only active flight suspends backdrop resampling");
  assert.doesNotMatch(css,/\.viewer\.decklist-shared-viewer\s*\{[^}]*--shell-surface-filter:none/,"settled viewer must restore shared translucent glass");
  assert.doesNotMatch(css,/\.viewer\.decklist-shared-viewer \.card-detail-panel::before\{[^}]*rgb\(var\(--ec-glass-rgb\)\)/,"do not make the shared panel opaque to fix artwork motion");
});

test("Discovery flight measures the settled card and reverses its existing canvas", () => {
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  const motion=app.slice(app.indexOf("/* The shared card detail uses one independent artwork plane"),app.indexOf("/* Unified segmented sub-navigation"));
  const begin=motion.slice(motion.indexOf("function begin(sheet,tapped)"),motion.indexOf("const baseUt=ut"));
  assert.match(begin,/sheet.style.animation="none";sheet.style.transform="none";[\s\S]*const to=rectOf\(card\)/);
  assert.match(motion,/image\?\.tagName!=="CANVAS"/);
  assert.match(motion,/rectOf\(previous\?\.art\|\|card\)/);
  assert.match(motion,/img.decode\(\)/);
  assert.match(motion,/cancelAnimationFrame\(motion.handoffFrame\)/);
  assert.match(motion,/sheet\.after\(art\)/,"artwork is independent of the panel opacity and dragged transform");
  assert.match(css,/\.sheet\.cdsheet\.discovery-shared-transition\{--shell-surface-filter:none;will-change:opacity/);
  assert.match(motion,/const panel=sheet\.animate\(cardFlightOpacityFrames\(panelFrom,opening\?1:0,opening\?"matte":"content",opening,handoff\),revealTiming\)/);
  assert.match(motion,/releaseCoreModal\(current,true\)/,"closing releases the next tap");
  assert.match(motion,/current.style.transform=transform/,"freeze the sheet without moving its artwork");
  assert.match(motion,/OPEN_MS=205,CLOSE_MS=175/);
  assert.match(motion,/s.hiddenImage.classList.remove\("discovery-source-hidden"\)/);
  assert.match(motion,/matches.length!==1/,"exact printing only");
  assert.match(motion,/clock.onfinish=finish/,"single geometry clock");
  assert.match(app,/const shade=scrim\?\.animate\(cardFlightOpacityFrames\(shadeFrom,opening\?1:0,"matte",opening,handoff\),contentTiming\)/,"scrim shares the artwork clock; readable foreground retires before reveal");
  assert.match(css,/\.viewer \.slot\{border-radius:var\(--cr\)\}/,"no stationary selected-slot rim");
  assert.match(app,/L.slide.onfinish=null;L.slide.cancel\(\);L.slide=null;\s*track.style.transition="none";track.style.transform=presented/);
});

test("Card detail reveals background during pull and throughout the return flight",()=>{
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  const pull=app.slice(app.indexOf("function ec(sheet,"),app.indexOf("function oa()"));
  const detail=app.slice(app.indexOf("/* The shared card detail uses one independent artwork plane"),app.indexOf("/* Unified segmented sub-navigation"));
  assert.match(pull,/sharedCardMotion=sheet\.classList\.contains\("cdsheet"\)/);
  assert.match(pull,/if\(sharedCardMotion\)\{discoveryCardPull\.paint\(sheet,offset\);return;\}\s*sheet\.style\.transform/,"the card-specific pull must return before generic sheet translation");
  assert.match(pull,/discoveryCardPull\.cancel\(sheet\);return;/);
  assert.match(detail,/bg\.style\.opacity=String\(pull\.shade\*Math\.max\(0,1-offset\/76\)\)/);
  assert.match(detail,/pullCancel\?160:opening\?OPEN_MS:CLOSE_MS/,"cancellation uses the same artwork clock");
  assert.match(css,/\.sheet\.cdsheet\.discovery-artwork-pull\{opacity:0!important;transition:none!important;visibility:hidden!important/);
  assert.match(detail,/const art=from&&to\?pull\.art:null/,"cancel reuses the finger-tracked face");
  assert.match(detail,/clearPull\(s\);stop\(s\);/,"cancel/commit/route cleanup retires the pull canvas");
  assert.match(detail,/returningPull:\!\!pull,fadeArt/,"committed return starts at the finger-owned presentation");
  assert.match(app,/OPEN_MS=205,CLOSE_MS=175/);
  assert.doesNotMatch(app,/CLOSE_MS=175,REVEAL_MS=95/,"no separately timed side exit");
  assert.match(app,/const revealTiming=cardFlightOpacityTiming\(duration\)/);
  assert.match(css,/\.sheet-bg\.card-detail-motion-scrim\{will-change:opacity\}/);
  assert.doesNotMatch(css,/\.sheet-bg\.discovery-motion-scrim\{[^}]*backdrop-filter:none/,"never switch the scrim filter at the flight boundary");
});


test("A full background screen refresh cannot replace the shared card underlay mid-flight",()=>{
  const app=readFileSync("app.js","utf8");
  const defer=app.slice(app.indexOf("function deferCardUnderlayRefresh"),app.indexOf("function H(e)"));
  assert.match(defer,/\.cdsheet\.discovery-shared-open/);
  assert.match(defer,/if\(pendingCardUnderlayRefresh\)return true/);
  assert.match(defer,/if\(document\.querySelector\("\.cdsheet"\)\)return/);
  assert.match(defer,/requestAnimationFrame\(\(\)=>\{if\(route===visitHash\(\)\)H\(true\)/);
  assert.match(app,/function renderClassicScreen\(e\)\{if\(M\.base==="import"\|\|deferCardUnderlayRefresh\(e\)\)return/);
});


test("Decklist and nested fullscreen share the short, finger-tracked reveals",()=>{
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  assert.match(app,/\.\.\.\(sharedReveal\?cardFlightPullLayers\(y\):\{\}\)/);
  assert.match(app,/\(sharedDecklist\|\|view\.d\.hasAttribute\("data-shared-detail"\)\)\?\(returningSwipe\?175:Math\.max\(110,175\*progress\)\)/);
  assert.match(app,/const sharedReveal=sharedDecklist\|\|view\.d\.hasAttribute\("data-shared-detail"\)/);
  assert.match(app,/const returnOpacity=sharedReveal\?cardFlightOpacityTiming\(duration\)/);
  assert.match(app,/cardFlightOpacityFrames\(controlFrom\?\.\[i\]\?\?shadeFrom,shadeTo,"content",opening,handoff\)/,"fullscreen reversal starts from actual chrome opacity");
  assert.match(app,/!t\.artworkReturned\)t\.sourceContent\.style\.opacity=String\(1-frame\.shade\)/);
  assert.match(css,/\.lb\[data-shared-decklist\],\.lb\[data-shared-decklist\]\.out\{background:transparent\}/);
  assert.match(css,/\.viewer\.decklist-card-viewer \.scrim\{will-change:opacity\}/);
  assert.doesNotMatch(css,/\.viewer\.decklist-shared-transition \.scrim[^}]*backdrop-filter:none/);
  assert.match(app,/if\(saved\)restoreDecklistViewerReturn\(saved,\{focus:false\}\)/);
});

test("Fullscreen promotion cannot be visually undone by the delayed history cleanup",()=>{
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  assert.match(app,/if\(sharedReveal&&t\.sourceContent&&!t\.artworkReturned\)t\.sourceContent\.style\.opacity="0"/);
  assert.match(css,/\.decklist-shared-rim-hidden\{box-shadow:none!important\}/);
  assert.match(app,/motion\.card\.classList\.remove\("decklist-shared-art-hidden","decklist-shared-rim-hidden"\)/);
  assert.match(app,/\{transform:rest\}\],timing\);\s*\}\):\[\]/,"side motion only on entrance; committed return hides all neighbors");
  assert.match(app,/decklistViewerPullChrome\(viewer\):\[\],sides:decklistPullSidePreviews\(viewer\)/);
});

test("one flight clock prevents readable foreground over a partly revealed matte",()=>{
  const {runInNewContext}=require("node:vm");
  const app=readFileSync("app.js","utf8");
  const source=app.slice(app.indexOf("function cardFlightHandoff("),app.indexOf("function animateSharedCard("));
  const {frames,timing,handoff,pull}=runInNewContext(source+";({frames:cardFlightOpacityFrames,timing:cardFlightOpacityTiming,handoff:cardFlightHandoff,pull:cardFlightPullLayers})");
  // Linear interpolation is sufficient for the disjoint support invariant:
  // WAAPI easing only changes the speed within the same bounded segment.
  const at=(keys,t)=>{
    const end=keys.findIndex(k=>k.offset>=t);
    if(end<=0)return keys[Math.max(0,end)].opacity;
    const a=keys[end-1],b=keys[end];
    return a.opacity+(b.opacity-a.opacity)*(t-a.offset)/(b.offset-a.offset);
  };
  for(const duration of [110,175,205]){
    const options=timing(duration);
    assert.equal(options.duration,duration);assert.equal(options.fill,"both");
    for(const opening of [true,false])for(const [shade,foreground] of [[0,0],[.25,0],[.8,0],[1,0],[1,.3],[1,1]]){
      const to=opening?1:0,split=handoff(opening,shade,foreground);
      const matte=frames(shade,to,"matte",opening,split),content=frames(foreground,to,"content",opening,split);
      const under=frames(1-shade,1-to,"matte",opening,split);
      assert.equal(matte[0].opacity,shade);assert.equal(content[0].opacity,opening?foreground:0);
      assert.equal(matte.at(-1).opacity,to);assert.equal(content.at(-1).opacity,to);
      for(let i=0;i<=100;i++){
        const t=i/100,m=at(matte,t),c=at(content,t);
        assert(opening?(c<=1e-9||m>=1-1e-9):c===0,"foreground must be absent throughout committed return: "+JSON.stringify({opening,shade,foreground,t,m,c}));
        assert(Math.abs(m+at(under,t)-1)<1e-9,"nested detail and matte remain complementary");
      }
      for(const keys of [matte,content])for(let i=1;i<keys.length;i++)
        assert((keys[i].opacity-keys[i-1].opacity)*(keys.at(-1).opacity-keys[0].opacity)>=-1e-9,"captured pose is monotone");
    }
  }
  for(let y=0;y<=100;y++){
    const {shade,chrome}=pull(y);
    // Drag fades side cards, panel and controls continuously with pull distance.
    assert(Math.abs(chrome-(1-y/76))<1e-9||(y>=76&&chrome===0),"drag chrome follows pull progress: "+JSON.stringify({y,chrome}));
    if(y>0){const prev=pull(y-1).chrome;assert(chrome<=prev+1e-9&&prev-chrome<0.02,"drag chrome decreases gradually");}
  }
  assert.deepEqual(JSON.parse(JSON.stringify(pull(76))),{shade:0,chrome:0});
  assert.match(app,/const content=front\.map\(\(el,i\)=>el\.animate\(cardFlightOpacityFrames/,"actual child content is separate from the sheet material");
  assert.match(app,/foregroundFrom=readForeground\(current\)/,"actual interrupted foreground sampled");
});

test("committed return excludes the whole departing sheet, all chrome and side previews from paint and hit testing",()=>{
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  for(const target of ["sheet","viewer","view.d"]){
    assert(app.includes(target+'.classList.toggle("card-flight-return",!opening)'),target+" retires before the first paint");
  }
  assert.match(css,/\.sheet\.cdsheet\.discovery-shared-transition\.card-flight-return,[\s\S]*?\.viewer\.decklist-shared-transition\.card-flight-return :is\(\.v-top,#vinfo,\.card-viewer-face-slot,\.slot\.side,\.v-arrow\),[\s\S]*?\.lb\.card-flight-return :is\(\.lb-x,\.lb-flip,\.card-viewer-grip,\.lb-status\)\{\s*visibility:hidden!important;pointer-events:none!important;/);
  assert.match(app,/sheet\.style\.opacity=String\(opening\?panelFrom:0\)/);
  assert.match(app,/const clock=move\|\|shade\|\|panel/);
  assert.match(app,/if\(!s\)\{if\(state\)restore\(state\);s=state=\{sheet:current,source:null,identity:null/,"untracked detail must never invent a returning tile");
  assert.match(app,/\(close\|\|sheetDismissHandlers\.get\(current\)\|\|K\)\(\);/,"preserve original no-origin sheet dismissal callback");
  assert.match(app,/s\.sheet\.classList\.remove\("discovery-shared-transition","card-flight-return"\)/);
  assert.match(app,/s\.viewer\.classList\.remove\("decklist-shared-transition","card-flight-return"\)/);
  assert.match(app,/view\.d\.classList\.remove\("is-shared-moving","card-flight-return"\)/);
});

test("interactive card pull reuses a single decoded face and restores the same mounted sheet on cancellation",()=>{
  const {runInNewContext}=require("node:vm");
  const app=readFileSync("app.js","utf8");
  const detail=app.slice(app.indexOf("/* The shared card detail uses one independent artwork plane"),app.indexOf("/* Unified segmented sub-navigation"));
  const source=detail.slice(detail.indexOf("function restorePullFocus(s,pull)"),detail.indexOf("function syncClip(sheet"));
  const rect={left:75,top:135,width:240,height:335,bottom:470,right:315};
  const classes=new Set(),attrs=new Set(),bg={style:{opacity:"1"},getAnimations:()=>[]};
  const card={classList:{contains:n=>attrs.has(n)},querySelector:()=>({tagName:"IMG"}),getBoundingClientRect:()=>rect};
  const scroll={getBoundingClientRect:()=>({top:100,bottom:670})};
  const art={style:{},removed:0,remove(){this.removed++}};
  let snapshots=0,flights=[],attached=null,focusCalls=0;
  const doc={activeElement:null};
  const focus={isConnected:true,focus(options){assert.equal(options.preventScroll,true);doc.activeElement=this;focusCalls++}};
  doc.activeElement=focus;
  const sheet={isConnected:true,dataset:{},style:{},previousElementSibling:bg,contains:node=>node===focus,
    querySelector:sel=>sel==="#cdimg"?card:sel===".sheet-scroll"?scroll:null,
    classList:{add:n=>classes.add(n),remove:n=>classes.delete(n)},
    after:el=>{attached=el}};
  const sandbox={state:null,reduced:{matches:false},innerHeight:844,discoveryCardPull:null,document:doc,
    rectOf:node=>node===card?rect:node===art?{...rect,top:rect.top+38}:null,
    visible:r=>!!r,snapshot:()=>{snapshots++;return art},getComputedStyle:()=>({opacity:bg.style.opacity||"1"}),
    stop:()=>{},restore:()=>{},cardPullFrame:()=>({scale:.99}),foreground:()=>[{},{}],
    flight:(s,options)=>flights.push({s,options})};
  runInNewContext(source,sandbox);
  const pull=sandbox.discoveryCardPull;
  pull.paint(sheet,9);pull.paint(sheet,38);
  assert.equal(snapshots,1);
  assert.equal(attached,art);
  assert.equal(sheet.style.transform,"none");
  assert(classes.has("discovery-artwork-pull"));
  assert.equal(bg.style.opacity,"0.5");
  assert.match(art.style.transform,/translate3d\([^,]+,38px,0\) scale/);
  doc.activeElement=null;pull.cancel(sheet);
  assert.equal(flights.length,1);
  assert.equal(flights[0].options.art,art);
  assert.equal(flights[0].options.to,rect);
  assert.equal(flights[0].options.pullCancel,true);
  assert.equal(flights[0].options.shadeFrom,.5);
  flights[0].options.done();assert.equal(focusCalls,1);assert.equal(doc.activeElement,focus);
  assert(!classes.has("discovery-artwork-pull"));
  assert.equal(sandbox.state.pull,null);
  // A card clipped out of the scrollport never invents a visible face.
  attrs.add("cd-card-clipped-away");
  pull.paint(sheet,38);
  assert.equal(snapshots,1);
  assert.equal(sandbox.state.pull.art,null);
  pull.cancel(sheet);
  assert.equal(flights.at(-1).options.art,null);
  const curve=app.match(/const CARD_ARTWORK_PULL_RETURN_CURVE="([^"]+)"/)[1];
  assert.equal(curve,"cubic-bezier(.30,.12,.38,1)");
  assert.equal((app.match(/returningPull\?CARD_ARTWORK_PULL_RETURN_CURVE/g)||[]).length,2);
  assert.match(app,/returningSwipe\?CARD_ARTWORK_PULL_RETURN_CURVE/,"nested full view uses the same swipe-return curve");
});
