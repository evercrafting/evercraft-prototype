const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs");
const css=fs.readFileSync("styles.css","utf8");
const cornerStart=css.indexOf("/* Complete card scans can have white JPEG/WebP pixels");
const cornerEnd=css.indexOf("/* Selected browsing pills need dark keyboard ink against the silver face. */",cornerStart);
const cornerRule=css.slice(cornerStart,cornerEnd<0?undefined:cornerEnd);
test("exact full-card images share the existing proportional clip beneath the independent rim",()=>{
 assert.match(css,/--cr:4\.6%\/3\.4%/);
 for(const selector of [".directory-card-art > img",".ec-card-grid-frame > img",".tk-img > img",".sheet.picker .pk-grid .pim > img",".scan-print-choice img","img[data-commander-full-card]"])
  assert.ok(cornerRule.includes(selector),selector);
 assert.match(cornerRule,/border-radius:var\(--cr\)/);
 for(const selector of ["#listmain[data-decklist-layout=grid] #decklist-results .gc>.open>img.cardimg",
  ".home-page .home-commander-grid img",".home-page .home-fit-card img",
  ".analysis-card-gallery.directory-grid img",".adder[data-ad-layout=grid] .ad-inspect>img"])
  assert.ok(cornerRule.includes(selector),selector);
 assert.match(cornerRule,/border-radius:max\(var\(--ec-card-grid-radius\),4\.6%\) \/ max\(var\(--ec-card-grid-radius\),3\.4%\)/);
 assert.doesNotMatch(cornerRule,/(?:box-shadow|outline|border|object-fit|aspect-ratio|width|height|transform|transition|filter|clip-path|background)\s*:/,
  "only the native image corner radius may change; no added rim, geometry, motion, or image filtering");
});
test("existing grid rim, detail rim, and flight clipping remain separate",()=>{
 assert.match(css,/border-image:var\(--ec-static-browse-rim\) 136 \/ 68px \/ 52px stretch/);
 assert.match(css,/\.lb-img\{[\s\S]{0,80}box-shadow:var\(--ec-opened-card-rim\)/);
 assert.match(css,/\.cdsheet #cdimg img\{border-radius:var\(--cr\)\}/);
 assert.match(css,/\.discovery-shared-flight\{[^}]*border-radius:var\(--cr\);overflow:hidden/);
});

test("Collections sleeves use the shared inner radius rather than overriding it with the fixed sleeve radius",()=>{
 const binder=fs.readFileSync("collections/binder-preview.css","utf8");
 assert.match(binder,/#collections-preview \.ec-card-grid-frame img\{[^}]*border-radius:var\(--cr,4\.6% \/ 3\.4%\)/);
 assert.match(binder,/#collections-preview \.ec-card-grid-frame\{[^}]*border-radius:var\(--ec-card-grid-radius,8px\)/);
});
