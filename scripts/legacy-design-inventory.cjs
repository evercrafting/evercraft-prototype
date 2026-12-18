"use strict";
// Static ratchet for existing EverCraft first-party frontend paint. A browser
// check is still required for cascade, interaction, and visual acceptance.
const {readdirSync,readFileSync}=require("node:fs");
const path=require("node:path");

// Previous, explicitly superseded Pages demos (marked noindex) and vendored
// source are not part of the current app UI. Do not exempt first-party
// sign-in, Social, score-lab, embedded helpers, or legacy-origin wrappers.
const skipRoot=new Set([".git",".github","node_modules","tests","vendor","v2","v3","v4"]);
const skipSub=new Set(["node_modules","vendor"]);
const normalize=s=>s.trim().replace(/\s+/g," ");
const rgb=s=>s.toLowerCase().trim().replace(/\s*,\s*/g,",").replace(/\s+/g," ");
const TOKENS=/(?:^|[^\w-])(?:white\b|#(?:fff(?:fff)?|e8e2d7|f8f4eb|f3efe7|232a31|333d47|181c20|242e3a)(?![\da-f])|rgba?\(\s*(?:255\s*,\s*255\s*,\s*255|255\s+255\s+255|232\s*,\s*226\s*,\s*215|243\s*,\s*239\s*,\s*231)(?:\s*[,/][^)]*)?\s*\)|var\(\s*--chrome-accent(?:-h)?\s*\))/i;
const ACTION=/(?:^|[\s>+~(,])button(?:\b|\[)|\[(?:role\s*=\s*['"]?button|type\s*=\s*['"]?submit)|\.(?:[^.[\]:\s,#)]+[-_])?(?:btn|button|cta|action|submit|(?:sheet|dialog|modal)-close|dialog-confirm)(?:[-_][^.[\]:\s,#)]+)?(?=[.[\]:\s,#)]|$)/i;
const COLORS=/^background(?:-color)?$/i;
const BORDER=/^(?:[\w-]+-)?border(?:-[\w-]+)?$/i;
// Glossy overlays and subtle transparent outlines are valid. The guard
// catches flat legacy-like fill and opaque legacy borders, not semantic ink.
function markedPaint(value){
 if(!TOKENS.test(value))return false;
 if(/rgba\([^)]*,\s*(?:0?\.[0-9]+|0)\s*\)|rgb\([^)]*\/\s*(?:0?(?:\.\d+)?|\d{1,2}%)\s*\)/i.test(value))return false;
 return true;
}
function files(root,rel=""){
 const dir=path.join(root,rel);
 return readdirSync(dir,{withFileTypes:true}).flatMap(ent=>{
   const name=ent.name;if(name.startsWith(".")||(!rel&&skipRoot.has(name))||skipSub.has(name))return [];
   const filename=rel?rel+"/"+name:name;
   if(ent.isDirectory())return files(root,filename);
   return ent.isFile()&&/\.(?:css|html|[cm]?js|jsx|tsx|ts|vue|svelte)$/i.test(name)?[filename]:[];
 });
}
const keyClass=s=>[...new Set(s.trim().split(/[\s]+/).filter(x=>/^[\w-]+$/.test(x)))].sort();
const legacy=tags=>tags.includes("btn")&&tags.includes("pri")||tags.some(c=>["legacy-btn","legacy-button","legacy-primary","legacy-dialog","legacy-sheet"].includes(c));
const stableAttrs=tag=>[...tag.matchAll(/\b(id|data-a|data-action|data-testid|name|aria-label)\s*=\s*(['"])([^'"<>$+]{1,80})\2/g)]
 .map(m=>m[1]+"="+normalize(m[3])).sort().join(" ");
function classify(filename,input){
 const records=[];
 function record(kind,detail,offset){
   records.push({key:[filename,kind,detail].join(" | "),offset});
 }
 const isCss=/\.css$/i.test(filename);
 const body=isCss?input.replace(/\/\*[\s\S]*?\*\//g,m=>" ".repeat(m.length)):input;
 function declarations(sel,d,offset){
   for(const decl of d.split(";")){
     const idx=decl.indexOf(":");if(idx<0)continue;
     const prop=decl.slice(0,idx).trim().toLowerCase(), val=decl.slice(idx+1).trim();
     if((COLORS.test(prop)||BORDER.test(prop))&&markedPaint(val))record("legacy-action-paint",normalize(sel)+" { "+prop+": "+rgb(val)+" }",offset);
   }
 }
 function scanCss(css,offset=0){
   for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
     const sel=normalize(m[1]);
     if(ACTION.test(sel))declarations(sel,m[2],offset+m.index);
     if(/\.btn\.pri\b|\.pri\.btn\b|\.legacy-(?:btn|button|primary|dialog|sheet)\b/.test(sel))
       record("legacy-css-hook",sel,offset+m.index);
   }
 }
 if(isCss){scanCss(body);return records;}
 // Literal tags within HTML and JS templates. Mask escaped quote in regex via
 // normalization so minified renderers and quoted HTML are both included.
 const markup=body.replace(/\\(["'])/g,"$1 ");
 for(const m of markup.matchAll(/<([a-z][\w-]*)\b[^<>]{0,2500}>/gi)){
   const [tag,name]=m;
   if(name==="style")continue;
   const matches=tag.match(/\bclass(?:Name)?\s*=\s*(["'])([\w\s-]+)(?=["'$`])/);
   const attrs=stableAttrs(tag),ts=matches?keyClass(matches[2]):[];
   const id="<"+name.toLowerCase()+"> "+[attrs,ts.join(" ")].filter(Boolean).join(" ");
   if(legacy(ts))record("legacy-render-hook",id,m.index);
   if(/^(?:button|input|a)$/i.test(name)||ACTION.test(ts.map(x=>"."+x).join(" "))){
      const st=tag.match(/\bstyle\s*=\s*(["'])([^"'<>]*)\1/);
      if(st)declarations(id,st[2],m.index);
   }
 }
 for(const m of body.matchAll(/\bclassName\s*=\s*(["'`])([^"'\x60\r\n]+)\1/g)){
   const ts=keyClass(m[2]);if(legacy(ts))record("legacy-script-hook",ts.join(" "),m.index);
 }
 for(const m of body.matchAll(/\bclassList\.(?:add|toggle|replace)\s*\(([^\r\n)]{1,100})\)/g)){
   const ts=[...m[1].matchAll(/(["'])([\w-]+)\1/g)].map(x=>x[2]);
   if(legacy(ts)||ts.includes("pri"))record("legacy-script-hook",ts.sort().join(" "),m.index);
 }
 for(const m of body.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi))scanCss(m[1],m.index);
 return records;
}
function inventory(root){
 const counts={};
 for(const filename of files(root).sort()){
   for(const entry of classify(filename,readFileSync(path.join(root,filename),"utf8")))counts[entry.key]=(counts[entry.key]||0)+1;
 }
 return Object.fromEntries(Object.entries(counts).sort(([a],[b])=>a.localeCompare(b)));
}
if(require.main===module){
 const root=process.argv[2]||path.join(__dirname,"..");
 console.log(JSON.stringify(inventory(root),null,2));
}
module.exports={inventory,classify};
