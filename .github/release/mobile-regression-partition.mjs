// Planning weights (seconds, rounded up): conservative maximum of completed case
// intervals from Jan 1 PR 1192 runs 53094718869, 53097730518, 53099145633,
// last verified 53081570615 and previous Dec 31 measurements. Missing WebKit
// viewer completions are conservatively estimated at 110/75s; not PASS evidence.
// Chromium weights updated from median case intervals in runs 53139843845,
// 53148733887 and 53151817967; unknown WebKit weights retain the default.
// This is NOT a registration or selection list; every discovered case runs once.
// New/renamed cases retain a conservative default; no deadline is changed.
const seconds=Object.freeze({
  "a-compact-browse-tab-labels":[26,15],
  "a-fullscreen-artwork-ownership":[29,10],
  "add-to-deck-and-scroll-outline":[29,15],
  "analysis-compact-remake":[14,4],
  "analysis-press-redraw":[24,14],
  "analysis-readiness-policy-refresh":[20,26],
  "analysis-score-hero":[14,4],
  "automatic-release-exact-coverage":[3,2],
  "b-account-add-displayed-deck":[15,10],
  "b-commander-community-installed":[11,7],
  "brand-blue-selection-rails":[17,7],
  "button-material-continuity":[17,13],
  "c-enlarged-corner-data":[50,34],
  "c-printing-caption-layout":[30,19],
  "c-remaining-glass-choice-menus":[16,6],
  "c-synergy-list-rails":[16,9],
  "card-art-observer-lifecycle":[1,1],
  "card-artwork-motion-parity":[12,9],
  "card-chrome-handoff":[37,15],
  "card-directory-identity-wheel":[47,9],
  "card-directory-see-all":[4,3],
  "card-directory-set-archive":[12,5],
  "card-release-reminder-source-alignment":[8,5],
  "card-viewer-continuity":[26,19],
  "cinematic-caption-palette":[5,4],
  "cinematic-header-caption-toggle":[47,46],
  "collection-browse-order":[1,1],
  "collections-account-gate":[9,6],
  "collections-retained-device-access":[19,9],
  "combo-disclosure-touch-target":[18,3],
  "commander-category-explorer":[26,13],
  "commander-citadel-community-preview":[25,3],
  "commander-community-view":[4,2],
  "commander-discovery-admission-loading":[2,2],
  "commander-discovery-filled-layout":[12,5],
  "commander-discussion-route":[6,4],
  "commander-journey":[10,5],
  "commander-mana-dial":[28,20],
  "commander-public-feed":[40,9],
  "commander-public-identity":[13,7],
  "commander-strategy-paths":[6,3],
  "community-direct-publication":[3,2],
  "community-discussion-continuity":[6,4],
  "community-discussion-outlet":[3,3],
  "contextual-glass-parity":[18,8],
  "copied-deck-publication-failures":[2,1],
  "deck-dock-cover":[3,3],
  "deck-name-touch-outline":[16,6],
  "deck-overview-two":[15,6],
  "deck-synergy-discovery":[17,11],
  "deck-synergy-ready-view":[28,4],
  "decklist-token-cached-art-after-lookup":[30,7],
  "decklist-token-identity":[6,5],
  "desktop-deck-banner-faces":[3,2],
  "device-decklist-publication":[2,2],
  "directory-detail-entry-points-375-390":[57,25],
  "directory-detail-entry-points-430-440":[47,20],
  "directory-detail-entry-points":[56,24],
  "directory-detail-gutter-and-tabs":[33,28],
  "directory-detail-width-isolation":[1,1],
  "directory-shared-glass-menu":[10,8],
  "dock-high-refresh-cadence":[18,1],
  "dock-tab-switch-budget":[12,12],
  "drawer-profile-long-name":[10,7],
  "english-first-artwork-browse":[4,3],
  "enlarged-card-corner-pixels":[10,3],
  "enlarged-raw-bitmap-corners":[25,16],
  "enlarged-readable-native-save":[4,3],
  "evercraft-blue-identity":[4,3],
  "explore-compact-grid":[6,5],
  "final-layout-sweep":[28,15],
  "forge-analysis-tools":[16,12],
  "global-viewport-zoom-lock":[7,9],
  "group-delivery-continuity":[4,3],
  "group-media-composer":[5,3],
  "group-media-private-preview":[2,1],
  "group-media-voice-composer":[4,6],
  "group-messaging-premium":[5,3],
  "home-account-policy-reconciliation":[1,1],
  "home-publication-continuity":[2,2],
  "home-release-fallback-priority":[21,1],
  "independent-tab-scroll":[11,5],
  "library-compact-density":[9,4],
  "library-pinned-list-geometry":[29,4],
  "library-press-redraw":[69,25],
  "library-sort-and-card-dot-press":[12,6],
  "menu-title-icon-alignment":[44,10],
  "mme221-sweep-layout":[19,14],
  "mobile-control-hit-geometry":[55,27],
  "native-card-handoff-no-repaint":[6,5],
  "native-card-lift-stability":[5,4],
  "native-save-and-swipe-continuity":[6,3],
  "overview-clean-chrome":[9,8],
  "overview-panel-spacing":[5,4],
  "popup-first-paint":[9,6],
  "popups-notifications-typography":[57,26],
  "primary-dock-glass":[16,12],
  "printing-picker-recovery":[19,12],
  "profile-public-decks-route":[11,8],
  "profile-save-continuity":[5,5],
  "quick-add-single-tap":[18,9],
  "quick-add-toast-flight":[21,12],
  "quick-add-toast-layout":[45,24],
  "quiet-contact-feedback":[4,4],
  "readable-card-artwork":[8,5],
  "release-gallery-identity-and-framing":[32,13],
  "release-viewport-art-and-real-ellipsis":[16,15],
  "retained-copy-review-progress":[2,2],
  "retained-device-copy-review":[2,2],
  "role-typography":[28,20],
  "route-artwork-and-glyph-press":[9,6],
  "route-press-restoration":[3,2],
  "rules-card-remove-touch-target":[5,3],
  "s-card-hold-release-flicker":[6,5],
  "s-fullscreen-reopen-mid-slide":[23,9],
  "scanner-recovery-focus":[4,3],
  "scanner-recovery-width":[23,10],
  "score-fire-route-resume":[15,22],
  "segmented-observer-lifecycle":[1,1],
  "settings-positioning":[24,19],
  "settings-route-positioning":[45,31],
  "social-player-result-flow":[21,17],
  "startup-normal-and-test-mode":[10,6],
  "su-playtest-odds-disclosure":[6,3],
  "synergy-analysis-continuity":[13,6],
  "synergy-deck-edit-visual-parity":[34,22],
  "synergy-detail-and-browse-quick-add":[29,25],
  "synergy-no-owned-grid-flash":[6,4],
  "synergy-picker-artwork":[26,21],
  "synergy-shared-header-return":[8,6],
  "text-spacing-roles":[31,29],
  "unified-card-viewer-and-grid-tiles":[110,50],
  "unified-card-viewer-followups":[75,42],
  "viewer-continuity-first-paint":[22,12],
  "visibility-stale-refresh":[5,4],
  "voice-conversation":[2,2],
  "collection-search-clear":[30,4],
  "grimoire-visible-title":[30,2],
  "shared-search-clear-core":[30,6],
  "social-search-clear":[30,3],
  "visibility-controller-retirement":[30,4],
});
const DEFAULT_CASE_SECONDS=30;
const namePattern=/^[a-z0-9]+(?:-[a-z0-9]+)*\.browser\.cjs$/;
const compareName=(a,b)=>a<b?-1:a>b?1:0;
export function estimatedCaseSeconds(name,engine){
  if(!['webkit','chromium'].includes(engine)||!namePattern.test(name))throw Error('Invalid registry case estimate');
  const key=name.slice(0,-'.browser.cjs'.length);
  return Object.hasOwn(seconds,key)?seconds[key][engine==='webkit'?0:1]:DEFAULT_CASE_SECONDS;
}
export function partitionMobileRegressionCases(cases,engine,count){
  if(!['webkit','chromium'].includes(engine)||![3,4].includes(count)||(engine==='webkit'&&count!==3)||
     cases.length<count||new Set(cases.map(c=>c.name)).size!==cases.length)throw Error('Invalid mandatory registry partition');
  const groups=Array.from({length:count},(_,index)=>({
    index,capacity:Math.floor((cases.length+count-1-index)/count),total:0,cases:[]
  }));
  const ranked=cases.map(c=>({c,weight:estimatedCaseSeconds(c.name,engine)}))
    .sort((a,b)=>b.weight-a.weight||compareName(a.c.name,b.c.name));
  // Fixed cardinalities preserve the trusted matrix's complete partition
  // contract. Put the longest remaining case in the lightest available shard.
  // Stable name/index tie-breaks keep every runner's decision identical.
  for(const {c,weight} of ranked){
    const target=groups.filter(g=>g.cases.length<g.capacity)
      .sort((a,b)=>a.total-b.total||a.cases.length-b.cases.length||a.index-b.index)[0];
    if(!target)throw Error('Missing mandatory registry partition capacity');
    target.cases.push(c);target.total+=weight;
  }
  const selected=groups.map(g=>g.cases.sort((a,b)=>compareName(a.name,b.name)));
  const assigned=selected.flat();
  if(groups.some(g=>g.cases.length!==g.capacity)||assigned.length!==cases.length||
     new Set(assigned.map(c=>c.name)).size!==cases.length)throw Error('Incomplete mandatory registry partition');
  return selected;
}
