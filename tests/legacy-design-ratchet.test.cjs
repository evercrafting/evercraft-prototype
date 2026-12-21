"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const {inventory,classify}=require("../scripts/legacy-design-inventory.cjs");
const reviewed=require("./legacy-design-allowances.json");
const root=path.join(__dirname,"..");

test("first-party frontend does not accumulate legacy action hooks or palette overrides",()=>{
 const now=inventory(process.env.EVERCRAFT_DESIGN_GUARD_ROOT||root);
 const missing=Object.entries(reviewed).filter(([key,n])=>(now[key]||0)<n);
 const introduced=Object.entries(now).filter(([key,n])=>n>(reviewed[key]||0));
 assert.equal(introduced.length,0,
   "Use the approved shared Graphite/Ivory action or existing semantic token. New legacy lookups:\n"+
   introduced.map(([key,n])=>"+ "+(n-(reviewed[key]||0))+" "+key).join("\n"));
 assert.equal(missing.length,0,
   "Delete or decrement allowances for migrated uses; do not leave a quota that can silently regress:\n"+
   missing.map(([key,n])=>"- "+(n-(now[key]||0))+" "+key).join("\n"));
});

test("negative controls catch copied classes, template/JS hooks, and raw action paint",()=>{
 const snippets=[
  ["demo.html",'<button class="pri btn" id="new-cta">Add</button>',"legacy-render-hook"],
  ["demo.html",'<button class="btn" style="background:#f3efe7">Run</button>',"legacy-action-paint"],
  ["demo.mjs",'function render(){return \'<button class="btn pri\'+(hot?" on":"")+\'" data-a="send">Send</button>\'}',"legacy-render-hook"],
  ["demo.mjs",'ctl.className = "btn pri";',"legacy-script-hook"],
  ["demo.mjs",'ctl.classList.add("pri");',"legacy-script-hook"],
  ["demo.css",'.card > .primary-btn { background-color : RGB( 255, 255, 255 ); }',"legacy-action-paint"],
  ["demo.css",'.sheet-close {border: 2px solid #fff}',"legacy-action-paint"],
  ["demo.css",'.safe button { border: 2px solid #fff; }',"legacy-action-paint"],
  ["demo.html",'<style>@media (width < 500px){.button{background:#fff;}}</style>',"legacy-action-paint"],
 ];
 for(const [file,source,kind] of snippets){
   const detected=classify(file,source);
   assert.equal(kind?detected.some(x=>x.key.includes(kind)):detected.length===0,true,file+": "+source);
 }
});

test("approved actions, provider branding, QR, focus, and ivory text are allowed",()=>{
 for(const [file,source] of [
  ["demo.html",'<button class="btn ec-action ec-action--primary">Save</button>'],
  ["demo.css",".ec-action--primary { color: #f3efe7; background: var(--ec-graphite-action); }"],
  ["demo.css",".auth-provider--google { color:#202124; background:#fff; }"],
  ["demo.css",".qr-canvas {background:white}"],
  ["demo.css","button {outline: 2px solid var(--ec-glacier-focus);color:#fff;background:rgba(255,255,255,.12)}"],
  ["demo.html",'<svg><path fill="#fff" d="M3 3L7 7"/></svg>'],
 ]){
  assert.deepEqual(classify(file,source),[],source);
 }
});

test("the existing Pages Join link uses the app action palette",()=>{
 const html=require("node:fs").readFileSync(path.join(root,"join","index.html"),"utf8");
 assert.match(html,/<a class="join" href="\.\.\/#\/signin">/);
 const base=html.match(/\.join\s*\{([^}]+)\}/)?.[1]||"";
 assert.match(base,/min-height\s*:\s*50px/);
 assert.match(base,/background\s*:\s*#24292e\s*;/i);
 assert.match(base,/\bcolor\s*:\s*#f3efe7\s*;/i);
 assert.match(html,/\.join:focus-visible\s*\{[^}]*outline\s*:\s*2px solid #8ec2e6/i);
});


test("the address migration invitation consumes the shared tonal materials without changing its native controls",()=>{
 const fm=require("node:fs"),source=fm.readFileSync(path.join(root,"move","notice.js"),"utf8"),style=fm.readFileSync(path.join(root,"styles.css"),"utf8");
 for(const token of ["--ec-tonal-popover","--ec-tonal-control-active","--ec-tonal-control","--ec-control-touch"])assert(source.includes("var("+token+","),token);
 assert.match(source,/role", "region"/);assert.match(source,/later\.textContent = "Not now"/);assert.match(source,/localStorage\.setItem\(KEY, String\(Date\.now\(\)\)\)/);
 assert.doesNotMatch(source,/#2a2f35|#d9473b|#181b1f/);
 assert.match(style,/#ec-move-notice :is\(a,button\):focus-visible\{outline:2px solid var\(--chrome-accent\);outline-offset:-2px\}/);
});


test("narrow Library toolbar reserves native search decoration space without replacing the shared controls",()=>{
 const css=require("node:fs").readFileSync(path.join(root,"styles.css"),"utf8");
 assert.match(css,/@media\(max-width:340px\)\{\s*\.decks-screen \.deck-masthead \.libtools>\.sortsel\{padding-inline:6px\}\s*\.decks-screen \.deck-masthead \.libtools>\.library-search\{padding-inline:10px\}\s*\}/);
});
