// Planning weights (seconds, rounded up): maximum completed-case elapsed time
// observed in the Dec 31 gates 53066444168, 53073964293, 53077063196.
// [WebKit, Chromium]. This is NOT a registration or selection list: every
// discovered case is assigned exactly once, even when missing from these weights.
// New/renamed cases receive a conservative default. The existing invocation,
// engine count, per-case timeout, aggregate timeout and every assertion remain
// unchanged. Update estimates from measured evidence, never to omit a test.
const seconds=Object.freeze({
  "a-compact-browse-tab-labels":[26,22],
  "a-fullscreen-artwork-ownership":[25,17],
  "add-to-deck-and-scroll-outline":[22,17],
  "analysis-compact-remake":[14,15],
  "analysis-press-redraw":[23,18],
  "analysis-readiness-policy-refresh":[18,18],
  "analysis-score-hero":[12,5],
  "automatic-release-exact-coverage":[3,3],
  "b-account-add-displayed-deck":[14,10],
  "b-commander-community-installed":[11,6],
  "brand-blue-selection-rails":[17,9],
  "button-material-continuity":[14,15],
  "c-enlarged-corner-data":[44,33],
  "c-printing-caption-layout":[30,17],
  "c-remaining-glass-choice-menus":[12,6],
  "c-synergy-list-rails":[16,10],
  "card-art-observer-lifecycle":[1,1],
  "card-artwork-motion-parity":[11,9],
  "card-chrome-handoff":[33,18],
  "card-directory-identity-wheel":[47,12],
  "card-directory-see-all":[4,3],
  "card-directory-set-archive":[10,6],
  "card-release-reminder-source-alignment":[8,5],
  "card-viewer-continuity":[24,20],
  "cinematic-caption-palette":[5,3],
  "cinematic-header-caption-toggle":[47,45],
  "collection-browse-order":[1,1],
  "collections-account-gate":[8,6],
  "collections-retained-device-access":[19,9],
  "combo-disclosure-touch-target":[13,4],
  "commander-category-explorer":[24,13],
  "commander-citadel-community-preview":[25,3],
  "commander-community-view":[3,3],
  "commander-discovery-admission-loading":[1,1],
  "commander-discovery-filled-layout":[12,5],
  "commander-discussion-route":[5,5],
  "commander-journey":[10,5],
  "commander-mana-dial":[28,19],
  "commander-public-feed":[19,10],
  "commander-public-identity":[12,11],
  "commander-strategy-paths":[5,4],
  "community-direct-publication":[2,2],
  "community-discussion-continuity":[6,4],
  "community-discussion-outlet":[3,3],
  "contextual-glass-parity":[15,7],
  "copied-deck-publication-failures":[2,1],
  "deck-dock-cover":[3,3],
  "deck-name-touch-outline":[12,9],
  "deck-overview-two":[14,8],
  "deck-synergy-discovery":[16,11],
  "deck-synergy-ready-view":[28,4],
  "decklist-token-cached-art-after-lookup":[7,8],
  "decklist-token-identity":[6,4],
  "desktop-deck-banner-faces":[3,2],
  "device-decklist-publication":[2,2],
  "directory-detail-entry-points-375-390":[57,26],
  "directory-detail-entry-points-430-440":[31,23],
  "directory-detail-entry-points":[32,23],
  "directory-detail-gutter-and-tabs":[32,29],
  "directory-detail-width-isolation":[1,1],
  "directory-shared-glass-menu":[9,7],
  "dock-high-refresh-cadence":[18,1],
  "dock-tab-switch-budget":[11,11],
  "drawer-profile-long-name":[10,9],
  "english-first-artwork-browse":[4,3],
  "enlarged-card-corner-pixels":[8,4],
  "enlarged-raw-bitmap-corners":[24,17],
  "enlarged-readable-native-save":[4,4],
  "evercraft-blue-identity":[3,3],
  "explore-compact-grid":[6,5],
  "final-layout-sweep":[28,18],
  "forge-analysis-tools":[12,13],
  "fullscreen-artwork-ownership":[15,7],
  "fullscreen-reopen-mid-slide":[21,9],
  "global-viewport-zoom-lock":[7,9],
  "group-delivery-continuity":[3,3],
  "group-media-composer":[4,3],
  "group-media-private-preview":[2,2],
  "group-media-voice-composer":[3,5],
  "group-messaging-premium":[5,4],
  "home-account-policy-reconciliation":[1,1],
  "home-publication-continuity":[2,2],
  "home-release-fallback-priority":[21,2],
  "independent-tab-scroll":[10,7],
  "library-compact-density":[6,4],
  "library-pinned-list-geometry":[29,6],
  "library-press-redraw":[69,24],
  "library-sort-and-card-dot-press":[8,6],
  "menu-title-icon-alignment":[44,11],
  "mme221-sweep-layout":[18,15],
  "mobile-control-hit-geometry":[38,27],
  "native-card-handoff-no-repaint":[6,5],
  "native-card-lift-stability":[5,3],
  "native-save-and-swipe-continuity":[5,4],
  "overview-clean-chrome":[9,8],
  "overview-panel-spacing":[5,4],
  "popup-first-paint":[6,6],
  "popups-notifications-typography":[49,37],
  "primary-dock-glass":[15,13],
  "printing-picker-recovery":[14,13],
  "profile-public-decks-route":[11,7],
  "profile-save-continuity":[5,5],
  "quick-add-single-tap":[14,10],
  "quick-add-toast-flight":[21,13],
  "quick-add-toast-layout":[41,23],
  "quiet-contact-feedback":[4,4],
  "readable-card-artwork":[8,5],
  "release-gallery-identity-and-framing":[29,13],
  "release-viewport-art-and-real-ellipsis":[15,14],
  "retained-copy-review-progress":[2,2],
  "retained-device-copy-review":[2,2],
  "role-typography":[19,20],
  "route-artwork-and-glyph-press":[9,5],
  "route-press-restoration":[3,3],
  "rules-card-remove-touch-target":[3,3],
  "s-card-hold-release-flicker":[6,6],
  "s-fullscreen-reopen-mid-slide":[20,9],
  "scanner-recovery-focus":[3,3],
  "scanner-recovery-width":[18,10],
  "score-fire-route-resume":[15,29],
  "segmented-observer-lifecycle":[1,1],
  "settings-positioning":[20,21],
  "settings-route-positioning":[44,34],
  "social-player-result-flow":[18,17],
  "startup-normal-and-test-mode":[8,9],
  "su-playtest-odds-disclosure":[6,5],
  "synergy-analysis-continuity":[10,6],
  "synergy-deck-edit-visual-parity":[30,22],
  "synergy-detail-and-browse-quick-add":[28,25],
  "synergy-no-owned-grid-flash":[5,5],
  "synergy-picker-artwork":[24,21],
  "synergy-shared-header-return":[8,6],
  "text-spacing-roles":[30,30],
  "unified-card-viewer-and-grid-tiles":[104,87],
  "viewer-continuity-first-paint":[19,11],
  "visibility-stale-refresh":[5,5],
  "voice-conversation":[2,2],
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
