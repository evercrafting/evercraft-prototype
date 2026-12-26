const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const app = readFileSync("app.js", "utf8");

test("Card Previews upcoming expansion uses the approved Cinematic card (set-level only, Home unchanged)", () => {
  assert.match(app, /const cinematic=!!\(isExpansion&&options\.setLevel&&!options\.home\)/);
  assert.match(app, /magic-expansion-feature magic-expansion-cinematic/);
  assert.match(app, /const isExpansion=next\.expansionRecord\|\|!!expansion/);
  assert.match(css, /magic-expansion-cinematic\.magic-expansion-fallback/);
  assert.match(app, /<div class="magic-expansion-foot">'\+featureDate\+precons\+releaseProductActions\("",reminder\)/);
  assert.match(app, /aria-label="'\+\s*o\(related\.length===1\?"See Commander precon"/);
  assert.match(css, /\.magic-screen \.magic-expansion-cinematic \.magic-expansion-hero::after\{/);
  assert.match(css, /\.magic-screen \.magic-expansion-cinematic \.magic-feature-copy\{\s*position:absolute/);
  assert.match(css, /\.magic-screen \.magic-expansion-cinematic \.magic-expansion-foot\{\s*display:flex/);
});

test("Commander Precon cards use the approved Cinematic stage with an undistorted box over a blurred copy of itself", () => {
  assert.match(app, /<span class="precon-stage-kicker" aria-hidden="true">Commander Deck<\/span>/);
  assert.match(app, /class="precon-stage-backdrop" aria-hidden="true" style="background-image:url/);
  assert.match(css, /\.magic-screen \.precon-release \.release-art \.precon-stage-backdrop\{[^}]*filter:blur\(20px\)/);
  assert.match(css, /\.magic-screen \.precon-release \.release-art>img\{[^}]*object-fit:contain/);
  assert.match(css, /\.magic-screen \.precon-release \.release-heading>h3>.precon-stage-kicker\{/);
  assert.match(css, /\.magic-screen \.precon-release \.magic-product-meta>\.magic-countdown\{grid-column:3/);
  assert.match(css, /\.magic-screen \.precon-release \.release-product-actions>\.release-reminder\{\s*grid-column:7/);
  assert.match(css, /\.magic-screen \.precon-release \.release-details\[open\]\{\s*grid-column:1\/-1;grid-row:3/);
  assert.match(app, /<span class="precon-price-suffix"> MSRP<\/span>/);
});

test("Cinematic reminder pills keep a 44px tap target", () => {
  assert.match(css, /\.magic-screen :is\(\.magic-expansion-cinematic,\.precon-release\) \.release-product-actions \.release-reminder\{[^}]*min-height:44px/);
});

test("Upcoming Expansions is a always-visible cinematic row, not a disclosure list", () => {
  assert.match(app, /<section class="magic-expansion-schedule"/);
  assert.match(app, /<h2 class="magic-section-title" id="magic-more-upcoming">Upcoming Expansions<\/h2>/);
  assert.match(app, /<div class="magic-expansion-row">/);
  assert.match(app, /class="magic-expansion-card/);
  assert.doesNotMatch(app, /<details class="magic-expansion-schedule">/);
  assert.match(css, /\.magic-screen \.magic-expansion-row\{[^}]*overflow-x:auto/);
  assert.match(css, /\.magic-screen \.magic-expansion-card\{[^}]*width:max\(132px,calc\(\(100% - 12px\) \/ 2\.16\)\)/);
  assert.match(css, /\.magic-screen \.magic-expansion-card\{[^}]*border:1px solid rgba\(255,255,255,\.16\)/);
  assert.match(css, /\.magic-screen \.magic-expansion-card-copy b\{[^}]*overflow-wrap:break-word/);
  assert.match(css, /\.magic-screen \.magic-expansion-card::after\{/);
});

test("Card Previews revealed sets use live cinematic tabs and banners, and New Printings stays off that tab", () => {
  assert.match(app, /function magicPreviewSetTabs\(groups\)/);
  assert.match(app, /function magicPreviewSetBanner\(group\)/);
  assert.match(app, /NEW CARDS/);
  assert.match(app, /magicPreviewSetArtwork\(group\)/);
  assert.match(app, /if\(route==="printings"\)\{/);
  assert.doesNotMatch(app, /if\(!route\|\|route==="printings"\)\{/);
  assert.match(css, /\.magic-screen \.magic-preview-set-tabs\{[^}]*position:sticky/);
  assert.match(css, /\.magic-screen \.magic-preview-set-tabs\{[^}]*background:var\(--bg\)/);
  assert.match(app, /function magicPreviewAnimateScroll\(screen,target\)/);
  assert.match(app, /tab\.focus\(\{preventScroll:true\}\)/);
  assert.match(css, /body\.chrome main\.magic-screen\{[^}]*overflow-anchor:none/);
  assert.match(css, /prefers-reduced-motion:no-preference\)\{\s*\.magic-screen \.magic-preview-set-tab/);
  assert.match(css, /#app:has\(>main\.magic-screen\)>\.primary-header-frost/);
  assert.match(app, /code==="mdd"/);
  assert.match(app, /img\/releases\/mdd-gargantos\.webp/);
  assert.match(app, /img\/releases\/nau-salinae-1920\.webp/);
  const cardArt = app.slice(app.indexOf("function magicPreviewCardArtwork"), app.indexOf("function magicPreviewSetArtwork"));
  assert.doesNotMatch(cardArt, /bundledPreviewThumbnail|img\/upcoming/);
  assert.match(css, /\.magic-screen \.magic-preview-set-banner\{[^}]*border-radius:16px/);
  assert.match(css, /\.magic-screen \.magic-preview-results\.directory-caption-grid \.directory-card-name>b\{[^}]*white-space:nowrap/);
});

test("Expansion reminder matches the precon trailing inset and never loses its automatic margin", () => {
  assert.match(css,/\.magic-screen \.magic-expansion-cinematic \.magic-expansion-foot\{[^}]*padding:3px 10px 3px 12px/);
  assert.match(css,/\.magic-screen \.magic-expansion-cinematic \.magic-expansion-foot>\.release-product-actions\{[^}]*margin:0 0 0 auto/);
  assert.doesNotMatch(css,/\.magic-feature-product\+\.release-product-actions\{[^}]*margin-left:0/);
  assert.match(css,/\.magic-expansion-foot \.magic-feature-date\{[^}]*flex-wrap:wrap[^}]*flex:0 1 auto;min-width:0/);
});
