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
  assert.match(app,/paintDecklistViewerChrome\(viewer,frame\.shade,true\)/);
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
  assert.match(motion,/sideMotion=neighbors\(viewer\)\.map/);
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
  assert.match(motion,/const panel=sheet\.animate\(cardFlightOpacityFrames\(panelFrom,opening\?1:0,"content",opening\),revealTiming\)/);
  assert.match(motion,/releaseCoreModal\(current,true\)/,"closing releases the next tap");
  assert.match(motion,/current.style.transform=transform/,"preserve the actual dragged sheet pose");
  assert.match(motion,/OPEN_MS=205,CLOSE_MS=175/);
  assert.match(motion,/s.hiddenImage.classList.remove\("discovery-source-hidden"\)/);
  assert.match(motion,/matches.length!==1/,"exact printing only");
  assert.match(motion,/clock.onfinish=finish/,"single geometry clock");
  assert.match(app,/const shade=scrim\?\.animate\(cardFlightOpacityFrames\(shadeFrom,opening\?1:0,"matte",opening\),contentTiming\)/,"scrim shares the artwork clock and starts revealing immediately");
  assert.match(css,/\.viewer \.slot\{border-radius:var\(--cr\)\}/,"no stationary selected-slot rim");
  assert.match(app,/L.slide.onfinish=null;L.slide.cancel\(\);L.slide=null;\s*track.style.transition="none";track.style.transform=presented/);
});

test("Card detail reveals background during pull and throughout the return flight",()=>{
  const app=readFileSync("app.js","utf8"),css=readFileSync("styles.css","utf8");
  const pull=app.slice(app.indexOf("function ec(sheet,"),app.indexOf("function oa()"));
  assert.match(pull,/sharedCardMotion=sheet\.classList\.contains\("discovery-shared-open"\)/);
  assert.match(pull,/backdrop\.style\.opacity=String\(Math\.max\(0,1-offset\/cardRevealDistance\)\)/);
  assert.match(pull,/cardRevealDistance=76/);
  assert.match(pull,/opacity 160ms cubic-bezier/,"a canceled pull restores shade in sync with the panel");
  assert.match(app,/OPEN_MS=205,CLOSE_MS=175,REVEAL_MS=95/);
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
  assert.match(app,/shade:sharedReveal\?Math\.max\(0,1-y\/76\)/);
  assert.match(app,/\(sharedDecklist\|\|view\.d\.hasAttribute\("data-shared-detail"\)\)\?\(returningSwipe\?175:Math\.max\(110,175\*progress\)\)/);
  assert.match(app,/const sharedReveal=sharedDecklist\|\|view\.d\.hasAttribute\("data-shared-detail"\)/);
  assert.match(app,/const returnOpacity=sharedReveal\?cardFlightOpacityTiming\(duration\)/);
  assert.match(app,/cardFlightOpacityFrames\(controlFrom\?\.\[i\]\?\?shadeFrom,shadeTo,"content",opening\)/,"fullscreen reversal starts from actual chrome opacity");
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
  assert.match(app,/\{transform:opening\?rest:exit\}\],opening\?timing:revealTiming\)/);
  assert.match(app,/decklistViewerPullChrome\(viewer\):\[\],sides:decklistPullSidePreviews\(viewer\)/);
});

test("shared card flight opacity starts from the presented pose and settles only with artwork",()=>{
  const {runInNewContext}=require("node:vm");
  const app=readFileSync("app.js","utf8");
  const source=app.slice(app.indexOf("function cardFlightOpacityFrames("),app.indexOf("function animateSharedCard("));
  assert(source.startsWith("function cardFlightOpacityFrames("),"all shared viewers must use a common layer curve");
  const {frames,timing}=runInNewContext(source+";({frames:cardFlightOpacityFrames,timing:cardFlightOpacityTiming})");
  for(const duration of [110,175,205]){
    const options=timing(duration);
    assert.equal(options.duration,duration);
    assert.equal(options.fill,"both");
    for(const opening of [true,false]){
      const from=opening?0:1,to=opening?1:0;
      const matte=frames(from,to,"matte",opening),content=frames(from,to,"content",opening);
      assert.equal(matte[0].opacity,from);assert.equal(content[0].opacity,from);
      assert.equal(matte.at(-1).opacity,to);assert.equal(content.at(-1).opacity,to);
      assert.equal(matte.at(-1).offset,1);assert.equal(content.at(-1).offset,1);
      for(let i=1;i<matte.length-1;i++){
        assert(matte[i].opacity>0&&matte[i].opacity<1&&content[i].opacity>0&&content[i].opacity<1);
        assert(matte[i].opacity>content[i].opacity,"detail material must be protected by the stronger matte");
        assert( Math.abs(matte[i].opacity+frames(1-from,1-to,"matte",opening)[i].opacity-1)<1e-9,"fullscreen detail and matte are complementary");
      }
      for(const presented of [.01,.27,.63,.99]){
        for(const layer of ["matte","content"]){
          const reversed=frames(presented,to,layer,opening);
          assert.equal(reversed[0].opacity,presented,"interruption must never jump to a nominal start");
          assert.equal(reversed.at(-1).opacity,to);
          for(let i=1;i<reversed.length;i++)assert((reversed[i].opacity-reversed[i-1].opacity)*(to-presented)>=-1e-9,"no opacity reversal or bounce");
        }
      }
    }
  }
});
