"use strict";
// EverCraft typography standard + no-outline rule guard (owner directives, Dec 28, 2026).
// Static and cheap: every text size comes from the --ec-type-* tokens, nothing readable is
// below 13px except documented exceptions, and pills/chips/buttons/cards/panels carry no
// visible light outline beyond a 6% white hairline. See docs/TYPOGRAPHY-MOTION.md.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readdirSync,readFileSync}=require("node:fs");
const path=require("node:path");
const root=process.env.EVERCRAFT_TYPE_GUARD_ROOT||path.join(__dirname,"..");

const skipRoot=new Set([".git",".github","node_modules","tests","vendor","v2","v3","v4","supabase","monitor"]);
function files(rel=""){
 const out=[];
 for(const ent of readdirSync(path.join(root,rel),{withFileTypes:true})){
  const name=ent.name; if(name.startsWith("."))continue;
  if(!rel&&skipRoot.has(name))continue;
  const f=rel?rel+"/"+name:name;
  if(ent.isDirectory()){ if(name==="node_modules"||name==="vendor")continue; out.push(...files(f)); }
  else if(/\.(css|html|[cm]?js)$/.test(name)&&f!=="fonts/inter.css"&&(!f.startsWith("scripts/")||f.startsWith("scripts/public-entry/"))) out.push(f);
 }
 return out;
}
const strip=s=>s.replace(/\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," "));

