"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");

// Inventory the actual installed shell, including independently owned Social,
// collections and dock sheets. Version queries do not change source identity.
function shippedStyles(){
 const worker=read("sw.js");
 const manifest=worker.match(/const SHELL\s*=\s*\[([\s\S]*?)\];/);
 assert(manifest,"installed stylesheet manifest");
 const files=new Set();
 for(const match of manifest[1].matchAll(/['"]([^'"]+\.css)(?:\?[^'"]*)?['"]/g))files.add(match[1]);
 for(const match of read("index.html").matchAll(/href="((?:\.\/)?[^"\s]+\.css)(?:\?[^"]*)?"/g)){
  if(!/^https?:\/\//.test(match[1]))files.add(match[1].replace(/^\.\//,""));
 }
 assert(files.has("styles.css")&&files.has("installed-social/installed-ui/chat.css")&&files.has("collections/binder-preview.css"),"main and independent installed stylesheet inventory");
 return [...files].sort();
}

// Split a transition list without treating easing-function commas as separators.
function clauses(value){
 let result=[],start=0,depth=0;
 for(let i=0;i<value.length;i++){
  if(value[i]==="(")depth++;
  else if(value[i]===")")depth--;
  else if(value[i]===","&&depth===0){result.push(value.slice(start,i).trim());start=i+1;}
 }
 result.push(value.slice(start).trim());
 return result;
}
function unsafeTransitions(file,source){
 const failures=[];
 for(const [,raw,body] of source.replace(/\/\*[\s\S]*?\*\//g,"").matchAll(/([^{}]+)\{([^{}]+)\}/g)){
  const selector=raw.trim();
  for(const [,kind,value] of body.matchAll(/(?:^|;)\s*(transition(?:-property)?)\s*:\s*([^;]+)/g)){
   const normalized=value.replace(/\s*!important\s*$/,"").trim();
   // This one historical scroll-header transition owns no press interaction.
   // Do not change its accepted choreography in a button fix.
   if(file==="styles.css"&&selector===".bar.over"&&kind==="transition"&&normalized==="background .2s,border-color .2s")continue;
   for(const clause of clauses(normalized)){
    const property=clause.match(/^[-a-zA-Z][\w-]*(?=\s|$)/)?.[0];
    // Require an explicit property-first transition. A duration-first or
    // implicit transition is all-properties under CSS's shorthand defaults.
    if(!property||property==="all"||property==="background"||
       /^(?:ease(?:-in|-out|-in-out)?|linear|step-start|step-end|normal|allow-discrete|inherit|initial|unset|revert|revert-layer)$/.test(property)){
     failures.push(file+" | "+selector+" | "+kind+": "+clause);
    }
   }
  }
 }
 return failures;
}
test("every installed stylesheet uses explicit safe transition properties",()=>{
 const files=shippedStyles();assert(files.length>=17);
 const failures=files.flatMap(file=>unsafeTransitions(file,read(file)));
 assert.deepEqual(failures,[],"Never tween background shorthand or all properties; preserve material and use explicit compositable motion / tonal background-color.");
});
test("shared primary buttons cannot swap out their material during contact",()=>{
 const css=read("styles.css").replace(/\/\*[\s\S]*?\*\//g,"");
 assert.match(css,/\.deck-overview \.overview-actions \.btn\.ec-action--primary\s*\{\s*background:\s*var\(--ec-brand-silver-gradient\);\s*color:\s*var\(--ec-brand-silver-ink\);/);
 for(const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)){
  if(/\.btn(?:\.pri|\.ec-action--primary).*?:active/.test(selector)){
   assert.doesNotMatch(body,/(?:^|;)\s*(?:background(?:-image|-color)?|color|border-color)\s*:/,"primary contact cannot recolor its resting material: "+selector.trim());
  }
 }
});
test("negative controls catch destructive paint transitions and implicit all",()=>{
 for(const source of [".button{transition:background 150ms ease}",".custom{transition:all .1s}",".custom{transition:.1s ease}",".custom{transition-property:opacity, background}",".custom{transition:transform 80ms cubic-bezier(.2,.8,.2,1), background 150ms}"]){
  assert(unsafeTransitions("new-feature.css",source).length,source);
 }
 assert.deepEqual(unsafeTransitions("new-feature.css",".custom{transition:transform 80ms cubic-bezier(.2,.8,.2,1),background-color 150ms ease}.custom:active{transform:scale(.97)}"),[]);
 assert(unsafeTransitions("new-feature.css",".bar.over{transition:background .2s,border-color .2s}").length);
});
