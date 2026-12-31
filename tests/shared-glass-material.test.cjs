const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const css=readFileSync(join(__dirname,"..","styles.css"),"utf8");
const block=selector=>{
  const escaped=selector.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");
  const matches=[...css.matchAll(new RegExp(escaped+"\\s*\\{([^{}]*)\\}","g"))];
  assert(matches.length,"Missing material role "+selector);
  return matches.at(-1)[1];
};
test("original smoked glass has bounded opacity, not opaque charcoal",()=>{
  assert.match(css,/--ec-glass-rgb:16,18,20;/,"#413 original sidebar theme tint, never a replacement graphite RGB");
  assert.match(css,/--ec-glass-sheen:linear-gradient\(153deg,#ffffff0d 0%,#ffffff05 33%,transparent 70%\);/,"#413 original sheen");
  assert.match(css,/--ec-glass-diffusion:12px;/);
  assert.match(css,/--ec-glass-saturation:1\.14;/);
  const readable=Number(css.match(/--ec-glass-readable:([.\d]+);/)?.[1]);
  assert(readable>=.94&&readable<1,"notices, search results and deck chooser retain dark glass but keep text readable without blur");
  for(const name of ["tint","dense","scrim"]){
    const value=Number(css.match(new RegExp("--ec-glass-"+name+":([.\\d]+);"))?.[1]);
    assert(Number.isFinite(value),name+" is a numeric shared budget");
    assert(value>=(name==="scrim"?.35:.60)&&value<=(name==="scrim"?.60:.80),name+" must allow meaningful backdrop transmission");
  }
  // The compact menu is independently owned by the popup identity release.
  const independentlyOwned=css.replace(/\.sheet\.deck-card-actions\.deck-card-menu\s*\{[^{}]*\}/g,"");
  for(const m of independentlyOwned.matchAll(/--ec-glass-opacity:\s*([\d.]+)(?=[;\s}])/g)){
    assert(+m[1]>=.60&&+m[1]<=.80,"local high-opacity override reverses approved glass: "+m[0]);
  }
  assert.match(block('.sheet-bg:has(+.sheet[data-sheet-motion="notifications"])'),/var\(--ec-glass-scrim\)/);
  assert.match(block('.sheet[data-sheet-motion="notifications"]'),/--ec-glass-opacity:\.74/);
  assert.match(block('.sheet.notification-sheet[data-sheet-motion="notifications"]'),/--ec-glass-opacity:\.75/);
  assert.match(css,/\.sheet-bg:has\(\+\.sheet\.notification-sheet:is\(\.sheet-dragging,\[data-dismissing\]\)\)\{\s*-webkit-backdrop-filter:blur\(var\(--ec-glass-diffusion\)\)/);
});
test("all formerly solid or dense material roles use the common tint and keep foreground separate",()=>{
  for(const selector of [".sheet.exact-printing-picker[data-shell-overlay]",
    ".sheet.profile-menu[data-shell-overlay]",".drawer[data-shell-overlay]",
    ".sheet:is(.deck-options-sheet,.deck-export-sheet)",
    ".upgrade-workspace-sheet",".analysis-composition-sheet",".discovery-deck-selector"]){
    // The deck export fallback lives inside prefers-reduced-transparency.
    const source=selector.includes(".deck-export-sheet")?
      css.slice(css.indexOf("/* One fixed scrim for the two deck actions"),css.indexOf("/* Non-semantic export actions")):block(selector);
    if(selector===".discovery-deck-selector"||selector===".analysis-composition-sheet")assert.match(source,/--ec-glass-opacity:var\(--ec-glass-readable\)/,selector);
    else assert.match(source,/--ec-glass-opacity:var\(--ec-glass-dense\)/,selector);
    assert.doesNotMatch(source,/--shell-surface-filter:none/,selector+" must blur at rest");
  }
  assert.match(block(".sheet.decklist-option-sheet"),/--ec-glass-opacity:var\(--ec-popup-dense\)/,"scrollable deck options retain dense popup material");
  assert.match(css,/--ec-popup-density:\.28;/);
  assert.match(css,/--ec-popup-rgb:43,44,47;/,"new compact popups retain their own palette");
  assert.match(block(":is(.sheet.deck-card-actions.deck-card-menu,.sheet.decklist-option-sheet)"),/--ec-glass-rgb:var\(--ec-popup-rgb\)/);
  assert.doesNotMatch(css,/\.sheet\[data-shell-overlay\]:not\(\.scratch-builder\),\.discovery-deck-selector\[data-shell-overlay\]\)\{[^}]*--ec-glass-rgb:var\(--ec-popup-rgb\)/);
  assert.match(css,/\.viewer\.decklist-shared-transition\{--shell-surface-filter:none\}/);
  assert.doesNotMatch(css,/\.viewer\.decklist-shared-viewer\s*\{[^}]*--shell-surface-filter:none/);
  assert.doesNotMatch(css,/\.viewer\.decklist-shared-viewer \.card-detail-panel::before\{[^}]*rgb\(var\(--ec-glass-rgb\)\)/);
  assert.match(css,/\.magic-screen \.magic-reminder-panel\{[^}]*backdrop-filter:blur\(var\(--ec-glass-diffusion\)\) saturate\(var\(--ec-glass-saturation\)\)!important/,"small-viewport global rule must not remove reminder glass");
  assert.match(css,/\.card-detail-panel,\.ec-control-glass\{position:relative;isolation:isolate\}/);
  assert.match(css,/border-radius:inherit;\s*pointer-events:none;\s*background:var\((?:--ec-popup-fallback,var\(--bg2\)|--bg2)\)/);
  assert.match(css,/@media\s*\(prefers-reduced-transparency:reduce\)[\s\S]*?background:var\((?:--ec-popup-fallback,var\(--bg2\)|--bg2)\)!important;[\s\S]*?backdrop-filter:none!important/);
});
