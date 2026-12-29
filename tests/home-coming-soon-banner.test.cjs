const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");

const css = readFileSync("styles.css", "utf8");
const app = readFileSync("app.js", "utf8");

test("Home Coming Soon uses a full-bleed banner driven by the upcoming-set record", () => {
  assert.match(app, /function homeComingSoon\(\)\{/);
  assert.match(app, /const next=magicNextFeaturedRelease\(true\);/);
  assert.match(app, /magicFeaturedRelease\(next,\{home:true\}\)/);
  assert.match(app, /const homeBanner=!!\(isExpansion&&options\.home\);/);
  assert.match(app, /home-coming-banner/);
  assert.match(app, /expansionArtworkFor\(next\)/);
  assert.match(app, /function homeComingBannerFrame\(item,art\)/);
  assert.match(app, /homeComingBannerCropAttrs\(next,expansion\)/);
  assert.match(app, /homeFocus:\[22,78\]/);
  assert.doesNotMatch(app, /home-coming-banner[\s\S]{0,400}Nauctis: The Sunken Realm/);
  assert.doesNotMatch(app, /homeComingSoon[\s\S]{0,240}nau-salinae/);
  assert.match(css, /\.home-page \.home-coming \.magic-feature\.home-coming-banner\{/);
  assert.match(css, /\.home-page \.home-coming \.home-coming-banner \.magic-expansion-hero img\{[^}]*object-fit:cover/);
  assert.match(css, /\.home-page \.home-coming \.home-coming-banner \.magic-expansion-hero::after\{/);
  assert.match(css, /\.home-page \.home-coming \.home-coming-banner \.magic-feature-copy\{\s*position:absolute/);
  assert.match(css, /\.home-page \.home-coming \.home-coming-banner>\.release-product-actions\{[^}]*position:absolute/);
});

test("Home Coming Soon banner stays independent of the New Releases cinematic card", () => {
  assert.match(app, /const cinematic=!!\(isExpansion&&options\.setLevel&&!options\.home\)/);
  assert.match(app, /magic-expansion-feature magic-expansion-cinematic/);
  assert.match(css, /\.magic-screen \.magic-expansion-cinematic \.magic-expansion-foot\{\s*display:flex/);
  assert.doesNotMatch(css, /\.magic-screen \.magic-expansion-cinematic[^{]*home-coming-banner/);
});

test("Home Coming Soon artwork fills its frame and narrow banners separate the countdown from Remind me", () => {
  assert.ok(css.includes(".home-page .home-coming .home-coming-banner .home-expansion-art-link{position:absolute;inset:0;width:100%;height:100%;}"));
  const tail=css.slice(css.lastIndexOf("@media(max-width:409px){"));
  assert.ok(tail.includes(".home-page .home-coming .home-coming-banner .magic-feature-date{"));
  assert.ok(tail.split("}")[0].includes("flex-direction:column;align-items:flex-start;"));
});
