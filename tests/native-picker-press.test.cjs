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