// Documented exceptions (docs/TYPOGRAPHY-MOTION.md "Typography exceptions").
const SIZE_EXCEPTIONS=[
 {why:"avatar initials scale with the avatar circle", sel:/avatar|social-stamp/i},
 {why:"emoji glyphs are pictures, not text", sel:/emoji|reaction/i},
 {why:"decorative glyph (+, chevron, arrow)", sel:/::?(after|before)\b|chevron/i},
 {why:"Google sign-in button follows Google branding", sel:/\.gbtn/},
 {why:"hidden text", value:/^0(px)?$/},
 {why:"public marketing/legal site display headlines (hero and document titles)", sel:/^(.*\s)?(h1|h2)$|^\.entry h1$|^\.hero h1$|^\.doc h[12]$/, file:/^scripts\/public-entry\//},
 {why:"public marketing site decorative arrow glyph", sel:/\.join::after/},
];
const allowedSize=(sel,value,file="")=>SIZE_EXCEPTIONS.some(e=>(!e.sel||e.sel.test(sel))&&(!e.value||e.value.test(value.trim()))&&(!e.file||e.file.test(file)));

function decls(src,cssLike=true){
 const out=[];
 const s=strip(src);
 if(!cssLike){
  // Scripts: only CSS embedded in <style> blocks and inline style attributes.
  for(const m of s.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) for(const d of decls(m[1],true)) out.push(d);
  for(const m of s.matchAll(/style\s*=\s*(?:\\)?["']([^"']*)["']/g)){
   for(const d of m[1].split(";")){
    const i=d.indexOf(":"); if(i<0)continue;
    out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim().replace(/\\$/,"")});
   }
  }
  for(const m of s.matchAll(/cssText\s*=\s*["'`]([^"'`]*)["'`]/g)){
   for(const d of m[1].split(";")){
    const i=d.indexOf(":"); if(i<0)continue;
    out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
   }
  }
  for(const m of s.matchAll(/(?:\.style\.fontSize|\.style\.font|fontSize)\s*=\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font-size",value:m[1].trim()});
  }
  for(const m of s.matchAll(/setProperty\(\s*["']font-size["']\s*,\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font-size",value:m[1].trim()});
  }
  for(const m of s.matchAll(/\.font\s*=\s*["'`]([^"'`]+)["'`]/g)){
   out.push({sel:"[script]",prop:"font",value:m[1].trim()});
  }
  return out;
 }
 for(const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)){
  const sel=" ".concat(m[1]).trim().replace(/\s+/g," ");
  for(const d of m[2].split(";")){
   const i=d.indexOf(":"); if(i<0)continue;
   out.push({sel,prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
  }
 }
 // inline styles in HTML/JS strings
 for(const m of s.matchAll(/style\s*=\s*["']([^"']*)["']/g)){
  for(const d of m[1].split(";")){
   const i=d.indexOf(":"); if(i<0)continue;
   out.push({sel:"[inline]",prop:d.slice(0,i).trim().toLowerCase(),value:d.slice(i+1).trim()});
  }
 }
 return out;
}

const rawLength=v=>/(^|[\s(])-?[\d.]+(px|r?em|vw|vh|cqi|pt)\b/.test(v);

test("text sizes use the EverCraft type tokens",()=>{
 const bad=[];
 for(const f of files()){
  for(const {sel,prop,value} of decls(readFileSync(path.join(root,f),"utf8"),/\.(css|html)$/.test(f))){
   if(prop==="font-size"){
    if(/var\(--ec-type-[a-z0-9-]+\)/.test(value)||/^(inherit|initial|unset|revert)$/.test(value))continue;
    if(!rawLength(value))continue;
    bad.push(`${f}  ${sel}  font-size:${value}`);
   } else if(prop==="font" && rawLength(value) && !/var\(--ec-type-/.test(value)){
    bad.push(`${f}  ${sel}  font:${value}`);
   }
  }
 }
 assert.equal(bad.length,0,"Use a --ec-type-* token (docs/TYPOGRAPHY-MOTION.md). Raw font sizes:\n"+bad.join("\n"));
});

test("type tokens keep readable text at 13px or larger",()=>{
 const css=readFileSync(path.join(root,"styles.css"),"utf8");
 const tok=Object.fromEntries([...css.matchAll(/(--ec-type-[a-z0-9-]+)\s*:\s*([^;}]+)/g)].map(m=>[m[1],m[2].trim()]));
 for(const k of ["--ec-type-large-title","--ec-type-title1","--ec-type-title2","--ec-type-title3","--ec-type-headline","--ec-type-body","--ec-type-subhead","--ec-type-footnote","--ec-type-caption","--ec-type-tab","--ec-type-score","--ec-type-stat-lg"]) assert.ok(tok[k],"missing "+k);
 assert.equal(tok["--ec-type-body"],"17px");
 assert.equal(tok["--ec-type-headline"],"17px");
 for(const [k,v] of Object.entries(tok)){
  const m=/^([\d.]+)px$/.exec(v); if(!m)continue;
  if(k==="--ec-type-tab"){ assert.ok(+m[1]>=11,"dock tab labels stay iOS-like"); continue; }
  assert.ok(+m[1]>=13,`${k} is ${v}; readable text is never below 13px`);
 }
});

// ---- no-outline rule ----
function lightAlpha(value){
 let worst=0;
 for(const m of value.matchAll(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)|#([0-9a-f]{3,8})\b/gi)){
  let r,g,b,a=1;
  if(m[5]){ let h=m[5]; if(h.length===3||h.length===4)h=[...h].map(c=>c+c).join(""); r=parseInt(h.slice(0,2),16);g=parseInt(h.slice(2,4),16);b=parseInt(h.slice(4,6),16); if(h.length===8)a=parseInt(h.slice(6,8),16)/255; }
  else { r=+m[1];g=+m[2];b=+m[3]; if(m[4]!=null)a=m[4].endsWith("%")?parseFloat(m[4])/100:+m[4]; }
  const lum=(0.2126*r+0.7152*g+0.0722*b)/255;
  if(lum>=0.55)worst=Math.max(worst,a);
 }
 return worst;
}
const FRAME_SEL=/(pill|chip|btn|button|card|panel|tile|seg|tab|sheet|notice|badge|banner|composer|toast|dtile|glass)/i;
const BORDER_EXCEPT=[
 {why:"keyboard focus", sel:/focus/},
 {why:"selected / current state uses the Silver White edge", sel:/\.on\b|\[aria-(selected|pressed|current|checked)|:checked|\.selected|\.active/},
 {why:"semantic warning/error/success", sel:/draft|warn|error|danger|success|legal|flag|newtag|invalid|important/i},
 {why:"QR codes need a white quiet zone", sel:/qr/i},
 {why:"protected Deck Edit palette", sel:/#listmain|\.adder\b|deck-options-sheet|deck-export-sheet|deck-card-actions|ec-card-grid-gc/},
 {why:"Google sign-in button branding", sel:/\.gbtn/},
 {why:"primary Silver White action edge", sel:/ec-action--primary|\.pri\b|primary/},
 {why:"approved card-image rim that depicts the card edge", sel:/directory-card-art|ec-card-grid-frame|cardimg|\.lb-img/},
 {why:"approved 8% light glass rim on the layout switch", sel:/library-layout-switch|directory-layout|decklist-option-view/},
 {why:"Color identity wheel rings are part of the dial design", sel:/mana-ring|mana-pip|dial/},
];
const borderExcept=sel=>BORDER_EXCEPT.some(e=>e.sel.test(sel));

function collectBorders(list){
 const bad=[];
 for(const [f,src] of list){
  for(const {sel,prop,value} of decls(src,/\.(css|html)$/.test(f))){
   if(!/^(border(-color)?|outline(-color)?|box-shadow)$/.test(prop))continue;
   if(prop==="box-shadow" && !/(^|,)\s*(inset\s+)?0(px)?\s+0(px)?\s+0(px)?\s+[\d.]+px/.test(value))continue;
   if(/^(none|0|transparent)/.test(value))continue;
   if(!FRAME_SEL.test(sel)||borderExcept(sel))continue;
   if(lightAlpha(value)>0.065) bad.push(`${f}  ${sel}  ${prop}:${value}`);
  }
 }
 return bad;
}

test("pills, chips, buttons, cards and panels have no visible light outline",()=>{
 const list=files().filter(f=>/\.(css|html)$/.test(f)).map(f=>[f,readFileSync(path.join(root,f),"utf8")]);
 // Later rules in the no-outline block win the cascade; a selector overridden there to the hairline is fine.
 const overridden=new Set();
 const styles=readFileSync(path.join(root,"styles.css"),"utf8");
 const block=styles.slice(styles.indexOf("EverCraft no-outline rule"));
 for(const {sel,prop,value} of decls(block)){
  if(!/^border/.test(prop)&&prop!=="box-shadow")continue;
  if(/--ec-hairline|255,\s*255,\s*255,\s*\.06\)|transparent/.test(value)) for(const s of sel.split(",")) overridden.add(s.trim());
 }
 const bad=collectBorders(list).filter(line=>{ const sel=line.split("  ")[1]; return !sel.split(",").every(s=>overridden.has(s.trim())); });
 assert.equal(bad.length,0,"No-outline rule: separate surfaces with fill/depth, at most a 6% white hairline (--ec-hairline). Light outlines:\n"+bad.join("\n"));
});

test("negative controls: the guard catches raw sizes and light outlines",()=>{
 const d=decls(".demo-row{font-size:12px}.demo-pill{border:1px solid rgba(255,255,255,.3)}");
 assert.ok(d.some(x=>x.prop==="font-size"&&rawLength(x.value)&&!allowedSize(x.sel,x.value)));
 assert.equal(collectBorders([["demo.css",".demo-pill{border:1px solid rgba(255,255,255,.3)}"]]).length,1);
 assert.equal(collectBorders([["demo.css",".demo-pill{border:1px solid rgba(255,255,255,.06)}"]]).length,0);
 assert.equal(collectBorders([["demo.css",".demo-pill:focus-visible{outline:2px solid #fff}"]]).length,0);
});
